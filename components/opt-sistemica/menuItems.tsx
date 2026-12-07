'use client'

// Menú principal de la app (28/11/2026): una sola lista con el orden oficial. La usan el menú lateral (Header),
// la página de inicio y el selector de Favoritos.
import React from 'react'
import { URL_CALIDAD_FV_POWERAPPS } from '@/lib/calidad/enlaces'
import IconoSap from '@/components/ui/IconoSap'

export type SubItemMenu = { label: string; path: string }
export type ItemMenu = { label: string; path: string; icon: React.ReactNode; subItems?: SubItemMenu[]; isUnderConstruction?: boolean }

/** Orden: Inicio, (Favoritos), Tablero de Control, Control de Piso, Tarjetas TPM, Mantenimiento, Calidad, Sistema de
 *  Producción, SAP, Inventarios, Talento Humano, Moldes, Cultura, Asistencia, Agente, el resto y Configuración de último. */
const ITEMS_BASE: ItemMenu[] = [
  { label: 'Inicio', path: '/home', icon: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
    </svg>
  )},
  { label: 'Tablero de Control', path: '/indicadores-productividad', icon: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
    </svg>
  )},
  { 
    label: 'Control de Piso', 
    path: '/home/selection', 
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
      </svg>
    ),
    subItems: [
      { label: 'Mármol Sintético (MS)', path: '/marmol' },
      { label: 'Muebles (MBL)', path: '/muebles' },
      { label: 'CEFI (CEFI)', path: '/cefi' },
      { label: 'Fibra de Vidrio (FV)', path: '/fibra' },
      { label: 'Superficies (RTM)', path: '/superficies' },
      { label: 'Semielaborados (SEM)', path: '/semielaborados' }
    ]
  },
  { 
    label: 'Tarjetas de Anomalías TPM', 
    path: '/mantenimiento/tarjetas-falla', 
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
      </svg>
    )
  },
  { 
    label: 'Mantenimiento', 
    path: '/mantenimiento', 
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
      </svg>
    ),
    subItems: [
      { label: 'Gestor de Mantenimiento', path: '/mantenimiento/gestion-mantenimiento' },
      { label: 'Indicadores Mantenimiento', path: '/mantenimiento' },
      { label: 'Repuestos', path: '/mantenimiento/gestion-mantenimiento?tab=repuestos' },
      { label: 'Máquinas', path: '/mantenimiento/gestion-mantenimiento?tab=maquinas' },
      { label: 'Mantenimiento Autónomo LILAC', path: '/mantenimiento/lilac' },
      { label: 'Puestas a Punto', path: '/mantenimiento/puestas-a-punto' },
      { label: 'Controles Visuales', path: '/mantenimiento/controles-visuales' },
      { label: 'Gestión del Conocimiento', path: '/mantenimiento/gestion-conocimiento' },
      { label: 'Principio de Máquina', path: '/mantenimiento/principio-maquina' }
    ]
  },
  { 
    label: 'Calidad', 
    path: '/calidad', 
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
    subItems: [
      { label: 'Indicadores Calidad', path: '/calidad/indicadores' },
      { label: 'Calidad MS', path: '/calidad/ms' },
      { label: 'Calidad FV', path: '/calidad/fv' },
      { label: 'Calidad Reparación Moldes (RMOLD)', path: '/calidad/rmold' },
      { label: 'Calidad FV (Atajo)', path: URL_CALIDAD_FV_POWERAPPS },
      { label: 'Respuesta Rápida Calidad (RRC)', path: '/ficha-rcc' },
      { label: 'Criterios de Aceptación y Rechazo', path: '/calidad/criterios' },
      { label: 'Plan de Vigilancia', path: '/calidad/vigilancia' },
      { label: 'Quick Response Quality Control (QRQC)', path: '/calidad/qrqc' },
      { label: 'Consumos', path: '/calidad/consumos' }
    ]
  },
  { 
    label: 'Sistema de Producción', 
    path: '/sistema-produccion', 
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
      </svg>
    ),
    subItems: [
      { label: 'Estadísticas del Sistema', path: '/estadisticas-produccion' },
      { label: 'Bitácora', path: '/sistema-produccion/bitacora' },
      { label: 'HDT Hoja División de Trabajo', path: '/hdt' },
      { label: 'Hora a Hora', path: '/hora-a-hora' },
      { label: 'OPT Operativa', path: '/opt' },
      { label: 'OPT Sistémica', path: '/opt-sistemica' },
      { label: "5'S", path: '/sistema-produccion/5s' },
      { label: 'Tarjetas Excelencia', path: '/tarjetas-excelencia' },
      { label: 'Auditorías', path: '/sistema-produccion/auditorias' },
      { label: 'Reglas de Medición', path: '/sistema-produccion/reglas' }
    ]
  },
  { label: 'SAP', path: '/consulta-sap', icon: (
    <IconoSap className="w-5 h-5" />
  )},
  { label: 'Inventarios', path: '/inventarios', icon: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-14L4 7m8 4v10M4 7v10l8 4" />
    </svg>
  ),
    subItems: [
      { label: 'Inventarios', path: '/inventarios' },
      { label: 'Inventarios Cíclicos', path: '/inventarios-ciclicos' }
    ]
  },
  { label: 'Talento Humano (Atajo)', path: 'https://talentohumano.vercel.app', icon: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20H17m10 0v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
    </svg>
  )},
  { label: 'Moldes (Atajo)', path: 'https://app-moldes-theta.vercel.app/login', icon: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z" />
    </svg>
  )},
  { label: 'Cultura', path: '/cultura', icon: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
    </svg>
  )},
  { label: 'Asistencia', path: '/asistencia', icon: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
    </svg>
  )},
  { label: 'Agente Manufactura', path: '/agente-manufactura', icon: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
    </svg>
  )},
  { label: 'Configuración', path: '/configuracion', icon: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  )},
  { 
    label: 'Informe de Turno',
    path: '/informe-turno',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      </svg>
    )
  },
  {
    label: 'Esquema de Personal',
    path: '/esquema-personal',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M3 14h18M10 6v12M6 6h12a2 2 0 012 2v8a2 2 0 01-2 2H6a2 2 0 01-2-2V8a2 2 0 012-2z" />
      </svg>
    )
  },
  // En construcción: novedades, asignación de tareas, problemas y mantenimiento por usuario
  { label: 'Notificaciones', path: '/notificaciones', icon: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
    </svg>
  )},
  // Página pública de Firplak (catálogo de productos)
  { label: 'Firplak.com (Atajo)', path: 'https://www.firplak.com', icon: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
    </svg>
  )},
  // En construcción (03/12/2026): rendimiento de cada persona, visible también para su jefe. También se abre tocando el nombre en el banner
  { label: 'Mi Perfil', path: '/mi-perfil', icon: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.121 17.804A9 9 0 0112 15a9 9 0 016.879 2.804M15 10a3 3 0 11-6 0 3 3 0 016 0zm6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  )}
]

