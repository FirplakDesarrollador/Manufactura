'use client'

// Inventarios Cíclicos → Cronograma (11/12/2026). Reemplaza los Excel "CRONOGRAMA <MES> <PLANTA>":
// - Cada bodega (MP-03, MP-04, MP-05, MP-10, MP-12, CN-02) tiene grupos de conteo con sus artículos (o prefijos de código).
// - El cronograma del mes asigna grupos a días y se CONFIRMA antes de que empiece el mes.
// - El día programado, "Ejecutar inventario" congela el stock de SAP de esos artículos y abre el conteo (Conteo Activo).
import { useEffect, useMemo, useState } from 'react'
import * as XLSX from 'xlsx'
import { supabase } from '@/lib/supabase'
import { toast } from 'sonner'
import { CalendarCheck2, ChevronLeft, ChevronRight, Loader2, Play, Plus, Trash2, Upload, X, CheckCircle2, AlertTriangle, Boxes, ClipboardList, Search, Zap, History } from 'lucide-react'

export const BODEGAS_CRONOGRAMA = [
    { codigo: 'MP-10', nombre: 'Mármol Sintético' },
    { codigo: 'MP-03', nombre: 'Fibra de Vidrio' },
    { codigo: 'MP-05', nombre: 'RTM' },
    { codigo: 'MP-04', nombre: 'Muebles' },
    { codigo: 'MP-12', nombre: 'Muebles CEFI' },
    { codigo: 'CN-02', nombre: 'Almacén Manufactura' },
]

export type Grupo = { id: number; bodega: string; nombre: string; prefijos: string[]; activo: boolean; articulos?: number; frecuencia_mes?: number | null }
export const FRECUENCIAS = [
    { v: 1, t: '1 vez al mes' }, { v: 2, t: 'Quincenal (2 al mes)' }, { v: 4, t: 'Semanal (4 al mes)' },
    { v: 8, t: '2 por semana' }, { v: 13, t: '3 por semana' }, { v: 26, t: 'Diario (lun–sáb)' },
]
const textoFrec = (n?: number | null) => FRECUENCIAS.find(x => x.v === (n || 1))?.t || `${n} al mes`
export type Programacion = {
    id: number; bodega: string; fecha: string; grupo_id: number | null; nota: string | null; estado: 'programado' | 'en_curso' | 'cerrado'
    iniciado_por: string | null; cerrado_at: string | null; items: number | null; exactos: number | null
    tipo?: 'ciclico' | 'espontaneo' | null; motivo?: string | null; skus?: string[] | null
    creado_por?: string | null; created_at?: string | null; iniciado_at?: string | null; cerrado_por?: string | null
    grupo?: { nombre: string } | null
}
type Articulo = { id: number; grupo_id: number; sku: string; descripcion: string | null; unidad: string | null }

const DIAS = ['D', 'L', 'M', 'W', 'J', 'V', 'S']
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const hoyCol = () => new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10)
const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
const faltaTabla = (m: string) => /inv_ciclico|relation|schema cache/i.test(m)
const AVISO_SQL = 'Faltan las tablas del cronograma: ejecute inventario_ciclico_cronograma.sql en Supabase.'
const AVISO_SQL_ESP = 'Falta habilitar los inventarios espontáneos: ejecute inventario_ciclico_espontaneos.sql en Supabase.'
const faltaEsp = (m: string) => /tipo|motivo|skus|grupo_id.*null|not-null|origen_chk/i.test(m)
export const nombreInventario = (p: Programacion) => p.tipo === 'espontaneo'
    ? `${p.grupo?.nombre ? p.grupo.nombre + ' · ' : ''}${p.motivo || 'Espontáneo'}`
    : p.grupo?.nombre || 'Grupo'
