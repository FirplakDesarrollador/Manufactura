// Falla solo si Next.js, React o React DOM de la app raíz está detrás del
// último parche estable de su major Y ese parche corrige un aviso de seguridad
// que afecta a la versión instalada (OSV). Si solo está desactualizado, avisa
// y termina en 0: un parche sin advisory no debe romper el check.
// ANTY y App Bitácora se informan como advertencia; el despliegue de Vercel es la app raíz.

import { readFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'

const PACKAGES = ['next', 'react', 'react-dom']
const ROOT = { label: 'app', lock: 'package-lock.json', enforce: true }
const NESTED = [
  { label: 'ANTY', lock: 'ANTY/package-lock.json', enforce: false },
  { label: 'App Bitacora', lock: 'App Bitacora/package-lock.json', enforce: false },
]

function versionOf(lockPath, name) {
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'))
  return lock.packages?.[`node_modules/${name}`]?.version ?? null
}

function cmp(a, b) {
  const pa = a.split('.').map((n) => parseInt(n, 10))
  const pb = b.split('.').map((n) => parseInt(n, 10))
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0)
    if (d) return d
  }
  return 0
}

async function fetchRetry(url, options) {
  let last
  for (let i = 0; i < 4; i++) {
    try {
      const res = await fetch(url, { ...options, signal: AbortSignal.timeout(30_000) })
      if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`)
      return await res.json()
    } catch (err) {
      last = err
      await delay(1000 * (i + 1))
    }
  }
  throw last
}

const versionsCache = new Map()
async function stableVersions(name) {
  if (versionsCache.has(name)) return versionsCache.get(name)
  const data = await fetchRetry(`https://registry.npmjs.org/${encodeURIComponent(name)}`, {
    headers: { accept: 'application/vnd.npm.install-v1+json' },
  })
  const list = Object.keys(data.versions || {}).filter((v) => /^\d+\.\d+\.\d+$/.test(v))
  versionsCache.set(name, list)
  return list
}

const advisoryCache = new Map()
async function advisoryIds(name, version) {
  const key = `${name}@${version}`
  if (advisoryCache.has(key)) return advisoryCache.get(key)
  const data = await fetchRetry('https://api.osv.dev/v1/query', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ package: { name, ecosystem: 'npm' }, version }),
  })
  const ids = [...new Set((data.vulns || []).map((v) => v.id).filter(Boolean))].sort()
  advisoryCache.set(key, ids)
  return ids
}

function latestSameMajor(versions, installed) {
  const major = installed.split('.')[0]
  const same = versions.filter((v) => v.split('.')[0] === major)
  if (!same.length) return installed
  return same.reduce((best, v) => (cmp(v, best) > 0 ? v : best))
}

let failed = false

async function check({ label, lock, enforce }) {
  for (const name of PACKAGES) {
    const installed = versionOf(lock, name)
    if (!installed) {
      console.log(`${label}: ${name} no está en ${lock}`)
      continue
    }
    const latest = latestSameMajor(await stableVersions(name), installed)
    if (cmp(installed, latest) >= 0) {
      console.log(`ok  ${label} ${name}@${installed} (último parche de la major)`)
      continue
    }
    const installedIds = await advisoryIds(name, installed)
    const latestIds = new Set(await advisoryIds(name, latest))
    const cleared = installedIds.filter((id) => !latestIds.has(id))
    if (cleared.length) {
      const msg = `${label} ${name}@${installed} está detrás de ${latest}, que corrige ${cleared.length} aviso(s): ${cleared.join(', ')}`
      if (enforce) {
        failed = true
        console.error(`::error::${msg}`)
      } else {
        console.log(`::warning::${msg}`)
      }
      continue
    }
    if (installedIds.length) {
      console.log(`::warning::${label} ${name}@${installed} está detrás de ${latest}. Esos avisos siguen abiertos también en ${latest}.`)
    } else {
      console.log(`::warning::${label} ${name}@${installed} está detrás de ${latest}. No hay aviso de seguridad para la versión instalada.`)
    }
  }
}

try {
  await check(ROOT)
  for (const app of NESTED) await check(app)
} catch (err) {
  console.error(`::error::No se pudo comprobar las versiones (${err instanceof Error ? err.message : err}).`)
  process.exit(1)
}

if (failed) {
  console.error('framework-version: hay un parche de seguridad pendiente en la app raíz.')
  process.exit(1)
}
console.log('framework-version: la app raíz no tiene un parche de seguridad pendiente en su major.')