/** Configuración siempre de último (28/11/2026) */
export const MENU_ITEMS: ItemMenu[] = [...ITEMS_BASE.filter(i => i.label !== 'Configuración'), ...ITEMS_BASE.filter(i => i.label === 'Configuración')]

/** Abre una ruta del menú: externas en otra pestaña (Talento Humano recibe el correo), internas con el router */
export function abrirRutaMenu(path: string, router: { push: (p: string) => void }, email?: string | null) {
  if (path.startsWith('http')) {
    window.open(path.includes('talentohumano') ? `${path}?email=${encodeURIComponent(email || '')}` : path, '_blank', 'noopener,noreferrer')
  } else {
    router.push(path)
  }
}

export type OpcionFavorito = { path: string; etiqueta: string; grupo: string }

/** Módulos y submódulos que se pueden elegir como favoritos */
export const OPCIONES_FAVORITOS: OpcionFavorito[] = (() => {
  const vistos = new Set<string>()
  const out: OpcionFavorito[] = []
  for (const it of MENU_ITEMS) {
    if (it.label === 'Inicio') continue
    for (const o of [{ path: it.path, etiqueta: it.label, grupo: it.label }, ...(it.subItems || []).map(sb => ({ path: sb.path, etiqueta: sb.label, grupo: it.label }))]) {
      if (vistos.has(o.path)) continue
      vistos.add(o.path); out.push(o)
    }
  }
  return out
})()
