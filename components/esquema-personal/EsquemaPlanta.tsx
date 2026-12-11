'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    AlertTriangle, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronDown, ClipboardPaste, History, Loader2, Pencil, Plus, Printer,
    Maximize2, RefreshCw, Search, Star, Trash2, UserPlus, Users, ZoomIn, ZoomOut
} from 'lucide-react';
import EditorCelda, { BuscadorPersona } from './EditorCelda';
import MenuCelda from './MenuCelda';
import PegarExcelModal from './PegarExcelModal';
import {
    Asignacion, ContenidoCelda, Empleado, Esquema, Novedad, PlantaEsquema, Puesto, Seccion, Turno,
    cargarEmpleadosPorId, cargarEsquema, crearEstructura, editarEstructura, guardarCelda, guardarNovedad, intercambiarOrden,
    guardarMarca, liberarEnOtrasPlantas, MARCAS, moverCelda, quitarNovedad, resumenEsquema, ubicacionesEnOtrasPlantas
} from '@/lib/esquema-personal';

const etiqueta = 'text-[10px] font-black text-slate-500 uppercase tracking-wider block mb-1';
const campo = 'w-full border border-slate-300 rounded-lg px-2 py-1 text-sm font-bold text-[#324354] outline-none focus:border-[#324354] bg-white';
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
function Dato({ t, v, sub, tono = 'normal' }: { t: string; v: React.ReactNode; sub?: string; tono?: 'normal' | 'malo' | 'bueno' }) {
    const color = tono === 'malo' ? 'text-[#d14747]' : tono === 'bueno' ? 'text-emerald-700' : 'text-[#324354]';
    return (
        <div className="flex items-baseline gap-1.5 bg-[#F6F3EE] rounded-lg px-2.5 py-1">
            <span className="text-[10px] font-black uppercase text-slate-500 whitespace-nowrap">{t}</span>
            <span className={`text-base font-black leading-none ${color}`}>{v}</span>
            {sub && <span className="text-[10px] text-slate-500 whitespace-nowrap">{sub}</span>}
        </div>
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
    const [estructura, setEstructura] = useState(false);
    const [celdaAbierta, setCeldaAbierta] = useState<{ puesto: Puesto; turno: Turno } | null>(null);
    const [menu, setMenu] = useState<{ puesto: Puesto; turno: Turno; rect: DOMRect } | null>(null);
    const cerrarMenu = useCallback(() => setMenu(null), []);
    const [guardando, setGuardando] = useState(false);
    const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
    const [buscar, setBuscar] = useState('');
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
        return () => { vivo = false; };
    }, [planta.id, recarga]);

    const recargar = useCallback(() => setRecarga(n => n + 1), []);

    // Ejecuta un cambio, avisa el resultado y vuelve a leer el esquema
    const hacer = useCallback(async (fn: () => Promise<unknown>, ok?: string) => {
        setGuardando(true);
        setAviso(null);
        try {
            await fn();
            if (ok) setAviso({ ok: true, texto: ok });
            recargar();
            return true;
        } catch (e) {
            setAviso({ ok: false, texto: (e as Error)?.message || 'No se pudo guardar el cambio' });
            return false;
        } finally {
            setGuardando(false);
        }
    }, [recargar]);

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
    useEffect(() => {
        if (!esq || !empleados.length) return;
        const ids = [...new Set([...esq.asignaciones.map(a => a.empleado_id), ...esq.novedades.map(n => n.empleado_id)])]
            .filter((id): id is number => id != null && !activosTh.has(id));
        cargarEmpleadosPorId(ids).then(setOtros).catch(() => setOtros([]));
    }, [esq, empleados.length, activosTh]);
    const personas = useMemo(() => new Map([...otros, ...empleados].map(e => [e.id, e])), [otros, empleados]);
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
            if (a.estado !== 'ocupado' || a.empleado_id == null || activosTh.has(a.empleado_id)) return;
            l.push({ nombre: nombreDe(a.empleado_id), donde: `${puestoPorId.get(a.puesto_id)?.nombre} · ${turnoPorId.get(a.turno_id)?.nombre} · ${motivoFuera(a.empleado_id)}` });
        });
        esq.novedades.forEach(n => { if (!activosTh.has(n.empleado_id)) l.push({ nombre: nombreDe(n.empleado_id), donde: `Novedades · ${motivoFuera(n.empleado_id)}` }); });
        return l;
    }, [esq, empleados.length, activosTh, puestoPorId, turnoPorId, nombreDe, motivoFuera]);

    const resumen = esq ? resumenEsquema(planta, esq) : null;
    const q = sinTildes(buscar.trim());
    const resaltada = (a?: Asignacion) => !!q && a?.empleado_id != null && sinTildes(nombreDe(a.empleado_id)).includes(q);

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
            if (novedad) await quitarNovedad(planta.id, novedad, e.nombre, email);
        }, `${e.nombre} quedó en ${puesto.nombre} · ${turno.nombre}${novedad ? ' (salió de novedades)' : ''}.`);
    };

    const guardarContenido = async (c: ContenidoCelda | null) => {
        if (!celdaAbierta) return;
        if (c?.estado === 'ocupado' && c.empleado && !(await traerDeOtraPlanta(c.empleado.id, c.empleado.nombre))) return;
        const actual = celdas.get(clave(celdaAbierta.puesto.id, celdaAbierta.turno.id)) || null;
        const ok = await hacer(() => guardarCelda(planta.id, celdaAbierta.puesto, celdaAbierta.turno, actual, c, email, nombreDe(actual?.empleado_id ?? null)));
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

    const agregarSeccion = () => {
        const nombre = prompt('Nombre de la sección (ej. Óvalo 3):')?.trim();
        if (nombre && esq) hacer(() => crearEstructura(planta.id, 'esquema_secciones', { planta_id: planta.id, nombre, orden: siguienteOrden(esq.secciones) }, email), `Sección ${nombre} creada.`);
    };
    const agregarTurno = () => {
        const nombre = prompt('Nombre del turno (ej. Turno noche):')?.trim();
        if (!nombre || !esq) return;
        const horario = prompt('Horario (ej. L-V 10:00 p.m. - 6:00 a.m.):')?.trim() || null;
        hacer(() => crearEstructura(planta.id, 'esquema_turnos', { planta_id: planta.id, nombre, horario, orden: siguienteOrden(esq.turnos) }, email), `Turno ${nombre} creado.`);
    };
    const agregarPuesto = (seccion: Seccion | null, puestos: Puesto[]) => {
        const nombre = prompt(`Nombre del puesto${seccion ? ` en ${seccion.nombre}` : ''}:`)?.trim();
        if (nombre) hacer(() => crearEstructura(planta.id, 'esquema_puestos', { planta_id: planta.id, seccion_id: seccion?.id ?? null, nombre, orden: siguienteOrden(puestos) }, email), `Puesto ${nombre} creado.`);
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
    const conteoTurno = (t: Turno) => esq.asignaciones.filter(a => a.turno_id === t.id && a.estado === 'ocupado').length;

    // Celda como en el Excel: una línea, con relleno según el estado
    const celda = (puesto: Puesto, turno: Turno) => {
        const k = clave(puesto.id, turno.id);
        const a = celdas.get(k);
        const arrastrable = editor && !estructura && !!a;
        // Recuadros sin relleno ni convenciones de color: solo se resalta el que se está editando
        const editando = menu?.puesto.id === puesto.id && menu?.turno.id === turno.id;
        const fuera = a?.estado === 'ocupado' && a.empleado_id != null && fueraDeTh(a.empleado_id);
        const nombre = a?.estado === 'ocupado' ? nombreDe(a.empleado_id) : '';
        const titulo = [nombre, a?.nuevo && 'Nuevo', a?.novedad && `Novedad: ${a.novedad}`, fuera && a?.empleado_id != null && motivoFuera(a.empleado_id)].filter(Boolean).join(' · ');
        return (
            <td key={turno.id} className="p-0 border-b border-r" style={{ background: editando ? '#E4EAF1' : (a?.estado === 'ocupado' && a.marca ? MARCAS.find(m => m.id === a.marca)?.color : undefined) || '#FFFFFF', borderColor: colorDe(turno).base }}>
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
                        ${sobre === k ? 'outline outline-2 outline-sky-500 -outline-offset-2' : ''} ${resaltada(a) ? 'outline outline-2 outline-[#324354] -outline-offset-2' : ''}`}>
                    {!a ? (editor && !estructura && <Plus className="w-3 h-3 text-slate-400 opacity-0 group-hover:opacity-100 print:hidden" />)
                        : a.estado === 'vacante' ? <span className="w-full text-center font-black text-[#324354] text-[12px] uppercase">Vacante</span>
                        : a.estado === 'vacante_no_activa' ? <span className="w-full text-center font-bold text-slate-500 text-[12px]">Vacante no activa</span>
                        : <>
                            <span className={`truncate font-semibold ${fuera ? 'text-rose-700 line-through' : 'text-[#324354]'}`}>{nombre}</span>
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
                                <input value={buscar} onChange={e => setBuscar(e.target.value)} placeholder="Buscar persona…" className="border border-slate-300 rounded-lg pl-7 pr-2 py-1.5 text-sm w-44 outline-none focus:border-[#324354]" />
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
                            {editor && !estructura && (
                                <button type="button" onClick={() => setPegarExcel(true)} title="Actualizar desde Excel (copiar y pegar)"
                                    className="px-3 py-1.5 rounded-lg border border-[#324354] text-[#324354] text-xs font-black flex items-center gap-1 hover:bg-[#324354]/5">
                                    <ClipboardPaste className="w-4 h-4" /> Excel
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
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                            <div className="col-span-2"><label className={etiqueta}>Nota (comentarios)</label><TextoEditable valor={planta.nota || ''} onGuardar={v => editarPlanta({ nota: v || null }, 'Editó la nota de la planta')} /></div>
                            <div className="col-span-2"><label className={etiqueta}>Nombre de la planta</label><TextoEditable valor={planta.nombre} onGuardar={v => v && editarPlanta({ nombre: v }, `Nombre de la planta: ${v}`)} /></div>
                            <div className="col-span-2"><label className={etiqueta} title="Valor de la columna planta en Talento Humano">Planta en Talento Humano</label><TextoEditable valor={planta.planta_th || ''} placeholder="Ej. Marmol sintetico, Marmol (Calidad)" onGuardar={v => editarPlanta({ planta_th: v || null }, `Planta en TH: ${v || '-'}`)} /></div>
                        </div>
                    ) : (
                        <div className="flex flex-wrap gap-1.5 print:justify-center">
                            <Dato t="Real" v={resumen.real} sub={`${resumen.enEsquema} + ${resumen.conNovedad} nov.`} />
                            <Dato t="Vacantes" v={resumen.vacantes} tono={resumen.vacantes ? 'malo' : 'normal'} />
                            <Dato t="Nuevos" v={resumen.nuevos} />
                            <Dato t="Críticos sin cubrir" v={resumen.criticosSinCubrir} tono={resumen.criticosSinCubrir ? 'malo' : 'normal'} />
                        </div>
                    )}
                </div>

                {aviso && (
                    <p className={`text-xs font-bold rounded-lg px-3 py-1.5 print:hidden ${aviso.ok ? 'text-emerald-800 bg-emerald-50 border border-emerald-200' : 'text-rose-800 bg-rose-50 border border-rose-200'}`}>{aviso.texto}</p>
                )}
                <div ref={contRef} className="w-full">
                <div ref={tablaRef} className="bg-white rounded-2xl border border-[#e2ded5] overflow-x-auto mx-auto print:border-0 print:overflow-visible print:flex print:justify-center [zoom:var(--zoom-esquema)] print:[zoom:1] print:!w-auto"
                    style={{ ['--zoom-esquema' as string]: zoom, ...(anchoCont ? { width: anchoCont } : {}) } as React.CSSProperties}>
                    <table className={`w-full border-separate border-spacing-0 text-sm table-fixed ${visibles.length === 1 && !estructura ? 'max-w-[860px] mx-auto' : 'min-w-[640px]'}`}>
                        <thead>
                            <tr>
                                <th className={`text-left px-2 py-1 text-[13px] font-black uppercase tracking-wider text-white sticky left-0 bg-[#324354] z-10 ${estructura ? 'w-[300px]' : 'w-[230px]'}`}>Puesto</th>
                                {visibles.map((t, i) => (
                                    <th key={t.id} className="text-center px-2 py-1 align-middle text-[#324354] border-l border-white" style={{ background: colorDe(t).base }}>
                                        {estructura ? (
                                            <div className="space-y-1">
                                                <TextoEditable valor={t.nombre} className="!text-xs" onGuardar={v => v && hacer(() => editarEstructura(planta.id, 'esquema_turnos', t.id, { nombre: v }, email, `Turno ${t.nombre} → ${v}`))} />
                                                <TextoEditable valor={t.horario || ''} placeholder="Horario" className="!text-xs !font-medium" onGuardar={v => hacer(() => editarEstructura(planta.id, 'esquema_turnos', t.id, { horario: v || null }, email, `Horario de ${t.nombre}: ${v || '-'}`))} />
                                                <div className="flex gap-0.5 [&_button]:text-[#324354] [&_button:hover]:bg-white/40">
                                                    <BotonIcono titulo="Mover a la izquierda" disabled={i === 0} onClick={() => mover('esquema_turnos', esq.turnos, i, -1)}><ArrowLeft className="w-3.5 h-3.5" /></BotonIcono>
                                                    <BotonIcono titulo="Mover a la derecha" disabled={i === esq.turnos.length - 1} onClick={() => mover('esquema_turnos', esq.turnos, i, 1)}><ArrowRight className="w-3.5 h-3.5" /></BotonIcono>
                                                    <BotonIcono titulo="Quitar turno" onClick={() => quitarTurno(t)}><Trash2 className="w-3.5 h-3.5" /></BotonIcono>
                                                </div>
                                            </div>
                                        ) : (
                                            <>
                                                {/* Encabezado: Turno 1, 2, 3… (el nombre interno queda en el título) y el horario resaltado */}
                                                <span className="block text-[13px] font-black uppercase leading-tight" title={t.nombre}>Turno {numTurno(t)} <span className="font-bold text-[#324354]/70 normal-case">· {conteoTurno(t)}</span></span>
                                                {/* Si el horario cambia por sección (ej. "MBL … · CEFI …"), cada parte va en su renglón */}
                                                {(t.horario || 'Sin horario').split(' · ').map((h, k) => (
                                                    <span key={k} className="block text-[14px] font-black text-[#324354] leading-tight whitespace-nowrap">{h}</span>
                                                ))}
                                            </>
                                        )}
                                    </th>
                                ))}
                                {estructura && (
                                    <th className="px-2 py-2 align-top w-[110px]">
                                        <button type="button" onClick={agregarTurno} className="text-[11px] font-black text-[#324354] hover:underline flex items-center gap-1 whitespace-nowrap"><Plus className="w-3.5 h-3.5" /> Turno</button>
                                    </th>
                                )}
                            </tr>
                        </thead>
                        <tbody>
                            {grupos.map(({ seccion, puestos }, gi) => (
                                <React.Fragment key={seccion?.id ?? 'sin'}>
                                    <tr className={puestos.some(conPersonal) ? '' : 'print:hidden'}>
                                        <td colSpan={visibles.length + 1 + (estructura ? 1 : 0)} className="px-2 py-0.5 bg-[#e2ded5] text-[#324354]">
                                            {estructura && seccion ? (
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <div className="w-56"><TextoEditable valor={seccion.nombre} className="!text-xs" onGuardar={v => v && hacer(() => editarEstructura(planta.id, 'esquema_secciones', seccion.id, { nombre: v }, email, `Sección ${seccion.nombre} → ${v}`))} /></div>
                                                    <BotonIcono titulo="Subir sección" disabled={gi === 0} onClick={() => mover('esquema_secciones', esq.secciones, gi, -1)}><ArrowUp className="w-3.5 h-3.5" /></BotonIcono>
                                                    <BotonIcono titulo="Bajar sección" disabled={gi >= esq.secciones.length - 1} onClick={() => mover('esquema_secciones', esq.secciones, gi, 1)}><ArrowDown className="w-3.5 h-3.5" /></BotonIcono>
                                                    <BotonIcono titulo="Quitar sección" peligro onClick={() => quitarSeccion(seccion, puestos)}><Trash2 className="w-3.5 h-3.5" /></BotonIcono>
                                                    <button type="button" onClick={() => agregarPuesto(seccion, puestos)} className="ml-1 text-[11px] font-black text-[#324354] hover:underline flex items-center gap-0.5"><Plus className="w-3.5 h-3.5" /> Puesto</button>
                                                </div>
                                            ) : (
                                                <span className="text-[13px] font-black uppercase tracking-wider">{seccion?.nombre || 'Sin sección'}</span>
                                            )}
                                        </td>
                                    </tr>
                                    {puestos.map((p, pi) => (
                                        <tr key={p.id} className={`group/fila ${conPersonal(p) ? '' : 'print:hidden'}`}>
                                            <td className={`border-b border-r border-[#e2ded5] sticky left-0 bg-white z-[1] align-middle ${estructura ? 'px-2 py-1' : 'px-2 p-0'}`}>
                                                {estructura ? (
                                                    <div className="space-y-1">
                                                        <TextoEditable valor={p.nombre} className="!text-xs" onGuardar={v => v && hacer(() => editarEstructura(planta.id, 'esquema_puestos', p.id, { nombre: v }, email, `Puesto ${p.nombre} → ${v}`))} />
                                                        <div className="flex flex-wrap items-center gap-1">
                                                            <BotonIcono titulo="Subir" disabled={pi === 0} onClick={() => mover('esquema_puestos', puestos, pi, -1)}><ArrowUp className="w-3.5 h-3.5" /></BotonIcono>
                                                            <BotonIcono titulo="Bajar" disabled={pi === puestos.length - 1} onClick={() => mover('esquema_puestos', puestos, pi, 1)}><ArrowDown className="w-3.5 h-3.5" /></BotonIcono>
                                                            <label className="flex items-center gap-1 text-[10px] font-bold text-slate-600" title="Puesto o cargo crítico">
                                                                <input type="checkbox" checked={p.critico} onChange={e => hacer(() => editarEstructura(planta.id, 'esquema_puestos', p.id, { critico: e.target.checked }, email, `${p.nombre}: ${e.target.checked ? 'crítico' : 'no crítico'}`))} className="accent-[#324354]" /> Crítico
                                                            </label>
                                                            <label className="flex items-center gap-1 text-[10px] font-bold text-slate-600" title="Suma al personal real (FTE)">
                                                                <input type="checkbox" checked={p.cuenta_fte} onChange={e => hacer(() => editarEstructura(planta.id, 'esquema_puestos', p.id, { cuenta_fte: e.target.checked }, email, `${p.nombre}: ${e.target.checked ? 'cuenta' : 'no cuenta'} en FTE`))} className="accent-[#324354]" /> FTE
                                                            </label>
                                                            {esq.secciones.length > 1 && (
                                                                <select value={p.seccion_id ?? ''} title="Pasar a otra sección"
                                                                    onChange={e => { const s = esq.secciones.find(x => x.id === Number(e.target.value)); if (s) hacer(() => editarEstructura(planta.id, 'esquema_puestos', p.id, { seccion_id: s.id, orden: siguienteOrden(esq.puestos.filter(x => x.seccion_id === s.id)) }, email, `${p.nombre} pasó a ${s.nombre}`)); }}
                                                                    className="text-[10px] font-bold border border-slate-300 rounded px-1 py-0.5 max-w-[90px]">
                                                                    {!p.seccion_id && <option value="">Sin sección</option>}
                                                                    {esq.secciones.map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}
                                                                </select>
                                                            )}
                                                            <BotonIcono titulo="Quitar puesto" peligro onClick={() => quitarPuesto(p)}><Trash2 className="w-3.5 h-3.5" /></BotonIcono>
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <span className="h-8 flex items-center gap-1 text-[13px] font-bold text-slate-700 uppercase whitespace-nowrap overflow-hidden" title={p.nombre}>
                                                        {p.critico && <Star className="w-3 h-3 text-[#d14747] fill-[#d14747] shrink-0" aria-label="Puesto crítico" />}
                                                        <span className="truncate">{p.nombre}</span>
                                                        {!p.cuenta_fte && <span className="text-[9px] font-black text-slate-400 shrink-0" title="No suma al personal real">· no FTE</span>}
                                                        {editor && (
                                                            <span className="ml-auto hidden group-hover/fila:flex items-center gap-0.5 shrink-0 bg-white pl-1 print:!hidden">
                                                                <button type="button" title="Agregar fila debajo" disabled={guardando} onClick={() => agregarFila(p, puestos)} className="p-0.5 rounded text-[#324354] hover:bg-slate-100"><Plus className="w-3.5 h-3.5" /></button>
                                                                {filaVacia(p) && <button type="button" title="Suprimir fila vacía" disabled={guardando} onClick={() => suprimirFila(p)} className="p-0.5 rounded text-rose-600 hover:bg-rose-50"><Trash2 className="w-3.5 h-3.5" /></button>}
                                                            </span>
                                                        )}
                                                    </span>
                                                )}
                                            </td>
                                            {visibles.map(t => celda(p, t))}
                                            {estructura && <td className="border-b border-[#e2ded5]" />}
                                        </tr>
                                    ))}
                                    {estructura && !seccion && (
                                        <tr><td colSpan={visibles.length + 2} className="px-2 py-1"><button type="button" onClick={() => agregarPuesto(null, puestos)} className="text-[11px] font-black text-[#324354] hover:underline flex items-center gap-0.5"><Plus className="w-3.5 h-3.5" /> Puesto</button></td></tr>
                                    )}
                                </React.Fragment>
                            ))}
                            {!esq.puestos.length && !estructura && (
                                <tr><td colSpan={visibles.length + 1} className="px-3 py-8 text-center text-sm text-slate-400">Esta planta aún no tiene puestos. {editor ? 'Use “Editar estructura” para crear secciones, turnos y puestos.' : ''}</td></tr>
                            )}
                        </tbody>
                    </table>
                    {estructura && (
                        <div className="flex flex-wrap gap-2 p-2 border-t border-slate-100">
                            <button type="button" onClick={agregarSeccion} className="px-2.5 py-1 rounded-lg border-2 border-dashed border-slate-300 text-[11px] font-black text-slate-600 hover:border-[#324354] hover:text-[#324354] flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Sección</button>
                            {!esq.secciones.length && (
                                <button type="button" onClick={() => agregarPuesto(null, esq.puestos)} className="px-2.5 py-1 rounded-lg border-2 border-dashed border-slate-300 text-[11px] font-black text-slate-600 hover:border-[#324354] hover:text-[#324354] flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Puesto</button>
                            )}
                            {!esq.turnos.length && (
                                <button type="button" onClick={agregarTurno} className="px-2.5 py-1 rounded-lg border-2 border-dashed border-slate-300 text-[11px] font-black text-slate-600 hover:border-[#324354] hover:text-[#324354] flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Turno</button>
                            )}
                        </div>
                    )}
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
                            <ChevronDown className={`w-4 h-4 transition-transform ${verNovedades ? '' : '-rotate-90'}`} /> Personal con novedades ({esq.novedades.length})
                        </button>
                        {verNovedades && editor && !nuevaNovedad && <button type="button" onClick={() => setNuevaNovedad(true)} className="text-[11px] font-black text-[#324354] hover:underline flex items-center gap-0.5 print:hidden"><Plus className="w-3.5 h-3.5" /> Agregar</button>}
                    </div>
                    {verNovedades && nuevaNovedad && (
                        <div className="my-2 p-2 rounded-xl bg-[#F6F3EE] print:hidden">
                            <BuscadorPersona empleados={empleados} plantaTh={planta.planta_th} ubicacion={ubicacion} onElegir={async per => {
                                const obs = prompt(`Observación para ${per.nombre} (ej. Incapacidad larga, Apoyo FV):`) ?? '';
                                const ok = await hacer(() => guardarNovedad(planta.id, { empleado_id: per.id, observacion: obs, cuenta_fte: true }, per.nombre, email), `${per.nombre} agregado a novedades.`);
                                if (ok) setNuevaNovedad(false);
                            }} />
                            <button type="button" onClick={() => setNuevaNovedad(false)} className="mt-1 text-[11px] font-bold text-slate-500 hover:underline">Cancelar</button>
                        </div>
                    )}
                    {verNovedades && <div className="divide-y divide-slate-100 mt-1">
                        {esq.novedades.map(n => <FilaNovedad key={n.id} n={n} nombre={nombreDe(n.empleado_id)} editor={editor} fuera={fueraDeTh(n.empleado_id)}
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