const fh = (t?: string | null) => t ? new Date(t).toLocaleString('es-CO', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'
const quien = (e?: string | null) => e ? e.split('@')[0] : '—'

export default function CronogramaInventario({ userEmail, onAbrir, modo = 'cronograma' }: { userEmail: string; onAbrir: (p: Programacion) => void; modo?: 'cronograma' | 'ejecutar' }) {
    const hoy = hoyCol()
    const [bodega, setBodega] = useState('MP-10')
    const [mes, setMes] = useState(() => hoy.slice(0, 7))
    const [grupos, setGrupos] = useState<Grupo[]>([])
    const [prog, setProg] = useState<Programacion[]>([])
    const [progHoy, setProgHoy] = useState<Programacion[]>([])
    const [confirmado, setConfirmado] = useState<{ confirmado_por: string | null; confirmado_at: string } | null>(null)
    const [sigConfirmado, setSigConfirmado] = useState(true)
    const [cargando, setCargando] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [agregarEn, setAgregarEn] = useState<string | null>(null)
    const [ejecutando, setEjecutando] = useState<number | null>(null)
    const [iniciar, setIniciar] = useState<Programacion | null>(null)
    const [bajarExcel, setBajarExcel] = useState(true)
    const [paso, setPaso] = useState('')
    const [generando, setGenerando] = useState(false)
    const [nuevo, setNuevo] = useState<{ bodega: string; fecha: string } | null>(null)
    const [historial, setHistorial] = useState<Programacion[]>([])
    const [fBodega, setFBodega] = useState('')
    const [fTipo, setFTipo] = useState('')

    const [y, m] = mes.split('-').map(Number)
    const mesIdx = m - 1
    const primerDia = `${mes}-01`
    const ultimoDia = iso(y, mesIdx, new Date(y, mesIdx + 1, 0).getDate())
    const sigMes = new Date(y, mesIdx + 1, 1)
    const sigMesIso = iso(sigMes.getFullYear(), sigMes.getMonth(), 1)

    const cargar = async () => {
        setCargando(true)
        try {
            const [g, a, p, c, c2, ph, hi] = await Promise.all([
                supabase.from('inv_ciclico_grupos').select('*').eq('bodega', bodega).eq('activo', true).order('nombre'),
                supabase.from('inv_ciclico_articulos').select('grupo_id').eq('bodega', bodega),
                supabase.from('inv_ciclico_programacion').select('*, grupo:inv_ciclico_grupos(nombre)').eq('bodega', bodega).gte('fecha', primerDia).lte('fecha', ultimoDia).order('fecha'),
                supabase.from('inv_ciclico_meses').select('confirmado_por, confirmado_at').eq('bodega', bodega).eq('mes', primerDia).maybeSingle(),
                supabase.from('inv_ciclico_meses').select('mes').eq('bodega', bodega).eq('mes', sigMesIso).maybeSingle(),
                supabase.from('inv_ciclico_programacion').select('*, grupo:inv_ciclico_grupos(nombre)').lte('fecha', hoy).neq('estado', 'cerrado').order('fecha'),
                modo === 'ejecutar'
                    ? supabase.from('inv_ciclico_programacion').select('*, grupo:inv_ciclico_grupos(nombre)').gte('fecha', iso(new Date().getFullYear(), new Date().getMonth() - 3, 1)).order('fecha', { ascending: false }).order('id', { ascending: false }).limit(500)
                    : Promise.resolve({ data: [], error: null } as any),
            ])
            const err = g.error || a.error || p.error || c.error || ph.error
            if (err) throw new Error(err.message)
            const n = new Map<number, number>()
            ;(a.data || []).forEach((r: any) => n.set(r.grupo_id, (n.get(r.grupo_id) || 0) + 1))
            setGrupos((g.data || []).map((x: any) => ({ ...x, articulos: n.get(x.id) || 0 })))
            setProg((p.data || []) as Programacion[])
            setConfirmado(c.data as any)
            setSigConfirmado(!!c2.data)
            setProgHoy((ph.data || []) as Programacion[])
            setHistorial((hi.data || []) as Programacion[])
            setError(null)
        } catch (e: any) {
            setError(faltaTabla(e?.message || '') ? AVISO_SQL : e?.message || String(e))
        } finally { setCargando(false) }
    }
    useEffect(() => { void cargar() }, [bodega, mes, modo]) // eslint-disable-line react-hooks/exhaustive-deps

    const porDia = useMemo(() => {
        const mm = new Map<string, Programacion[]>()
        prog.forEach(p => { const k = String(p.fecha).slice(0, 10); (mm.get(k) || mm.set(k, []).get(k)!).push(p) })
        return mm
    }, [prog])

    const celdas = useMemo(() => {
        const inicio = new Date(y, mesIdx, 1).getDay()
        const total = new Date(y, mesIdx + 1, 0).getDate()
        const out: (number | null)[] = Array(inicio).fill(null)
        for (let d = 1; d <= total; d++) out.push(d)
        while (out.length % 7) out.push(null)
        return out
    }, [y, mesIdx])

    const moverMes = (delta: number) => { const d = new Date(y, mesIdx + delta, 1); setMes(iso(d.getFullYear(), d.getMonth(), 1).slice(0, 7)) }

    const agregar = async (fecha: string, grupoId: number) => {
        const { error: e } = await supabase.from('inv_ciclico_programacion').insert({ bodega, fecha, grupo_id: grupoId, creado_por: userEmail })
        if (e) { toast.error(faltaTabla(e.message) ? AVISO_SQL : e.message); return }
        setAgregarEn(null); void cargar()
    }
    const quitar = async (p: Programacion) => {
        if (p.estado !== 'programado') return
        const { error: e } = await supabase.from('inv_ciclico_programacion').delete().eq('id', p.id)
        if (e) { toast.error(e.message); return }
        void cargar()
    }
    const confirmarMes = async () => {
        const { error: e } = await supabase.from('inv_ciclico_meses').upsert({ bodega, mes: primerDia, confirmado_por: userEmail, confirmado_at: new Date().toISOString() })
        if (e) { toast.error(faltaTabla(e.message) ? AVISO_SQL : e.message); return }
        toast.success(`Cronograma de ${MESES[mesIdx]} confirmado para ${bodega}`); void cargar()
    }

    // Genera el cronograma del mes según la frecuencia de cada grupo: divide los días hábiles (lun–sáb, desde hoy)
    // en tantos tramos como veces al mes y pone el grupo en el día con menos carga de cada tramo.
    // No mueve ni borra lo ya programado: si el grupo ya está en un tramo, ese tramo se respeta.
    const generarMes = async () => {
        const total = new Date(y, mesIdx + 1, 0).getDate()
        const dias: string[] = []
        for (let d = 1; d <= total; d++) { const f = iso(y, mesIdx, d); if (new Date(y, mesIdx, d).getDay() !== 0 && f >= hoy) dias.push(f) }
        if (!dias.length) { toast.error('No quedan días hábiles en este mes.'); return }
        if (!grupos.length) { toast.error(`${bodega} no tiene grupos: créelos en la pestaña Configuración.`); return }
        const carga = new Map<string, number>(); prog.forEach(p => { const k = String(p.fecha).slice(0, 10); carga.set(k, (carga.get(k) || 0) + 1) })
        const nuevos: { bodega: string; fecha: string; grupo_id: number; creado_por: string; nota: string }[] = []
        const L = dias.length
        ;[...grupos].sort((a, b) => (b.frecuencia_mes || 1) - (a.frecuencia_mes || 1)).forEach(g => {
            const n = Math.min(g.frecuencia_mes || 1, L)
            const yaEn = new Set(prog.filter(p => p.grupo_id === g.id && (p.tipo || 'ciclico') === 'ciclico').map(p => String(p.fecha).slice(0, 10)))
            for (let k = 0; k < n; k++) {
                const tramo = dias.slice(Math.floor((k * L) / n), Math.max(Math.floor(((k + 1) * L) / n), Math.floor((k * L) / n) + 1))
                if (tramo.some(f => yaEn.has(f))) continue
                const medio = (tramo.length - 1) / 2
                const elegido = [...tramo].sort((a, b) => (carga.get(a) || 0) - (carga.get(b) || 0) || Math.abs(tramo.indexOf(a) - medio) - Math.abs(tramo.indexOf(b) - medio))[0]
                carga.set(elegido, (carga.get(elegido) || 0) + 1); yaEn.add(elegido)
                nuevos.push({ bodega, fecha: elegido, grupo_id: g.id, creado_por: userEmail, nota: 'Generado por frecuencia' })
            }
        })
        if (!nuevos.length) { toast.success('El mes ya tiene todos los grupos según su frecuencia.'); return }
        if (!confirm(`Se programarán ${nuevos.length} inventarios en ${bodega} para ${MESES[mesIdx]} (lun–sáb${hoy.slice(0, 7) === mes ? ', desde hoy' : ''}) según la frecuencia de cada grupo. Lo ya programado no cambia. ¿Continuar?`)) return
        setGenerando(true)
        const { error: e } = await supabase.from('inv_ciclico_programacion').insert(nuevos)
        setGenerando(false)
        if (e) { toast.error(faltaTabla(e.message) ? AVISO_SQL : e.message); return }
        toast.success(`${nuevos.length} inventarios agregados al cronograma. Revíselo y confírmelo.`); void cargar()
    }

    // Ejecutar: arma la lista (artículos del grupo + los de SAP que empiezan por sus prefijos), congela el stock de SAP y abre el conteo
    const ejecutar = async (p: Programacion, excel: boolean) => {
        setEjecutando(p.id)
        try {
            setPaso('Leyendo los SKU programados…')
            let arts: { sku: string; descripcion: string | null; unidad: string | null }[] = []
            let prefijos: string[] = []
            if (p.grupo_id && !(p.tipo === 'espontaneo' && p.skus?.length)) {
                const [{ data: ar, error: ea }, { data: g, error: eg }] = await Promise.all([
                    supabase.from('inv_ciclico_articulos').select('sku, descripcion, unidad').eq('grupo_id', p.grupo_id),
                    supabase.from('inv_ciclico_grupos').select('prefijos').eq('id', p.grupo_id).maybeSingle(),
                ])
                if (ea || eg) throw new Error((ea || eg)!.message)
                arts = (ar || []) as any
                prefijos = ((g as any)?.prefijos || []).map((x: string) => x.trim().toUpperCase()).filter(Boolean)
            }
            const yaEstan = new Set(arts.map(a => String(a.sku).trim().toUpperCase()))
            ;(p.skus || []).forEach(k => { const c = String(k).trim().toUpperCase(); if (c && !yaEstan.has(c)) { yaEstan.add(c); arts.push({ sku: c, descripcion: null, unidad: null }) } })
            if (!arts.length && !prefijos.length) throw new Error('El inventario no tiene SKU: agregue artículos o prefijos al grupo en la pestaña Configuración.')

            const llamarSap = async (cuerpo: any) => {
                const res = await fetch('/api/sap/auditoria-stock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
                const data = await res.json().catch(() => ({}))
                if (!res.ok || data.error) throw new Error(data.error || `SAP respondió ${res.status}`)
                return data
            }
            // 1) Auditoría completa de la bodega (artículos con stock): Excel y artículos de los prefijos del grupo
            let completa: any[] = []
            if (excel || prefijos.length) {
                setPaso(`Descargando de SAP la auditoría de stock completa de ${p.bodega}…`)
                const data = await llamarSap({ almacenes: [p.bodega], ocultarStockCero: true, grupoArticulos: 'TODOS' })
                if (data.truncado) toast.warning(`La auditoría de ${p.bodega} tiene más de ${data.total} artículos; el Excel sale incompleto.`)
                completa = data.items || []
                if (excel) {
                    const hoja = XLSX.utils.json_to_sheet(completa.map((i: any) => ({
                        'Código': i.sku, 'Descripción': i.descripcion, 'Unidad': i.unidad, 'Stock SAP': Number(i.stockTeorico),
                        'Comprometido': Number(i.comprometido || 0), 'Costo unitario': Number(i.costoUnitario || 0),
                        'Valor': Number(i.stockTeorico) * Number(i.costoUnitario || 0),
                    })))
                    const libro = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(libro, hoja, 'Auditoría stock')
                    XLSX.writeFile(libro, `Auditoria_stock_${p.bodega}_${hoy}.xlsx`)
                }
            }
            // 2) Stock exacto de los SKU programados (incluye los que están en cero)
            const programados = arts.map(a => String(a.sku).trim().toUpperCase())
            setPaso(`Consultando en SAP el stock de los ${programados.length} SKU programados…`)
            const sap = new Map<string, any>()
            completa.forEach((i: any) => sap.set(String(i.sku).trim().toUpperCase(), i))
            if (programados.length) {
                const data = await llamarSap({ almacenes: [p.bodega], skus: programados })
                ;(data.items || []).forEach((i: any) => sap.set(String(i.sku).trim().toUpperCase(), i))
            }
            setPaso('Preparando la lista de SKU para contar…')

            const lista = new Map<string, { sku: string; descripcion: string | null; unidad: string | null }>()
            arts.forEach(a => lista.set(String(a.sku).trim().toUpperCase(), a))
            if (prefijos.length) sap.forEach((i, sku) => { if (prefijos.some(pr => sku.startsWith(pr)) && !lista.has(sku)) lista.set(sku, { sku: i.sku, descripcion: i.descripcion, unidad: i.unidad }) })

            const filas = [...lista.entries()].map(([k, a]) => {
                const s = sap.get(k)
                return {
                    programacion_id: p.id, bodega: p.bodega, fecha: String(p.fecha).slice(0, 10), sku: a.sku, descripcion: a.descripcion || s?.descripcion || null,
                    unidad: a.unidad || s?.unidad || null, stock_sap: s ? Number(s.stockTeorico) : null, comprometido: s ? Number(s.comprometido || 0) : null,
                    costo_unitario: s ? Number(s.costoUnitario || 0) : null,
                }
            })
            for (let i = 0; i < filas.length; i += 500) {
                const { error: ei } = await supabase.from('inv_ciclico_conteos').upsert(filas.slice(i, i + 500), { onConflict: 'programacion_id,sku', ignoreDuplicates: true })
                if (ei) throw new Error(ei.message)
            }
            const { error: eu } = await supabase.from('inv_ciclico_programacion').update({ estado: 'en_curso', iniciado_por: userEmail, iniciado_at: new Date().toISOString(), items: filas.length }).eq('id', p.id)
            if (eu) throw new Error(eu.message)
            const sinDato = filas.filter(f => f.stock_sap === null).length
            toast.success(`Inventario iniciado: ${filas.length} artículos con el stock de SAP de este momento.`)
            if (sinDato) toast.warning(`${sinDato} artículo(s) no existen en SAP para ${p.bodega}: salen en rojo como "Sin dato SAP".`)
            setIniciar(null)
            onAbrir({ ...p, estado: 'en_curso' })
        } catch (e: any) {
            toast.error(faltaTabla(e?.message || '') ? AVISO_SQL : e?.message || String(e))
        } finally { setEjecutando(null); setPaso(''); void cargar() }
    }

    const chipEstado = (p: Programacion) => {
        if (p.estado === 'cerrado') {
            const eri = p.items ? Math.round(((p.exactos || 0) / p.items) * 100) : null
            return { clase: eri != null && eri >= 95 ? 'bg-emerald-50 border-emerald-300 text-emerald-800' : 'bg-amber-50 border-amber-300 text-amber-800', extra: eri != null ? ` · ${eri}%` : '' }
        }
        if (p.estado === 'en_curso') return { clase: 'bg-sky-50 border-sky-300 text-sky-800', extra: ' · en curso' }
        if (String(p.fecha).slice(0, 10) < hoy) return { clase: 'bg-rose-50 border-rose-300 text-rose-800', extra: ' · sin hacer' }
        return { clase: 'bg-white border-[#324354]/30 text-[#324354]', extra: '' }
    }
    const nombreBodega = (c: string) => BODEGAS_CRONOGRAMA.find(b => b.codigo === c)?.nombre || c
    const ultimaSemana = hoy.slice(0, 7) === mes && Number(hoy.slice(8)) > new Date(y, mesIdx + 1, 0).getDate() - 7

    return (
        <div className="space-y-3">
            {/* Ejecutar inventario: hoy y pendientes (todas las bodegas) */}
            {modo === 'ejecutar' && <>
            <section className="bg-white rounded-2xl border border-[#e2ded5] shadow-xs p-3">
                <div className="flex items-center gap-2 mb-2">
                    <ClipboardList size={16} className="text-[#324354]" />
                    <h3 className="text-sm font-black text-[#324354]">Inventarios para hoy y pendientes</h3>
                    <span className="text-[11px] font-bold text-slate-500">{new Date(`${hoy}T12:00:00`).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
                    <button onClick={() => setNuevo({ bodega, fecha: hoy })} className="ml-auto h-8 px-3 rounded-lg bg-[#deb841] hover:bg-[#c9a532] text-[#324354] text-xs font-black flex items-center gap-1.5"><Plus size={14} /> Nuevo inventario</button>
                </div>
                {error && <div className="rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs font-bold px-3 py-2 mb-2">{error}</div>}
                {progHoy.length === 0 ? <p className="text-xs font-bold text-slate-400">No hay inventarios programados para hoy ni pendientes de días anteriores.</p> : (
                    <div className="flex flex-wrap gap-2">
                        {progHoy.map(p => {
                            const atrasado = String(p.fecha).slice(0, 10) < hoy
                            return (
                                <div key={p.id} className={`flex items-center gap-3 rounded-xl border px-3 py-2 ${atrasado ? 'border-rose-300 bg-rose-50/60' : 'border-[#324354]/30 bg-[#F6F3EE]'}`}>
                                    <div className="min-w-0">
                                        <p className="text-[10px] font-black uppercase text-slate-500">{p.bodega} · {nombreBodega(p.bodega)}{atrasado ? ` · del ${String(p.fecha).slice(8, 10)}/${String(p.fecha).slice(5, 7)}` : ''}</p>
                                        <p className="text-sm font-black text-[#324354] flex items-center gap-1">{p.tipo === 'espontaneo' && <Zap size={13} className="text-amber-600" />}{nombreInventario(p)}</p>
                                    </div>
                                    {p.estado === 'en_curso' ? (
                                        <button onClick={() => onAbrir(p)} className="h-8 px-3 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-black flex items-center gap-1.5"><ClipboardList size={14} /> Continuar conteo</button>
                                    ) : (
                                        <button onClick={() => setIniciar(p)} disabled={ejecutando !== null} className="h-8 px-3 rounded-lg bg-[#324354] hover:bg-[#25323f] text-white text-xs font-black flex items-center gap-1.5 disabled:opacity-60">
                                            {ejecutando === p.id ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />} Ejecutar inventario
                                        </button>
                                    )}
                                </div>
                            )
                        })}
                    </div>
                )}
            </section>

            <HistorialInventarios lista={historial} fBodega={fBodega} setFBodega={setFBodega} fTipo={fTipo} setFTipo={setFTipo} onAbrir={onAbrir} />
            </>}

            {/* Barra: bodega, mes y confirmación */}
            {modo === 'cronograma' && <section className="bg-white rounded-2xl border border-[#e2ded5] shadow-xs p-3 space-y-3">
                <div className="flex flex-wrap items-center gap-2 justify-between">
                    <div className="flex flex-wrap gap-1">
                        {BODEGAS_CRONOGRAMA.map(b => (
                            <button key={b.codigo} onClick={() => setBodega(b.codigo)} title={b.nombre}
                                className={`h-8 px-3 rounded-lg text-xs font-black ${bodega === b.codigo ? 'bg-[#324354] text-white' : 'bg-[#F6F3EE] text-[#324354] hover:bg-[#e2ded5]'}`}>
                                {b.codigo} <span className="font-semibold opacity-75 hidden xl:inline">· {b.nombre}</span>
                            </button>
                        ))}
                    </div>
                    <div className="flex items-center gap-2">
                        <button onClick={() => moverMes(-1)} className="h-8 w-8 rounded-lg border border-[#e2ded5] flex items-center justify-center hover:bg-[#F6F3EE]"><ChevronLeft size={16} /></button>
                        <span className="text-sm font-black text-[#324354] capitalize w-36 text-center">{MESES[mesIdx]} {y}</span>
                        <button onClick={() => moverMes(1)} className="h-8 w-8 rounded-lg border border-[#e2ded5] flex items-center justify-center hover:bg-[#F6F3EE]"><ChevronRight size={16} /></button>
                        {<button onClick={() => void generarMes()} disabled={generando} title="Reparte en el mes cada grupo según su frecuencia (pestaña Configuración), sin tocar lo ya programado" className="h-8 px-3 rounded-lg border border-[#324354] bg-white text-[#324354] text-xs font-black flex items-center gap-1.5 hover:bg-[#F6F3EE] disabled:opacity-60">{generando ? <Loader2 size={14} className="animate-spin" /> : <Boxes size={14} />} Generar cronograma del mes</button>}
                        {confirmado
                            ? <span className="h-8 px-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold flex items-center gap-1.5" title={`Confirmado por ${confirmado.confirmado_por || '—'}`}><CheckCircle2 size={14} /> Confirmado {new Date(confirmado.confirmado_at).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })}</span>
                            : <button onClick={confirmarMes} className="h-8 px-3 rounded-lg bg-[#deb841] hover:bg-[#c9a532] text-[#324354] text-xs font-black flex items-center gap-1.5"><CalendarCheck2 size={14} /> Confirmar cronograma del mes</button>}
                    </div>
                </div>
                {ultimaSemana && !sigConfirmado && (
                    <div className="rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs font-bold px-3 py-2 flex items-center gap-2">
                        <AlertTriangle size={14} /> Falta organizar y confirmar el cronograma de {MESES[sigMes.getMonth()]} para {bodega}: debe quedar listo antes de que empiece el mes.
                        <button onClick={() => moverMes(1)} className="ml-auto underline">Ir a {MESES[sigMes.getMonth()]}</button>
                    </div>
                )}
                {error && <div className="rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs font-bold px-3 py-2">{error}</div>}

                {/* Calendario del mes (como la hoja "Calendario" del Excel) */}
                <div className="relative">
                    {cargando && <div className="absolute inset-0 bg-white/60 z-10 flex items-center justify-center"><Loader2 className="animate-spin text-slate-400" /></div>}
                    <div className="grid grid-cols-7 gap-1">
                        {DIAS.map(d => <div key={d} className="text-center text-[11px] font-black text-white bg-[#324354] rounded-md py-1">{d}</div>)}
                        {celdas.map((d, i) => {
                            if (!d) return <div key={i} className="min-h-[92px] rounded-lg bg-slate-50/60" />
                            const f = iso(y, mesIdx, d)
                            const items = porDia.get(f) || []
                            const libres = grupos.filter(g => !items.some(p => p.grupo_id === g.id))
                            return (
                                <div key={i} className={`min-h-[92px] rounded-lg border p-1.5 flex flex-col gap-1 ${f === hoy ? 'border-[#324354] ring-2 ring-[#324354]/20 bg-[#F6F3EE]' : 'border-[#e2ded5] bg-white'}`}>
                                    <div className="flex items-center justify-between">
                                        <span className={`text-xs font-black ${f === hoy ? 'text-[#324354]' : 'text-slate-500'}`}>{d}</span>
                                        {<button onClick={() => setAgregarEn(agregarEn === f ? null : f)} title="Programar un grupo o un inventario espontáneo este día" className="h-5 w-5 rounded flex items-center justify-center text-slate-400 hover:bg-[#324354] hover:text-white"><Plus size={13} /></button>}
                                    </div>
                                    {items.map(p => {
                                        const c = chipEstado(p)
                                        return (
                                            <div key={p.id} className={`group/chip flex items-start gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-bold leading-tight ${c.clase} ${p.tipo === 'espontaneo' ? 'border-dashed' : ''}`}>
                                                <button onClick={() => p.estado !== 'programado' ? onAbrir(p) : setIniciar(p)} className="flex-1 flex items-start gap-1 text-left min-w-0 hover:underline" title={p.estado === 'programado' ? 'Iniciar inventario' : 'Abrir conteo'}>
                                                    {p.tipo === 'espontaneo' ? <Zap size={10} className="mt-[2px] shrink-0 text-amber-600" /> : p.estado === 'programado' ? <Play size={10} className="mt-[2px] shrink-0" /> : <ClipboardList size={10} className="mt-[2px] shrink-0" />}
                                                    <span>{nombreInventario(p)}</span><span className="font-semibold">{c.extra}</span>
                                                </button>
                                                {p.estado === 'programado' && <button onClick={() => quitar(p)} title="Quitar del cronograma" className="opacity-0 group-hover/chip:opacity-100 text-slate-400 hover:text-rose-600"><X size={12} /></button>}
                                            </div>
                                        )
                                    })}
                                    {agregarEn === f && (
                                        <select autoFocus defaultValue="" onChange={e => { const v = e.target.value; if (v === 'esp') { setAgregarEn(null); setNuevo({ bodega, fecha: f }) } else if (v) void agregar(f, Number(v)) }} onBlur={() => setAgregarEn(null)}
                                            className="w-full h-7 text-[11px] font-bold border border-[#324354] rounded-md bg-white">
                                            <option value="" disabled>Grupo…</option>
                                            {libres.map(g => <option key={g.id} value={g.id}>{g.nombre} ({g.articulos})</option>)}
                                            <option value="esp">⚡ Inventario espontáneo…</option>
                                        </select>
                                    )}
                                </div>
                            )
                        })}
                    </div>
                </div>
                {grupos.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="font-black text-slate-500">Cumplimiento de frecuencia en {MESES[mesIdx]}:</span>
                        {grupos.map(g => {
                            const n = prog.filter(p => p.grupo_id === g.id && (p.tipo || 'ciclico') === 'ciclico').length
                            const meta = g.frecuencia_mes || 1
                            const ok = n >= meta
                            return <span key={g.id} title={textoFrec(meta)} className={`px-2 py-0.5 rounded-md border font-bold ${ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : n === 0 ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>{g.nombre} {n}/{meta}</span>
                        })}
                    </div>
                )}
                <p className="text-[10px] font-semibold text-slate-400">+ en un día para programar un grupo o un inventario espontáneo (⚡, borde punteado) · clic en un inventario programado para iniciarlo · en curso o cerrado: abre el conteo. Verde: cerrado con exactitud ≥ 95 %; ámbar: con diferencias; rojo: programado y sin hacer.</p>
            </section>}

            {nuevo && <NuevoInventario inicial={nuevo} userEmail={userEmail} onClose={() => setNuevo(null)}
                onCreado={(p, ahora) => { setNuevo(null); void cargar(); if (ahora) setIniciar(p) }} />}

            {iniciar && (() => {
                const p = iniciar; const f = String(p.fecha).slice(0, 10); const corriendo = ejecutando === p.id
                const [yy, mm, dd] = f.split('-').map(Number); const fechaTxt = new Date(yy, mm - 1, dd).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })
                return (
                    <div className="fixed inset-0 z-[150] bg-black/60 backdrop-blur-sm flex items-center justify-center p-3" onMouseDown={e => { if (e.target === e.currentTarget && !corriendo) setIniciar(null) }}>
                        <div className="bg-white rounded-2xl border-2 border-[#324354] shadow-2xl w-full max-w-md overflow-hidden">
                            <div className="p-4 space-y-3">
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <span className="text-[10px] font-black uppercase bg-[#324354]/10 text-[#324354] px-2 py-0.5 rounded-md">Iniciar inventario · {p.bodega}</span>
                                        <h3 className="text-lg font-black text-[#324354] mt-1">{nombreInventario(p)}</h3>
                                        <p className="text-xs font-bold text-slate-500 capitalize">{fechaTxt} · {nombreBodega(p.bodega)}</p>
                                    </div>
                                    {!corriendo && <button onClick={() => setIniciar(null)} className="h-8 w-8 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"><X size={18} /></button>}
                                </div>
                                {f > hoy && <p className="flex items-start gap-1.5 text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2"><AlertTriangle size={14} className="shrink-0 mt-px" /> Está programado para otro día. Si lo inicia hoy, el conteo queda con el stock de SAP de este momento.</p>}
                                <ol className="text-[12px] font-semibold text-slate-700 space-y-1.5 list-decimal pl-4">
                                    <li>Se descarga de SAP la <b>auditoría de stock completa</b> de la bodega {p.bodega} y queda fija como stock teórico.</li>
                                    <li>Se arma la lista con los <b>SKU programados</b> del grupo.</li>
                                    <li>Se abre el conteo para registrar la cantidad física de cada SKU.</li>
                                </ol>
                                <label className="flex items-center gap-2 text-[12px] font-bold text-slate-700 cursor-pointer">
                                    <input type="checkbox" checked={bajarExcel} onChange={e => setBajarExcel(e.target.checked)} disabled={corriendo} className="w-4 h-4 accent-[#324354]" />
                                    Descargar también el Excel de la auditoría completa
                                </label>
                                {corriendo && <p className="flex items-center gap-2 text-[12px] font-bold text-sky-800 bg-sky-50 border border-sky-200 rounded-lg px-2.5 py-2"><Loader2 size={14} className="animate-spin" /> {paso || 'Procesando…'}</p>}
                            </div>
                            <div className="bg-[#F6F3EE] border-t border-[#e2ded5] px-4 py-3 flex justify-end gap-2">
                                <button onClick={() => setIniciar(null)} disabled={corriendo} className="h-9 px-4 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-bold disabled:opacity-50">Cancelar</button>
                                <button onClick={() => void ejecutar(p, bajarExcel)} disabled={corriendo} className="h-9 px-4 rounded-lg bg-[#324354] hover:bg-[#25323f] text-white text-xs font-black flex items-center gap-1.5 disabled:opacity-60">
                                    {corriendo ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />} Descargar de SAP e iniciar
                                </button>
                            </div>
                        </div>
                    </div>
                )
            })()}
        </div>
    )
}

// Ventana: grupos de la bodega y sus artículos (agregar, quitar, prefijos e importar desde el Excel del formato de conteo)
// Pestaña Configuración: grupos de conteo por bodega, sus artículos, su frecuencia y la cobertura contra SAP
export function ConfiguracionInventario() {
    const [bodega, setBodega] = useState('MP-10')
    return (
        <div className="space-y-3">
            <section className="bg-white rounded-2xl border border-[#e2ded5] shadow-xs p-3 flex flex-wrap items-center gap-2">
                <span className="text-sm font-black text-[#324354] mr-2">Configuración de grupos</span>
                {BODEGAS_CRONOGRAMA.map(b => (
                    <button key={b.codigo} onClick={() => setBodega(b.codigo)} title={b.nombre}
                        className={`h-8 px-3 rounded-lg text-xs font-black ${bodega === b.codigo ? 'bg-[#324354] text-white' : 'bg-[#F6F3EE] text-[#324354] hover:bg-[#e2ded5]'}`}>
                        {b.codigo} <span className="font-semibold opacity-75 hidden xl:inline">· {b.nombre}</span>
                    </button>
                ))}
            </section>
            <GruposArticulos key={bodega} bodega={bodega} grupos={[]} embebido onClose={() => {}} />
        </div>
    )
}

function GruposArticulos({ bodega, grupos, onClose, embebido = false }: { bodega: string; grupos: Grupo[]; onClose: () => void; embebido?: boolean }) {
    const [lista, setLista] = useState<Grupo[]>(grupos)
    const [sel, setSel] = useState<number | null>(grupos[0]?.id ?? null)
    const [sinGrupo, setSinGrupo] = useState<{ sku: string; descripcion: string; unidad: string; stock: number }[] | null>(null)
    const [revisando, setRevisando] = useState(false)
    const [arts, setArts] = useState<Articulo[]>([])
    const [buscar, setBuscar] = useState('')
    const [nuevoGrupo, setNuevoGrupo] = useState('')
    const [nuevoSku, setNuevoSku] = useState('')
    const [nuevaDesc, setNuevaDesc] = useState('')
    const [importando, setImportando] = useState(false)
    const g = lista.find(x => x.id === sel)
    const [prefijosTxt, setPrefijosTxt] = useState('')

    const cargarGrupos = async () => {
        const [{ data }, { data: a }] = await Promise.all([
            supabase.from('inv_ciclico_grupos').select('*').eq('bodega', bodega).eq('activo', true).order('nombre'),
            supabase.from('inv_ciclico_articulos').select('grupo_id').eq('bodega', bodega),
        ])
        const n = new Map<number, number>(); (a || []).forEach((r: any) => n.set(r.grupo_id, (n.get(r.grupo_id) || 0) + 1))
        setLista((data || []).map((x: any) => ({ ...x, articulos: n.get(x.id) || 0 })))
    }
    useEffect(() => {
        if (!sel) { setArts([]); return }
        supabase.from('inv_ciclico_articulos').select('*').eq('grupo_id', sel).order('descripcion').then(({ data }) => setArts((data || []) as Articulo[]))
    }, [sel])
    useEffect(() => { setPrefijosTxt((g?.prefijos || []).join(', ')) }, [g?.id]) // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { if (embebido) return; const t = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; window.addEventListener('keydown', t); return () => window.removeEventListener('keydown', t) }, [onClose, embebido])
    useEffect(() => { void cargarGrupos().then(() => {}) }, [bodega]) // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { if (sel === null && lista.length) setSel(lista[0].id) }, [lista]) // eslint-disable-line react-hooks/exhaustive-deps

    const guardarFrecuencia = async (n: number) => {
        if (!g) return
        const { error } = await supabase.from('inv_ciclico_grupos').update({ frecuencia_mes: n }).eq('id', g.id)
        if (error) { toast.error(/frecuencia_mes/i.test(error.message) ? 'Falta la columna de frecuencia: ejecute inventario_ciclico_frecuencia.sql en Supabase.' : error.message); return }
        toast.success(`${g.nombre}: ${textoFrec(n).toLowerCase()}`); void cargarGrupos()
    }
    // Cobertura: artículos con stock en SAP en la bodega que no están en ningún grupo (ni por prefijo) => no se contarían nunca
    const revisarCobertura = async () => {
        setRevisando(true)
        try {
            const [res, { data: arts }] = await Promise.all([
                fetch('/api/sap/auditoria-stock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ almacenes: [bodega], ocultarStockCero: true, grupoArticulos: 'TODOS' }) }).then(async r => ({ ok: r.ok, data: await r.json().catch(() => ({})) })),
                supabase.from('inv_ciclico_articulos').select('sku, grupo_id').eq('bodega', bodega),
            ])
            if (!res.ok || res.data.error) throw new Error(res.data.error || 'SAP no respondió')
            const activos = new Set(lista.map(x => x.id))
            const enGrupo = new Set((arts || []).filter((a: any) => activos.has(a.grupo_id)).map((a: any) => String(a.sku).trim().toUpperCase()))
            const prefijos = lista.flatMap(x => x.prefijos || []).map(p => p.toUpperCase())
            const faltan = (res.data.items || []).filter((i: any) => { const k = String(i.sku).trim().toUpperCase(); return !enGrupo.has(k) && !prefijos.some(p => k.startsWith(p)) })
                .map((i: any) => ({ sku: String(i.sku).trim().toUpperCase(), descripcion: i.descripcion, unidad: i.unidad, stock: Number(i.stockTeorico) }))
            setSinGrupo(faltan)
            toast[faltan.length ? 'warning' : 'success'](faltan.length ? `${faltan.length} artículos con stock en ${bodega} no están en ningún grupo.` : `Todo lo que tiene stock en ${bodega} está en algún grupo.`)
        } catch (e: any) { toast.error(e?.message || String(e)) } finally { setRevisando(false) }
    }
    const agregarSinGrupo = async (items: { sku: string; descripcion: string; unidad: string }[]) => {
        if (!sel || !g) { toast.error('Elija primero el grupo al que los quiere agregar.'); return }
        const { error } = await supabase.from('inv_ciclico_articulos').upsert(items.map(i => ({ bodega, grupo_id: sel, sku: i.sku, descripcion: i.descripcion, unidad: i.unidad })), { onConflict: 'grupo_id,sku', ignoreDuplicates: true })
        if (error) { toast.error(error.message); return }
        const k = new Set(items.map(i => i.sku)); setSinGrupo(p => (p || []).filter(x => !k.has(x.sku)))
        toast.success(`${items.length} artículo(s) agregados a ${g.nombre}.`)
        const { data } = await supabase.from('inv_ciclico_articulos').select('*').eq('grupo_id', sel).order('descripcion'); setArts((data || []) as Articulo[]); void cargarGrupos()
    }

    const crearGrupo = async () => {
        const nombre = nuevoGrupo.trim(); if (!nombre) return
        const { data, error } = await supabase.from('inv_ciclico_grupos').insert({ bodega, nombre }).select('id').single()
        if (error) { toast.error(/duplicate|unique/i.test(error.message) ? 'Ya existe un grupo con ese nombre' : error.message); return }
        setNuevoGrupo(''); await cargarGrupos(); setSel((data as any).id)
    }
    const borrarGrupo = async () => {
        if (!g || !confirm(`¿Quitar el grupo "${g.nombre}"? Sus artículos se borran del grupo; los inventarios ya hechos se conservan.`)) return
        const { error } = await supabase.from('inv_ciclico_grupos').update({ activo: false }).eq('id', g.id)
        if (error) { toast.error(error.message); return }
        await cargarGrupos(); setSel(null)
    }
    const guardarPrefijos = async () => {
        if (!g) return
        const prefijos = prefijosTxt.split(/[,\s;]+/).map(x => x.trim().toUpperCase()).filter(Boolean)
        const { error } = await supabase.from('inv_ciclico_grupos').update({ prefijos }).eq('id', g.id)
        if (error) { toast.error(error.message); return }
        toast.success('Prefijos guardados'); void cargarGrupos()
    }
    const agregarArticulo = async () => {
        const sku = nuevoSku.trim().toUpperCase(); if (!sku || !sel) return
        const { error } = await supabase.from('inv_ciclico_articulos').insert({ bodega, grupo_id: sel, sku, descripcion: nuevaDesc.trim() || null })
        if (error) { toast.error(/duplicate|unique/i.test(error.message) ? 'Ese artículo ya está en el grupo' : error.message); return }
        setNuevoSku(''); setNuevaDesc('')
        const { data } = await supabase.from('inv_ciclico_articulos').select('*').eq('grupo_id', sel).order('descripcion'); setArts((data || []) as Articulo[]); void cargarGrupos()
    }
    const quitarArticulo = async (a: Articulo) => {
        const { error } = await supabase.from('inv_ciclico_articulos').delete().eq('id', a.id)
        if (error) { toast.error(error.message); return }
        setArts(p => p.filter(x => x.id !== a.id)); void cargarGrupos()
    }
    // Importar Excel con columnas Código, Descripción, Proceso (y Unid.Medida): crea los grupos que falten y agrega los artículos
    const importar = async (file: File) => {
        setImportando(true)
        try {
            const wb = XLSX.read(await file.arrayBuffer())
            const filas = XLSX.utils.sheet_to_json<any[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: null })
            const ini = filas.findIndex(r => r.some(v => /c[oó]digo|n[uú]mero de art/i.test(String(v || ''))))
            if (ini < 0) throw new Error('No se encontró la columna "Código" en la primera hoja.')
            const enc = filas[ini].map(v => String(v || '').toLowerCase())
            const col = (re: RegExp) => enc.findIndex(v => re.test(v))
            const cCod = col(/c[oó]digo|n[uú]mero de art/), cDesc = col(/descrip/), cProc = col(/proceso|grupo/), cUn = col(/unid/)
            const datos = filas.slice(ini + 1).filter(r => r[cCod]).map(r => ({ sku: String(r[cCod]).trim().toUpperCase(), descripcion: cDesc >= 0 ? r[cDesc] : null, grupo: cProc >= 0 && r[cProc] ? String(r[cProc]).trim() : (g?.nombre || ''), unidad: cUn >= 0 ? r[cUn] : null }))
            if (!datos.length) throw new Error('El archivo no tiene artículos.')
            if (datos.some(d => !d.grupo)) throw new Error('Hay filas sin "Proceso": elija primero un grupo o agregue la columna Proceso.')
            const nombres = [...new Set(datos.map(d => d.grupo))]
            await supabase.from('inv_ciclico_grupos').upsert(nombres.map(nombre => ({ bodega, nombre, activo: true })), { onConflict: 'bodega,nombre' })
            const { data: gs } = await supabase.from('inv_ciclico_grupos').select('id, nombre').eq('bodega', bodega)
            const idDe = new Map((gs || []).map((x: any) => [x.nombre, x.id]))
            const filasIns = datos.map(d => ({ bodega, grupo_id: idDe.get(d.grupo), sku: d.sku, descripcion: d.descripcion, unidad: d.unidad })).filter(x => x.grupo_id)
            for (let i = 0; i < filasIns.length; i += 500) {
                const { error } = await supabase.from('inv_ciclico_articulos').upsert(filasIns.slice(i, i + 500), { onConflict: 'grupo_id,sku', ignoreDuplicates: true })
                if (error) throw new Error(error.message)
            }
            toast.success(`Importados ${filasIns.length} artículos en ${nombres.length} grupo(s).`)
            await cargarGrupos()
        } catch (e: any) { toast.error(e?.message || String(e)) } finally { setImportando(false) }
    }

    const visibles = arts.filter(a => !buscar || `${a.sku} ${a.descripcion || ''}`.toLowerCase().includes(buscar.toLowerCase()))
    return (
        <div className={embebido ? '' : 'fixed inset-0 z-[150] bg-black/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-3'} onMouseDown={e => { if (!embebido && e.target === e.currentTarget) onClose() }}>
            <div className={embebido ? 'bg-white rounded-2xl p-3 border border-[#e2ded5] shadow-xs w-full h-[calc(100dvh-170px)] min-h-[560px] flex flex-col gap-3' : 'bg-white rounded-2xl p-4 border-2 border-[#324354] shadow-2xl w-full max-w-6xl h-[calc(100dvh-24px)] flex flex-col gap-3'}>
                <div className="flex items-start justify-between gap-3">
                    <div>
                        <span className="text-xs font-black uppercase bg-[#324354]/10 text-[#324354] px-2.5 py-1 rounded-md">Grupos y artículos</span>
                        <h2 className="text-xl font-black text-[#324354] mt-2">{bodega} · {BODEGAS_CRONOGRAMA.find(b => b.codigo === bodega)?.nombre}</h2>
                        <p className="text-[11px] text-slate-500 font-semibold">Cada grupo es lo que se cuenta en un día del cronograma. Entran sus artículos y, si tiene prefijos, todo lo de SAP en la bodega cuyo código empiece así. Toda materia prima debe estar en un grupo que se cuente al menos 1 vez al mes.</p>
                    </div>
                    <div className="flex items-center gap-2">
                        <label className="h-8 px-3 rounded-lg bg-white border border-[#e2ded5] text-[#324354] text-xs font-bold flex items-center gap-1.5 hover:bg-[#F6F3EE] cursor-pointer" title="Excel con columnas Código, Descripción, Proceso y Unid.Medida (como la hoja Formato del cronograma)">
                            {importando ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} Importar Excel
                            <input type="file" accept=".xlsx,.xls" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) void importar(f); e.target.value = '' }} />
                        </label>
                        <button onClick={() => void revisarCobertura()} disabled={revisando} title="Busca en SAP los artículos con stock en la bodega que no están en ningún grupo" className="h-8 px-3 rounded-lg bg-[#deb841] hover:bg-[#c9a532] text-[#324354] text-xs font-black flex items-center gap-1.5 disabled:opacity-60">
                            {revisando ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />} Revisar cobertura con SAP
                        </button>
                        {!embebido && <button onClick={onClose} className="h-8 w-8 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"><X size={18} /></button>}
                    </div>
                </div>
                {sinGrupo && sinGrupo.length > 0 && (
                    <div className="rounded-xl border border-amber-300 bg-amber-50 p-2 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-[12px] font-bold text-amber-900">
                            <AlertTriangle size={14} /> {sinGrupo.length} artículos con stock en {bodega} no están en ningún grupo: no se contarían nunca.
                            <span className="font-semibold">Elija un grupo a la izquierda y agréguelos{g ? ` a "${g.nombre}"` : ''}.</span>
                            <button onClick={() => void agregarSinGrupo(sinGrupo)} disabled={!g} className="ml-auto h-7 px-2.5 rounded-lg bg-[#324354] text-white text-[11px] font-black disabled:opacity-50">Agregar todos{g ? ` a ${g.nombre}` : ''}</button>
                            <button onClick={() => setSinGrupo(null)} className="h-7 w-7 flex items-center justify-center rounded-lg hover:bg-amber-100"><X size={14} /></button>
                        </div>
                        <div className="max-h-40 overflow-y-auto rounded-lg bg-white border border-amber-200">
                            <table className="w-full text-[11px]"><tbody className="divide-y divide-slate-100">
                                {sinGrupo.map(x => (
                                    <tr key={x.sku}><td className="px-2 py-1 font-mono font-bold whitespace-nowrap">{x.sku}</td><td className="px-2 py-1 font-semibold">{x.descripcion}</td><td className="px-2 py-1 text-right whitespace-nowrap">{x.stock} {x.unidad}</td>
                                        <td className="px-2 py-1 text-right"><button onClick={() => void agregarSinGrupo([x])} disabled={!g} className="text-[#324354] font-black underline disabled:opacity-40">Agregar</button></td></tr>
                                ))}
                            </tbody></table>
                        </div>
                    </div>
                )}
                <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[260px_minmax(0,1fr)] gap-3">
                    <div className="flex flex-col min-h-0 border border-[#e2ded5] rounded-xl p-2">
                        <ul className="flex-1 overflow-y-auto space-y-0.5">
                            {lista.map(x => (
                                <li key={x.id}><button onClick={() => setSel(x.id)} className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left text-[12px] font-bold ${sel === x.id ? 'bg-[#324354] text-white' : 'hover:bg-[#F6F3EE] text-slate-800'}`}>
                                    <span className="leading-tight">{x.nombre}<span className="block text-[10px] font-semibold opacity-70">{textoFrec(x.frecuencia_mes)}</span></span><span className="text-[11px] opacity-75 shrink-0">{x.articulos}{x.prefijos?.length ? ' + pref.' : ''}</span>
                                </button></li>
                            ))}
                            {!lista.length && <li className="text-xs font-bold text-slate-400 p-2">Sin grupos. Cree uno o importe el Excel.</li>}
                        </ul>
                        <div className="flex gap-1 pt-2 border-t border-[#e2ded5]">
                            <input value={nuevoGrupo} onChange={e => setNuevoGrupo(e.target.value)} onKeyDown={e => e.key === 'Enter' && crearGrupo()} placeholder="Nuevo grupo" className="flex-1 min-w-0 h-8 px-2 rounded-lg border border-slate-300 text-xs" />
                            <button onClick={crearGrupo} className="h-8 w-8 rounded-lg bg-[#324354] text-white flex items-center justify-center"><Plus size={15} /></button>
                        </div>
                    </div>
                    <div className="flex flex-col min-h-0 border border-[#e2ded5] rounded-xl p-3 gap-2">
                        {!g ? <p className="text-xs font-bold text-slate-400">Elija un grupo.</p> : <>
                            <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-base font-black text-[#324354] mr-auto">{g.nombre} <span className="text-xs text-slate-500">({arts.length} artículos)</span></h3>
                                <button onClick={borrarGrupo} className="h-8 px-2.5 rounded-lg border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-1 hover:bg-rose-50"><Trash2 size={13} /> Quitar grupo</button>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-bold text-slate-600">Frecuencia de conteo:</span>
                                <select value={g.frecuencia_mes || 1} onChange={e => void guardarFrecuencia(Number(e.target.value))} className="h-8 px-2 rounded-lg border border-slate-300 font-bold text-[#324354] bg-white">
                                    {FRECUENCIAS.map(x => <option key={x.v} value={x.v}>{x.t}</option>)}
                                </select>
                                <span className="text-slate-400 font-semibold">Mínimo 1 vez al mes; los de alta rotación o valor, más seguido.</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-bold text-slate-600">Prefijos de código:</span>
                                <input value={prefijosTxt} onChange={e => setPrefijosTxt(e.target.value)} placeholder="ej. CMPD06, CMPD07-0010" className="flex-1 min-w-[200px] h-8 px-2 rounded-lg border border-slate-300" />
                                <button onClick={guardarPrefijos} className="h-8 px-3 rounded-lg bg-[#324354] text-white font-bold">Guardar</button>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                <input value={nuevoSku} onChange={e => setNuevoSku(e.target.value)} placeholder="Código del artículo" className="w-52 h-8 px-2 rounded-lg border border-slate-300" />
                                <input value={nuevaDesc} onChange={e => setNuevaDesc(e.target.value)} onKeyDown={e => e.key === 'Enter' && agregarArticulo()} placeholder="Descripción (opcional)" className="flex-1 min-w-[160px] h-8 px-2 rounded-lg border border-slate-300" />
                                <button onClick={agregarArticulo} className="h-8 px-3 rounded-lg bg-[#324354] text-white font-bold flex items-center gap-1"><Plus size={14} /> Agregar</button>
                                <div className="relative w-56"><Search size={13} className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" /><input value={buscar} onChange={e => setBuscar(e.target.value)} placeholder="Buscar" className="w-full h-8 pl-7 pr-2 rounded-lg border border-slate-300" /></div>
                            </div>
                            <div className="flex-1 min-h-0 overflow-auto rounded-lg border border-slate-200">
                                <table className="w-full text-xs">
                                    <thead className="sticky top-0 bg-[#324354] text-white"><tr><th className="px-2 py-1.5 text-left">Código</th><th className="px-2 py-1.5 text-left">Descripción</th><th className="px-2 py-1.5 text-left">Unid.</th><th /></tr></thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {visibles.map(a => (
                                            <tr key={a.id}><td className="px-2 py-1 font-semibold whitespace-nowrap">{a.sku}</td><td className="px-2 py-1 font-bold text-[#324354]">{a.descripcion || '—'}</td><td className="px-2 py-1">{a.unidad || '—'}</td>
                                                <td className="px-2 py-1 text-right"><button onClick={() => quitarArticulo(a)} className="text-slate-400 hover:text-rose-600" title="Quitar del grupo"><Trash2 size={13} /></button></td></tr>
                                        ))}
                                        {!visibles.length && <tr><td colSpan={4} className="px-2 py-4 text-center text-slate-400 font-bold">{arts.length ? 'Sin coincidencias' : g.prefijos?.length ? 'Sin artículos sueltos: el grupo toma lo de SAP por prefijo.' : 'Sin artículos: agréguelos o importe el Excel.'}</td></tr>}
                                    </tbody>
                                </table>
                            </div>
                        </>}
                    </div>
                </div>
            </div>
        </div>
    )
}

// Historial con trazabilidad: quién programó, quién inició, quién cerró y la exactitud de cada inventario
function HistorialInventarios({ lista, fBodega, setFBodega, fTipo, setFTipo, onAbrir }: {
    lista: Programacion[]; fBodega: string; setFBodega: (v: string) => void; fTipo: string; setFTipo: (v: string) => void; onAbrir: (p: Programacion) => void
}) {
    const filas = lista.filter(p => (!fBodega || p.bodega === fBodega) && (!fTipo || (p.tipo || 'ciclico') === fTipo))
    const estadoChip = (p: Programacion) => p.estado === 'cerrado' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : p.estado === 'en_curso' ? 'bg-sky-50 text-sky-800 border-sky-200' : 'bg-slate-50 text-slate-600 border-slate-200'
    return (
        <section className="bg-white rounded-2xl border border-[#e2ded5] shadow-xs p-3 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
                <History size={16} className="text-[#324354]" />
                <h3 className="text-sm font-black text-[#324354]">Trazabilidad de inventarios</h3>
                <span className="text-[11px] font-bold text-slate-500">últimos 3 meses · {filas.length}</span>
                <div className="ml-auto flex gap-2">
                    <select value={fBodega} onChange={e => setFBodega(e.target.value)} className="h-7 text-[11px] font-bold border border-[#e2ded5] rounded-lg px-2 bg-white">
                        <option value="">Todas las bodegas</option>
                        {BODEGAS_CRONOGRAMA.map(b => <option key={b.codigo} value={b.codigo}>{b.codigo} · {b.nombre}</option>)}
                    </select>
                    <select value={fTipo} onChange={e => setFTipo(e.target.value)} className="h-7 text-[11px] font-bold border border-[#e2ded5] rounded-lg px-2 bg-white">
                        <option value="">Cíclicos y espontáneos</option>
                        <option value="ciclico">Cíclicos (cronograma)</option>
                        <option value="espontaneo">Espontáneos</option>
                    </select>
                </div>
            </div>
            <div className="overflow-x-auto max-h-[60vh] overflow-y-auto rounded-lg border border-slate-200">
                <table className="w-full text-[11px]">
                    <thead className="bg-[#324354] text-white sticky top-0">
                        <tr>{['Fecha', 'Bodega', 'Tipo', 'Inventario', 'Programó', 'Inició', 'Cerró', 'SKU', 'Exactos', 'ERI', 'Estado', ''].map(h => <th key={h} className="px-2 py-1.5 text-left font-black uppercase text-[10px]">{h}</th>)}</tr>
                    </thead>
                    <tbody>
                        {filas.length === 0 && <tr><td colSpan={12} className="px-2 py-6 text-center text-slate-400 font-bold">Sin inventarios en este periodo.</td></tr>}
                        {filas.map(p => {
                            const eri = p.estado === 'cerrado' && p.items ? Math.round(((p.exactos || 0) / p.items) * 100) : null
                            return (
                                <tr key={p.id} className="border-t border-slate-100 hover:bg-[#F6F3EE]/60">
                                    <td className="px-2 py-1 font-bold whitespace-nowrap">{String(p.fecha).slice(8, 10)}/{String(p.fecha).slice(5, 7)}/{String(p.fecha).slice(0, 4)}</td>
                                    <td className="px-2 py-1 font-bold">{p.bodega}</td>
                                    <td className="px-2 py-1">{p.tipo === 'espontaneo' ? <span className="inline-flex items-center gap-0.5 text-amber-700 font-black"><Zap size={11} /> Espontáneo</span> : <span className="text-slate-600 font-bold">Cíclico</span>}</td>
                                    <td className="px-2 py-1 font-bold text-[#324354]">{nombreInventario(p)}{p.skus?.length ? <span className="text-slate-400 font-semibold"> · {p.skus.length} SKU</span> : null}</td>
                                    <td className="px-2 py-1 whitespace-nowrap" title={p.creado_por || ''}>{quien(p.creado_por)}<span className="text-slate-400"> {fh(p.created_at)}</span></td>
                                    <td className="px-2 py-1 whitespace-nowrap" title={p.iniciado_por || ''}>{quien(p.iniciado_por)}<span className="text-slate-400"> {fh(p.iniciado_at)}</span></td>
                                    <td className="px-2 py-1 whitespace-nowrap" title={p.cerrado_por || ''}>{quien(p.cerrado_por)}<span className="text-slate-400"> {fh(p.cerrado_at)}</span></td>
                                    <td className="px-2 py-1 text-right font-bold">{p.items ?? '—'}</td>
                                    <td className="px-2 py-1 text-right font-bold">{p.estado === 'cerrado' ? p.exactos ?? 0 : '—'}</td>
                                    <td className={`px-2 py-1 text-right font-black ${eri == null ? 'text-slate-400' : eri >= 95 ? 'text-[#3b8f50]' : eri >= 85 ? 'text-[#a8841c]' : 'text-[#d14747]'}`}>{eri == null ? '—' : `${eri}%`}</td>
                                    <td className="px-2 py-1"><span className={`px-1.5 py-0.5 rounded border text-[10px] font-black ${estadoChip(p)}`}>{p.estado === 'en_curso' ? 'En curso' : p.estado === 'cerrado' ? 'Cerrado' : 'Programado'}</span></td>
                                    <td className="px-2 py-1 text-right">{p.estado !== 'programado' && <button onClick={() => onAbrir(p)} className="text-[#324354] font-black underline">Abrir</button>}</td>
                                </tr>
                            )
                        })}
                    </tbody>
                </table>
            </div>
        </section>
    )
}

// Nuevo inventario espontáneo (no cíclico): bodega, fecha, motivo y los SKU, que se ELIGEN de la lista
// (artículos clasificados en los grupos de la bodega; también se pueden traer los que tienen stock en SAP).
type ArtCatalogo = { sku: string; descripcion: string | null; unidad: string | null; grupo: string; grupoId: number | null }
function NuevoInventario({ inicial, userEmail, onClose, onCreado }: {
    inicial: { bodega: string; fecha: string }; userEmail: string; onClose: () => void; onCreado: (p: Programacion, ahora: boolean) => void
}) {
    const hoy = hoyCol()
    const [bodega, setBodega] = useState(inicial.bodega)
    const [fecha, setFecha] = useState(inicial.fecha)
    const [motivo, setMotivo] = useState('')
    const [grupos, setGrupos] = useState<Grupo[]>([])
    const [catalogo, setCatalogo] = useState<ArtCatalogo[]>([])
    const [sel, setSel] = useState<Set<string>>(new Set())
    const [busca, setBusca] = useState('')
    const [verGrupo, setVerGrupo] = useState<string>('')
    const [cargando, setCargando] = useState(false)
    const [trayendoSap, setTrayendoSap] = useState(false)
    const [guardando, setGuardando] = useState(false)

    useEffect(() => {
        let vivo = true
        setCargando(true); setSel(new Set()); setVerGrupo(''); setBusca('')
        void Promise.all([
            supabase.from('inv_ciclico_grupos').select('*').eq('bodega', bodega).eq('activo', true).order('nombre'),
            supabase.from('inv_ciclico_articulos').select('sku, descripcion, unidad, grupo_id').eq('bodega', bodega).order('sku'),
        ]).then(([g, a]) => {
            if (!vivo) return
            const gs = (g.data || []) as Grupo[]
            const nombre = new Map(gs.map(x => [x.id, x.nombre]))
            setGrupos(gs)
            setCatalogo((a.data || []).filter((x: any) => nombre.has(x.grupo_id)).map((x: any) => ({ sku: String(x.sku).trim().toUpperCase(), descripcion: x.descripcion, unidad: x.unidad, grupo: nombre.get(x.grupo_id)!, grupoId: x.grupo_id })))
            setCargando(false)
        })
        return () => { vivo = false }
    }, [bodega])

    const traerSap = async () => {
        setTrayendoSap(true)
        try {
            const res = await fetch('/api/sap/auditoria-stock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ almacenes: [bodega], ocultarStockCero: true, grupoArticulos: 'TODOS' }) })
            const data = await res.json().catch(() => ({}))
            if (!res.ok || data.error) throw new Error(data.error || `SAP respondió ${res.status}`)
            const ya = new Set(catalogo.map(c => c.sku))
            const nuevos: ArtCatalogo[] = (data.items || []).map((i: any) => ({ sku: String(i.sku).trim().toUpperCase(), descripcion: i.descripcion, unidad: i.unidad, grupo: 'Con stock en SAP (sin grupo)', grupoId: null })).filter((c: ArtCatalogo) => !ya.has(c.sku))
            setCatalogo(prev => [...prev, ...nuevos])
            toast.success(`${nuevos.length} SKU con stock en ${bodega} que no están en ningún grupo.`)
        } catch (e: any) { toast.error(e?.message || String(e)) } finally { setTrayendoSap(false) }
    }

    const nombresGrupo = useMemo(() => Array.from(new Set(catalogo.map(c => c.grupo))), [catalogo])
    const visibles = useMemo(() => {
        const q = busca.trim().toUpperCase()
        return catalogo.filter(c => (!verGrupo || c.grupo === verGrupo) && (!q || c.sku.includes(q) || String(c.descripcion || '').toUpperCase().includes(q)))
    }, [catalogo, busca, verGrupo])
    const deGrupo = (g: string) => catalogo.filter(c => c.grupo === g).map(c => c.sku)
    const todosMarcados = (lista: string[]) => lista.length > 0 && lista.every(k => sel.has(k))
    const alternar = (lista: string[]) => setSel(prev => {
        const n = new Set(prev); const marcar = !lista.every(k => n.has(k))
        lista.forEach(k => marcar ? n.add(k) : n.delete(k)); return n
    })

    const skus = useMemo(() => catalogo.filter(c => sel.has(c.sku)).map(c => c.sku), [catalogo, sel])
    const valido = motivo.trim().length >= 3 && skus.length > 0 && !!fecha
    const guardar = async (ahora: boolean) => {
        if (!valido) return
        // Si lo elegido es exactamente un grupo completo, queda ligado a ese grupo (para el nombre); los SKU mandan
        const grupoUnico = grupos.find(g => { const l = catalogo.filter(c => c.grupoId === g.id).map(c => c.sku); return l.length === skus.length && l.every(k => sel.has(k)) })
        setGuardando(true)
        const { data, error } = await supabase.from('inv_ciclico_programacion').insert({
            bodega, fecha, tipo: 'espontaneo', motivo: motivo.trim(), grupo_id: grupoUnico?.id ?? null, skus, creado_por: userEmail,
        }).select('*, grupo:inv_ciclico_grupos(nombre)').single()
        setGuardando(false)
        if (error) { toast.error(faltaTabla(error.message) ? AVISO_SQL : faltaEsp(error.message) ? AVISO_SQL_ESP : error.message); return }
        toast.success(ahora ? 'Inventario espontáneo creado.' : `Inventario espontáneo programado para el ${fecha.slice(8, 10)}/${fecha.slice(5, 7)}.`)
        onCreado(data as Programacion, ahora)
    }

    const chip = (activo: boolean) => `h-7 px-2.5 rounded-lg text-[11px] font-black border flex items-center gap-1.5 ${activo ? 'bg-[#324354] text-white border-[#324354]' : 'bg-white text-[#324354] border-[#e2ded5] hover:bg-[#F6F3EE]'}`
    return (
        <div className="fixed inset-0 z-[150] bg-black/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-3" onMouseDown={e => { if (e.target === e.currentTarget && !guardando) onClose() }}>
            <div className="bg-white rounded-2xl border-2 border-[#324354] shadow-2xl w-full max-w-4xl max-h-[94vh] flex flex-col overflow-hidden">
                <div className="p-4 space-y-3 overflow-y-auto">
                    <div className="flex items-start justify-between gap-2">
                        <div>
                            <span className="text-[10px] font-black uppercase bg-amber-100 text-amber-800 px-2 py-0.5 rounded-md inline-flex items-center gap-1"><Zap size={11} /> Inventario espontáneo · no cíclico</span>
                            <h3 className="text-lg font-black text-[#324354] mt-1">Nuevo inventario</h3>
                        </div>
                        <button onClick={onClose} className="h-8 w-8 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"><X size={18} /></button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_160px_2fr] gap-2 text-[12px]">
                        <label className="font-bold text-slate-600">Bodega
                            <select value={bodega} onChange={e => setBodega(e.target.value)} className="mt-0.5 w-full h-9 border border-[#e2ded5] rounded-lg px-2 font-bold text-[#324354] bg-white">
                                {BODEGAS_CRONOGRAMA.map(b => <option key={b.codigo} value={b.codigo}>{b.codigo} · {b.nombre}</option>)}
                            </select>
                        </label>
                        <label className="font-bold text-slate-600">Fecha
                            <input type="date" value={fecha} onChange={e => setFecha(e.target.value)} className="mt-0.5 w-full h-9 border border-[#e2ded5] rounded-lg px-2 font-bold text-[#324354]" />
                        </label>
                        <label className="font-bold text-slate-600">Motivo <span className="text-rose-600">*</span>
                            <input value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Ej.: diferencia reportada, cierre de mes, auditoría…" className="mt-0.5 w-full h-9 border border-[#e2ded5] rounded-lg px-2 font-semibold" />
                        </label>
                    </div>

                    {/* Grupos: un clic marca o desmarca todos sus SKU */}
                    <div className="space-y-1.5">
                        <p className="text-[12px] font-bold text-slate-600">SKU a contar · <span className="text-[#324354]">{skus.length} seleccionados</span> <span className="text-slate-400 font-semibold">(clic en un grupo para marcar o desmarcar todos sus SKU)</span></p>
                        <div className="flex flex-wrap gap-1.5">
                            <button onClick={() => alternar(catalogo.map(c => c.sku))} className={chip(todosMarcados(catalogo.map(c => c.sku)))}>Toda la bodega <span className="opacity-70">{catalogo.length}</span></button>
                            {nombresGrupo.map(g => { const l = deGrupo(g); return (
                                <button key={g} onClick={() => alternar(l)} className={chip(todosMarcados(l))}>{g} <span className="opacity-70">{l.filter(k => sel.has(k)).length}/{l.length}</span></button>
                            ) })}
                            <button onClick={() => void traerSap()} disabled={trayendoSap} className="h-7 px-2.5 rounded-lg text-[11px] font-bold border border-dashed border-[#324354]/50 text-[#324354] flex items-center gap-1.5 hover:bg-[#F6F3EE] disabled:opacity-60">
                                {trayendoSap ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />} Traer SKU con stock en SAP
                            </button>
                        </div>
                    </div>

                    {/* Lista: buscar, ver por grupo y marcar uno a uno */}
                    <div className="flex flex-wrap gap-2">
                        <div className="relative flex-1 min-w-[200px]">
                            <Search size={13} className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar SKU o descripción…" className="w-full h-8 pl-7 pr-2 border border-[#e2ded5] rounded-lg text-[12px] font-semibold" />
                        </div>
                        <select value={verGrupo} onChange={e => setVerGrupo(e.target.value)} className="h-8 border border-[#e2ded5] rounded-lg px-2 text-[12px] font-bold text-[#324354] bg-white">
                            <option value="">Ver todos los grupos</option>
                            {nombresGrupo.map(g => <option key={g} value={g}>{g}</option>)}
                        </select>
                    </div>
                    <div className="border border-slate-200 rounded-lg max-h-[38vh] overflow-y-auto">
                        {cargando ? <div className="py-8 flex justify-center"><Loader2 className="animate-spin text-slate-400" /></div>
                            : catalogo.length === 0 ? <p className="py-6 text-center text-[12px] font-bold text-slate-400">{bodega} no tiene artículos clasificados en grupos. Use "Traer SKU con stock en SAP".</p> : (
                            <table className="w-full text-[11px]">
                                <thead className="bg-[#F6F3EE] sticky top-0">
                                    <tr>
                                        <th className="px-2 py-1 w-7"><input type="checkbox" checked={todosMarcados(visibles.map(v => v.sku))} onChange={() => alternar(visibles.map(v => v.sku))} className="accent-[#324354]" title="Marcar los que se ven" /></th>
                                        <th className="px-2 py-1 text-left font-black text-slate-600">SKU</th>
                                        <th className="px-2 py-1 text-left font-black text-slate-600">Descripción</th>
                                        <th className="px-2 py-1 text-left font-black text-slate-600">Grupo</th>
                                        <th className="px-2 py-1 text-left font-black text-slate-600">Und</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {visibles.map(c => (
                                        <tr key={c.sku} onClick={() => alternar([c.sku])} className={`border-t border-slate-100 cursor-pointer ${sel.has(c.sku) ? 'bg-sky-50/70' : 'hover:bg-slate-50'}`}>
                                            <td className="px-2 py-1"><input type="checkbox" readOnly checked={sel.has(c.sku)} className="accent-[#324354] pointer-events-none" /></td>
                                            <td className="px-2 py-1 font-mono font-bold whitespace-nowrap">{c.sku}</td>
                                            <td className="px-2 py-1 font-semibold">{c.descripcion || '—'}</td>
                                            <td className="px-2 py-1 text-slate-500 whitespace-nowrap">{c.grupo}</td>
                                            <td className="px-2 py-1 text-slate-500">{c.unidad || ''}</td>
                                        </tr>
                                    ))}
                                    {visibles.length === 0 && <tr><td colSpan={5} className="py-4 text-center text-slate-400 font-bold">Sin resultados.</td></tr>}
                                </tbody>
                            </table>
                        )}
                    </div>
                    {!valido && <p className="text-[11px] font-bold text-slate-400">Escriba el motivo y marque al menos un SKU.</p>}
                </div>
                <div className="bg-[#F6F3EE] border-t border-[#e2ded5] px-4 py-3 flex flex-wrap justify-end gap-2">
                    <button onClick={onClose} disabled={guardando} className="h-9 px-4 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-bold">Cancelar</button>
                    <button onClick={() => void guardar(false)} disabled={!valido || guardando} className="h-9 px-4 rounded-lg bg-white border border-[#324354] text-[#324354] text-xs font-black disabled:opacity-50">Programar</button>
                    {fecha <= hoy && <button onClick={() => void guardar(true)} disabled={!valido || guardando} className="h-9 px-4 rounded-lg bg-[#324354] hover:bg-[#25323f] text-white text-xs font-black flex items-center gap-1.5 disabled:opacity-50">
                        {guardando ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />} Crear y ejecutar ahora ({skus.length})
                    </button>}
                </div>
            </div>
        </div>
    )
}
