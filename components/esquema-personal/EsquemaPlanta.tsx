'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    AlertCircle, AlertTriangle, ChevronDown, ClipboardPaste, Download, History, Loader2, Pencil, Plus, Printer,
    Maximize2, RefreshCw, Search, Star, Trash2, UserPlus, Users, X, ZoomIn, ZoomOut
} from 'lucide-react';
import EditorCelda, { BuscadorPersona } from './EditorCelda';
import MenuCelda from './MenuCelda';
import PegarExcelModal from './PegarExcelModal';
import PegarWhatsappModal from './PegarWhatsappModal';
import EditarEstructuraModal, { type ValoresEstructura } from './EditarEstructuraModal';
import { descargarEsquemaExcel } from './descargarExcel';
import { type Vigencia, fechaVigencia, fijarVigencia, hoyEsquema, mananaEsquema, rotaHoy, vigenciaPorDefecto } from '@/lib/esquema-vigencia';
import { dotacionDeEsquema, FACTOR_KG_MS, JORNADA_MS_SEMANA, jornadaMs, OBJ_PHH_MS } from '@/lib/informe-turno/dotacionMs';
import { metaPiezasFv, minutosLaboradosFv, PZ_PERSONA_FV } from '@/lib/informe-turno/dotacionFv';
import { cargarParametros, ultimoDia } from '@/lib/productividad/datos';
import {
    Asignacion, ContenidoCelda, Empleado, Esquema, Novedad, PlantaEsquema, Puesto, Seccion, Turno,
    cargarEmpleadosPorId, cargarEsquema, cargarEsquemaEnFecha, crearEstructura, editarEstructura, guardarCelda, guardarNovedad, intercambiarOrden,
    guardarMarca, liberarEnOtrasPlantas, MARCAS, moverCelda, quitarNovedad, resumenEsquema, ubicacionesEnOtrasPlantas
} from '@/lib/esquema-personal';

const campo = 'w-full border border-slate-300 rounded-lg px-2 py-1 text-sm font-bold text-[#324354] outline-none focus:border-[#324354] bg-white';
// Logo de WhatsApp (botón para pegar el horario que mandan los supervisores)
const IconoWhatsapp = ({ className = '' }: { className?: string }) => (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <path fill="#25D366" d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2z" />
        <path fill="#fff" d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.25-.46-2.38-1.47-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.19 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35z" />
    </svg>
);
const clave = (puestoId: number, turnoId: number) => `${puestoId}-${turnoId}`;
const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Texto que se guarda al salir del campo (solo si cambió)
function TextoEditable({ valor, onGuardar, className = '', placeholder, numero = false }: {
    valor: string; onGuardar: (v: string) => void; className?: string; placeholder?: string; numero?: boolean;
}) {
    const [v, setV] = useState(valor);
    useEffect(() => { setV(valor); }, [valor]);
    return (
        <input value={v} placeholder={placeholder} type={numero ? 'number' : 'text'} inputMode={numero ? 'decimal' : undefined}
            onChange={e => setV(e.target.value)}
            onBlur={() => { if (v.trim() !== valor.trim()) onGuardar(v.trim()); }}
            onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') { setV(valor); (e.target as HTMLInputElement).blur(); } }}
            className={`${campo} ${className}`} />
    );
}

function BotonIcono({ titulo, onClick, children, peligro = false, disabled = false }: { titulo: string; onClick: () => void; children: React.ReactNode; peligro?: boolean; disabled?: boolean }) {
    return (
        <button type="button" title={titulo} onClick={onClick} disabled={disabled}
            className={`p-1 rounded-md disabled:opacity-25 disabled:cursor-not-allowed ${peligro ? 'text-rose-600 hover:bg-rose-50' : 'text-slate-500 hover:bg-slate-100 hover:text-[#324354]'}`}>
            {children}
        </button>
    );
}

// Indicador en una línea: etiqueta, valor y detalle
function Dato({ t, v, sub, tono = 'normal', onClick, activo, titulo }: { t: string; v: React.ReactNode; sub?: string; tono?: 'normal' | 'malo' | 'bueno' | 'repetido'; onClick?: () => void; activo?: boolean; titulo?: string }) {
    const color = tono === 'malo' ? 'text-[#d14747]' : tono === 'bueno' ? 'text-emerald-700' : tono === 'repetido' ? 'text-blue-700' : 'text-[#324354]';
    const Caja = onClick ? 'button' : 'div';
    return (
        <Caja type={onClick ? 'button' : undefined} onClick={onClick} title={titulo}
            className={`flex items-baseline gap-1.5 rounded-lg px-2.5 py-1 ${tono === 'repetido' ? 'bg-blue-50 border border-blue-300' : 'bg-[#F6F3EE]'} ${activo ? 'ring-2 ring-blue-500' : ''} ${onClick ? 'hover:brightness-95' : ''}`}>
            {tono === 'repetido' && <AlertCircle className="w-3.5 h-3.5 text-blue-700 self-center" />}
            <span className="text-[10px] font-black uppercase text-slate-500 whitespace-nowrap">{t}</span>
            <span className={`text-base font-black leading-none ${color}`}>{v}</span>
            {sub && <span className="text-[10px] text-slate-500 whitespace-nowrap">{sub}</span>}
        </Caja>
    );
}

// Cada turno tiene su color para distinguirlo en todo el esquema (encabezado, columna, persona)
// Tonos claros derivados del manual de marca (navy #324354, sage #7B8E90, crema #F6F3EE)
const COLORES_TURNO = [
    { base: '#BCCAD8', tinte: '#F2F5F8' },  // azul (navy aclarado)
    { base: '#C6D3CB', tinte: '#F2F5F3' },  // verde sage
    { base: '#E4D5BA', tinte: '#FAF6EF' },  // arena (crema tostado)
    { base: '#C9D1D2', tinte: '#F1F3F3' },  // sage gris
    { base: '#AEBCCB', tinte: '#EFF2F5' },  // navy medio
    { base: '#D3DCCD', tinte: '#F4F6F2' }   // verde claro
];
const colorTurno = (i: number) => COLORES_TURNO[(i < 0 ? 0 : i) % COLORES_TURNO.length];

const fechaTexto = (f: string) => new Date(`${f}T12:00:00`).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });

type Arrastre = { tipo: 'celda'; a: Asignacion } | { tipo: 'empleado'; e: Empleado; novedad?: Novedad };

