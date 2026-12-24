'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { toast } from 'sonner'
import { Loader2, RefreshCw, Trash2, X } from 'lucide-react'

// Solicitud de traslado en SAP (InventoryTransferRequests) con el mismo aspecto y manejo de la ventana de SAP
// Business One: encabezado en dos columnas, pestañas Contenido / Anexos, cuadrícula donde se escribe el número de
// artículo en la última fila (Enter o Tab lo busca; si hay varias coincidencias abre la "Lista de artículos"),
// Empleado del dpto. de ventas, Comentarios y botones Crear / Cancelar. API: /api/sap/solicitud-traslado.
// Mismo estilo de réplica de SAP que la pestaña Consulta Ordenes (app/consulta-sap/page.tsx).

type Bodega = { codigo: string; nombre: string }
type Articulo = { codigo: string; descripcion: string; unidad: string }
type Socio = { codigo: string; nombre: string; tipo: string }
type Stock = Record<string, { enStock: number; comprometido: number; pedido: number }>
type Linea = Articulo & { id: number; cantidad: string; desde: string; hacia: string }
type Reciente = { docEntry: number; docNum: number; fecha: string; desde: string; hacia: string; comentario: string; estado: string }
type LineaDetalle = { codigo: string; descripcion: string; cantidad: number; pendiente: number | null; unidad: string; desde: string; hacia: string; estado: string }
type Detalle = {
    docEntry: number; docNum: number; fecha: string; vence: string; fechaDoc: string; desde: string; hacia: string
    comentario: string; estado: string; socio: string; nombreSocio: string; asiento: string; lineas: LineaDetalle[]
}
type Serie = { serie: number; nombre: string; siguiente: number; porDefecto: boolean }
type Opcion = { codigo: number; nombre: string }
type Lista =
    | { tipo: 'articulos'; texto: string; filas: Articulo[]; cargando: boolean; lineaId: number | null }
    | { tipo: 'socios'; texto: string; filas: Socio[]; cargando: boolean }
    | { tipo: 'bodegas'; texto: string; destino: { campo: 'desde' | 'hacia'; lineaId: number | null } }

const hoy = () => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const num = (n: number) => n.toLocaleString('es-CO', { maximumFractionDigits: 3 })
const fechaTexto = (iso: string) => iso.split('-').reverse().join('/')

async function api(ruta: string, init: RequestInit = {}) {
    const { data } = await supabase.auth.getSession()
    // Las consultas no esperan indefinidamente (crear la solicitud sí espera: cortarla no detiene a SAP)
    const consulta = !init.method || init.method === 'GET'
    let r: Response
    try {
        r = await fetch(`/api/sap/solicitud-traslado${ruta}`, {
            ...init,
            ...(consulta ? { signal: AbortSignal.timeout(130_000) } : {}),
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token ?? ''}`, ...(init.headers || {}) },
        })
    } catch (e: any) {
        throw new Error(e?.name === 'TimeoutError' ? 'SAP no respondió a tiempo' : 'No hubo conexión con el servidor')
    }
    const j = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(j.error || `Error ${r.status}`)
    return j
}

// ---------- Piezas con el aspecto de SAP ----------
const campo = 'bg-white border border-[#b2b2b2] px-1 py-0 text-[11px] h-[19px] text-black rounded-none outline-none focus:border-[#f4b000] focus:bg-[#fffde6]'
const soloLectura = 'bg-[#f3f0ea] border border-[#c9c6bf] px-1 py-0 text-[11px] h-[19px] text-gray-700 rounded-none outline-none'

const Fila = ({ etiqueta, flecha, children }: { etiqueta: string; flecha?: boolean; children: React.ReactNode }) => (
    <div className="flex items-center min-h-[21px]">
        <span className="w-[150px] shrink-0 text-[11px] text-gray-800 select-none flex items-center">
            {etiqueta}{flecha && <FlechaSap />}
        </span>
        {children}
    </div>
)

const FlechaSap = () => (
    <svg className="w-3 h-3 text-[#f5a623] inline-block mx-1 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M12 2l10 10-10 10v-6H2v-8h10V2z" /></svg>
)

// Botón de lista (el ícono de SAP para abrir "Lista de …")
const BotonLista = ({ onClick, titulo }: { onClick: () => void; titulo: string }) => (
    <button type="button" onClick={onClick} title={titulo} tabIndex={-1}
        className="h-[19px] w-[19px] shrink-0 border border-l-0 border-[#b2b2b2] bg-[#eceae6] hover:bg-[#f4b000]/40 flex items-center justify-center">
        <svg viewBox="0 0 16 16" className="w-3 h-3 text-gray-700" fill="currentColor" aria-hidden><rect x="2" y="3" width="12" height="2" /><rect x="2" y="7" width="12" height="2" /><rect x="2" y="11" width="12" height="2" /></svg>
    </button>
)

const BotonSap = ({ children, onClick, disabled, primario, titulo }: { children: React.ReactNode; onClick: () => void; disabled?: boolean; primario?: boolean; titulo?: string }) => (
    <button type="button" onClick={onClick} disabled={disabled} title={titulo}
        className={`min-w-[80px] h-[22px] px-3 text-[11px] font-bold border rounded-[2px] shadow-sm flex items-center justify-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed ${primario
            ? 'bg-gradient-to-b from-[#ffd35c] to-[#f4b000] border-[#c98f00] text-[#253342] hover:from-[#ffdc7a] hover:to-[#ffbf1a]'
            : 'bg-gradient-to-b from-[#fbfaf8] to-[#e2dfd8] border-[#a3a3a3] text-black hover:to-[#ecebe6]'}`}>
        {children}
    </button>
)

export default function SolicitudTrasladoView() {
    // Maestros
    const [bodegas, setBodegas] = useState<Bodega[]>([])
    const [series, setSeries] = useState<Serie[]>([])
    const [listasPrecios, setListasPrecios] = useState<Opcion[]>([{ codigo: -1, nombre: 'Último precio de compra' }])
    const [empleados, setEmpleados] = useState<Opcion[]>([])
    const [cargandoMaestros, setCargandoMaestros] = useState(true)
    const [errorMaestros, setErrorMaestros] = useState('')

    // Encabezado
    const [socio, setSocio] = useState('')
    const [nombreSocio, setNombreSocio] = useState('')
    const [contactos, setContactos] = useState<Opcion[]>([])
    const [contacto, setContacto] = useState('')
    const [direcciones, setDirecciones] = useState<{ codigo: string; texto: string }[]>([])
    const [direccion, setDireccion] = useState('')
    const [destino, setDestino] = useState('')
    const [listaPrecios, setListaPrecios] = useState('-1')
    const [serie, setSerie] = useState('')
    const [fContab, setFContab] = useState(hoy())
    const [fVence, setFVence] = useState(hoy())
    const [fDoc, setFDoc] = useState(hoy())
    const [desde, setDesde] = useState('')
    const [hacia, setHacia] = useState('')

    // Contenido y pie
    const [pestana, setPestana] = useState<'contenido' | 'anexos'>('contenido')
    const [lineas, setLineas] = useState<Linea[]>([])
    const [nuevoCodigo, setNuevoCodigo] = useState('')
    const [stocks, setStocks] = useState<Record<string, Stock | 'cargando' | 'error'>>({})
    const [empleadoVentas, setEmpleadoVentas] = useState('-1')
    const [comentario, setComentario] = useState('')
    const [asiento, setAsiento] = useState('Solicitud de traslado')

    const [lista, setLista] = useState<Lista | null>(null)
    const [seleccion, setSeleccion] = useState(0)
    const [confirmar, setConfirmar] = useState(false)
    const [enviando, setEnviando] = useState(false)
    const [recientes, setRecientes] = useState<Reciente[] | null>(null)
    const [cargandoRecientes, setCargandoRecientes] = useState(false)
    // Detalle de una solicitud al hacer clic en una fila de las recientes
    const [detalle, setDetalle] = useState<{ docNum: number; cargando: boolean; datos: Detalle | null; error: string }>({ docNum: 0, cargando: false, datos: null, error: '' })
    const idRef = useRef(1)
    const nuevoRef = useRef<HTMLInputElement>(null)
    // Lista rápida mientras se escribe en la fila nueva (se muestra debajo del campo, encima de la cuadrícula)
    const [sugerencias, setSugerencias] = useState<Articulo[]>([])
    const [sugIdx, setSugIdx] = useState(0)
    const [sugAbierta, setSugAbierta] = useState(false)
    const [sugCargando, setSugCargando] = useState(false)
    const [sugPos, setSugPos] = useState<{ left: number; top: number; width: number } | null>(null)

    const existe = (c: string) => bodegas.some(b => b.codigo === c)
    const nombreBodega = (c: string) => bodegas.find(b => b.codigo === c)?.nombre || ''
    const serieActual = series.find(s => String(s.serie) === serie)

    const cargarMaestros = useCallback(async () => {
        setCargandoMaestros(true)
        setErrorMaestros('')
        try {
            // Una consulta tras otra: SAP responde mal a varias a la vez con la misma sesión (pasan de 0,1 s a 20-40 s)
            const b = await api('?accion=bodegas')
            const m = await api('?accion=maestros')
            setBodegas(b.bodegas || [])
            setSeries(m.series || [])
            setListasPrecios(m.listasPrecios?.length ? m.listasPrecios : [{ codigo: -1, nombre: 'Último precio de compra' }])
            setEmpleados(m.empleados || [])
            setSerie(s => s || String((m.series || []).find((x: Serie) => x.porDefecto)?.serie ?? m.series?.[0]?.serie ?? ''))
            if (m.errores?.length) toast.warning(`SAP no entregó: ${m.errores.join(' · ')}`)
        } catch (e: any) {
            setErrorMaestros(e.message)
            toast.error(`No se pudieron cargar los datos de SAP: ${e.message}`)
        } finally {
            setCargandoMaestros(false)
        }
    }, [])

    const cargarRecientes = useCallback(() => {
        setCargandoRecientes(true)
        api('?accion=recientes')
            .then(j => setRecientes(j.solicitudes || []))
            .catch(e => { setRecientes([]); toast.error(`No se pudieron cargar las solicitudes recientes: ${e.message}`) })
            .finally(() => setCargandoRecientes(false))
    }, [])
    // Las recientes, después de los datos del formulario (no compiten con ellos en SAP)
    useEffect(() => { cargarMaestros().finally(cargarRecientes) }, [cargarMaestros, cargarRecientes])

    // ---------- Detalle de una solicitud reciente ----------
    const abrirDetalle = (r: Reciente) => {
        setDetalle({ docNum: r.docNum, cargando: true, datos: null, error: '' })
        api(`?accion=detalle&docEntry=${r.docEntry}`)
            .then(j => setDetalle(d => (d.docNum === r.docNum ? { ...d, cargando: false, datos: j } : d)))
            .catch(e => setDetalle(d => (d.docNum === r.docNum ? { ...d, cargando: false, error: e.message } : d)))
    }
    const cerrarDetalle = () => setDetalle({ docNum: 0, cargando: false, datos: null, error: '' })

    // ---------- Socio de negocios ----------
    const elegirSocio = async (codigo: string) => {
        setSocio(codigo)
        if (!codigo) { setNombreSocio(''); setContactos([]); setContacto(''); setDirecciones([]); setDireccion(''); setDestino(''); return }
        try {
            const j = await api(`?accion=socio&codigo=${encodeURIComponent(codigo)}`)
            setNombreSocio(j.nombre)
            setContactos(j.contactos || [])
            const c = (j.contactos || []).find((x: Opcion) => x.nombre === j.contactoPorDefecto) || j.contactos?.[0]
            setContacto(c ? String(c.codigo) : '')
            setDirecciones(j.direcciones || [])
            const d = (j.direcciones || []).find((x: any) => x.codigo === j.direccionPorDefecto) || j.direcciones?.[0]
            setDireccion(d?.codigo || '')
            setDestino(d?.texto || '')
            if (j.listaPrecios != null && listasPrecios.some(l => l.codigo === j.listaPrecios)) setListaPrecios(String(j.listaPrecios))
        } catch (e: any) {
            setNombreSocio(''); setContactos([]); setDirecciones([])
            toast.error(e.message)
        }
    }

    // Con texto vacío (botón de lista) abre la lista con los primeros socios
    const buscarSocio = async (texto: string, abrirSiempre = false) => {
        const t = texto.trim()
        if (!t && !abrirSiempre) { elegirSocio(''); return }
        setLista({ tipo: 'socios', texto: t, filas: [], cargando: true }); setSeleccion(0)
        try {
            const j = await api(`?accion=socios&q=${encodeURIComponent(t)}`)
            const filas: Socio[] = j.socios || []
            const exacto = filas.find(s => s.codigo.toUpperCase() === t.toUpperCase())
            if (exacto && !abrirSiempre) { setLista(null); elegirSocio(exacto.codigo); return }
            setLista({ tipo: 'socios', texto: t, filas, cargando: false })
        } catch (e: any) { setLista(null); toast.error(e.message) }
    }

    // ---------- Almacenes ----------
    // Al cambiar el almacén del encabezado, las líneas que tenían el anterior toman el nuevo (como en SAP)
    const ponerAlmacen = (campoA: 'desde' | 'hacia', lineaId: number | null, v: string) => {
        if (lineaId != null) { setLineas(ls => ls.map(l => (l.id === lineaId ? { ...l, [campoA]: v } : l))); return }
        const anterior = campoA === 'desde' ? desde : hacia
        setLineas(ls => ls.map(l => (l[campoA] === anterior ? { ...l, [campoA]: v } : l)))
        campoA === 'desde' ? setDesde(v) : setHacia(v)
    }
    const validarAlmacen = (campoA: 'desde' | 'hacia', lineaId: number | null, v: string) => {
        const t = v.trim().toUpperCase()
        if (!t || existe(t)) return
        const coinciden = bodegas.filter(b => b.codigo.includes(t) || b.nombre.toUpperCase().includes(t))
        if (coinciden.length === 1) { ponerAlmacen(campoA, lineaId, coinciden[0].codigo); return }
        setLista({ tipo: 'bodegas', texto: t, destino: { campo: campoA, lineaId } }); setSeleccion(0)
    }

    // ---------- Artículos ----------
    const traerStock = (codigo: string) => {
        if (stocks[codigo]) return
        setStocks(s => ({ ...s, [codigo]: 'cargando' }))
        api(`?accion=stock&item=${encodeURIComponent(codigo)}`)
            .then(j => setStocks(s => ({ ...s, [codigo]: j.stock || {} })))
            .catch(() => setStocks(s => ({ ...s, [codigo]: 'error' })))
    }
    const ponerArticulo = (a: Articulo, lineaId: number | null) => {
        if (lineaId != null) setLineas(ls => ls.map(l => (l.id === lineaId ? { ...l, ...a } : l)))
        else setLineas(ls => [...ls, { ...a, id: idRef.current++, cantidad: '1', desde, hacia }])
        setNuevoCodigo('')
        traerStock(a.codigo)
        setTimeout(() => nuevoRef.current?.focus(), 0)
    }
    const buscarArticulo = async (texto: string, lineaId: number | null) => {
        const t = texto.trim()
        if (!t) return
        setLista({ tipo: 'articulos', texto: t, filas: [], cargando: true, lineaId }); setSeleccion(0)
        try {
            const j = await api(`?accion=articulos&q=${encodeURIComponent(t)}`)
            const filas: Articulo[] = j.articulos || []
            const exacto = filas.find(a => a.codigo.toUpperCase() === t.toUpperCase())
            if (exacto) { setLista(null); ponerArticulo(exacto, lineaId); return }
            setLista({ tipo: 'articulos', texto: t, filas, cargando: false, lineaId })
        } catch (e: any) { setLista(null); toast.error(e.message) }
    }
    // Busca mientras escribe (espera a que deje de escribir un momento)
    useEffect(() => {
        const t = nuevoCodigo.trim()
        if (t.length < 2) { setSugerencias([]); setSugAbierta(false); setSugCargando(false); return }
        let vigente = true
        setSugCargando(true)
        const id = setTimeout(() => {
            api(`?accion=articulos&q=${encodeURIComponent(t)}`)
                .then(j => {
                    if (!vigente) return
                    setSugerencias(j.articulos || []); setSugIdx(0)
                    const r = nuevoRef.current?.getBoundingClientRect()
                    if (r) setSugPos({ left: r.left, top: r.bottom + 1, width: Math.max(r.width, 520) })
                    setSugAbierta(document.activeElement === nuevoRef.current)
                })
                .catch(() => { if (vigente) setSugerencias([]) })
                .finally(() => { if (vigente) setSugCargando(false) })
        }, 250)
        return () => { vigente = false; clearTimeout(id) }
    }, [nuevoCodigo])
    // La lista sigue al campo si la página se desplaza o cambia de tamaño
    useEffect(() => {
        if (!sugAbierta) return
        const mover = () => { const r = nuevoRef.current?.getBoundingClientRect(); if (r) setSugPos({ left: r.left, top: r.bottom + 1, width: Math.max(r.width, 520) }) }
        window.addEventListener('scroll', mover, true); window.addEventListener('resize', mover)
        return () => { window.removeEventListener('scroll', mover, true); window.removeEventListener('resize', mover) }
    }, [sugAbierta])
    const elegirSugerencia = (a: Articulo) => { setSugAbierta(false); setSugerencias([]); ponerArticulo(a, null) }

    // Prellenado desde el recibo físico (devolución de material no recibido): se guardó en sessionStorage antes de navegar aquí.
    // No crea nada: deja la solicitud lista con los artículos, las bodegas y el comentario para que la persona la revise y la cree.
    useEffect(() => {
        let raw: string | null = null
        try { raw = sessionStorage.getItem('solicitudTrasladoPrefill') } catch { raw = null }
        if (!raw) return
        try { sessionStorage.removeItem('solicitudTrasladoPrefill') } catch { /* noop */ }
        try {
            const p = JSON.parse(raw) as { desde?: string; hacia?: string; comentario?: string; lineas?: { codigo: string; descripcion: string; unidad: string; cantidad: number }[] }
            if (p.desde) setDesde(p.desde)
            if (p.hacia) setHacia(p.hacia)
            if (p.comentario) setComentario(p.comentario)
            if (p.lineas?.length) {
                const nuevas: Linea[] = p.lineas.map(l => ({ codigo: l.codigo, descripcion: l.descripcion, unidad: l.unidad || '', id: idRef.current++, cantidad: String(l.cantidad), desde: p.desde || '', hacia: p.hacia || '' }))
                setLineas(nuevas)
                nuevas.forEach(l => traerStock(l.codigo))
            }
        } catch { /* prefill inválido: se ignora */ }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const editar = (id: number, c: 'cantidad' | 'desde' | 'hacia', v: string) => setLineas(ls => ls.map(l => (l.id === id ? { ...l, [c]: v } : l)))
    const quitar = (id: number) => setLineas(ls => ls.filter(l => l.id !== id))

    const disponible = (l: Linea) => {
        const s = stocks[l.codigo]
        if (!s || s === 'cargando') return null
        if (s === 'error') return 'error'
        const w = s[l.desde]
        return w ? w.enStock - w.comprometido : 0
    }

    // ---------- Validación ----------
    const faltantes: string[] = []
    if (!existe(desde)) faltantes.push('De almacén')
    if (!existe(hacia)) faltantes.push('Almacén destino')
    if (fVence < fContab) faltantes.push('Fecha de vencimiento anterior a la de contabilización')
    if (!lineas.length) faltantes.push('al menos un artículo')
    lineas.forEach((l, i) => {
        if (!(Number(l.cantidad) > 0)) faltantes.push(`Cantidad de la fila ${i + 1}`)
        if (!existe(l.desde) || !existe(l.hacia)) faltantes.push(`almacenes de la fila ${i + 1}`)
        else if (l.desde === l.hacia) faltantes.push(`fila ${i + 1}: mismo almacén de origen y destino`)
    })
    const sinStock = lineas.filter(l => { const d = disponible(l); return typeof d === 'number' && Number(l.cantidad) > d })

    const limpiar = () => {
        setLineas([]); setNuevoCodigo(''); setComentario(''); setAsiento('Solicitud de traslado')
        elegirSocio(''); setListaPrecios('-1'); setEmpleadoVentas('-1')
        setFContab(hoy()); setFVence(hoy()); setFDoc(hoy())
    }

    const crear = async () => {
        setEnviando(true)
        try {
            const j = await api('', {
                method: 'POST',
                body: JSON.stringify({
                    desde, hacia, fechaContabilizacion: fContab, fechaVencimiento: fVence, fechaDocumento: fDoc,
                    comentario, serie, listaPrecios, socio, contacto, direccion, destino, empleadoVentas, asiento,
                    lineas: lineas.map(l => ({ item: l.codigo, cantidad: Number(l.cantidad), desde: l.desde, hacia: l.hacia })),
                }),
            })
            toast.success(`Solicitud de traslado N° ${j.docNum} creada en SAP`, { duration: 10000 })
            setConfirmar(false)
            limpiar()
            cargarRecientes()
            cargarMaestros() // siguiente número de la serie
        } catch (e: any) {
            toast.error(e.message, { duration: 12000 })
        } finally {
            setEnviando(false)
        }
    }

    // ---------- Ventana "Lista de …" ----------
    const filasLista = useMemo(() => {
        if (!lista) return []
        if (lista.tipo === 'bodegas') {
            const t = lista.texto.toUpperCase()
            return bodegas.filter(b => !t || b.codigo.includes(t) || b.nombre.toUpperCase().includes(t))
        }
        return lista.filas
    }, [lista, bodegas])

    const elegirDeLista = (i: number) => {
        if (!lista) return
        const f: any = filasLista[i]
        if (!f) return
        if (lista.tipo === 'articulos') ponerArticulo(f, lista.lineaId)
        else if (lista.tipo === 'socios') elegirSocio(f.codigo)
        else ponerAlmacen(lista.destino.campo, lista.destino.lineaId, f.codigo)
        setLista(null)
    }

    const buscarEnLista = async (texto: string) => {
        if (!lista) return
        if (lista.tipo === 'bodegas') { setLista({ ...lista, texto }); setSeleccion(0); return }
        setLista({ ...lista, texto, cargando: true } as Lista)
        try {
            if (lista.tipo === 'articulos') {
                const j = texto.trim().length >= 2 ? await api(`?accion=articulos&q=${encodeURIComponent(texto.trim())}`) : { articulos: [] }
                setLista(l => (l && l.tipo === 'articulos' ? { ...l, filas: j.articulos || [], cargando: false } : l))
            } else {
                const j = await api(`?accion=socios&q=${encodeURIComponent(texto.trim())}`)
                setLista(l => (l && l.tipo === 'socios' ? { ...l, filas: j.socios || [], cargando: false } : l))
            }
            setSeleccion(0)
        } catch (e: any) { toast.error(e.message) }
    }

    // Escape cierra la ventana abierta
    useEffect(() => {
        const esc = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return
            if (lista) setLista(null)
            else if (detalle.docNum) cerrarDetalle()
            else if (confirmar && !enviando) setConfirmar(false)
        }
        window.addEventListener('keydown', esc)
        return () => window.removeEventListener('keydown', esc)
    }, [lista, confirmar, enviando, detalle.docNum])

    const teclaLista = (e: React.KeyboardEvent) => {
        if (e.key === 'ArrowDown') { e.preventDefault(); setSeleccion(s => Math.min(s + 1, filasLista.length - 1)) }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setSeleccion(s => Math.max(s - 1, 0)) }
        else if (e.key === 'Enter') { e.preventDefault(); elegirDeLista(seleccion) }
    }

    const almacenInput = (valor: string, onChange: (v: string) => void, onValidar: (v: string) => void, abrir: () => void, ancho: string, rojo?: boolean) => (
        <div className="flex items-center">
            <input value={valor} onChange={e => onChange(e.target.value.toUpperCase())}
                onBlur={e => onValidar(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); onValidar((e.target as HTMLInputElement).value) } }}
                className={`${campo} ${ancho} font-mono ${rojo ? 'border-[#d14747] bg-rose-50' : ''}`} />
            <BotonLista onClick={abrir} titulo="Lista de almacenes" />
        </div>
    )

    const th = 'px-1.5 py-1 border-r border-[#c2c0bb] text-left font-semibold whitespace-nowrap'
    const td = 'px-1 py-0 border-r border-b border-[#e2e0db] h-[22px]'

    return (
        <div className="flex flex-col gap-2">
            {/* ===== VENTANA SAP ===== */}
            <div className="bg-[#eceae6] border border-[#a3a3a3] shadow-2xl flex flex-col text-xs w-full text-black overflow-hidden">
                {/* Barra de título */}
                <div className="bg-gradient-to-r from-[#eceae6] to-[#d6d3cc] px-2.5 py-1 flex items-center justify-between border-b border-[#a3a3a3]">
                    <div className="flex items-center gap-2">
                        <div className="w-4 h-4 bg-amber-500 rounded-sm flex items-center justify-center text-[10px] text-white font-black select-none shadow-sm">S</div>
                        <span className="font-semibold text-gray-800 text-[11px] tracking-wide select-none">Solicitud de traslado</span>
                        {cargandoMaestros && <span className="flex items-center gap-1 text-[10px] text-gray-600"><Loader2 size={11} className="animate-spin" /> Cargando datos de SAP…</span>}
                        {!cargandoMaestros && errorMaestros && (
                            <span className="flex items-center gap-1 text-[10px] text-red-700" title={errorMaestros}>
                                No cargaron los datos de SAP
                                <button type="button" onClick={cargarMaestros} className="underline font-semibold hover:text-red-900">Reintentar</button>
                            </span>
                        )}
                    </div>
                    <span className="text-[10px] text-gray-600 select-none">Modo: Crear</span>
                </div>
                <div className="h-[3px] bg-[#f4b000] w-full" />

                <div className="px-2 py-1.5 bg-[#f3f0ea] flex flex-col gap-1">
                    {/* Encabezado en dos columnas */}
                    <div className="flex flex-wrap lg:flex-nowrap gap-x-8 gap-y-1 items-start justify-between w-full">
                        {/* Columna izquierda */}
                        <div className="shrink-0 min-w-0">
                            <Fila etiqueta="Socio de negocios" flecha>
                                <div className="flex items-center">
                                    <input value={socio} onChange={e => { setSocio(e.target.value); setNombreSocio('') }}
                                        onBlur={e => { if (e.target.value.trim() && !nombreSocio) buscarSocio(e.target.value) }}
                                        onKeyDown={e => { if (e.key === 'Enter' || e.key === 'Tab') { if (socio.trim() && !nombreSocio) { e.preventDefault(); buscarSocio(socio) } } }}
                                        className={`${campo} w-[150px] font-mono`} />
                                    <BotonLista onClick={() => buscarSocio(socio, true)} titulo="Lista de socios de negocios" />
                                </div>
                            </Fila>
                            <Fila etiqueta="Nombre">
                                <input value={nombreSocio} readOnly className={`${soloLectura} w-[260px]`} />
                            </Fila>
                            <Fila etiqueta="Persona de contacto">
                                <select value={contacto} onChange={e => setContacto(e.target.value)} disabled={!contactos.length} className={`${campo} w-[170px] disabled:bg-[#f3f0ea]`}>
                                    {!contactos.length && <option value="" />}
                                    {contactos.map(c => <option key={c.codigo} value={c.codigo}>{c.nombre}</option>)}
                                </select>
                            </Fila>
                            <div className="flex items-start py-[1px]">
                                <span className="w-[150px] shrink-0 text-[11px] text-gray-800 select-none pt-0.5">Destino</span>
                                <div className="flex flex-col gap-0.5">
                                    {direcciones.length > 1 && (
                                        <select value={direccion} onChange={e => { setDireccion(e.target.value); setDestino(direcciones.find(d => d.codigo === e.target.value)?.texto || '') }} className={`${campo} w-[260px]`}>
                                            {direcciones.map(d => <option key={d.codigo} value={d.codigo}>{d.codigo}</option>)}
                                        </select>
                                    )}
                                    <textarea value={destino} onChange={e => setDestino(e.target.value)} rows={3}
                                        className="bg-white border border-[#b2b2b2] px-1 py-0.5 text-[11px] w-[260px] text-black rounded-none outline-none resize-none focus:border-[#f4b000] focus:bg-[#fffde6]" />
                                </div>
                            </div>
                            <div className="h-2" />
                            <Fila etiqueta="Lista de precios">
                                <select value={listaPrecios} onChange={e => setListaPrecios(e.target.value)} className={`${campo} w-[170px]`}>
                                    {listasPrecios.map(l => <option key={l.codigo} value={l.codigo}>{l.nombre}</option>)}
                                </select>
                            </Fila>
                        </div>

                        {/* Columna derecha */}
                        <div className="shrink-0 min-w-0">
                            <Fila etiqueta="Nº">
                                <div className="flex items-center gap-1">
                                    <select value={serie} onChange={e => setSerie(e.target.value)} className={`${campo} w-[90px]`} title="Serie del documento">
                                        {!series.length && <option value="">Primario</option>}
                                        {series.map(s => <option key={s.serie} value={s.serie}>{s.nombre}</option>)}
                                    </select>
                                    <input value={serieActual?.siguiente ?? ''} readOnly className={`${soloLectura} w-[90px] text-right font-mono`} title="Número que SAP asignará (puede cambiar si otra persona crea una solicitud antes)" />
                                </div>
                            </Fila>
                            <Fila etiqueta="Estado">
                                <input value="Abierto" readOnly className={`${soloLectura} w-[184px]`} />
                            </Fila>
                            <Fila etiqueta="Fecha de contabilización">
                                <input type="date" value={fContab} onChange={e => setFContab(e.target.value)} className={`${campo} w-[184px]`} />
                            </Fila>
                            <Fila etiqueta="Fecha de vencimiento">
                                <input type="date" value={fVence} onChange={e => setFVence(e.target.value)} className={`${campo} w-[184px] ${fVence < fContab ? 'border-[#d14747] bg-rose-50' : ''}`} />
                            </Fila>
                            <Fila etiqueta="Fecha de documento">
                                <input type="date" value={fDoc} onChange={e => setFDoc(e.target.value)} className={`${campo} w-[184px]`} />
                            </Fila>
                            <Fila etiqueta="Documento de referencia">
                                <button type="button" disabled title="Los documentos de referencia se agregan desde SAP" className="h-[19px] w-[26px] border border-[#b2b2b2] bg-[#eceae6] text-[11px] leading-none disabled:opacity-50">…</button>
                            </Fila>
                            <div className="h-2" />
                            <Fila etiqueta="De almacén" flecha>
                                <div className="flex items-center gap-1.5">
                                    {almacenInput(desde, v => ponerAlmacen('desde', null, v), v => validarAlmacen('desde', null, v),
                                        () => { setLista({ tipo: 'bodegas', texto: '', destino: { campo: 'desde', lineaId: null } }); setSeleccion(0) }, 'w-[110px]', !!desde && !existe(desde))}
                                    <span className="text-[10px] text-gray-600 truncate max-w-[180px]" title={nombreBodega(desde)}>{nombreBodega(desde)}</span>
                                </div>
                            </Fila>
                            <Fila etiqueta="Almacén destino" flecha>
                                <div className="flex items-center gap-1.5">
                                    {almacenInput(hacia, v => ponerAlmacen('hacia', null, v), v => validarAlmacen('hacia', null, v),
                                        () => { setLista({ tipo: 'bodegas', texto: '', destino: { campo: 'hacia', lineaId: null } }); setSeleccion(0) }, 'w-[110px]', !!hacia && !existe(hacia))}
                                    <span className="text-[10px] text-gray-600 truncate max-w-[180px]" title={nombreBodega(hacia)}>{nombreBodega(hacia)}</span>
                                </div>
                            </Fila>
                        </div>
                    </div>

                    {/* Pestañas */}
                    <div className="mt-1 flex flex-col">
                        <div className="flex border-b border-[#a3a3a3] gap-1 pl-1">
                            {(['contenido', 'anexos'] as const).map(p => (
                                <button key={p} type="button" onClick={() => setPestana(p)}
                                    className={`px-5 py-0.5 text-[11px] rounded-t-sm border-t border-l border-r select-none ${pestana === p
                                        ? 'bg-white border-[#a3a3a3] text-black -mb-[1px] z-10 font-bold'
                                        : 'bg-[#dedbd5] border-[#c0beb9] text-gray-700 hover:bg-[#e6e3dd]'}`}>
                                    {p === 'contenido' ? 'Contenido' : 'Anexos'}
                                </button>
                            ))}
                        </div>
                        <div className="bg-white border-x border-b border-[#a3a3a3] min-h-[max(220px,calc(100dvh-520px))]">
                            {pestana === 'contenido' ? (
                                <div className="overflow-auto max-h-[max(220px,calc(100dvh-520px))]">
                                    <table className="border-collapse text-[11px] w-full min-w-[900px]">
                                        <thead className="sticky top-0 bg-[#eceae6] border-b border-[#c2c0bb] z-10 text-gray-700 select-none">
                                            <tr>
                                                <th className={`${th} w-8 text-center`}>#</th>
                                                <th className={`${th} w-[170px]`}>Número de artículo</th>
                                                <th className={th}>Descripción del artículo</th>
                                                <th className={`${th} w-[105px]`}>De almacén</th>
                                                <th className={`${th} w-[105px]`}>Almacén destino</th>
                                                <th className={`${th} w-[95px] text-right`}>Cantidad</th>
                                                <th className={`${th} w-[70px]`}>Unidad</th>
                                                <th className={`${th} w-[120px] text-right`} title="En stock menos comprometido en el almacén de origen de la fila">Disponible origen</th>
                                                <th className="w-7" />
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {lineas.map((l, i) => {
                                                const d = disponible(l)
                                                const excede = typeof d === 'number' && Number(l.cantidad) > d
                                                return (
                                                    <tr key={l.id} className="hover:bg-[#fffbe6] group">
                                                        <td className={`${td} text-center text-gray-600 bg-[#f7f6f3]`}>{i + 1}</td>
                                                        <td className={`${td} font-mono font-bold`}><span className="flex items-center"><FlechaSap />{l.codigo}</span></td>
                                                        <td className={`${td} truncate max-w-0`} title={l.descripcion}>{l.descripcion}</td>
                                                        <td className={td}>
                                                            <div className="flex items-center">
                                                                <input value={l.desde} onChange={e => editar(l.id, 'desde', e.target.value.toUpperCase())} onBlur={e => validarAlmacen('desde', l.id, e.target.value)}
                                                                    className={`w-full h-[19px] px-1 font-mono outline-none bg-transparent focus:bg-[#fffde6] ${l.desde && !existe(l.desde) ? 'text-[#d14747]' : ''}`} />
                                                                <button type="button" tabIndex={-1} onClick={() => { setLista({ tipo: 'bodegas', texto: '', destino: { campo: 'desde', lineaId: l.id } }); setSeleccion(0) }} className="opacity-0 group-hover:opacity-100 text-gray-500 px-0.5" title="Lista de almacenes">≡</button>
                                                            </div>
                                                        </td>
                                                        <td className={td}>
                                                            <div className="flex items-center">
                                                                <input value={l.hacia} onChange={e => editar(l.id, 'hacia', e.target.value.toUpperCase())} onBlur={e => validarAlmacen('hacia', l.id, e.target.value)}
                                                                    className={`w-full h-[19px] px-1 font-mono outline-none bg-transparent focus:bg-[#fffde6] ${(l.hacia && !existe(l.hacia)) || l.hacia === l.desde ? 'text-[#d14747]' : ''}`} />
                                                                <button type="button" tabIndex={-1} onClick={() => { setLista({ tipo: 'bodegas', texto: '', destino: { campo: 'hacia', lineaId: l.id } }); setSeleccion(0) }} className="opacity-0 group-hover:opacity-100 text-gray-500 px-0.5" title="Lista de almacenes">≡</button>
                                                            </div>
                                                        </td>
                                                        <td className={td}>
                                                            <input type="number" min="0" step="any" value={l.cantidad} onChange={e => editar(l.id, 'cantidad', e.target.value)}
                                                                className={`w-full h-[19px] px-1 text-right outline-none bg-transparent focus:bg-[#fffde6] ${excede || !(Number(l.cantidad) > 0) ? 'text-[#d14747] font-bold' : ''}`} />
                                                        </td>
                                                        <td className={`${td} text-gray-700`}>{l.unidad}</td>
                                                        <td className={`${td} text-right ${excede ? 'text-[#d14747] font-bold' : 'text-gray-700'}`}>
                                                            {d === null ? <Loader2 size={11} className="inline animate-spin text-gray-400" /> : d === 'error' ? <span className="text-[#d14747]">Sin dato</span> : num(d)}
                                                        </td>
                                                        <td className="border-b border-[#e2e0db] text-center">
                                                            <button type="button" onClick={() => quitar(l.id)} title="Borrar fila" className="text-gray-400 hover:text-[#d14747] p-0.5"><Trash2 size={12} /></button>
                                                        </td>
                                                    </tr>
                                                )
                                            })}
                                            {/* Fila vacía para escribir el siguiente artículo (como en SAP) */}
                                            <tr>
                                                <td className={`${td} text-center text-gray-400 bg-[#f7f6f3]`}>{lineas.length + 1}</td>
                                                <td className={td} colSpan={2}>
                                                    <div className="flex items-center">
                                                        <input ref={nuevoRef} value={nuevoCodigo} onChange={e => setNuevoCodigo(e.target.value)}
                                                            onFocus={() => { if (sugerencias.length) setSugAbierta(true) }}
                                                            onBlur={() => setTimeout(() => setSugAbierta(false), 150)}
                                                            onKeyDown={e => {
                                                                const abierta = sugAbierta && sugerencias.length > 0 && !sugCargando // con una búsqueda en curso, Enter busca lo escrito (no un resultado viejo)
                                                                if (abierta && e.key === 'ArrowDown') { e.preventDefault(); setSugIdx(i => Math.min(i + 1, sugerencias.length - 1)); return }
                                                                if (abierta && e.key === 'ArrowUp') { e.preventDefault(); setSugIdx(i => Math.max(i - 1, 0)); return }
                                                                if (abierta && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setSugAbierta(false); return }
                                                                if ((e.key === 'Enter' || e.key === 'Tab') && nuevoCodigo.trim()) {
                                                                    e.preventDefault()
                                                                    if (abierta) elegirSugerencia(sugerencias[sugIdx])
                                                                    else buscarArticulo(nuevoCodigo, null)
                                                                }
                                                            }}
                                                            placeholder="Escriba el número o la descripción del artículo"
                                                            className="w-full h-[19px] px-1 font-mono outline-none bg-[#fffde6] placeholder:font-sans placeholder:text-gray-400" />
                                                        <button type="button" tabIndex={-1} onClick={() => { if (nuevoCodigo.trim()) buscarArticulo(nuevoCodigo, null); else { setLista({ tipo: 'articulos', texto: '', filas: [], cargando: false, lineaId: null }); setSeleccion(0) } }}
                                                            className="h-[19px] w-[19px] border border-[#b2b2b2] bg-[#eceae6] hover:bg-[#f4b000]/40 flex items-center justify-center shrink-0" title="Lista de artículos">
                                                            <svg viewBox="0 0 16 16" className="w-3 h-3 text-gray-700" fill="currentColor" aria-hidden><rect x="2" y="3" width="12" height="2" /><rect x="2" y="7" width="12" height="2" /><rect x="2" y="11" width="12" height="2" /></svg>
                                                        </button>
                                                    </div>
                                                </td>
                                                <td className={td} /><td className={td} /><td className={td} /><td className={td} /><td className={td} /><td className="border-b border-[#e2e0db]" />
                                            </tr>
                                            {Array.from({ length: Math.max(0, 6 - lineas.length) }).map((_, i) => (
                                                <tr key={`v${i}`}>{Array.from({ length: 8 }).map((_, j) => <td key={j} className={`${td} ${j === 0 ? 'bg-[#f7f6f3]' : ''}`} />)}<td className="border-b border-[#e2e0db]" /></tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            ) : (
                                <div className="p-6 text-center text-[11px] text-gray-600">Los anexos se agregan desde SAP una vez creada la solicitud.</div>
                            )}
                        </div>
                    </div>

                    {/* Pie del documento */}
                    <div className="flex flex-wrap lg:flex-nowrap gap-x-8 gap-y-1 items-start justify-between mt-1">
                        <div className="shrink-0">
                            <Fila etiqueta="Empleado del dpto. de ventas">
                                <select value={empleadoVentas} onChange={e => setEmpleadoVentas(e.target.value)} className={`${campo} w-[200px]`}>
                                    <option value="-1">-Ningún empleado del departamento de ventas-</option>
                                    {empleados.filter(e => e.codigo !== -1).map(e => <option key={e.codigo} value={e.codigo}>{e.nombre}</option>)}
                                </select>
                            </Fila>
                            <Fila etiqueta="Comentario de asiento">
                                <input value={asiento} onChange={e => setAsiento(e.target.value)} maxLength={50} className={`${campo} w-[260px]`} />
                            </Fila>
                        </div>
                        <div className="flex items-start shrink-0">
                            <span className="w-[150px] shrink-0 text-[11px] text-gray-800 select-none pt-0.5" title="Si es para una orden de fabricación, escriba primero el número de la OF">Comentarios</span>
                            <textarea value={comentario} onChange={e => setComentario(e.target.value)} rows={3} maxLength={180}
                                placeholder="Si es para una OF, escriba primero su número"
                                className="bg-white border border-[#b2b2b2] px-1 py-0.5 text-[11px] w-[300px] text-black rounded-none outline-none resize-none focus:border-[#f4b000] focus:bg-[#fffde6] placeholder:text-gray-400" />
                        </div>
                    </div>

                    {/* Botones */}
                    <div className="flex flex-wrap items-center gap-2 pt-1.5 pb-0.5">
                        <BotonSap primario onClick={() => setConfirmar(true)} disabled={faltantes.length > 0 || cargandoMaestros}
                            titulo={faltantes.length ? `Falta: ${faltantes.join(', ')}` : 'Crear la solicitud de traslado en SAP'}>Crear</BotonSap>
                        <BotonSap onClick={limpiar} titulo="Borrar todo y empezar de nuevo">Cancelar</BotonSap>
                        <div className="text-[10.5px] ml-2 min-w-0">
                            {faltantes.length
                                ? <span className="text-gray-600">Falta: {faltantes.slice(0, 4).join(', ')}{faltantes.length > 4 ? '…' : ''}</span>
                                : <span className="text-[#3b8f50] font-bold">Lista para crear en SAP</span>}
                            {sinStock.length > 0 && <span className="text-[#d14747] font-semibold ml-2">{sinStock.length} fila(s) piden más de lo disponible en el almacén de origen</span>}
                        </div>
                    </div>
                </div>
            </div>

            {/* ===== Solicitudes creadas desde la app ===== */}
            <div className="bg-[#eceae6] border border-[#a3a3a3] text-black">
                <div className="px-2.5 py-1 flex items-center gap-2 border-b border-[#a3a3a3] bg-gradient-to-r from-[#eceae6] to-[#d6d3cc]">
                    <span className="font-semibold text-gray-800 text-[11px]">Solicitudes de traslado creadas desde la app</span>
                    <button onClick={cargarRecientes} title="Actualizar" className="ml-auto p-0.5 text-gray-600 hover:text-black">
                        <RefreshCw size={12} className={cargandoRecientes ? 'animate-spin' : ''} />
                    </button>
                </div>
                <div className="bg-white max-h-[220px] overflow-auto">
                    <table className="border-collapse text-[11px] w-full min-w-[640px]">
                        <thead className="sticky top-0 bg-[#eceae6] text-gray-700">
                            <tr>
                                <th className={`${th} w-[80px]`}>Nº</th><th className={`${th} w-[90px]`}>Fecha</th>
                                <th className={`${th} w-[90px]`}>De almacén</th><th className={`${th} w-[110px]`}>Almacén destino</th>
                                <th className={`${th} w-[70px]`}>Estado</th><th className={th}>Comentarios</th>
                            </tr>
                        </thead>
                        <tbody>
                            {recientes === null ? (
                                <tr><td colSpan={6} className="py-3 text-center text-gray-500"><Loader2 size={13} className="inline animate-spin" /></td></tr>
                            ) : recientes.length === 0 ? (
                                <tr><td colSpan={6} className="py-3 text-center text-gray-500">Aún no hay solicitudes creadas desde la app</td></tr>
                            ) : recientes.map(r => (
                                <tr key={r.docNum} onClick={() => abrirDetalle(r)} title="Ver el detalle de la solicitud"
                                    className="hover:bg-[#fffbe6] cursor-pointer">
                                    <td className={`${td} font-mono font-bold text-[#1f5fb0] underline decoration-dotted`}>{r.docNum}</td>
                                    <td className={td}>{fechaTexto(r.fecha)}</td>
                                    <td className={`${td} font-mono`}>{r.desde}</td>
                                    <td className={`${td} font-mono`}>{r.hacia}</td>
                                    <td className={`${td} ${r.estado === 'Abierta' ? 'text-[#7a5f0e]' : 'text-[#3b8f50]'} font-semibold`}>{r.estado === 'Abierta' ? 'Abierto' : 'Cerrado'}</td>
                                    <td className={`${td} truncate max-w-0`} title={r.comentario}>{r.comentario}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* ===== Lista rápida de artículos mientras escribe ===== */}
            {sugAbierta && sugPos && (
                <div style={{ left: sugPos.left, top: sugPos.top, width: sugPos.width }}
                    className="fixed z-[140] bg-white border border-[#7a7a7a] shadow-xl text-[11px] text-black max-h-[260px] overflow-y-auto"
                    onMouseDown={e => e.preventDefault()}>
                    {sugCargando && <div className="px-2 h-[20px] flex items-center gap-1 text-gray-500 bg-[#f7f6f3] border-b border-[#e2e0db]"><Loader2 size={11} className="animate-spin" /> Buscando…</div>}
                    {sugerencias.length === 0 ? (
                        !sugCargando && <div className="px-2 py-1.5 text-gray-500">Ningún artículo coincide</div>
                    ) : sugerencias.map((a, i) => (
                        <div key={a.codigo} onMouseEnter={() => setSugIdx(i)} onClick={() => elegirSugerencia(a)}
                            className={`flex items-center gap-3 px-2 h-[22px] cursor-default border-b border-[#f0eee9] ${sugCargando ? 'opacity-40' : ''} ${i === sugIdx && !sugCargando ? 'bg-[#f4b000]/50' : ''}`}>
                            <span className="font-mono font-bold w-[170px] shrink-0">{a.codigo}</span>
                            <span className="truncate flex-1">{a.descripcion}</span>
                            <span className="text-gray-500 shrink-0">{a.unidad}</span>
                        </div>
                    ))}
                </div>
            )}

            {/* ===== Ventana "Lista de …" ===== */}
            {lista && (
                <div className="fixed inset-0 z-[150] bg-black/40 flex items-start sm:items-center justify-center p-2 sm:p-5"
                    onMouseDown={e => { if (e.target === e.currentTarget) setLista(null) }}>
                    <div className="bg-[#eceae6] border border-[#7a7a7a] shadow-2xl w-full max-w-3xl text-black text-xs flex flex-col max-h-[90vh]">
                        <div className="bg-gradient-to-r from-[#eceae6] to-[#d6d3cc] px-2.5 py-1 flex items-center border-b border-[#a3a3a3]">
                            <span className="font-semibold text-[11px]">
                                Lista de {lista.tipo === 'articulos' ? 'artículos' : lista.tipo === 'socios' ? 'socios de negocios' : 'almacenes'}
                            </span>
                            <button onClick={() => setLista(null)} className="ml-auto text-gray-600 hover:text-black"><X size={14} /></button>
                        </div>
                        <div className="h-[3px] bg-[#f4b000]" />
                        <div className="p-2 flex flex-col gap-1.5 min-h-0">
                            <div className="flex items-center gap-2">
                                <span className="text-[11px] w-[60px]">Buscar</span>
                                <input autoFocus defaultValue={lista.texto.trim()} onKeyDown={e => {
                                    if (e.key === 'Enter' && lista.tipo !== 'bodegas' && (e.target as HTMLInputElement).value.trim() !== lista.texto.trim()) { e.preventDefault(); buscarEnLista((e.target as HTMLInputElement).value); return }
                                    teclaLista(e)
                                }}
                                    onChange={e => { if (lista.tipo === 'bodegas') buscarEnLista(e.target.value) }}
                                    className={`${campo} flex-1 bg-[#fffde6]`} />
                                {'cargando' in lista && lista.cargando && <Loader2 size={13} className="animate-spin text-gray-500" />}
                            </div>
                            <div className="bg-white border border-[#a3a3a3] overflow-auto min-h-[200px] max-h-[55vh]">
                                <table className="border-collapse text-[11px] w-full">
                                    <thead className="sticky top-0 bg-[#eceae6] text-gray-700">
                                        <tr>
                                            <th className={`${th} w-8 text-center`}>#</th>
                                            <th className={`${th} w-[180px]`}>{lista.tipo === 'articulos' ? 'Número de artículo' : lista.tipo === 'socios' ? 'Código SN' : 'Código de almacén'}</th>
                                            <th className={th}>{lista.tipo === 'articulos' ? 'Descripción del artículo' : lista.tipo === 'socios' ? 'Nombre SN' : 'Nombre de almacén'}</th>
                                            {lista.tipo !== 'bodegas' && <th className={`${th} w-[90px]`}>{lista.tipo === 'articulos' ? 'Unidad' : 'Tipo'}</th>}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filasLista.map((f: any, i) => (
                                            <tr key={f.codigo} onClick={() => setSeleccion(i)} onDoubleClick={() => elegirDeLista(i)}
                                                className={`cursor-default ${i === seleccion ? 'bg-[#f4b000]/50' : 'hover:bg-[#fffbe6]'}`}>
                                                <td className={`${td} text-center text-gray-600`}>{i + 1}</td>
                                                <td className={`${td} font-mono font-bold`}>{f.codigo}</td>
                                                <td className={td}>{f.descripcion ?? f.nombre}</td>
                                                {lista.tipo !== 'bodegas' && <td className={td}>{f.unidad ?? f.tipo}</td>}
                                            </tr>
                                        ))}
                                        {!filasLista.length && !('cargando' in lista && lista.cargando) && (
                                            <tr><td colSpan={4} className="py-4 text-center text-gray-500">
                                                {lista.tipo === 'articulos' && lista.texto.trim().length < 2 ? 'Escriba al menos 2 letras y presione Enter' : 'Ningún registro coincide'}
                                            </td></tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                            <div className="flex gap-2 pt-0.5">
                                <BotonSap primario onClick={() => elegirDeLista(seleccion)} disabled={!filasLista.length}>Elegir</BotonSap>
                                <BotonSap onClick={() => setLista(null)}>Cancelar</BotonSap>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ===== Detalle de una solicitud reciente ===== */}
            {detalle.docNum > 0 && (
                <div className="fixed inset-0 z-[150] bg-black/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-2 sm:p-5 overflow-y-auto"
                    onMouseDown={e => { if (e.target === e.currentTarget) cerrarDetalle() }}>
                    <div className="bg-[#eceae6] border border-[#7a7a7a] shadow-2xl w-full max-w-4xl text-black text-xs flex flex-col max-h-[94vh]">
                        <div className="bg-gradient-to-r from-[#eceae6] to-[#d6d3cc] px-2.5 py-1 flex items-center border-b border-[#a3a3a3]">
                            <div className="w-4 h-4 bg-amber-500 rounded-sm flex items-center justify-center text-[10px] text-white font-black select-none shadow-sm mr-2">S</div>
                            <span className="font-semibold text-[11px]">Solicitud de traslado N° {detalle.datos?.docNum ?? detalle.docNum}</span>
                            {detalle.datos && (
                                <span className={`ml-2 text-[10px] font-bold px-1.5 py-0.5 rounded-sm ${detalle.datos.estado === 'Abierta' ? 'bg-[#f4e3b0] text-[#7a5f0e]' : 'bg-[#cfe8d4] text-[#2f6b3c]'}`}>
                                    {detalle.datos.estado === 'Abierta' ? 'Abierto' : 'Cerrado'}
                                </span>
                            )}
                            <button onClick={cerrarDetalle} className="ml-auto text-gray-600 hover:text-black"><X size={14} /></button>
                        </div>
                        <div className="h-[3px] bg-[#f4b000]" />
                        <div className="p-3 space-y-2 overflow-y-auto">
                            {detalle.cargando ? (
                                <div className="py-8 text-center text-gray-600 flex items-center justify-center gap-2"><Loader2 size={16} className="animate-spin" /> Consultando el detalle en SAP…</div>
                            ) : detalle.error ? (
                                <div className="py-6 text-center text-[#d14747] font-semibold">{detalle.error}</div>
                            ) : detalle.datos ? (() => {
                                const dt = detalle.datos
                                return (
                                    <>
                                        <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 bg-white border border-[#c9c6bf] p-2 text-[11px]">
                                            <div><b>De almacén:</b> {dt.desde} {nombreBodega(dt.desde)}</div>
                                            <div><b>Almacén destino:</b> {dt.hacia} {nombreBodega(dt.hacia)}</div>
                                            <div><b>Contabilización:</b> {dt.fecha ? fechaTexto(dt.fecha) : '—'}</div>
                                            <div><b>Vencimiento:</b> {dt.vence ? fechaTexto(dt.vence) : '—'}</div>
                                            {dt.socio && <div className="col-span-2"><b>Socio de negocios:</b> {dt.socio} {dt.nombreSocio}</div>}
                                            {dt.comentario && <div className="col-span-2"><b>Comentarios:</b> {dt.comentario}</div>}
                                        </div>
                                        <table className="border-collapse text-[11px] w-full bg-white border border-[#c9c6bf]">
                                            <thead className="bg-[#eceae6] text-gray-700 sticky top-0">
                                                <tr>
                                                    <th className={`${th} w-8 text-center`}>#</th>
                                                    <th className={`${th} w-[150px]`}>Artículo</th>
                                                    <th className={th}>Descripción</th>
                                                    <th className={`${th} w-[150px]`}>De → a</th>
                                                    <th className={`${th} w-[90px] text-right`}>Cantidad</th>
                                                    <th className={`${th} w-[95px] text-right`} title="Cantidad que aún falta por trasladar">Pendiente</th>
                                                    <th className={`${th} w-[70px]`}>Unidad</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {dt.lineas.length === 0 ? (
                                                    <tr><td colSpan={7} className="py-3 text-center text-gray-500">La solicitud no tiene líneas</td></tr>
                                                ) : dt.lineas.map((l, i) => (
                                                    <tr key={i} className="hover:bg-[#fffbe6]">
                                                        <td className={`${td} text-center text-gray-600 bg-[#f7f6f3]`}>{i + 1}</td>
                                                        <td className={`${td} font-mono font-bold`}>{l.codigo}</td>
                                                        <td className={`${td} truncate max-w-0`} title={l.descripcion}>{l.descripcion}</td>
                                                        <td className={`${td} whitespace-nowrap font-mono`}>{l.desde} → {l.hacia}</td>
                                                        <td className={`${td} text-right font-bold whitespace-nowrap`}>{num(l.cantidad)}</td>
                                                        <td className={`${td} text-right whitespace-nowrap ${l.pendiente ? 'text-[#7a5f0e] font-semibold' : 'text-gray-500'}`}>{l.pendiente == null ? '—' : num(l.pendiente)}</td>
                                                        <td className={`${td} text-gray-700`}>{l.unidad}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                        <p className="text-[10px] text-gray-500">Datos leídos de SAP en tiempo real. La columna «Pendiente» es lo que aún no se ha trasladado.</p>
                                    </>
                                )
                            })() : null}
                        </div>
                        <div className="flex gap-2 p-2 border-t border-[#c9c6bf]">
                            <BotonSap onClick={cerrarDetalle}>Cerrar</BotonSap>
                        </div>
                    </div>
                </div>
            )}

            {/* ===== Confirmación ===== */}
            {confirmar && (
                <div className="fixed inset-0 z-[150] bg-black/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-2 sm:p-5 overflow-y-auto"
                    onMouseDown={e => { if (e.target === e.currentTarget && !enviando) setConfirmar(false) }}>
                    <div className="bg-[#eceae6] border border-[#7a7a7a] shadow-2xl w-full max-w-2xl text-black text-xs flex flex-col max-h-[94vh]">
                        <div className="bg-gradient-to-r from-[#eceae6] to-[#d6d3cc] px-2.5 py-1 flex items-center border-b border-[#a3a3a3]">
                            <span className="font-semibold text-[11px]">Crear solicitud de traslado en SAP</span>
                            <button onClick={() => setConfirmar(false)} disabled={enviando} className="ml-auto text-gray-600 hover:text-black"><X size={14} /></button>
                        </div>
                        <div className="h-[3px] bg-[#f4b000]" />
                        <div className="p-3 space-y-2 overflow-y-auto">
                            <p className="text-[12px]">Se creará un documento real en SAP{serieActual ? ` (serie ${serieActual.nombre}, Nº aproximado ${serieActual.siguiente})` : ''}. No mueve inventario: queda abierta hasta que almacén haga el traslado. ¿Desea continuar?</p>
                            <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 bg-white border border-[#c9c6bf] p-2 text-[11px]">
                                <div><b>De almacén:</b> {desde} {nombreBodega(desde)}</div>
                                <div><b>Almacén destino:</b> {hacia} {nombreBodega(hacia)}</div>
                                <div><b>Contabilización:</b> {fechaTexto(fContab)}</div>
                                <div><b>Vencimiento:</b> {fechaTexto(fVence)}</div>
                                {socio && <div className="col-span-2"><b>Socio de negocios:</b> {socio} {nombreSocio}</div>}
                                {comentario && <div className="col-span-2"><b>Comentarios:</b> {comentario}</div>}
                            </div>
                            <table className="border-collapse text-[11px] w-full bg-white border border-[#c9c6bf]">
                                <thead className="bg-[#eceae6] text-gray-700"><tr><th className={th}>Artículo</th><th className={th}>De → a</th><th className={`${th} text-right`}>Cantidad</th></tr></thead>
                                <tbody>
                                    {lineas.map(l => (
                                        <tr key={l.id}>
                                            <td className={td}><b className="font-mono">{l.codigo}</b> {l.descripcion}</td>
                                            <td className={`${td} whitespace-nowrap font-mono`}>{l.desde} → {l.hacia}</td>
                                            <td className={`${td} text-right font-bold whitespace-nowrap`}>{num(Number(l.cantidad))} {l.unidad}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                            {sinStock.length > 0 && <div className="text-[#d14747] font-semibold">{sinStock.length} fila(s) piden más de lo disponible en el almacén de origen.</div>}
                        </div>
                        <div className="flex gap-2 p-2 border-t border-[#c9c6bf]">
                            <BotonSap primario onClick={crear} disabled={enviando}>{enviando ? <><Loader2 size={12} className="animate-spin" /> Creando…</> : 'Sí, crear'}</BotonSap>
                            <BotonSap onClick={() => setConfirmar(false)} disabled={enviando}>No</BotonSap>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