export default function EsquemaPlanta({ planta, editor, email, empleados, errorEmpleados, onPlantaCambio }: {
    planta: PlantaEsquema;
    editor: boolean;
    email?: string;
    empleados: Empleado[];
    errorEmpleados: string | null;
    onPlantaCambio: () => void;
}) {
    const [esq, setEsq] = useState<Esquema | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [cargando, setCargando] = useState(true);
    const [recarga, setRecarga] = useState(0);
    // Desde qué día rigen los cambios (por defecto mañana, para no mover la meta de hoy; los lunes en MS, hoy, porque
    // rota el personal) y el esquema que cuenta hoy
    const [vigencia, setVigencia] = useState<Vigencia>(() => vigenciaPorDefecto(planta.codigo));
    const [esqHoy, setEsqHoy] = useState<Esquema | null>(null);
    useEffect(() => { fijarVigencia(vigencia); return () => fijarVigencia('hoy'); }, [vigencia]);
    const [estructura, setEstructura] = useState(false);
    // Ventana para crear o editar un turno, sección, puesto o los datos de la planta
    const [editItem, setEditItem] = useState<
        | { tipo: 'turno'; t?: Turno; i?: number }
        | { tipo: 'seccion'; s?: Seccion; puestos?: Puesto[]; gi?: number }
        | { tipo: 'puesto'; p?: Puesto; puestos: Puesto[]; pi?: number; seccion?: Seccion | null }
        | { tipo: 'planta' }
        | null>(null);
    const cerrarEdit = useCallback(() => setEditItem(null), []);
    const [celdaAbierta, setCeldaAbierta] = useState<{ puesto: Puesto; turno: Turno } | null>(null);
    const [menu, setMenu] = useState<{ puesto: Puesto; turno: Turno; rect: DOMRect } | null>(null);
    const cerrarMenu = useCallback(() => setMenu(null), []);
    const [guardando, setGuardando] = useState(false);
    const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
    const [buscar, setBuscar] = useState('');
    const [soloRepetidos, setSoloRepetidos] = useState(false);
    const [arrastre, setArrastre] = useState<Arrastre | null>(null);
    const [sobre, setSobre] = useState<string | null>(null);
    // Ubicar con clic: se toca la persona (Sin ubicar o Novedades) y luego la celda donde va
    const [porUbicar, setPorUbicar] = useState<{ e: Empleado; novedad?: Novedad } | null>(null);
    useEffect(() => {
        if (!porUbicar) return;
        const esc = (ev: KeyboardEvent) => { if (ev.key === 'Escape') setPorUbicar(null); };
        window.addEventListener('keydown', esc);
        return () => window.removeEventListener('keydown', esc);
    }, [porUbicar]);
    // Al arrastrar cerca del borde de la ventana la página se desplaza sola
    useEffect(() => {
        if (!arrastre) return;
        const mover = (ev: DragEvent) => {
            const m = 90;
            if (ev.clientY < m) window.scrollBy(0, -Math.ceil((m - ev.clientY) / 3));
            else if (ev.clientY > window.innerHeight - m) window.scrollBy(0, Math.ceil((ev.clientY - (window.innerHeight - m)) / 3));
        };
        window.addEventListener('dragover', mover);
        return () => window.removeEventListener('dragover', mover);
    }, [arrastre]);
    const [nuevaNovedad, setNuevaNovedad] = useState(false);
    const [pegarExcel, setPegarExcel] = useState(false);
    const [pegarWpp, setPegarWpp] = useState(false);
    const [descargando, setDescargando] = useState(false);
    // Zoom de la tabla, como en Excel: al alejar se reduce todo el esquema (ancho y alto) y queda centrado.
    // Se recuerda en este equipo. "Ver completo" calcula el zoom para que quepa entero en la pantalla.
    const ZOOM_MIN = 0.3, ZOOM_MAX = 1.6;
    const [zoom, setZoomEstado] = useState(1);
    const setZoom = (z: number) => { const n = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(z * 100) / 100)); setZoomEstado(n); localStorage.setItem('esquema-zoom', String(n)); };
    useEffect(() => { const z = Number(localStorage.getItem('esquema-zoom')); if (z >= ZOOM_MIN && z <= ZOOM_MAX) setZoomEstado(z); }, []);
    const cambiarZoom = (d: number) => setZoom(Math.round((zoom + d) * 10) / 10);
    const contRef = useRef<HTMLDivElement>(null);     // ancho disponible (sin zoom)
    const tablaRef = useRef<HTMLDivElement>(null);
    const [anchoCont, setAnchoCont] = useState(0);
    useEffect(() => {
        const el = contRef.current;
        if (!el) return;
        const ro = new ResizeObserver(() => setAnchoCont(el.clientWidth));
        ro.observe(el);
        setAnchoCont(el.clientWidth);
        return () => ro.disconnect();
    }, [esq != null]);   // la tabla existe cuando el esquema ya cargó
    const verCompleto = () => {
        const el = tablaRef.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        const altoNatural = r.height / zoom;
        const disponible = window.innerHeight - 104;   // banner y pestañas de plantas
        setZoom(Math.min(1, Math.floor((disponible / altoNatural) * 20) / 20));
        requestAnimationFrame(() => { const t = tablaRef.current?.getBoundingClientRect().top ?? 0; window.scrollTo({ top: window.scrollY + t - 96, behavior: 'smooth' }); });
    };
    const [verNovedades, setVerNovedades] = useState(false);
    const [verSinUbicar, setVerSinUbicar] = useState(false);   // el listado de novedades se despliega con clic
    const [vistaTurno, setVistaTurno] = useState<number | null>(null);   // ver un solo turno (para compartirlo con su supervisor)

    useEffect(() => {
        let vivo = true;
        setCargando(true);
        cargarEsquema(planta.id)
            .then(d => { if (vivo) { setEsq(d); setError(null); } })
            .catch(e => { if (vivo) setError(e?.message || 'No se pudo cargar el esquema'); })
            .finally(() => { if (vivo) setCargando(false); });
        cargarEsquemaEnFecha(planta.id, hoyEsquema()).then(d => { if (vivo) setEsqHoy(d); }).catch(() => { if (vivo) setEsqHoy(null); });
        return () => { vivo = false; };
    }, [planta.id, recarga]);

    const recargar = useCallback(() => setRecarga(n => n + 1), []);

    // Ejecuta un cambio, avisa el resultado y vuelve a leer el esquema
    const hacer = useCallback(async (fn: () => Promise<unknown>, ok?: string) => {
        setGuardando(true);
        setAviso(null);
        try {
            await fn();
            const desde = fechaVigencia(vigencia) > hoyEsquema() ? `Rige desde el ${fechaTexto(fechaVigencia(vigencia))}; hoy no cambia.` : '';
            if (ok || desde) setAviso({ ok: true, texto: [ok || 'Cambio guardado.', desde].filter(Boolean).join(' ') });
            recargar();
            return true;
        } catch (e) {
            setAviso({ ok: false, texto: (e as Error)?.message || 'No se pudo guardar el cambio' });
            return false;
        } finally {
            setGuardando(false);
        }
    }, [recargar, vigencia]);

    const celdas = useMemo(() => new Map((esq?.asignaciones || []).map(a => [clave(a.puesto_id, a.turno_id), a])), [esq]);
    const puestoPorId = useMemo(() => new Map((esq?.puestos || []).map(p => [p.id, p])), [esq]);
    const turnoPorId = useMemo(() => new Map((esq?.turnos || []).map(t => [t.id, t])), [esq]);

    // Dónde está cada persona dentro del esquema de esta planta
    const ubicacion = useMemo(() => {
        const m = new Map<number, string>();
        (esq?.asignaciones || []).forEach(a => {
            if (a.empleado_id == null) return;
            const p = puestoPorId.get(a.puesto_id), t = turnoPorId.get(a.turno_id);
            if (p && t) m.set(a.empleado_id, `${p.nombre} · ${t.nombre}`);
        });
        (esq?.novedades || []).forEach(n => { if (n.empleado_id != null && !m.has(n.empleado_id)) m.set(n.empleado_id, `Novedades: ${n.observacion || 'sin observación'}`); });
        return m;
    }, [esq, puestoPorId, turnoPorId]);

    const activosTh = useMemo(() => new Set(empleados.map(e => e.id)), [empleados]);

    // Personas del esquema que no están en la lista de activos: se leen de TH por id (retiradas o inexistentes)
    const [otros, setOtros] = useState<Empleado[]>([]);
    const [buscadosEnTh, setBuscadosEnTh] = useState<Set<number> | null>(null);   // ids ya consultados en TH (null = aún no se sabe)
    useEffect(() => {
        if (!esq || !empleados.length) return;
        const ids = [...new Set([...esq.asignaciones.map(a => a.empleado_id), ...esq.novedades.map(n => n.empleado_id)])]
            .filter((id): id is number => id != null && !activosTh.has(id));
        cargarEmpleadosPorId(ids).then(l => { setOtros(l); setBuscadosEnTh(new Set(ids)); }).catch(() => { setOtros([]); setBuscadosEnTh(null); });
    }, [esq, empleados.length, activosTh]);
    const personas = useMemo(() => new Map([...otros, ...empleados].map(e => [e.id, e])), [otros, empleados]);
    // Ids que no existen en TH (ni activos ni retirados): no se muestran ni cuentan; la celda queda libre
    const noExisteEnTh = useCallback((id: number | null | undefined) => id != null && !!buscadosEnTh?.has(id) && !personas.has(id), [buscadosEnTh, personas]);
    const esqCuenta = useMemo(() => (esq ? {
        ...esq,
        asignaciones: esq.asignaciones.filter(a => !(a.estado === 'ocupado' && noExisteEnTh(a.empleado_id))),
        novedades: esq.novedades.filter(n => !noExisteEnTh(n.empleado_id))
    } : null), [esq, noExisteEnTh]);
    const nombreDe = useCallback((id: number | null) => (id == null ? '' : personas.get(id)?.nombre || (empleados.length ? `Id TH ${id}` : 'Cargando…')), [personas, empleados.length]);
    const motivoFuera = useCallback((id: number) => (personas.get(id) ? 'Retirado / inactivo en TH' : 'No existe en TH'), [personas]);
    // Personal de la planta según Talento Humano (planta_th admite varias, separadas por coma)
    const plantasTh = useMemo(() => (planta.planta_th || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean), [planta.planta_th]);
    const personalPlanta = useMemo(() => empleados.filter(e => plantasTh.includes((e.planta || '').trim().toLowerCase())), [empleados, plantasTh]);
    const sinUbicar = useMemo(() => personalPlanta.filter(e => !ubicacion.has(e.id)), [personalPlanta, ubicacion]);
    const fueraDeTh = (id: number | null) => empleados.length > 0 && id != null && !activosTh.has(id);
    const noActivos = useMemo(() => {
        if (!esq || !empleados.length) return [];
        const l: { nombre: string; donde: string }[] = [];
        esq.asignaciones.forEach(a => {
            if (a.estado !== 'ocupado' || a.empleado_id == null || activosTh.has(a.empleado_id) || noExisteEnTh(a.empleado_id)) return;
            l.push({ nombre: nombreDe(a.empleado_id), donde: `${puestoPorId.get(a.puesto_id)?.nombre} · ${turnoPorId.get(a.turno_id)?.nombre} · ${motivoFuera(a.empleado_id)}` });
        });
        esq.novedades.forEach(n => { if (!activosTh.has(n.empleado_id) && !noExisteEnTh(n.empleado_id)) l.push({ nombre: nombreDe(n.empleado_id), donde: `Novedades · ${motivoFuera(n.empleado_id)}` }); });
        return l;
    }, [esq, empleados.length, activosTh, puestoPorId, turnoPorId, nombreDe, motivoFuera, noExisteEnTh]);

    const resumen = esqCuenta ? resumenEsquema(planta, esqCuenta) : null;
    // Lo que cuenta hoy, cuando hay cambios que rigen desde otro día
    const esqHoyCuenta = esqHoy ? {
        ...esqHoy,
        asignaciones: esqHoy.asignaciones.filter(a => !(a.estado === 'ocupado' && noExisteEnTh(a.empleado_id))),
        novedades: esqHoy.novedades.filter(n => !noExisteEnTh(n.empleado_id))
    } : null;
    const realHoy = esqHoyCuenta ? resumenEsquema(planta, esqHoyCuenta).real : null;

    // Meta de producción del día según el personal (solo MS): mismo cálculo del Informe de Turno MS
    const esMs = planta.codigo.trim().toUpperCase() === 'MS';
    const [paramsMs, setParamsMs] = useState<{ objPhh: number; factorKg: number } | null>(null);
    useEffect(() => {
        if (!esMs) return;
        let vivo = true;
        Promise.all([ultimoDia('MS', new Date().toLocaleDateString('en-CA')).catch(() => null), cargarParametros().catch(() => null)]).then(([previo, params]) => {
            if (!vivo) return;
            setParamsMs({
                objPhh: previo?.obj_phh != null && Number(previo.obj_phh) > 0 ? Number(previo.obj_phh) : OBJ_PHH_MS,
                factorKg: Number(params?.factor_kg_ms) > 0 ? Number(params!.factor_kg_ms) : FACTOR_KG_MS
            });
        });
        return () => { vivo = false; };
    }, [esMs]);
    const metaMs = useMemo(() => {
        if (!esMs || !esq) return null;
        const { objPhh, factorKg } = paramsMs || { objPhh: OBJ_PHH_MS, factorKg: FACTOR_KG_MS };
        const { turnos, meta } = dotacionDeEsquema(esqCuenta || esq, JORNADA_MS_SEMANA, objPhh);
        const detalle = turnos.map((t, i) => `T${i + 1}: ${t.personas} personas × ${Math.round(t.minutos / 6) / 10} h`).join(' · ');
        return { meta, kilos: Math.round(meta * factorKg * 10) / 10, objPhh, factorKg, detalle };
    }, [esMs, esq, esqCuenta, paramsMs]);
    // FV: meta de piezas del día = personas del esquema (Real, sin supervisor) × 1,4
    const esFv = planta.codigo.trim().toUpperCase() === 'FV';
    const metaFv = esFv && resumen ? metaPiezasFv(resumen.real) : null;
    const metaHoy = esqHoyCuenta && realHoy != null ? (metaMs ? dotacionDeEsquema(esqHoyCuenta, jornadaMs(new Date().toLocaleDateString('en-CA')), metaMs.objPhh).meta : esFv ? metaPiezasFv(realHoy, minutosLaboradosFv(new Date().toLocaleDateString('en-CA'))) : null) : null;
    const metaEsquema = metaMs?.meta ?? metaFv;
    const hoyDistinto = realHoy != null && resumen != null && (realHoy !== resumen.real || metaHoy !== metaEsquema);
    const q = sinTildes(buscar.trim());
    const resaltada = (a?: Asignacion) => !!q && a?.empleado_id != null && sinTildes(nombreDe(a.empleado_id)).includes(q);

    // Personas repetidas: una persona solo puede estar en una celda del esquema (o en Novedades)
    const repetidos = useMemo(() => {
        const veces = new Map<number, string[]>();
        if (!esq) return veces;
        const sumar = (id: number, donde: string) => veces.set(id, [...(veces.get(id) || []), donde]);
        (esqCuenta || esq).asignaciones.forEach(a => {
            if (a.estado !== 'ocupado' || a.empleado_id == null) return;
            sumar(a.empleado_id, `${puestoPorId.get(a.puesto_id)?.nombre ?? 'Puesto'} · ${turnoPorId.get(a.turno_id)?.nombre ?? 'Turno'}`);
        });
        (esqCuenta || esq).novedades.forEach(n => sumar(n.empleado_id, 'Novedades'));
        [...veces.keys()].forEach(id => { if ((veces.get(id) || []).length < 2) veces.delete(id); });
        return veces;
    }, [esq, esqCuenta, puestoPorId, turnoPorId]);
    const esRepetida = (a?: Asignacion) => a?.estado === 'ocupado' && a.empleado_id != null && repetidos.has(a.empleado_id);
    const verRepetidos = soloRepetidos && repetidos.size > 0;

    // Búsqueda por persona, puesto o sección: solo quedan las filas que coinciden
    const filaVisible = (p: Puesto, seccion: Seccion | null) => {
        const celdasFila = esq ? esq.turnos.map(t => celdas.get(clave(p.id, t.id))) : [];
        if (verRepetidos && !celdasFila.some(esRepetida)) return false;
        if (!q) return true;
        if (sinTildes(p.nombre).includes(q) || (seccion && sinTildes(seccion.nombre).includes(q))) return true;
        return celdasFila.some(resaltada);
    };

    // Secciones con sus puestos (los puestos sin sección van al final)
    const grupos = useMemo(() => {
        if (!esq) return [];
        const g: { seccion: Seccion | null; puestos: Puesto[] }[] = esq.secciones.map(s => ({ seccion: s, puestos: esq.puestos.filter(p => p.seccion_id === s.id) }));
        const sueltos = esq.puestos.filter(p => !esq.secciones.some(s => s.id === p.seccion_id));
        if (sueltos.length) g.push({ seccion: null, puestos: sueltos });
        return g;
    }, [esq]);

    // ---------------- Celdas ----------------
    // Si la persona está en el esquema de otra planta, se pregunta y se pasa (allá queda libre)
    const traerDeOtraPlanta = async (id: number, nombre: string): Promise<boolean> => {
        let u;
        try { u = await ubicacionesEnOtrasPlantas(id, planta.id); } catch { return true; }
        if (!u.length) return true;
        if (!confirm(`${nombre} está en ${u.map(x => `${x.planta}: ${x.donde}`).join(' y ')}.\n¿Pasarlo a ${planta.codigo}? Allá queda libre.`)) return false;
        try { await liberarEnOtrasPlantas(u, nombre, planta.codigo, email); return true; }
        catch (e) { setAviso({ ok: false, texto: (e as Error)?.message || 'No se pudo pasar de planta' }); return false; }
    };

    // Una persona está en un puesto o en novedades, no en los dos: al ubicarla en una celda sale de novedades
    const sacarDeNovedades = async (id: number, nombre: string) => {
        for (const n of (esq?.novedades || []).filter(x => x.empleado_id === id)) await quitarNovedad(planta.id, n, nombre, email);
    };
    // …y al pasarla a novedades su puesto queda vacío
    const pasarANovedades = async (id: number, nombre: string): Promise<boolean> => {
        const previa = esq?.novedades.find(n => n.empleado_id === id);
        const en = (esq?.asignaciones || []).filter(a => a.empleado_id === id && a.estado === 'ocupado')
            .map(a => ({ a, p: puestoPorId.get(a.puesto_id), t: turnoPorId.get(a.turno_id) }))
            .flatMap(({ a, p, t }) => (p && t ? [{ a, p, t }] : []));
        const donde = en.map(x => `${x.p.nombre} · ${x.t.nombre}`).join(' y ');
        const obs = prompt(`Observación para ${nombre} (ej. Vacaciones, Incapacidad larga, Apoyo FV):${donde ? `\n\nSale de ${donde}; ese puesto queda vacío.` : ''}`, previa?.observacion || '');
        if (obs == null) return false;
        return hacer(async () => {
            await guardarNovedad(planta.id, { id: previa?.id, empleado_id: id, observacion: obs, cuenta_fte: previa?.cuenta_fte ?? true }, nombre, email);
            for (const x of en) await guardarCelda(planta.id, x.p, x.t, x.a, null, email, nombre);
        }, `${nombre} quedó en novedades${donde ? ` y salió de ${donde}` : ''}.`);
    };
    const quitarDeCelda = async (puesto: Puesto, turno: Turno, a: Asignacion) => {
        const nombre = nombreDe(a.empleado_id);
        if (!confirm(`¿Quitar a ${nombre} de ${puesto.nombre} · ${turno.nombre}? El puesto queda vacío.`)) return;
        await hacer(() => guardarCelda(planta.id, puesto, turno, a, null, email, nombre), `${nombre} salió de ${puesto.nombre} · ${turno.nombre}.`);
    };

    // Ubica a una persona (de Sin ubicar o de Novedades) en una celda
    const colocarPersona = async (puesto: Puesto, turno: Turno, e: Empleado, novedad?: Novedad) => {
        if (!editor) return;
        const destino = celdas.get(clave(puesto.id, turno.id)) || null;
        if (destino?.estado === 'ocupado' && destino.empleado_id === e.id) return;
        if (destino?.estado === 'ocupado' && !confirm(`${puesto.nombre} · ${turno.nombre} lo ocupa ${nombreDe(destino.empleado_id)}. ¿Reemplazarlo por ${e.nombre}?`)) return;
        if (!(await traerDeOtraPlanta(e.id, e.nombre))) return;
        const anterior = esq?.asignaciones.find(a => a.empleado_id === e.id && a.estado === 'ocupado' && a.id !== destino?.id);
        const pAnt = anterior && puestoPorId.get(anterior.puesto_id), tAnt = anterior && turnoPorId.get(anterior.turno_id);
        await hacer(async () => {
            if (anterior && pAnt && tAnt) await guardarCelda(planta.id, pAnt, tAnt, anterior, null, email, e.nombre);
            await guardarCelda(planta.id, puesto, turno, destino, { empleado: { id: e.id, nombre: e.nombre }, estado: 'ocupado', nuevo: false, novedad: '' }, email, nombreDe(destino?.empleado_id ?? null));
            await sacarDeNovedades(e.id, e.nombre);
        }, `${e.nombre} quedó en ${puesto.nombre} · ${turno.nombre}${novedad ? ' (salió de novedades)' : ''}.`);
    };

    const guardarContenido = async (c: ContenidoCelda | null) => {
        if (!celdaAbierta) return;
        if (c?.estado === 'ocupado' && c.empleado && !(await traerDeOtraPlanta(c.empleado.id, c.empleado.nombre))) return;
        const actual = celdas.get(clave(celdaAbierta.puesto.id, celdaAbierta.turno.id)) || null;
        // Sin repetidos: si la persona ya está en otra celda de la planta, se mueve (su celda anterior queda vacía)
        const per = c?.estado === 'ocupado' ? c.empleado : null;
        const anterior = per ? esq?.asignaciones.find(a => a.empleado_id === per.id && a.estado === 'ocupado' && a.id !== actual?.id) : undefined;
        const pAnt = anterior && puestoPorId.get(anterior.puesto_id), tAnt = anterior && turnoPorId.get(anterior.turno_id);
        const ok = await hacer(async () => {
            if (per && anterior && pAnt && tAnt) await guardarCelda(planta.id, pAnt, tAnt, anterior, null, email, per.nombre);
            await guardarCelda(planta.id, celdaAbierta.puesto, celdaAbierta.turno, actual, c, email, nombreDe(actual?.empleado_id ?? null));
            if (per && per.id !== actual?.empleado_id) await sacarDeNovedades(per.id, per.nombre);
        }, per && anterior && pAnt && tAnt ? `${per.nombre} pasó de ${pAnt.nombre} · ${tAnt.nombre} a ${celdaAbierta.puesto.nombre} · ${celdaAbierta.turno.nombre}.` : undefined);
        if (ok) setCeldaAbierta(null);
    };

    // Lista desplegable de la celda
    const elegirDelMenu = async (accion: { persona?: Empleado; estado?: 'vacante' | 'vacante_no_activa'; vaciar?: boolean }) => {
        if (!menu) return;
        const { puesto, turno } = menu;
        setMenu(null);
        const actual = celdas.get(clave(puesto.id, turno.id)) || null;
        const nombreActual = nombreDe(actual?.empleado_id ?? null);
        if (accion.persona) {
            const per = accion.persona;
            if (!(await traerDeOtraPlanta(per.id, per.nombre))) return;
            // Si ya está en otra celda de la planta, se mueve: su celda anterior queda vacía
            const anterior = esq?.asignaciones.find(a => a.empleado_id === per.id && a.estado === 'ocupado' && a.id !== actual?.id);
            const pAnt = anterior && puestoPorId.get(anterior.puesto_id), tAnt = anterior && turnoPorId.get(anterior.turno_id);
            await hacer(async () => {
                if (anterior && pAnt && tAnt) await guardarCelda(planta.id, pAnt, tAnt, anterior, null, email, per.nombre);
                await guardarCelda(planta.id, puesto, turno, actual, { empleado: { id: per.id, nombre: per.nombre }, estado: 'ocupado', nuevo: false, novedad: '' }, email, nombreActual);
                await sacarDeNovedades(per.id, per.nombre);
            }, anterior && pAnt && tAnt ? `${per.nombre} pasó de ${pAnt.nombre} · ${tAnt.nombre} a ${puesto.nombre} · ${turno.nombre}.` : undefined);
        } else if (accion.estado) {
            await hacer(() => guardarCelda(planta.id, puesto, turno, actual, { empleado: null, estado: accion.estado!, nuevo: false, novedad: '' }, email, nombreActual));
        } else if (accion.vaciar && actual) {
            await hacer(() => guardarCelda(planta.id, puesto, turno, actual, null, email, nombreActual));
        }
    };

    const soltar = async (puesto: Puesto, turno: Turno) => {
        const a = arrastre;
        setArrastre(null);
        setSobre(null);
        if (!a || !editor) return;
        const destino = celdas.get(clave(puesto.id, turno.id)) || null;
        if (a.tipo === 'celda') {
            if (a.a.puesto_id === puesto.id && a.a.turno_id === turno.id) return;
            const p0 = puestoPorId.get(a.a.puesto_id), t0 = turnoPorId.get(a.a.turno_id);
            if (!p0 || !t0) return;
            const n0 = a.a.estado === 'ocupado' ? nombreDe(a.a.empleado_id) : 'Vacante';
            const n1 = destino ? (destino.estado === 'ocupado' ? nombreDe(destino.empleado_id) : 'vacante') : '';
            await hacer(() => moverCelda(planta.id, { a: a.a, puesto: p0, turno: t0, nombre: n0 }, { a: destino, puesto, turno, nombre: n1 }, email),
                destino ? 'Se intercambiaron las dos celdas.' : `${n0} quedó en ${puesto.nombre} · ${turno.nombre}.`);
        } else {
            await colocarPersona(puesto, turno, a.e, a.novedad);
        }
    };

    // ---------------- Estructura ----------------
    const mover = (tabla: 'esquema_secciones' | 'esquema_turnos' | 'esquema_puestos', lista: { id: number; orden: number }[], i: number, d: -1 | 1) => {
        const j = i + d;
        if (j < 0 || j >= lista.length) return;
        hacer(() => intercambiarOrden(tabla, lista[i], lista[j]));
    };
    const siguienteOrden = (l: { orden: number }[]) => (l.length ? Math.max(...l.map(x => x.orden)) + 1 : 1);

    const agregarSeccion = () => setEditItem({ tipo: 'seccion' });
    const agregarTurno = () => setEditItem({ tipo: 'turno' });
    const agregarPuesto = (seccion: Seccion | null, puestos: Puesto[]) => setEditItem({ tipo: 'puesto', puestos, seccion });

    // Guarda lo de la ventana de edición: crea el elemento o cambia solo lo que se modificó
    const guardarEstructura = (v: ValoresEstructura) => {
        const it = editItem;
        if (!it || !esq) return;
        setEditItem(null);
        const nombre = v.nombre;
        if (it.tipo === 'turno') {
            const horario = v.horario || null;
            if (!it.t) { hacer(() => crearEstructura(planta.id, 'esquema_turnos', { planta_id: planta.id, nombre, horario, orden: siguienteOrden(esq.turnos) }, email), `Turno ${nombre} creado.`); return; }
            const t = it.t;
            if (nombre === t.nombre && horario === (t.horario || null)) return;
            hacer(() => editarEstructura(planta.id, 'esquema_turnos', t.id, { nombre, horario }, email, `Turno ${t.nombre}: ${nombre} · ${horario || 'sin horario'}`), `Turno ${nombre} actualizado.`);
        } else if (it.tipo === 'seccion') {
            if (!it.s) { hacer(() => crearEstructura(planta.id, 'esquema_secciones', { planta_id: planta.id, nombre, orden: siguienteOrden(esq.secciones) }, email), `Sección ${nombre} creada.`); return; }
            const s = it.s;
            if (nombre !== s.nombre) hacer(() => editarEstructura(planta.id, 'esquema_secciones', s.id, { nombre }, email, `Sección ${s.nombre} → ${nombre}`), `Sección ${nombre} actualizada.`);
        } else if (it.tipo === 'puesto') {
            const critico = !!v.critico, cuenta_fte = !!v.cuenta_fte, seccion_id = v.seccion_id ?? null;
            if (!it.p) {
                hacer(() => crearEstructura(planta.id, 'esquema_puestos', { planta_id: planta.id, seccion_id, nombre, critico, cuenta_fte, orden: siguienteOrden(esq.puestos.filter(x => x.seccion_id === seccion_id)) }, email), `Puesto ${nombre} creado.`);
                return;
            }
            const p = it.p;
            const cambios: Partial<Puesto> = {};
            if (nombre !== p.nombre) cambios.nombre = nombre;
            if (critico !== p.critico) cambios.critico = critico;
            if (cuenta_fte !== p.cuenta_fte) cambios.cuenta_fte = cuenta_fte;
            if (seccion_id !== (p.seccion_id ?? null)) { cambios.seccion_id = seccion_id; cambios.orden = siguienteOrden(esq.puestos.filter(x => x.seccion_id === seccion_id)); }
            if (!Object.keys(cambios).length) return;
            hacer(() => editarEstructura(planta.id, 'esquema_puestos', p.id, cambios, email, `Puesto ${p.nombre}: ${[
                cambios.nombre && `nombre ${cambios.nombre}`, cambios.critico != null && (critico ? 'crítico' : 'no crítico'),
                cambios.cuenta_fte != null && (cuenta_fte ? 'cuenta en FTE' : 'no cuenta en FTE'),
                cambios.seccion_id !== undefined && `pasó a ${esq.secciones.find(s => s.id === seccion_id)?.nombre || 'sin sección'}`
            ].filter(Boolean).join(', ')}`), `Puesto ${nombre} actualizado.`);
        } else {
            const cambios: Partial<PlantaEsquema> = {};
            if (nombre !== planta.nombre) cambios.nombre = nombre;
            if ((v.nota || null) !== (planta.nota || null)) cambios.nota = v.nota || null;
            if ((v.planta_th || null) !== (planta.planta_th || null)) cambios.planta_th = v.planta_th || null;
            if (Object.keys(cambios).length) editarPlanta(cambios, 'Editó los datos de la planta');
        }
    };
    const quitarPuesto = (p: Puesto) => {
        const ocupadas = esq?.asignaciones.filter(a => a.puesto_id === p.id) || [];
        if (!confirm(`¿Quitar el puesto ${p.nombre}?${ocupadas.length ? ` Tiene ${ocupadas.length} celda(s) con personas o vacantes: también se quitan.` : ''}`)) return;
        hacer(async () => {
            for (const a of ocupadas) {
                const t = turnoPorId.get(a.turno_id);
                if (t) await guardarCelda(planta.id, p, t, a, null, email, nombreDe(a.empleado_id));
            }
            await editarEstructura(planta.id, 'esquema_puestos', p.id, { activo: false }, email, `Quitó puesto: ${p.nombre}`);
        }, `Puesto ${p.nombre} quitado.`);
    };
    // Agrega una fila (puesto) justo debajo de otra; reordena la sección para dejarle espacio
    const agregarFila = (p: Puesto, puestos: Puesto[]) => {
        const nombre = prompt('Nombre del puesto de la nueva fila:', p.nombre)?.trim();
        if (!nombre) return;
        const i = puestos.findIndex(x => x.id === p.id);
        hacer(async () => {
            for (let j = puestos.length - 1; j > i; j--) {
                if (puestos[j].orden !== j + 2) await editarEstructura(planta.id, 'esquema_puestos', puestos[j].id, { orden: j + 2 });
            }
            for (let j = 0; j <= i; j++) {
                if (puestos[j].orden !== j + 1) await editarEstructura(planta.id, 'esquema_puestos', puestos[j].id, { orden: j + 1 });
            }
            await crearEstructura(planta.id, 'esquema_puestos', { planta_id: planta.id, seccion_id: p.seccion_id, nombre, critico: p.critico, cuenta_fte: p.cuenta_fte, orden: i + 2 }, email);
        }, `Fila ${nombre} agregada.`);
    };
    // Solo se suprimen filas sin nadie en ningún turno (queda activo = false, no se borra)
    const filaVacia = (p: Puesto) => !esq?.asignaciones.some(a => a.puesto_id === p.id);
    const suprimirFila = (p: Puesto) => {
        if (!filaVacia(p) || !confirm(`¿Suprimir la fila vacía ${p.nombre}?`)) return;
        hacer(() => editarEstructura(planta.id, 'esquema_puestos', p.id, { activo: false }, email, `Suprimió fila vacía: ${p.nombre}`), `Fila ${p.nombre} suprimida.`);
    };
    const quitarSeccion = (s: Seccion, puestos: Puesto[]) => {
        if (puestos.length) { alert(`La sección ${s.nombre} todavía tiene ${puestos.length} puesto(s). Quítelos o páselos a otra sección primero.`); return; }
        if (confirm(`¿Quitar la sección ${s.nombre}?`)) hacer(() => editarEstructura(planta.id, 'esquema_secciones', s.id, { activo: false }, email, `Quitó sección: ${s.nombre}`));
    };
    const quitarTurno = (t: Turno) => {
        const n = esq?.asignaciones.filter(a => a.turno_id === t.id).length || 0;
        if (n) { alert(`El turno ${t.nombre} tiene ${n} celda(s) ocupadas. Muévalas o déjelas vacías primero.`); return; }
        if (confirm(`¿Quitar el turno ${t.nombre}?`)) hacer(() => editarEstructura(planta.id, 'esquema_turnos', t.id, { activo: false }, email, `Quitó turno: ${t.nombre}`));
    };
    const editarPlanta = (cambios: Partial<PlantaEsquema>, detalle: string) =>
        hacer(async () => { await editarEstructura(planta.id, 'esquema_plantas', planta.id, cambios, email, detalle); onPlantaCambio(); });

    // ---------------- Render ----------------
    if (cargando && !esq) return <div className="py-20 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>;
    if (error || !esq || !resumen) {
        return <p className="m-4 text-sm font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 flex items-center gap-2"><AlertTriangle className="w-4 h-4" /> {error}</p>;
    }

    // Un solo turno elegido (en "Editar estructura" siempre se ven todos)
    const elegido = esq.turnos.find(t => t.id === vistaTurno);
    const visibles = estructura || !elegido ? esq.turnos : [elegido];
    const numTurno = (t: Turno) => esq.turnos.indexOf(t) + 1;
    // Al imprimir solo salen los puestos con personal en los turnos que se ven
    const conPersonal = (p: Puesto) => visibles.some(t => celdas.get(clave(p.id, t.id))?.estado === 'ocupado');
    const colorDe = (t: Turno) => colorTurno(esq.turnos.findIndex(x => x.id === t.id));
    // Solo suman los puestos que cuentan al personal (FTE): el supervisor y los puestos 'no FTE' no entran en el conteo
    const puestosFte = new Set(esq.puestos.filter(p => p.cuenta_fte).map(p => p.id));
    const conteoTurno = (t: Turno) => (esqCuenta || esq).asignaciones.filter(a => a.turno_id === t.id && a.estado === 'ocupado' && a.empleado_id != null && puestosFte.has(a.puesto_id)).length;

    // Celda como en el Excel: una línea, con relleno según el estado
    const celda = (puesto: Puesto, turno: Turno) => {
        const k = clave(puesto.id, turno.id);
        const a = celdas.get(k);
        const sinTh = a?.estado === 'ocupado' && noExisteEnTh(a.empleado_id);
        const arrastrable = editor && !estructura && !!a && !sinTh;
        // Recuadros sin relleno ni convenciones de color: solo se resalta el que se está editando
        const editando = menu?.puesto.id === puesto.id && menu?.turno.id === turno.id;
        const fuera = !sinTh && a?.estado === 'ocupado' && a.empleado_id != null && fueraDeTh(a.empleado_id);
        const nombre = a?.estado === 'ocupado' && !sinTh ? nombreDe(a.empleado_id) : '';
        const repetida = esRepetida(a);
        const titulo = [nombre, repetida && a?.empleado_id != null && `Repetido: está en ${(repetidos.get(a.empleado_id) || []).join(' y ')}`, a?.nuevo && 'Nuevo', a?.novedad && `Novedad: ${a.novedad}`, fuera && a?.empleado_id != null && motivoFuera(a.empleado_id)].filter(Boolean).join(' · ');
        return (
            <td key={turno.id} className="p-0 border-b border-r" style={{ background: editando ? '#E4EAF1' : repetida ? '#DBEAFE' : (a?.estado === 'ocupado' && !sinTh && a.marca ? MARCAS.find(m => m.id === a.marca)?.color : undefined) || '#FFFFFF', borderColor: colorDe(turno).base }}>
                <div
                    draggable={arrastrable}
                    onDragStart={() => a && setArrastre({ tipo: 'celda', a })}
                    onDragEnd={() => { setArrastre(null); setSobre(null); }}
                    onDragOver={e => { if (arrastre && editor) { e.preventDefault(); setSobre(k); } }}
                    onDragLeave={() => setSobre(s => (s === k ? null : s))}
                    onDrop={e => { e.preventDefault(); soltar(puesto, turno); }}
                    onClick={e => {
                        if (!editor || estructura || guardando) return;
                        if (porUbicar) { const p = porUbicar; setPorUbicar(null); void colocarPersona(puesto, turno, p.e, p.novedad); return; }
                        setMenu({ puesto, turno, rect: e.currentTarget.getBoundingClientRect() });
                    }}
                    title={titulo || undefined}
                    className={`group h-8 px-2 flex items-center gap-1 text-[14px] leading-none whitespace-nowrap overflow-hidden
                        ${editor && !estructura ? 'cursor-pointer hover:bg-[#F2F5F8] hover:outline hover:outline-1 hover:outline-[#324354] hover:-outline-offset-1' : ''}
                        ${editando ? 'outline outline-2 outline-[#324354] -outline-offset-2' : ''}
                        ${sobre === k ? 'outline outline-2 outline-sky-500 -outline-offset-2' : ''} ${resaltada(a) ? 'outline outline-2 outline-[#324354] -outline-offset-2' : ''} ${repetida && !editando && sobre !== k && !resaltada(a) ? 'outline outline-2 outline-blue-500 -outline-offset-2' : ''}`}>
                    {!a || sinTh ? (editor && !estructura && <Plus className="w-3 h-3 text-slate-400 opacity-0 group-hover:opacity-100 print:hidden" />)
                        : a.estado === 'vacante' ? <span className="w-full text-center font-black text-[#324354] text-[12px] uppercase">Vacante</span>
                        : a.estado === 'vacante_no_activa' ? <span className="w-full text-center font-bold text-slate-500 text-[12px]">Vacante no activa</span>
                        : <>
                            {repetida && <AlertCircle className="w-4 h-4 text-blue-700 shrink-0" aria-label="Persona repetida" />}
                            <span className={`truncate font-semibold ${fuera ? 'text-rose-700 line-through' : repetida ? 'text-blue-800' : 'text-[#324354]'}`}>{nombre}</span>
                            {editor && !estructura && (
                                <button type="button" disabled={guardando} title={`Quitar a ${nombre} de este puesto`} aria-label={`Quitar a ${nombre} de este puesto`}
                                    onClick={e => { e.stopPropagation(); void quitarDeCelda(puesto, turno, a); }}
                                    className={`ml-auto shrink-0 p-1 rounded text-[#d14747] hover:bg-rose-100 print:hidden ${repetida ? '' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'}`}>
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </>}
                </div>
            </td>
        );
    };

    return (
        <div className="max-w-[1800px] mx-auto w-full px-3 sm:px-4 py-3 grid grid-cols-1 gap-3 print:block print:p-0 [print-color-adjust:exact] [-webkit-print-color-adjust:exact]">
            <div className="min-w-0 space-y-2">
                {/* Encabezado y resumen */}
                <div className="bg-white rounded-2xl border border-[#e2ded5] p-3 print:border-0 print:p-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2 print:justify-center">
                        <div className="print:w-full">
                            <h2 className="text-lg font-black text-[#324354] leading-tight print:text-center">{planta.nombre} <span className="text-[11px] font-black text-slate-400">{planta.codigo}</span></h2>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 print:hidden">
                            <div className="relative">
                                <Search className="w-4 h-4 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
                                <input value={buscar} onChange={e => setBuscar(e.target.value)} placeholder="Buscar persona o puesto…" title="Escriba un nombre, un puesto (ej. acabado) o una sección" className="border border-slate-300 rounded-lg pl-7 pr-2 py-1.5 text-sm w-52 outline-none focus:border-[#324354]" />
                            </div>
                            {esq.turnos.length > 1 && !estructura && (
                                <div className="flex items-center rounded-lg border border-slate-300 overflow-hidden text-xs font-black" title="Ver todos los turnos o uno solo (para imprimir o compartir)">
                                    {[null, ...esq.turnos.map(t => t.id)].map((id, k) => (
                                        <button key={id ?? 'todos'} type="button" onClick={() => setVistaTurno(id)} title={id == null ? 'Todos los turnos' : `Turno ${k}${esq.turnos[k - 1]?.horario ? ` · ${esq.turnos[k - 1].horario}` : ''}`}
                                            className={`px-2.5 py-1.5 border-l first:border-l-0 border-slate-300 whitespace-nowrap ${vistaTurno === id ? 'bg-[#324354] text-white' : 'bg-white text-[#324354] hover:bg-slate-50'}`}>
                                            {id == null ? 'Todos' : `T${k}`}
                                        </button>
                                    ))}
                                </div>
                            )}
                            <div className="flex items-center rounded-lg border border-slate-300 overflow-hidden text-xs font-black text-[#324354]">
                                <button type="button" onClick={() => cambiarZoom(-0.1)} disabled={zoom <= ZOOM_MIN} title="Alejar" className="px-2 py-2 hover:bg-slate-50 disabled:opacity-30"><ZoomOut className="w-4 h-4" /></button>
                                <button type="button" onClick={() => setZoom(1)} title="Tamaño normal" className="px-1 w-11 text-center hover:bg-slate-50">{Math.round(zoom * 100)}%</button>
                                <button type="button" onClick={() => cambiarZoom(0.1)} disabled={zoom >= ZOOM_MAX} title="Acercar" className="px-2 py-2 hover:bg-slate-50 disabled:opacity-30"><ZoomIn className="w-4 h-4" /></button>
                                <button type="button" onClick={verCompleto} title="Ver completo (ajustar a la pantalla)" className="px-2 py-2 border-l border-slate-300 hover:bg-slate-50"><Maximize2 className="w-4 h-4" /></button>
                            </div>
                            <button type="button" onClick={recargar} title="Actualizar" className="p-2 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50"><RefreshCw className={`w-4 h-4 ${cargando ? 'animate-spin' : ''}`} /></button>
                            <button type="button" onClick={() => window.print()} title="Imprimir" className="p-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"><Printer className="w-4 h-4" /></button>
                            <button type="button" disabled={descargando} title="Descargar el esquema en Excel"
                                onClick={async () => {
                                    setDescargando(true);
                                    try { await descargarEsquemaExcel({ planta, esq: esqCuenta || esq, turnos: visibles, grupos, colorDe, nombreDe }); }
                                    catch (e: any) { setAviso({ ok: false, texto: `No se pudo descargar el Excel: ${e?.message || e}` }); }
                                    finally { setDescargando(false); }
                                }}
                                className="px-3 py-1.5 rounded-lg border border-[#3b8f50] text-[#3b8f50] text-xs font-black flex items-center gap-1 hover:bg-emerald-50 disabled:opacity-50">
                                {descargando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Descargar Excel
                            </button>
                            {editor && !estructura && (
                                <button type="button" onClick={() => setPegarExcel(true)} title="Actualizar desde Excel (copiar y pegar)"
                                    className="px-3 py-1.5 rounded-lg border border-[#324354] text-[#324354] text-xs font-black flex items-center gap-1 hover:bg-[#324354]/5">
                                    <ClipboardPaste className="w-4 h-4" /> Pegar Excel
                                </button>
                                )}
                                {editor && !estructura && planta.codigo.trim().toUpperCase() === 'MS' && (
                                <button type="button" onClick={() => setPegarWpp(true)} title="Pegar el horario que mandan los supervisores por WhatsApp" aria-label="Pegar horario de WhatsApp"
                                    className="p-1.5 rounded-lg border border-[#25D366] hover:bg-emerald-50">
                                    <IconoWhatsapp className="w-5 h-5" />
                                </button>
                            )}
                            {editor && (
                                <button type="button" onClick={() => setEstructura(v => !v)} title={estructura ? 'Terminar edición' : 'Editar estructura'}
                                    className={`rounded-lg text-xs font-black flex items-center gap-1 ${estructura ? 'px-3 py-1.5 bg-[#324354] text-white' : 'p-2 border border-[#324354] text-[#324354] hover:bg-[#324354]/5'}`}>
                                    <Pencil className="w-4 h-4" />{estructura && ' Terminar edición'}
                                </button>
                            )}
                        </div>
                    </div>

                    {estructura ? (
                        // Barra de edición: solo agregar o editar la estructura (turnos, secciones, puestos y datos de la planta)
                        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-1.5">
                            <span className="text-[10px] font-black uppercase text-amber-800 bg-amber-100 border border-amber-300 rounded px-2 py-0.5">Modo edición</span>
                            <button type="button" onClick={agregarTurno} className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-xs font-black text-[#324354] flex items-center gap-1 hover:bg-slate-50"><Plus className="w-3.5 h-3.5" /> Turno (columna)</button>
                            <button type="button" onClick={agregarSeccion} className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-xs font-black text-[#324354] flex items-center gap-1 hover:bg-slate-50"><Plus className="w-3.5 h-3.5" /> Sección</button>
                            {!esq.secciones.length && (
                                <button type="button" onClick={() => agregarPuesto(null, esq.puestos)} className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-xs font-black text-[#324354] flex items-center gap-1 hover:bg-slate-50"><Plus className="w-3.5 h-3.5" /> Puesto</button>
                            )}
                            <button type="button" onClick={() => setEditItem({ tipo: 'planta' })} className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-xs font-black text-[#324354] flex items-center gap-1 hover:bg-slate-50"><Pencil className="w-3.5 h-3.5" /> Datos de la planta</button>
                            <span className="text-[11px] text-amber-900">Toque el <Pencil className="w-3 h-3 inline -mt-0.5" /> de un turno, sección o puesto para cambiarlo, moverlo o quitarlo.</span>
                        </div>
                    ) : (
                        <div className="flex flex-wrap gap-1.5 print:justify-center">
                            {hoyDistinto && (
                                <Dato t="Hoy cuenta" v={`${realHoy} personas`} sub={metaHoy != null ? `meta ${metaHoy.toLocaleString('es-CO')} pz` : undefined}
                                    titulo="Personal y meta de hoy (semana normal). Los demás datos y la tabla ya incluyen los cambios que rigen desde otro día." />
                            )}
                            {metaFv != null && resumen && (
                                <Dato t="Meta día" v={`${metaFv.toLocaleString('es-CO')} pz`}
                                    titulo={`Meta de piezas del día = personas del esquema × ${PZ_PERSONA_FV.toLocaleString('es-CO')}\n${resumen.real} personas × ${PZ_PERSONA_FV.toLocaleString('es-CO')} = ${(resumen.real * PZ_PERSONA_FV).toLocaleString('es-CO', { maximumFractionDigits: 1 })}\nNo cuenta el supervisor ni los puestos que no suman al personal.`} />
                            )}
                            {metaMs && (
                                <Dato t="Meta día" v={`${metaMs.meta.toLocaleString('es-CO')} pz`} sub={`${metaMs.kilos.toLocaleString('es-CO')} kg`}
                                    titulo={`Meta de lunes a viernes con el personal del esquema (igual que el Informe de Turno):\nOBJ PHH ${metaMs.objPhh} × Σ personas × horas del turno\n${metaMs.detalle}\nKilos = piezas × ${metaMs.factorKg}\nNo cuentan los nuevos ni quienes tienen novedad en su celda.`} />
                            )}
                            <Dato t="Real" v={resumen.real} sub={`${resumen.enEsquema} + ${resumen.conNovedad} nov.`} />
                            <Dato t="Vacantes" v={resumen.vacantes} tono={resumen.vacantes ? 'malo' : 'normal'} />
                            <Dato t="Nuevos" v={resumen.nuevos} />
                            <Dato t="Críticos sin cubrir" v={resumen.criticosSinCubrir} tono={resumen.criticosSinCubrir ? 'malo' : 'normal'} />
                            {repetidos.size > 0 && (
                                <Dato t="Repetidos" v={repetidos.size} tono="repetido" activo={verRepetidos} titulo="Personas que están en más de una celda o también en Novedades"
                                    sub={verRepetidos ? 'ver todo' : 'ver solo repetidos'} onClick={() => setSoloRepetidos(v => !v)} />
                            )}
                        </div>
                    )}
                </div>

                {editor && (
                    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#e2ded5] bg-white px-3 py-1.5 text-xs text-[#324354] print:hidden">
                        <span className="font-black">Los cambios rigen desde:</span>
                        <div className="flex rounded-lg border border-slate-300 overflow-hidden font-black">
                            {([['hoy', 'Hoy'], ['manana', 'Mañana']] as const).map(([v, t]) => (
                                <button key={v} type="button" onClick={() => setVigencia(v)} className={`px-3 py-1 border-l first:border-l-0 border-slate-300 ${vigencia === v ? 'bg-[#324354] text-white' : 'bg-white hover:bg-slate-50'}`}>{t}</button>
                            ))}
                        </div>
                        <input type="date" min={hoyEsquema()} value={fechaVigencia(vigencia)} title="Otra fecha"
                            onChange={e => { const f = e.target.value; if (f) setVigencia(f <= hoyEsquema() ? 'hoy' : f === mananaEsquema() ? 'manana' : f); }}
                            className="border border-slate-300 rounded-lg px-2 py-1 font-bold outline-none focus:border-[#324354]" />
                        <span className="text-slate-500 font-semibold">{vigencia === 'hoy' ? 'Cambian la meta y el personal de hoy.' : 'La meta y el personal de hoy quedan como están.'}</span>
                        {rotaHoy(planta.codigo) && <span className="font-black text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-0.5">Lunes: rota el personal; la meta de hoy y el informe de turno se actualizan con estos cambios.</span>}
                    </div>
                )}
                {aviso && (
                    <p className={`text-xs font-bold rounded-lg px-3 py-1.5 print:hidden ${aviso.ok ? 'text-emerald-800 bg-emerald-50 border border-emerald-200' : 'text-rose-800 bg-rose-50 border border-rose-200'}`}>{aviso.texto}</p>
                )}
                <div ref={contRef} className="w-full">
                <div ref={tablaRef} className="bg-white rounded-2xl border border-[#e2ded5] overflow-x-auto mx-auto print:border-0 print:overflow-visible print:flex print:justify-center [zoom:var(--zoom-esquema)] print:[zoom:1] print:!w-auto"
                    style={{ ['--zoom-esquema' as string]: zoom, ...(anchoCont ? { width: anchoCont } : {}) } as React.CSSProperties}>
                    <table className={`w-full border-separate border-spacing-0 text-sm table-fixed ${visibles.length === 1 && !estructura ? 'max-w-[860px] mx-auto' : 'min-w-[640px]'}`}>
                        <thead>
                            <tr>
                                <th className={`text-left px-2 py-1 text-[13px] font-black uppercase tracking-wider text-white sticky left-0 bg-[#324354] z-10 w-[230px]`}>Puesto</th>
                                {visibles.map((t, i) => (
                                    <th key={t.id} className="text-center px-2 py-1 align-middle text-[#324354] border-l border-white" style={{ background: colorDe(t).base }}>
                                        <div className="relative">
                                            {/* Encabezado: Turno 1, 2, 3… (el nombre interno queda en el título) y el horario resaltado */}
                                            <span className="block text-[13px] font-black uppercase leading-tight" title={t.nombre}>Turno {numTurno(t)} <span className="font-bold text-[#324354]/70 normal-case">· {conteoTurno(t)}{t.id === esq.turnos[0]?.id && resumen.conNovedad > 0 ? ` + ${resumen.conNovedad} nov.` : ''}</span></span>
                                            {/* Si el horario cambia por sección (ej. "MBL … · CEFI …"), cada parte va en su renglón */}
                                            {(t.horario || 'Sin horario').split(' · ').map((h, k) => (
                                                <span key={k} className="block text-[14px] font-black text-[#324354] leading-tight whitespace-nowrap">{h}</span>
                                            ))}
                                            {estructura && (
                                                <button type="button" title={`Editar ${t.nombre}`} onClick={() => setEditItem({ tipo: 'turno', t, i })}
                                                    className="absolute -right-1 top-1/2 -translate-y-1/2 p-1 rounded-md bg-white/70 text-[#324354] hover:bg-white shadow-sm"><Pencil className="w-3.5 h-3.5" /></button>
                                            )}
                                        </div>
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {grupos.map(({ seccion, puestos: todos }, gi) => { const puestos = estructura ? todos : todos.filter(p => filaVisible(p, seccion)); return (!puestos.length ? null :
                                <React.Fragment key={seccion?.id ?? 'sin'}>
                                    <tr className={puestos.some(conPersonal) ? '' : 'print:hidden'}>
                                        <td colSpan={visibles.length + 1} className="px-2 py-0.5 bg-[#e2ded5] text-[#324354]">
                                            <div className="flex items-center gap-2">
                                                <span className="text-[13px] font-black uppercase tracking-wider">{seccion?.nombre || 'Sin sección'}</span>
                                                {estructura && (
                                                    <>
                                                        {seccion && (
                                                            <button type="button" title={`Editar sección ${seccion.nombre}`} onClick={() => setEditItem({ tipo: 'seccion', s: seccion, puestos, gi })}
                                                                className="p-0.5 rounded text-[#324354] hover:bg-white/60"><Pencil className="w-3.5 h-3.5" /></button>
                                                        )}
                                                        <button type="button" onClick={() => agregarPuesto(seccion, puestos)} className="text-[11px] font-black text-[#324354] hover:underline flex items-center gap-0.5"><Plus className="w-3.5 h-3.5" /> Puesto</button>
                                                    </>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                    {puestos.map(p => { const pi = todos.indexOf(p); return (
                                        <tr key={p.id} className={`group/fila ${conPersonal(p) ? '' : 'print:hidden'}`}>
                                            <td className="border-b border-r border-[#e2ded5] sticky left-0 bg-white z-[1] align-middle px-2 p-0">
                                                <span className="h-8 flex items-center gap-1 text-[13px] font-bold text-slate-700 uppercase whitespace-nowrap overflow-hidden" title={p.nombre}>
                                                    {p.critico && <Star className="w-3 h-3 text-[#d14747] fill-[#d14747] shrink-0" aria-label="Puesto crítico" />}
                                                    <span className="truncate">{p.nombre}</span>
                                                    {!p.cuenta_fte && <span className="text-[9px] font-black text-slate-400 shrink-0" title="No suma al personal real">· no FTE</span>}
                                                    {estructura ? (
                                                        <button type="button" title={`Editar puesto ${p.nombre}`} onClick={() => setEditItem({ tipo: 'puesto', p, puestos, pi })}
                                                            className="ml-auto p-0.5 rounded text-[#324354] hover:bg-slate-100 shrink-0 print:hidden"><Pencil className="w-3.5 h-3.5" /></button>
                                                    ) : editor && (
                                                        <span className="ml-auto hidden group-hover/fila:flex items-center gap-0.5 shrink-0 bg-white pl-1 print:!hidden">
                                                            <button type="button" title="Agregar fila debajo" disabled={guardando} onClick={() => agregarFila(p, puestos)} className="p-0.5 rounded text-[#324354] hover:bg-slate-100"><Plus className="w-3.5 h-3.5" /></button>
                                                            {filaVacia(p) && <button type="button" title="Suprimir fila vacía" disabled={guardando} onClick={() => suprimirFila(p)} className="p-0.5 rounded text-rose-600 hover:bg-rose-50"><Trash2 className="w-3.5 h-3.5" /></button>}
                                                        </span>
                                                    )}
                                                </span>
                                            </td>
                                            {visibles.map(t => celda(p, t))}
                                        </tr>
                                    ); })}
                                </React.Fragment>
                            ); })}
                            {!estructura && (q || verRepetidos) && !grupos.some(g => g.puestos.some(p => filaVisible(p, g.seccion))) && (
                                <tr><td colSpan={visibles.length + 1} className="px-3 py-6 text-center text-sm text-slate-400">Ningún puesto ni persona coincide con “{buscar.trim()}”.</td></tr>
                            )}
                            {!esq.puestos.length && !estructura && (
                                <tr><td colSpan={visibles.length + 1} className="px-3 py-8 text-center text-sm text-slate-400">Esta planta aún no tiene puestos. {editor ? 'Use “Editar estructura” para crear secciones, turnos y puestos.' : ''}</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
                </div>
                {/* Colores con que se resalta al personal (también salen al imprimir) */}
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-slate-600 print:justify-center">
                    {MARCAS.map(m => <span key={m.id} className="flex items-center gap-1.5"><span className="w-3.5 h-3.5 rounded-sm border" style={{ background: m.color, borderColor: m.borde }} />{m.nombre}</span>)}
                </div>
                {editor && !estructura && (
                    <p className="text-[10px] text-slate-500 print:hidden">Clic en una celda para elegir persona, vacante o color · arrastre para mover · pase el mouse sobre un puesto para <b>+ agregar fila</b> o suprimir una fila vacía.</p>
                )}
            </div>

            {/* Paneles debajo del esquema (novedades, sin ubicar, revisar y últimos cambios) */}
            <aside className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 items-start print:hidden">

                {/* Personal con novedades */}
                <div className="bg-white rounded-2xl border border-[#e2ded5] p-3">
                    <div className="flex items-center justify-between gap-2">
                        <button type="button" onClick={() => setVerNovedades(v => !v)} className="flex items-center gap-1 text-xs font-black text-[#324354] uppercase tracking-wider hover:underline">
                            <ChevronDown className={`w-4 h-4 transition-transform ${verNovedades ? '' : '-rotate-90'}`} /> Personal con novedades ({(esqCuenta || esq).novedades.length})
                        </button>
                        {verNovedades && editor && !nuevaNovedad && <button type="button" onClick={() => setNuevaNovedad(true)} className="text-[11px] font-black text-[#324354] hover:underline flex items-center gap-0.5 print:hidden"><Plus className="w-3.5 h-3.5" /> Agregar</button>}
                    </div>
                    {verNovedades && nuevaNovedad && (
                        <div className="my-2 p-2 rounded-xl bg-[#F6F3EE] print:hidden">
                            <BuscadorPersona empleados={empleados} plantaTh={planta.planta_th} ubicacion={ubicacion} onElegir={async per => {
                                const ok = await pasarANovedades(per.id, per.nombre);
                                if (ok) setNuevaNovedad(false);
                            }} />
                            <button type="button" onClick={() => setNuevaNovedad(false)} className="mt-1 text-[11px] font-bold text-slate-500 hover:underline">Cancelar</button>
                        </div>
                    )}
                    {verNovedades && <div className="divide-y divide-slate-100 mt-1">
                        {(esqCuenta || esq).novedades.map(n => <FilaNovedad key={n.id} n={n} nombre={nombreDe(n.empleado_id)} editor={editor} fuera={fueraDeTh(n.empleado_id)}
                            elegida={porUbicar?.novedad?.id === n.id}
                            onUbicar={() => { const e = personas.get(n.empleado_id) || { id: n.empleado_id, nombre: nombreDe(n.empleado_id), cargo: null, planta: null, activo: true }; setPorUbicar(p => (p?.novedad?.id === n.id ? null : { e, novedad: n })); }}
                            onArrastrar={() => { const e = personas.get(n.empleado_id) || { id: n.empleado_id, nombre: nombreDe(n.empleado_id), cargo: null, planta: null, activo: true }; setArrastre({ tipo: 'empleado', e, novedad: n }); }}
                            onSoltar={() => { setArrastre(null); setSobre(null); }}
                            onGuardar={c => hacer(() => guardarNovedad(planta.id, { id: n.id, empleado_id: n.empleado_id, cuenta_fte: c.cuenta_fte ?? n.cuenta_fte, observacion: c.observacion ?? n.observacion ?? '' }, nombreDe(n.empleado_id), email))}
                            onQuitar={() => confirm(`¿Quitar a ${nombreDe(n.empleado_id)} de novedades?`) && hacer(() => quitarNovedad(planta.id, n, nombreDe(n.empleado_id), email))} />)}
                        {!esq.novedades.length && <p className="text-xs text-slate-400 py-2">Sin novedades.</p>}
                    </div>}
                </div>

                {/* Activos en TH sin ubicar */}
                <div className="bg-white rounded-2xl border border-[#e2ded5] p-3 print:hidden">
                    <button type="button" onClick={() => setVerSinUbicar(v => !v)} className="text-xs font-black text-[#324354] uppercase tracking-wider flex items-center gap-1 hover:underline">
                        <ChevronDown className={`w-4 h-4 transition-transform ${verSinUbicar ? '' : '-rotate-90'}`} /><UserPlus className="w-4 h-4" /> Sin ubicar ({sinUbicar.length})
                    </button>
                    {verSinUbicar && <>
                    <p className="text-[10px] text-slate-500 mt-1 mb-1.5">Activos en Talento Humano ({planta.planta_th || 'sin planta TH'}) que no están en el esquema.{editor ? ' Arrástrelos a una celda.' : ''}</p>
                    {errorEmpleados && <p className="text-[11px] font-bold text-rose-700">{errorEmpleados}</p>}
                    <div className="max-h-56 overflow-y-auto space-y-1">
                        {sinUbicar.map(e => (
                            <div key={e.id} draggable={editor} onDragStart={() => setArrastre({ tipo: 'empleado', e })} onDragEnd={() => { setArrastre(null); setSobre(null); }}
                                onClick={() => editor && setPorUbicar(p => (p?.e.id === e.id ? null : { e }))} title={editor ? 'Toque y luego toque la celda donde va (o arrástrelo)' : undefined}
                                className={`px-2 py-1 rounded-md border select-none ${porUbicar?.e.id === e.id ? 'border-[#324354] bg-[#E4EAF1] ring-2 ring-[#324354]' : 'border-slate-200 bg-slate-50'} ${editor ? 'cursor-pointer hover:border-[#324354]' : ''}`}>
                                <span className="block text-[12px] font-bold text-[#324354] leading-tight">{e.nombre}</span>
                                <span className="block text-[10px] text-slate-500 leading-tight">{e.cargo}</span>
                            </div>
                        ))}
                        {!sinUbicar.length && !errorEmpleados && <p className="text-xs text-slate-400">Todo el personal activo está ubicado.</p>}
                    </div>
                    </>}
                </div>

                {/* Personas del esquema que ya no están activas en TH */}
                {noActivos.length > 0 && (
                    <div className="bg-white rounded-2xl border border-rose-200 p-3 print:hidden">
                        <h3 className="text-xs font-black text-rose-700 uppercase tracking-wider mb-1 flex items-center gap-1.5"><Users className="w-4 h-4" /> Revisar en Talento Humano ({noActivos.length})</h3>
                        <p className="text-[10px] text-slate-500 mb-1.5">Están en el esquema pero no aparecen activas en TH (retiro, o nombre sin vincular).</p>
                        <div className="space-y-1">
                            {noActivos.map((x, i) => (
                                <div key={i} className="text-[11px] leading-tight"><span className="font-bold text-[#324354]">{x.nombre}</span><span className="block text-slate-500">{x.donde}</span></div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Historial */}
                <details className="bg-white rounded-2xl border border-[#e2ded5] p-3 print:hidden">
                    <summary className="text-xs font-black text-[#324354] uppercase tracking-wider cursor-pointer flex items-center gap-1.5"><History className="w-4 h-4" /> Últimos cambios <ChevronDown className="w-3.5 h-3.5" /></summary>
                    <div className="mt-2 space-y-1.5 max-h-72 overflow-y-auto">
                        {esq.historial.map(h => (
                            <div key={h.id} className="text-[11px] leading-tight border-b border-slate-100 pb-1">
                                <span className="text-slate-700">{h.detalle}</span>
                                <span className="block text-[10px] text-slate-400">{new Date(h.created_at).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' })} · {h.usuario_email || '—'}</span>
                            </div>
                        ))}
                        {!esq.historial.length && <p className="text-xs text-slate-400">Sin cambios registrados.</p>}
                    </div>
                </details>
            </aside>

            {menu && (
                <MenuCelda
                    rect={menu.rect}
                    actual={celdas.get(clave(menu.puesto.id, menu.turno.id)) || null}
                    personal={personalPlanta}
                    todos={empleados}
                    ubicacion={ubicacion}
                    onPersona={persona => elegirDelMenu({ persona })}
                    onEstado={estado => elegirDelMenu({ estado: estado === 'vacante_no_activa' ? 'vacante_no_activa' : 'vacante' })}
                    onVaciar={() => elegirDelMenu({ vaciar: true })}
                    onNovedad={() => {
                        const a = celdas.get(clave(menu.puesto.id, menu.turno.id));
                        setMenu(null);
                        if (a?.empleado_id != null) void pasarANovedades(a.empleado_id, nombreDe(a.empleado_id));
                    }}
                    onDetalle={() => { setCeldaAbierta({ puesto: menu.puesto, turno: menu.turno }); setMenu(null); }}
                    onMarca={m => {
                        const a = celdas.get(clave(menu.puesto.id, menu.turno.id));
                        setMenu(null);
                        if (a) void hacer(() => guardarMarca(planta.id, a, m, `${nombreDe(a.empleado_id)} (${menu.puesto.nombre} · ${menu.turno.nombre}): ${m ? MARCAS.find(x => x.id === m)!.nombre : 'sin color'}`, email));
                    }}
                    onCerrar={cerrarMenu}
                />
            )}
            {celdaAbierta && (
                <EditorCelda
                    puesto={celdaAbierta.puesto}
                    turno={celdaAbierta.turno}
                    actual={celdas.get(clave(celdaAbierta.puesto.id, celdaAbierta.turno.id)) || null}
                    nombreActual={nombreDe(celdas.get(clave(celdaAbierta.puesto.id, celdaAbierta.turno.id))?.empleado_id ?? null)}
                    empleados={empleados}
                    plantaTh={planta.planta_th}
                    ubicacion={ubicacion}
                    guardando={guardando}
                    onGuardar={guardarContenido}
                    onCerrar={() => setCeldaAbierta(null)}
                />
            )}
            {porUbicar && (
                <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[120] bg-[#324354] text-white rounded-xl shadow-2xl px-4 py-2.5 flex items-center gap-3 text-sm print:hidden">
                    <span>Toque la celda donde va <b>{porUbicar.e.nombre}</b></span>
                    <button type="button" onClick={() => setPorUbicar(null)} className="px-2 py-0.5 rounded-md bg-white/15 hover:bg-white/25 text-xs font-bold">Cancelar</button>
                </div>
            )}
            {editItem && (
                <EditarEstructuraModal
                    key={editItem.tipo + ('t' in editItem ? editItem.t?.id : 's' in editItem ? editItem.s?.id : 'p' in editItem ? editItem.p?.id : '')}
                    tipo={editItem.tipo}
                    nuevo={editItem.tipo !== 'planta' && !('t' in editItem ? editItem.t : 's' in editItem ? editItem.s : 'p' in editItem ? editItem.p : null)}
                    secciones={esq.secciones}
                    inicial={
                        editItem.tipo === 'turno' ? { nombre: editItem.t?.nombre || '', horario: editItem.t?.horario || '' }
                        : editItem.tipo === 'seccion' ? { nombre: editItem.s?.nombre || '' }
                        : editItem.tipo === 'puesto' ? (editItem.p
                            ? { nombre: editItem.p.nombre, critico: editItem.p.critico, cuenta_fte: editItem.p.cuenta_fte, seccion_id: editItem.p.seccion_id ?? null }
                            : { nombre: '', critico: false, cuenta_fte: true, seccion_id: editItem.seccion?.id ?? null })
                        : { nombre: planta.nombre, nota: planta.nota || '', planta_th: planta.planta_th || '' }
                    }
                    puedeAntes={editItem.tipo === 'turno' ? (editItem.i ?? 0) > 0 : editItem.tipo === 'seccion' ? (editItem.gi ?? 0) > 0 : editItem.tipo === 'puesto' ? (editItem.pi ?? 0) > 0 : false}
                    puedeDespues={editItem.tipo === 'turno' ? (editItem.i ?? 0) < esq.turnos.length - 1
                        : editItem.tipo === 'seccion' ? (editItem.gi ?? 0) < esq.secciones.length - 1
                        : editItem.tipo === 'puesto' ? (editItem.pi ?? 0) < editItem.puestos.length - 1 : false}
                    onMover={editItem.tipo === 'planta' ? undefined : d => {
                        const it = editItem;
                        setEditItem(null);
                        if (it.tipo === 'turno' && it.i != null) mover('esquema_turnos', esq.turnos, it.i, d);
                        else if (it.tipo === 'seccion' && it.gi != null) mover('esquema_secciones', esq.secciones, it.gi, d);
                        else if (it.tipo === 'puesto' && it.pi != null) mover('esquema_puestos', it.puestos, it.pi, d);
                    }}
                    onQuitar={editItem.tipo === 'planta' ? undefined : () => {
                        const it = editItem;
                        setEditItem(null);
                        if (it.tipo === 'turno' && it.t) quitarTurno(it.t);
                        else if (it.tipo === 'seccion' && it.s) quitarSeccion(it.s, it.puestos || []);
                        else if (it.tipo === 'puesto' && it.p) quitarPuesto(it.p);
                    }}
                    onGuardar={guardarEstructura}
                    onCerrar={cerrarEdit}
                />
            )}
            {pegarWpp && (
                <PegarWhatsappModal planta={planta} esq={esq} empleados={empleados} email={email} nombreDe={nombreDe}
                    onCerrar={() => setPegarWpp(false)}
                    onAplicado={t => { setPegarWpp(false); setAviso({ ok: true, texto: t }); recargar(); }} />
            )}
            {pegarExcel && (
                <PegarExcelModal planta={planta} esq={esq} empleados={empleados} email={email} nombreDe={nombreDe}
                    onCerrar={() => setPegarExcel(false)}
                    onEstructura={recargar}
                    onAplicado={t => { setPegarExcel(false); setAviso({ ok: true, texto: t }); recargar(); }} />
            )}
        </div>
    );
}

function FilaNovedad({ n, nombre, editor, fuera, elegida, onUbicar, onArrastrar, onSoltar, onGuardar, onQuitar }: {
    n: Novedad; nombre: string; editor: boolean; fuera: boolean; elegida: boolean;
    onUbicar: () => void; onArrastrar: () => void; onSoltar: () => void;
    onGuardar: (c: { observacion?: string; cuenta_fte?: boolean }) => void;
    onQuitar: () => void;
}) {
    return (
        <div className={`py-1.5 ${elegida ? 'bg-[#E4EAF1] -mx-1 px-1 rounded-md ring-2 ring-[#324354]' : ''}`}>
            <div className="flex items-start justify-between gap-2">
                <span draggable={editor} onDragStart={onArrastrar} onDragEnd={onSoltar} onClick={() => editor && onUbicar()}
                    title={editor ? 'Toque y luego toque la celda donde va (o arrástrelo)' : undefined}
                    className={`text-[12px] font-bold leading-tight select-none ${editor ? 'cursor-pointer hover:underline' : ''} ${fuera ? 'text-rose-700' : 'text-[#324354]'}`}>{nombre}</span>
                {editor && <BotonIcono titulo="Quitar de novedades" peligro onClick={onQuitar}><Trash2 className="w-3.5 h-3.5" /></BotonIcono>}
            </div>
            {editor ? (
                <div className="flex items-center gap-2 mt-0.5">
                    <TextoEditable valor={n.observacion || ''} placeholder="Observación" className="!text-[11px] !font-medium !py-0.5" onGuardar={v => onGuardar({ observacion: v })} />
                    <label className="flex items-center gap-1 text-[10px] font-bold text-slate-600 shrink-0" title="Suma al personal real">
                        <input type="checkbox" checked={n.cuenta_fte} onChange={e => onGuardar({ cuenta_fte: e.target.checked })} className="accent-[#324354]" /> FTE
                    </label>
                </div>
            ) : (
                <span className="block text-[11px] text-slate-500 leading-tight">{n.observacion || 'Sin observación'}{!n.cuenta_fte && ' · no suma al real'}</span>
            )}
        </div>
    );
}
