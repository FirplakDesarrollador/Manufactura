'use client';

import { createPortal } from 'react-dom';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, BookOpenCheck, Eraser, Loader2, X } from 'lucide-react';
import {
    ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell, LabelList, ReferenceLine
} from 'recharts';
import { supabase } from '@/lib/supabase';
import { supabaseTalentoHumano } from '@/lib/supabase_talento_humano';
import FiltroPbi from '@/components/calidad/FiltroPbi';
import {
    HistoricoSP, META_SP, PLANTAS_SP, cargarPlantasSP, codigoPlantaSP,
    aliasPersonaSP, colorSemaforo, hoyIso, nombreHerramienta, nombrePlanta, promedio, semanaDe
} from '@/lib/sistema-produccion/cumplimiento';
import { REGLAS_INICIALES, completarReglas, nombreEnReglas, personaVisibleSP, type ReglasSP, type RolSP } from '@/lib/sistema-produccion/reglas';
import { calcularCuposVersiones, reglasVigentes, type Ejecucion, type VersionReglas } from '@/lib/sistema-produccion/ejecuciones';
import { actualizarTrabajoEstandarizado, type TESemana } from '@/lib/sistema-produccion/trabajoEstandarizado';
import { resolveNombreCompleto } from '@/lib/ficha-rcc/constants';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const COLOR_META = '#3b8f50';
// Cumplimiento colectivo FIRPLAK (tarjetas y gráficas por mes / seguimiento): límites del BI SFPK
const LIM_SUP = 80;
const LIM_INF = 60;
const COLOR_LIM_INF = '#d14747';
const colorColectivo = (v: number | null | undefined) =>
    v === null || v === undefined ? '#cbd5e1' : v >= LIM_SUP ? '#59a96a' : v >= LIM_INF ? '#deb841' : '#d14747';
const SIN_PLANTA = 'Sin planta';
// ¿Las plantas de un registro (varias si la persona tiene varias) entran en las plantas elegidas?
const enPlantas = (suyas: string[], elegidas: string[]) => !elegidas.length || (suyas.length ? suyas.some(p => elegidas.includes(p)) : elegidas.includes(SIN_PLANTA));
const fechaLocal = (v: string | null | undefined) => {
    if (!v) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
    const d = new Date(v);
    if (isNaN(d.getTime())) return String(v).slice(0, 10);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const rolTablero = (r: RolSP): Rol => (r === 'Gerente' ? 'Otro' : r);
const ROLES = ['Jefe', 'Supervisor', 'Líder', 'Especialista'] as const;

type Gran = 'dia' | 'semana' | 'mes' | 'anio';
type Rol = typeof ROLES[number] | 'Otro';

const norm = (s: string | null | undefined) =>
    String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const pct = (n: number | null | undefined) => (n == null ? '—' : `${n.toLocaleString('es-CO', { maximumFractionDigits: 1 })} %`);
const titulo = (s: string) => s.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase());
const rolDeCargo = (cargo: string | null | undefined): Rol => {
    const c = norm(cargo);
    if (c.includes('jefe') || c.includes('director') || c.includes('gerente')) return 'Jefe';
    if (c.includes('supervisor') || c.includes('coordinador')) return 'Supervisor';
    if (c.includes('lider')) return 'Líder';
    return 'Otro';
};

// Una observación: semana del histórico del Excel (valor ya calculado) o programación de la app (ejecutada o no)
interface Obs {
    fecha: string;      // día de la programación; en el histórico, el viernes de la semana
    semana: string;     // AAAA-Snn
    viernes: string;    // viernes de la semana (asigna mes y año, como el Excel)
    valor?: number;     // histórico
    ejec?: number;      // app: 1 ejecutada (o presente en la RRC), 0 no
    hist: boolean;
    grupo?: string;     // app: herramienta (AF, OPT, OPTS, BIT, RRC o TE)
    valorApp?: number;  // app: % ya calculado (Trabajo Estandarizado por planta: 50 % cobertura + 50 % calidad HDT)
    hechas?: number;    // app: ejecuciones reales (1 hecha, 0 no hecha o solo recuperada); las de más también cuentan
    soloConteo?: boolean; // app: ejecución de más: suma a lo hecho, no al cumplimiento (la semana no pasa de 100 %)
}

// Asistencia a la Respuesta Rápida Calidad (módulo RRC): la calificación es presentes ÷ registros, como su ranking
interface AsistenciaRRC { fecha: string; responsable: string; estado: string }
// Proceso de la RRC → planta del Sistema de Producción (Diseño, Ingeniería y Manufactura no son planta)
const PLANTA_DE_PROCESO_RRC: Record<string, string> = {
    'marmol sintetico': 'MS', 'muebles': 'MBL', 'fibra de vidrio': 'FV', 'calidad': 'CALID', 'cefi': 'CEFI', 'mantenimiento': 'MTTO',
};
interface Empleado { nombreCompleto: string; correo_electronico: string | null; cargo: string | null }
interface Filtro { herr?: string | null; planta?: string | null; persona?: string | null }

// Cumplimiento de un conjunto de observaciones: cada semana vale su % (histórico) o, en la app, el promedio de sus
// herramientas: cada una ejecutadas ÷ exigidas según su frecuencia (RRC: días presente ÷ exigidos); así una herramienta
// diaria no pesa más que una semanal. El periodo es el promedio de sus semanas, como el "PROMEDIO MENSUAL" del Excel.
function resumen(obs: Obs[]) {
    const semanas = new Map<string, { vals: number[]; grupos: Map<string, { ejec: number; total: number; pcts: number[] }> }>();
    obs.forEach(o => {
        if (o.soloConteo) return;
        if (!semanas.has(o.semana)) semanas.set(o.semana, { vals: [], grupos: new Map() });
        const s = semanas.get(o.semana)!;
        if (o.hist) { s.vals.push(o.valor!); return; }
        const g = o.grupo || '';
        if (!s.grupos.has(g)) s.grupos.set(g, { ejec: 0, total: 0, pcts: [] });
        const x = s.grupos.get(g)!;
        if (o.valorApp != null) { x.pcts.push(o.valorApp); return; }
        x.total += 1; x.ejec += o.ejec!;
    });
    // Cada herramienta pesa igual en la semana: las de frecuencia (ejecutadas ÷ exigidas) y TE (promedio de sus plantas)
    const valorGrupo = (g: { ejec: number; total: number; pcts: number[] }) => (g.pcts.length ? promedio(g.pcts)! : (g.ejec / g.total) * 100);
    const valores = [...semanas.values()].map(s => (s.vals.length ? promedio(s.vals)!
        : s.grupos.size ? promedio([...s.grupos.values()].map(valorGrupo))! : null))
        .filter((v): v is number => v !== null);
    const te = obs.filter(o => !o.hist && o.valorApp != null);
    const opt = obs.filter(o => !o.hist && o.grupo !== 'RRC' && o.valorApp == null && !o.soloConteo);
    const rrc = obs.filter(o => !o.hist && o.grupo === 'RRC' && !o.soloConteo);
    // Lo que realmente hizo (incluye las de más) y cuántas veces exigidas se recuperaron al 50 %
    const conHechas = obs.filter(o => !o.hist && o.grupo !== 'RRC' && o.valorApp == null);
    return {
        valor: promedio(valores),
        semanas: valores.length,
        programadas: opt.length,
        ejecutadas: conHechas.reduce((a, o) => a + (o.hechas ?? (o.ejec === 1 ? 1 : 0)), 0),
        recuperadas: opt.filter(o => (o.ejec || 0) > 0 && (o.ejec || 0) < 1).length,
        rrcRegistros: rrc.length,
        rrcPresentes: rrc.reduce((a, o) => a + (o.ejec || 0), 0),
        conHistorico: obs.some(o => o.hist),
        te: promedio(te.map(o => o.valorApp!))
    };
}

const claveGran = (o: Obs, g: Gran) => (g === 'dia' ? o.fecha : g === 'semana' ? o.semana : g === 'mes' ? o.viernes.slice(0, 7) : o.viernes.slice(0, 4));
const etiquetaGran = (k: string, g: Gran, variosAnios: boolean) =>
    g === 'dia' ? `${Number(k.slice(8, 10))}/${Number(k.slice(5, 7))}`
        : g === 'semana' ? `S${Number(k.slice(6))}${variosAnios ? ` ${k.slice(2, 4)}` : ''}`
            : g === 'mes' ? `${MESES[Number(k.slice(5, 7)) - 1].slice(0, 3)}${variosAnios ? ` ${k.slice(2, 4)}` : ''}`
                : k;
const nombreGran = (k: string, g: Gran) =>
    g === 'dia' ? k.split('-').reverse().join('/') : g === 'semana' ? `Semana ${Number(k.slice(6))} · ${k.slice(0, 4)}`
        : g === 'mes' ? `${MESES[Number(k.slice(5, 7)) - 1]} ${k.slice(0, 4)}` : `Año ${k}`;

// Posición del mouse en la pantalla: el cuadro de información se dibuja fijo junto al puntero, en un portal
const raton = { x: 0, y: 0 };
if (typeof window !== 'undefined') window.addEventListener('mousemove', e => { raton.x = e.clientX; raton.y = e.clientY; }, { passive: true });
const TooltipFlotante = (props: any) => {
    if (!props.active || !props.payload?.length || typeof document === 'undefined') return null;
    const x = Math.min(raton.x + 14, window.innerWidth - 240), y = Math.min(raton.y + 14, window.innerHeight - 170);
    return createPortal(<div style={{ position: 'fixed', left: Math.max(8, x), top: Math.max(8, y), zIndex: 300, pointerEvents: 'none' }}><TooltipCumpl {...props} /></div>, document.body);
};

const TooltipCumpl = ({ active, payload }: any) => {
    if (!active || !payload?.length) return null;
    const d = payload[0].payload;
    return (
        <div className="bg-white border border-slate-200 rounded-xl shadow-md p-2.5 text-[11px] min-w-[190px] space-y-0.5">
            <p className="font-black text-slate-800 capitalize mb-1">{d.titulo || d.nombre}</p>
            <p className="flex justify-between gap-3"><span className="text-slate-600">Cumplimiento</span><span className="font-black" style={{ color: d.colectivo ? colorColectivo(d.valor) : colorSemaforo(d.valor) }}>{pct(d.valor)}</span></p>
            {d.colectivo ? (
                <p className="flex justify-between gap-3"><span className="text-slate-600">Límites</span><span className="font-black text-slate-800">sup. {LIM_SUP} % · inf. {LIM_INF} %</span></p>
            ) : (
                <p className="flex justify-between gap-3"><span className="text-slate-600">Meta</span><span className="font-black text-slate-800">{META_SP} %</span></p>
            )}
            {d.programadas > 0 && <p className="flex justify-between gap-3"><span className="text-slate-600">Hechas / exigidas</span><span className="font-black text-slate-800">{d.ejecutadas} / {d.programadas}</span></p>}
            {d.recuperadas > 0 && <p className="flex justify-between gap-3"><span className="text-slate-600">Atrasos recuperados al 50 %</span><span className="font-black text-amber-700">{d.recuperadas}</span></p>}
            {d.rrcRegistros > 0 && <p className="flex justify-between gap-3"><span className="text-slate-600">Asistencia RRC (presente / exigida)</span><span className="font-black text-slate-800">{d.rrcPresentes} / {d.rrcRegistros}</span></p>}
            {d.te != null && <p className="flex justify-between gap-3"><span className="text-slate-600">Trabajo Estandarizado (HDT)</span><span className="font-black text-slate-800">{pct(d.te)}</span></p>}
            {d.semanas > 1 && <p className="text-[10px] text-slate-400">Promedio de {d.semanas} semanas</p>}
            {d.conHistorico && <p className="text-[10px] text-slate-400">Incluye histórico del Excel ILU</p>}
        </div>
    );
};

// Estadísticas de Producción → Cumplimiento del Sistema de Producción.
// Como el Power BI "BI SFPK": cumplimiento general FIRPLAK en el tiempo, por herramienta, por planta y por persona.
// Cumplimiento (meta 90 %): Hora-Hora, OPT, OPT Sistémica y Bitácora en automático desde el historial de cada módulo
// contra la frecuencia de las Reglas de Medición; RRC con la asistencia del módulo RRC. Hasta la última semana del Excel
// ILU CONSOLIDADO se usa su histórico.
// altoPx (opcional): alto fijo del recuadro completo en px CSS (Tablero de Control). Sin él, las gráficas se ajustan a la pantalla.
export default function CumplimientoSPDashboard({ altoPx }: { altoPx?: number } = {}) {
    const hoy = hoyIso();
    const anioActual = Number(hoy.slice(0, 4));

    // Historial de ejecución de cada herramienta y reglas de medición (frecuencias por rol)
    const [crudo, setCrudo] = useState<{ hh: any[]; opt: any[]; opts: any[]; bit: any[]; plantas: any[]; usuarios: any[] }>({ hh: [], opt: [], opts: [], bit: [], plantas: [], usuarios: [] });
    const [reglas, setReglas] = useState<ReglasSP>(completarReglas(REGLAS_INICIALES));
    // Solo salen las personas de las Reglas de Medición actuales que no estén ocultas (el Excel trae otras personas)
    const oculta = useCallback((nombre: string) => !personaVisibleSP(nombre, reglas), [reglas]);
    const [historico, setHistorico] = useState<HistoricoSP[]>([]);
    const [empleados, setEmpleados] = useState<Empleado[]>([]);
    const [asistencias, setAsistencias] = useState<AsistenciaRRC[]>([]);
    const [procesoPersonaRRC, setProcesoPersonaRRC] = useState<Map<string, string>>(new Map());
    // Persona de la RRC → todas las personas de su proceso (regla del equipo: basta que asista una)
    const [companerosRRC, setCompanerosRRC] = useState<Map<string, string[]>>(new Map());
    const [loading, setLoading] = useState(true);
    const [errores, setErrores] = useState<string[]>([]);
    const [teSemanal, setTeSemanal] = useState<TESemana[]>([]);
    // Versiones de las reglas con su fecha de vigencia (cada semana se mide con la vigente en esa semana)
    const [versiones, setVersiones] = useState<VersionReglas[]>([]);

    const [anios, setAnios] = useState<number[]>([anioActual]);
    const [meses, setMeses] = useState<number[]>([]);
    const [semanasSel, setSemanasSel] = useState<string[]>([]);
    const [diasSel, setDiasSel] = useState<string[]>([]);
    // Filtro Planta del encabezado (varias); el clic en la gráfica de plantas elige una sola
    const [plantasSel, setPlantasSel] = useState<string[]>([]);
    // Seguimiento (gráfica derecha): diario o semanal. La izquierda siempre es mensual.
    const [granSeg, setGranSeg] = useState<'dia' | 'semana'>('semana');
    // Clic en un mes: el seguimiento (semanal o diario) muestra solo las semanas o días de ese mes, aunque luego se
    // elija una semana o un día; se quita con otro clic en el mes o con "Ver todo"
    const [mesSeg, setMesSeg] = useState<string | null>(null);
    // Columna elegida en cualquiera de las dos gráficas (con su granularidad)
    const [sel, setSel] = useState<{ key: string; gran: Gran } | null>(null);
    const selPeriodo = sel?.key ?? null;
    const setSelPeriodo = (v: null) => setSel(v);
    const [selHerr, setSelHerr] = useState<string | null>(null);
    const [selPlanta, setSelPlanta] = useState<string | null>(null);
    const [selPersona, setSelPersona] = useState<string | null>(null);
    const [rol, setRol] = useState<Rol | 'todos'>('todos');

    useEffect(() => {
        let vivo = true;
        (async () => {
            const errs: string[] = [];
            await cargarPlantasSP();
            const [rg, hh, op, r, bt, pl, us, h, e, a, cr, cp] = await Promise.all([
                supabase.from('sp_reglas_medicion').select('datos').eq('clave', 'reglas').maybeSingle(),
                supabase.from('Hora_Hora').select('*').gte('fecha', '2026-01-01'),
                supabase.from('OPT').select('*').gte('Create_at', '2026-01-01'),
                supabase.from('opt_registros').select('created_at, user_email, modulo_tipo, planta'),
                supabase.from('seguimiento_bitacora').select('fecha, completado, id_supervisor, plantillas_actividades ( id_planta )').eq('completado', true).gte('fecha', '2026-01-01'),
                supabase.from('plantas').select('id, nombre'),
                supabase.from('usuarios').select('id, nombre, correo'),
                supabase.from('sp_cumplimiento_historico').select('fecha, nivel, planta, persona, rol, herramienta, cumplimiento'),
                supabaseTalentoHumano.from('empleados').select('nombreCompleto, correo_electronico, cargo'),
                supabase.from('registro_asistencia').select('fecha, responsable, estado'),
                supabase.from('cat_responsables').select('nombre, proceso_id'),
                supabase.from('cat_procesos').select('id, nombre')
            ]);
            if (a.error) errs.push(`Asistencia RRC: ${a.error.message}`);
            if (hh.error) errs.push(`Hora a Hora: ${hh.error.message}`);
            if (op.error) errs.push(`OPT Operativa: ${op.error.message}`);
            if (r.error) errs.push(`OPT Sistémica: ${r.error.message}`);
            if (bt.error) errs.push(`Bitácora: ${bt.error.message}`);
            if (us.error) errs.push(`Usuarios: ${us.error.message}`);
            if (h.error) errs.push(`Histórico Excel ILU: ${h.error.message}${/does not exist|schema cache/.test(h.error.message) ? ' (falta ejecutar sistema_produccion_cumplimiento.sql)' : ''}`);
            if (e.error) errs.push(`Empleados: ${e.error.message}`);
            if (!vivo) return;
            const reglasCargadas = completarReglas((rg.data?.datos as ReglasSP) || REGLAS_INICIALES);
            if (rg.data?.datos) setReglas(reglasCargadas);
            const vr = await supabase.from('sp_reglas_versiones').select('vigente_desde, datos').order('vigente_desde', { ascending: true });
            if (vr.error) errs.push(`Versiones de las reglas: ${/sp_reglas_versiones|relation|schema cache/i.test(vr.error.message) ? 'falta ejecutar sp_reglas_versiones.sql; se usan las reglas actuales para todas las semanas' : vr.error.message}`);
            else setVersiones(((vr.data || []) as { vigente_desde: string; datos: ReglasSP }[]).map(x => ({ desde: x.vigente_desde, reglas: completarReglas(x.datos) })));
            setCrudo({ hh: hh.data || [], opt: op.data || [], opts: r.data || [], bit: bt.data || [], plantas: pl.data || [], usuarios: us.data || [] });
            // Filas por persona del Excel: solo las personas de las reglas (no ocultas)
            setHistorico(((h.data as HistoricoSP[]) || []).filter(x => !(x.nivel === 'persona' && x.persona && !personaVisibleSP(aliasPersonaSP(x.persona), reglasCargadas))).map(x => ({ ...x, planta: x.planta ? codigoPlantaSP(x.planta) : x.planta, persona: x.persona ? nombreEnReglas(aliasPersonaSP(x.persona), reglasCargadas) : x.persona, cumplimiento: Number(x.cumplimiento) })));
            setEmpleados((e.data as Empleado[]) || []);
            setAsistencias((a.data as AsistenciaRRC[]) || []);
            // Persona de la RRC → planta, según su proceso
            const procs = new Map(((cp.data as { id: string; nombre: string }[]) || []).map(x => [x.id, norm(x.nombre)]));
            const pp = new Map<string, string>();
            ((cr.data as { nombre: string; proceso_id: string }[]) || []).forEach(x => {
                const planta = PLANTA_DE_PROCESO_RRC[procs.get(x.proceso_id) || ''];
                if (planta) { pp.set(norm(x.nombre), planta); pp.set(norm(resolveNombreCompleto(x.nombre)), planta); }
            });
            setProcesoPersonaRRC(pp);
            const porProceso = new Map<string, string[]>();
            ((cr.data as { nombre: string; proceso_id: string }[]) || []).forEach(x => {
                if (!x.proceso_id) return;
                if (!porProceso.has(x.proceso_id)) porProceso.set(x.proceso_id, []);
                porProceso.get(x.proceso_id)!.push(resolveNombreCompleto(x.nombre));
            });
            const comp = new Map<string, string[]>();
            ((cr.data as { nombre: string; proceso_id: string }[]) || []).forEach(x => {
                const l = porProceso.get(x.proceso_id) || [];
                if (!l.length) return;
                comp.set(norm(x.nombre), l);
                comp.set(norm(resolveNombreCompleto(x.nombre)), l);
            });
            setCompanerosRRC(comp);
            setErrores(errs);
            setLoading(false);

            // Trabajo Estandarizado por planta (no bloquea el resto del tablero)
            try {
                const { filas, errores: errTE } = await actualizarTrabajoEstandarizado();
                if (!vivo) return;
                setTeSemanal(filas);
                if (errTE.length) setErrores(prev => [...prev, ...errTE]);
            } catch (e: any) {
                if (vivo) setErrores(prev => [...prev, `Trabajo Estandarizado: ${e?.message || e}`]);
            }
        })();
        return () => { vivo = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Personas: correo o nombre del agendamiento → nombre del empleado; el histórico trae nombres cortos
    const empPorCorreo = useMemo(() => {
        const m = new Map<string, Empleado>();
        empleados.forEach(e => { if (e.correo_electronico) m.set(norm(e.correo_electronico), e); m.set(norm(e.nombreCompleto), e); });
        return m;
    }, [empleados]);

    // Fin del histórico: desde la semana siguiente manda la app
    const finHistorico = useMemo(() => {
        const ult = historico.reduce((m, h) => (h.fecha > m ? h.fecha : m), '');
        if (!ult) return '';
        const [y, mo, d] = ult.split('-').map(Number);
        const t = new Date(Date.UTC(y, mo - 1, d));
        t.setUTCDate(t.getUTCDate() + (7 - (t.getUTCDay() || 7))); // domingo de esa semana
        return t.toISOString().slice(0, 10);
    }, [historico]);

    // Herramientas automáticas (Hora-Hora, OPT, OPT Sistémica, Bitácora): historial de ejecución de cada módulo contra la
    // frecuencia de las Reglas de Medición, por persona; la planta es la registrada en la ejecución (o la de la persona).
    const { cuposApp, sinPersona } = useMemo(() => {
        const nombreDeCorreo = (c: string | null | undefined) => (c ? empPorCorreo.get(norm(c))?.nombreCompleto || c : '');
        const usuarios = new Map<number, { nombre: string; correo: string | null }>(crudo.usuarios.map((u: any) => [u.id, { nombre: u.nombre, correo: u.correo }]));
        const plantas = new Map<number, string>(crudo.plantas.map((x: any) => [x.id, x.nombre]));
        const ej: Ejecucion[] = [];
        crudo.hh.forEach((x: any) => ej.push({ herr: 'AF', fecha: fechaLocal(x.fecha), quien: x.realizado_por || x.creado_por || nombreDeCorreo(x.creado_por_email), email: nombreDeCorreo(x.creado_por_email), planta: x.planta }));
        crudo.opt.forEach((x: any) => ej.push({ herr: 'OPT', fecha: fechaLocal(x.Create_at), quien: nombreDeCorreo(x['Created By']) || nombreDeCorreo(x.Created), email: nombreDeCorreo(x.Created), planta: x.Planta }));
        crudo.opts.forEach((x: any) => ej.push({ herr: 'OPTS', fecha: fechaLocal(x.created_at), quien: nombreDeCorreo(x.user_email), planta: x.planta }));
        // Bitácora: un día por supervisor con al menos una actividad completada
        const dias = new Map<string, Ejecucion>();
        crudo.bit.forEach((x: any) => {
            const u = usuarios.get(x.id_supervisor);
            if (!u) return;
            const k = `${x.id_supervisor}|${x.fecha}`;
            if (!dias.has(k)) dias.set(k, { herr: 'BIT', fecha: fechaLocal(x.fecha), quien: u.nombre, email: nombreDeCorreo(u.correo), planta: plantas.get(x.plantillas_actividades?.id_planta) || null });
        });
        ej.push(...dias.values());
        // RRC: cada día con asistencia "Presente" en el módulo RRC es una ejecución; se exige la frecuencia de las reglas
        // (por ahora solo asistencia; a futuro, robustez de la RRC y cierre de los temas abiertos).
        // Regla del equipo (01/12/2026): basta que asista una persona del proceso (ej. MS rota entre Dimer, Jakeline y
        // Osnar); ese día cuenta como asistido para todas las personas del proceso. La asistencia personal se sigue
        // viendo en los indicadores del módulo RRC.
        const diasRrc = new Set<string>();
        asistencias.forEach(x => {
            if (x.estado !== 'Presente' || !x.fecha) return;
            const completo = resolveNombreCompleto(x.responsable);
            const fecha = x.fecha.slice(0, 10);
            const grupo = companerosRRC.get(norm(completo)) || companerosRRC.get(norm(x.responsable)) || [completo];
            grupo.forEach(nombre => {
                const k = `${norm(nombre)}|${fecha}`;
                if (diasRrc.has(k)) return;
                diasRrc.add(k);
                ej.push({ herr: 'RRC', fecha, quien: nombre, planta: procesoPersonaRRC.get(norm(nombre)) || procesoPersonaRRC.get(norm(completo)) || null });
            });
        });
        const desde = finHistorico ? new Date(Date.parse(`${finHistorico}T00:00:00Z`) + 86400000).toISOString().slice(0, 10) : `${anioActual}-01-01`;
        const vs: VersionReglas[] = versiones.length ? versiones : [{ desde: '2000-01-03', reglas }];
        const { cupos, sinPersona } = calcularCuposVersiones(ej, vs, desde, hoy);
        return { cuposApp: cupos.map(c => ({ ...c, persona: aliasPersonaSP(titulo(c.persona)), rolP: rolTablero(c.rol) })), sinPersona };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [crudo, reglas, versiones, finHistorico, hoy, empPorCorreo, asistencias, procesoPersonaRRC, companerosRRC]);

    // Trabajo Estandarizado: un % por planta y semana (50 % cobertura + 50 % calidad HDT), según las reglas
    const teApp = useMemo(() => {
        return teSemanal.filter(x => {
            const h = (reglasVigentes(versiones, x.fecha) || reglas).herramientas.find(y => y.codigo === 'TE');
            return x.te != null && !!h && Object.values(h.roles).includes('aplica') && h.plantas[x.planta] !== 'no_aplica';
        });
    }, [teSemanal, reglas, versiones]);

    // RRC: se mide con los cupos de la frecuencia (cuposApp, herramienta RRC); ya no como presentes ÷ registros
    const rrcApp = useMemo(() => [] as { fecha: string; persona: string; rolP: Rol; planta: string | null; ejec: number }[], []);

    // Observaciones según el filtro cruzado (herramienta / planta / persona)
    const observaciones = (f: Filtro): Obs[] => {
        const out: Obs[] = [];
        // Plantas en juego: la elegida en la gráfica o las del filtro Planta del encabezado
        const plantas = f.planta ? [f.planta] : plantasSel;
        const nivel = f.persona ? 'persona' : plantas.length ? 'planta' : 'firplak';
        // Persona + planta: el histórico de personas no tiene planta, solo cuenta la app
        if (!(f.persona && plantas.length) && !plantas.includes(SIN_PLANTA)) {
            historico.forEach(h => {
                if (h.nivel !== nivel) return;
                if ((h.herramienta || null) !== (f.herr || null)) return;
                if (nivel === 'planta' && !plantas.includes(h.planta || '')) return;
                if (nivel === 'persona' && norm(h.persona) !== norm(f.persona)) return;
                const s = semanaDe(h.fecha);
                out.push({ fecha: s.viernes, semana: s.clave, viernes: s.viernes, valor: h.cumplimiento, hist: true });
            });
        }
        cuposApp.forEach(c => {
            if (f.herr && c.herr !== f.herr) return;
            if (!enPlantas(c.plantas, plantas)) return;
            if (f.persona && norm(c.persona) !== norm(f.persona)) return;
            const s = semanaDe(c.fecha);
            // Las de más cuentan en lo hecho (2/1), no en el cumplimiento; una recuperada vale 50 % pero no es "hecha"
            if (c.extra) { out.push({ fecha: c.fecha, semana: s.clave, viernes: s.viernes, ejec: 0, hechas: 1, soloConteo: true, hist: false, grupo: c.herr }); return; }
            out.push({ fecha: c.fecha, semana: s.clave, viernes: s.viernes, ejec: c.ejec, hechas: c.ejec === 1 ? 1 : 0, hist: false, grupo: c.herr });
        });
        // TE es por planta: no entra cuando se mira una persona
        if ((!f.herr || f.herr === 'TE') && !f.persona) teApp.forEach(x => {
            if (plantas.length && !plantas.includes(x.planta)) return;
            const s = semanaDe(x.fecha);
            out.push({ fecha: x.fecha, semana: x.semana, viernes: s.viernes, valorApp: x.te!, hist: false, grupo: 'TE' });
        });
        if (!f.herr || f.herr === 'RRC') rrcApp.forEach(x => {
            if (plantas.length && !plantas.includes(x.planta || SIN_PLANTA)) return;
            if (f.persona && norm(x.persona) !== norm(f.persona)) return;
            const s = semanaDe(x.fecha);
            out.push({ fecha: x.fecha, semana: s.clave, viernes: s.viernes, ejec: x.ejec, hist: false, grupo: 'RRC' });
        });
        return out;
    };

    // Filtros de periodo (Año → Mes → Semana → Día)
    const pasaPeriodo = (o: Obs) => {
        const f = o.hist ? o.viernes : o.fecha;
        if (anios.length && !anios.includes(Number(f.slice(0, 4)))) return false;
        if (meses.length && !meses.includes(Number(f.slice(5, 7)))) return false;
        if (semanasSel.length && !semanasSel.includes(o.semana)) return false;
        if (diasSel.length && (o.hist || !diasSel.includes(o.fecha))) return false;
        return true;
    };
    // Columna elegida en las gráficas y, si se eligió un mes (chip "Mes: …"), solo ese mes: así la tarjeta y las gráficas
    // por herramienta, planta y persona miden el mismo periodo que el seguimiento semanal
    const enSel = (o: Obs) => (!sel || claveGran(o, sel.gran) === sel.key) && (!mesSeg || claveGran(o, 'mes') === mesSeg);
    const cruce = (excepto?: 'herr' | 'planta' | 'persona'): Filtro => ({
        herr: excepto === 'herr' ? null : selHerr,
        planta: excepto === 'planta' ? null : selPlanta,
        persona: excepto === 'persona' ? null : selPersona
    });

    // Opciones de los filtros con datos
    const fechasConDato = useMemo(() => {
        const s = new Set<string>();
        historico.forEach(h => s.add(semanaDe(h.fecha).viernes));
        cuposApp.forEach(c => s.add(c.fecha));
        rrcApp.forEach(x => s.add(x.fecha));
        teApp.forEach(x => s.add(x.fecha));
        return [...s].sort();
    }, [historico, cuposApp, rrcApp, teApp]);
    const aniosDisponibles = useMemo(() => {
        const s = new Set(fechasConDato.map(f => Number(f.slice(0, 4))));
        s.add(anioActual);
        return [...s].sort((a, b) => b - a);
    }, [fechasConDato, anioActual]);
    const variosAnios = (anios.length ? anios.length : aniosDisponibles.length) > 1;
    const fechasFiltradas = fechasConDato.filter(f => (!anios.length || anios.includes(Number(f.slice(0, 4)))) && (!meses.length || meses.includes(Number(f.slice(5, 7)))));
    const opcionesSemana = useMemo(() => {
        const m = new Map<string, string>();
        fechasFiltradas.forEach(f => { const s = semanaDe(f); m.set(s.clave, `Semana ${s.semana}${variosAnios ? ` · ${s.anio}` : ''}`); });
        return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([value, label]) => ({ value, label }));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fechasFiltradas.join(), variosAnios]);
    const opcionesDia = useMemo(() => [...cuposApp.map(c => c.fecha), ...rrcApp.map(x => x.fecha)]
        .filter((f, i, a) => a.indexOf(f) === i && fechasFiltradas.includes(f) && (!semanasSel.length || semanasSel.includes(semanaDe(f).clave)))
        .sort().map(f => ({ value: f, label: f.split('-').reverse().join('/').slice(0, variosAnios ? 10 : 5) })),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [cuposApp, rrcApp, fechasFiltradas.join(), semanasSel, variosAnios]);

    const limpiarSel = () => { setSelPeriodo(null); };
    const cambiarAnios = (v: string[]) => { setAnios(v.map(Number)); setSemanasSel([]); setDiasSel([]); limpiarSel(); };
    const cambiarMeses = (v: string[]) => { setMeses(v.map(Number)); setSemanasSel([]); setDiasSel([]); limpiarSel(); };
    const cambiarSemanas = (v: string[]) => { setSemanasSel(v); setDiasSel([]); limpiarSel(); };
    const cambiarDias = (v: string[]) => { setDiasSel(v); limpiarSel(); };

    // 1) Cumplimiento general FIRPLAK en el tiempo
    const obsGeneral = useMemo(() => observaciones(cruce()).filter(pasaPeriodo),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [historico, cuposApp, rrcApp, teApp, selHerr, selPlanta, selPersona, plantasSel, anios, meses, semanasSel, diasSel]);
    const columnasDe = (gran: Gran, mes: string | null = null) => {
        const g = new Map<string, Obs[]>();
        obsGeneral.forEach(o => {
            if (gran === 'dia' && o.hist) return; // el histórico es semanal
            if (mes && claveGran(o, 'mes') !== mes) return;
            const k = claveGran(o, gran);
            if (!g.has(k)) g.set(k, []);
            g.get(k)!.push(o);
        });
        return [...g.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, os]) => {
            const r = resumen(os);
            return { key, label: etiquetaGran(key, gran, variosAnios), nombre: nombreGran(key, gran), ...r };
        }).filter(c => c.valor !== null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const columnasMes = useMemo(() => columnasDe('mes'), [obsGeneral, variosAnios]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const columnasSeg = useMemo(() => columnasDe(granSeg, mesSeg), [obsGeneral, granSeg, variosAnios, mesSeg]);
    useEffect(() => {
        if (!sel) return;
        const cols = sel.gran === 'mes' ? columnasMes : sel.gran === granSeg ? columnasSeg : [];
        if (!cols.some(c => c.key === sel.key)) setSel(null);
    }, [columnasMes, columnasSeg, granSeg, sel]);

    // Categorías (herramienta / planta / persona) en el periodo filtrado y la columna elegida
    const categoria = (f: Filtro) => resumen(observaciones(f).filter(o => pasaPeriodo(o) && enSel(o)));
    const porHerramienta = useMemo(() => {
        const codigos = new Set<string>();
        historico.forEach(h => { if (h.herramienta) codigos.add(h.herramienta); });
        cuposApp.forEach(c => codigos.add(c.herr));
        if (rrcApp.length) codigos.add('RRC');
        if (teApp.length) codigos.add('TE');
        return [...codigos].map(c => ({ key: c, nombre: nombreHerramienta(c), ...categoria({ ...cruce('herr'), herr: c }) }))
            .filter(x => x.valor !== null).sort((a, b) => b.valor! - a.valor!);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [historico, cuposApp, rrcApp, teApp, selPlanta, selPersona, selPeriodo, sel, mesSeg, plantasSel, anios, meses, semanasSel, diasSel]);
    const porPlanta = useMemo(() => {
        const plantas = plantasSel.length ? [...plantasSel] : PLANTAS_SP.map(p => p.value);
        if (!plantasSel.length && (cuposApp.some(c => !c.plantas.length) || rrcApp.some(x => !x.planta))) plantas.push(SIN_PLANTA);
        return plantas.map(p => ({ key: p, nombre: p, titulo: p === SIN_PLANTA ? SIN_PLANTA : `${p} · ${nombrePlanta(p)}`, ...categoria({ ...cruce('planta'), planta: p }) }))
            .filter(x => x.valor !== null)
            .sort((a, b) => (b.valor ?? -1) - (a.valor ?? -1) || a.key.localeCompare(b.key));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [historico, cuposApp, rrcApp, teApp, selHerr, selPersona, selPeriodo, sel, mesSeg, plantasSel, anios, meses, semanasSel, diasSel]);
    const personas = useMemo(() => {
        const m = new Map<string, { nombre: string; rol: Rol }>();
        historico.forEach(h => { if (h.nivel === 'persona' && h.persona) m.set(norm(h.persona), { nombre: titulo(h.persona), rol: (h.rol as Rol) || 'Otro' }); });
        cuposApp.forEach(c => { const k = norm(c.persona); if (!m.has(k)) m.set(k, { nombre: c.persona, rol: c.rolP }); });
        rrcApp.forEach(x => { const k = norm(x.persona); if (!m.has(k)) m.set(k, { nombre: x.persona, rol: x.rolP }); });
        // Ocultas en las reglas actuales: no salen en la gráfica ni en el resumen por persona
        return [...m.values()].filter(p => !oculta(p.nombre));
    }, [historico, cuposApp, rrcApp, oculta]);
    const porPersona = useMemo(() => personas
        .filter(p => rol === 'todos' || p.rol === rol)
        .map(p => ({ key: p.nombre, nombre: p.nombre, rol: p.rol, ...categoria({ ...cruce('persona'), persona: p.nombre }) }))
        .filter(x => x.valor !== null).sort((a, b) => b.valor! - a.valor!),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [personas, rol, historico, cuposApp, rrcApp, teApp, selHerr, selPlanta, selPeriodo, sel, mesSeg, plantasSel, anios, meses, semanasSel, diasSel]);

    // Tarjetas: periodos fijos (hoy, semana, mes y año en curso) con el filtro cruzado; la general con los filtros
    const kpiDe = (pasa: (o: Obs) => boolean) => resumen(observaciones(cruce()).filter(pasa));
    const semHoy = semanaDe(hoy).clave;
    const general = resumen(obsGeneral.filter(enSel));
    const kpis = [
        { titulo: 'Hoy', ...kpiDe(o => !o.hist && o.fecha === hoy) },
        { titulo: `Semana ${Number(semHoy.slice(6))}`, ...kpiDe(o => o.semana === semHoy) },
        { titulo: MESES[Number(hoy.slice(5, 7)) - 1], ...kpiDe(o => (o.hist ? o.viernes : o.fecha).slice(0, 7) === hoy.slice(0, 7)) },
        { titulo: `Acumulado ${anioActual}`, ...kpiDe(o => (o.hist ? o.viernes : o.fecha).slice(0, 4) === String(anioActual)) }
    ];

    const chips = [
        sel && { texto: nombreGran(sel.key, sel.gran), quitar: () => { setSel(null); if (sel.gran === 'mes') setMesSeg(null); } },
        mesSeg && sel?.gran !== 'mes' && { texto: `Mes: ${nombreGran(mesSeg, 'mes')}`, quitar: () => setMesSeg(null) },
        selHerr && { texto: nombreHerramienta(selHerr), quitar: () => setSelHerr(null) },
        selPlanta && { texto: selPlanta === SIN_PLANTA ? SIN_PLANTA : nombrePlanta(selPlanta), quitar: () => setSelPlanta(null) },
        selPersona && { texto: selPersona, quitar: () => setSelPersona(null) }
    ].filter(Boolean) as { texto: string; quitar: () => void }[];
    // Detalle de lo calificado: cada vez exigida (app: ejecutada o no) y las semanas del histórico del Excel por persona,
    // con los filtros del encabezado, la columna elegida (semana, día o mes) y los filtros cruzados (herramienta,
    // planta, persona)
    const detalle = useMemo(() => {
        const filas: { fecha: string; semana: string; persona: string; rol: string; herr: string; planta: string; resultado: string; ok: boolean | null; hist: boolean; te?: number; plantas?: string[]; extra?: boolean; valor?: number }[] = [];
        const dm = (f: string) => f.split('-').reverse().slice(0, 2).join('/');
        const plantas = selPlanta ? [selPlanta] : plantasSel;
        cuposApp.forEach(c => {
            const sm = semanaDe(c.fecha);
            const o = { fecha: c.fecha, semana: sm.clave, viernes: sm.viernes, hist: false } as Obs;
            if (!pasaPeriodo(o) || !enSel(o)) return;
            if (selHerr && c.herr !== selHerr) return;
            if (!enPlantas(c.plantas, plantas)) return;
            if (selPersona && norm(c.persona) !== norm(selPersona)) return;
            if (oculta(c.persona)) return;
            filas.push({ fecha: c.fecha, semana: `S${sm.semana}`, persona: c.persona, rol: c.rolP, herr: nombreHerramienta(c.herr), planta: c.plantas.join(', ') || SIN_PLANTA, plantas: c.plantas.length ? c.plantas : [SIN_PLANTA],
                resultado: c.extra ? (c.recupera ? `Ejecutada (de más · recupera la del ${dm(c.recupera)})` : 'Ejecutada (de más)')
                    : c.ejec === 1 ? 'Ejecutada' : c.ejec > 0 ? `No ejecutada · recuperada ${Math.round(c.ejec * 100)} % (con la del ${dm(c.recuperadaCon || '')})` : 'No ejecutada',
                ok: c.extra || c.ejec === 1 ? true : c.ejec > 0 ? null : false, hist: false, extra: !!c.extra, valor: c.extra ? 0 : c.ejec });
        });
        historico.forEach(h => {
            if (h.nivel !== 'persona' || !h.persona) return;
            const sm = semanaDe(h.fecha);
            const o = { fecha: sm.viernes, semana: sm.clave, viernes: sm.viernes, hist: true } as Obs;
            if (!pasaPeriodo(o) || !enSel(o)) return;
            if (selHerr && (h.herramienta || null) !== selHerr) return;
            if (plantas.length) return; // el histórico por persona no tiene planta
            if (selPersona && norm(h.persona) !== norm(selPersona)) return;
            filas.push({ fecha: sm.viernes, semana: `S${sm.semana}`, persona: titulo(h.persona), rol: h.rol || '—', herr: h.herramienta ? nombreHerramienta(h.herramienta) : 'Todas (Excel)',
                planta: '—', resultado: `${Number(h.cumplimiento).toFixed(1)} %`, ok: h.cumplimiento >= META_SP ? true : h.cumplimiento < LIM_INF ? false : null, hist: true });
        });
        if ((!selHerr || selHerr === 'TE') && !selPersona) teApp.forEach(x => {
            const sm = semanaDe(x.fecha);
            const o = { fecha: x.fecha, semana: x.semana, viernes: sm.viernes, hist: false } as Obs;
            if (!pasaPeriodo(o) || !enSel(o)) return;
            if (plantas.length && !plantas.includes(x.planta)) return;
            const f1 = (v: number | null) => (v == null ? '—' : `${v.toFixed(1)} %`);
            filas.push({ fecha: x.fecha, semana: `S${sm.semana}`, persona: '—', rol: 'Planta', herr: nombreHerramienta('TE'), planta: x.planta, plantas: [x.planta],
                resultado: `${f1(x.te)} (cobertura ${f1(x.cobertura)} · calidad HDT ${f1(x.calidad)})`, ok: x.te! >= META_SP ? true : x.te! < LIM_INF ? false : null, hist: false, te: x.te! });
        });
        return filas.sort((a, b) => b.fecha.localeCompare(a.fecha) || a.persona.localeCompare(b.persona) || a.herr.localeCompare(b.herr));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [cuposApp, teApp, historico, oculta, sel, mesSeg, selHerr, selPlanta, selPersona, plantasSel, anios, meses, semanasSel, diasSel]);
    type Conteo = { exig: number; ejec: number; pcts?: number[]; extra?: number; puntos?: number }
    const resumenDe = (clave: (f: typeof detalle[number]) => string | string[]) => {
        const m = new Map<string, { exigidas: number; ejecutadas: number; puntos: number; hist: number[]; adicionales: number; herr: Map<string, Conteo>; pers: Map<string, Conteo>; fechas: Set<string>; roles: Set<string>; plantas: Set<string> }>();
        detalle.forEach(f => { ([] as string[]).concat(clave(f)).forEach(k => {
            if (!k || k === '—') return;
            if (!m.has(k)) m.set(k, { exigidas: 0, ejecutadas: 0, puntos: 0, hist: [], adicionales: 0, herr: new Map(), pers: new Map(), fechas: new Set(), roles: new Set(), plantas: new Set() });
            const x = m.get(k)!;
            if (f.rol && f.rol !== '—') x.roles.add(f.rol);
            if (f.hist) { x.hist.push(parseFloat(f.resultado)); return; }
            if (f.te != null) {
                const h = x.herr.get(f.herr) || { exig: 0, ejec: 0, pcts: [] }; (h.pcts ||= []).push(f.te); x.herr.set(f.herr, h);
                (f.plantas || []).forEach(p => x.plantas.add(p));
                return;
            }
            if (f.extra) {
                // Adicional: se ve en ejecutadas y fechas, pero no cambia lo exigido ni el cumplimiento
                x.adicionales += 1; x.fechas.add(f.fecha);
                const ha = x.herr.get(f.herr) || { exig: 0, ejec: 0 }; ha.extra = (ha.extra || 0) + 1; x.herr.set(f.herr, ha);
                const pa = x.pers.get(f.persona) || { exig: 0, ejec: 0 }; pa.extra = (pa.extra || 0) + 1; x.pers.set(f.persona, pa);
                (f.plantas || []).forEach(p => x.plantas.add(p));
                return;
            }
            // puntos: lo que vale para el cumplimiento (1 hecha, 0,5 recuperada con una de más, 0 no hecha)
            const pts = f.valor ?? (f.ok ? 1 : 0);
            x.exigidas += 1; x.puntos += pts;
            if (f.ok) { x.ejecutadas += 1; x.fechas.add(f.fecha); }
            const h = x.herr.get(f.herr) || { exig: 0, ejec: 0 }; h.exig += 1; h.puntos = (h.puntos || 0) + pts; if (f.ok) h.ejec += 1; x.herr.set(f.herr, h);
            const pe = x.pers.get(f.persona) || { exig: 0, ejec: 0 }; pe.exig += 1; pe.puntos = (pe.puntos || 0) + pts; if (f.ok) pe.ejec += 1; x.pers.set(f.persona, pe);
            (f.plantas || []).forEach(p => x.plantas.add(p));
        }); });
        return [...m.entries()].map(([nombre, x]) => {
            // Con TE (un % por planta): promedio de las herramientas, cada una con su %; sin TE, ejecutadas ÷ exigidas
            const pctsTE = [...x.herr.values()].flatMap(h => h.pcts || []);
            const pctHerr = (h: Conteo) => (h.pcts?.length ? promedio(h.pcts)! : h.exig ? ((h.puntos ?? h.ejec) / h.exig) * 100 : 0);
            const pct = pctsTE.length ? promedio([...x.herr.values()].map(pctHerr))! : x.exigidas ? (x.puntos / x.exigidas) * 100 : (promedio(x.hist) ?? 0);
            const personas = [...x.pers.entries()].map(([n, c]) => ({ n, ...c, cumple: c.exig > 0 && ((c.puntos ?? c.ejec) / c.exig) * 100 >= META_SP }))
            return {
                nombre, exigidas: x.exigidas, ejecutadas: x.ejecutadas, adicionales: x.adicionales, pct, cumple: pct >= META_SP, soloExcel: !x.exigidas && !pctsTE.length,
                herramientas: [...x.herr.entries()].map(([n, c]) => ({ n, ...c })).sort((a, b) => a.n.localeCompare(b.n)),
                fechas: [...x.fechas].sort().reverse(),
                personas, personasNoCumplen: personas.filter(q => !q.cumple).map(q => q.n).sort(),
                rol: [...x.roles].join(', '), plantas: [...x.plantas].sort().join(', ')
            };
        }).sort((a, b) => a.pct - b.pct || a.nombre.localeCompare(b.nombre));
    };
    const resumenPersona = useMemo(() => resumenDe(f => f.persona),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [detalle]);
    // Por herramienta: solo lo exigido en la app (el histórico del Excel por persona no separa herramientas)
    const resumenHerramienta = useMemo(() => resumenDe(f => (f.hist ? '' : f.herr)),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [detalle]);
    const resumenPlanta = useMemo(() => resumenDe(f => (f.hist ? [] : f.plantas || [])),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [detalle]);
    const [buscaDetalle, setBuscaDetalle] = useState('');
    const detalleVisible = useMemo(() => {
        const t = norm(buscaDetalle);
        return t ? detalle.filter(f => [f.persona, f.herr, f.planta, f.resultado, f.rol].some(v => norm(v).includes(t))) : detalle;
    }, [detalle, buscaDetalle]);

    const quitarTodo = () => { setMesSeg(null); setSelPeriodo(null); setSelHerr(null); setSelPlanta(null); setSelPersona(null); };
    // Borrar filtros: lo elegido en las gráficas y los filtros del encabezado (el año vuelve al año en curso)
    const hayFiltros = !!(mesSeg || sel || selHerr || selPlanta || selPersona || plantasSel.length || meses.length || semanasSel.length || diasSel.length || rol !== 'todos' || anios.length !== 1 || anios[0] !== anioActual);
    const borrarFiltros = () => { quitarTodo(); setPlantasSel([]); setAnios([anioActual]); setMeses([]); setSemanasSel([]); setDiasSel([]); setRol('todos'); };

    const cargador = <div className="h-full flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>;
    const vacio = (t: string) => <div className="h-full flex items-center justify-center text-xs font-bold text-slate-500 text-center px-4">{t}</div>;
    // Títulos: lo elegido en las gráficas y, si no hay planta elegida en la gráfica, las plantas del filtro
    const plantasTitulo = selPlanta ? (selPlanta === SIN_PLANTA ? SIN_PLANTA : nombrePlanta(selPlanta)) : plantasSel.length ? (plantasSel.length > 2 ? `${plantasSel.length} plantas` : plantasSel.map(nombrePlanta).join(' + ')) : null;
    const sufijo = [selHerr && nombreHerramienta(selHerr), plantasTitulo, selPersona].filter(Boolean).join(' · ');

    // Barras en el tiempo (mes, semana o día): clic en una columna la elige como filtro
    const graficaTiempo = (cols: ReturnType<typeof columnasDe>, g: Gran) => (
        <ResponsiveContainer width="100%" height="100%">
            <BarChart data={cols.map(c => ({ ...c, colectivo: true }))} margin={{ top: 22, right: 4, left: 54, bottom: 0 }} style={{ cursor: 'pointer' }}
                onClick={(e: any) => {
                    const idx = e?.activeIndex != null ? Number(e.activeIndex) : NaN;
                    const col = Number.isInteger(idx) ? cols[idx] : cols.find(c => c.label === String(e?.activeLabel));
                    if (!col) return;
                    const quitar = !!sel && sel.key === col.key && sel.gran === g;
                    setSel(quitar ? null : { key: col.key, gran: g });
                    if (g === 'mes') setMesSeg(quitar ? null : col.key);
                }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="label" tick={{ fontSize: cols.length > 24 ? 8 : 10 }} interval={cols.length > 60 ? 'preserveStartEnd' : 0} />
                <YAxis tick={{ fontSize: 9 }} width={32} domain={[0, 100]} tickFormatter={v => `${v}%`} />
                <Tooltip content={<TooltipFlotante />} cursor={{ fill: '#f1f5f9' }} wrapperStyle={{ visibility: 'visible' }} />
                <ReferenceLine y={LIM_SUP} stroke={COLOR_META} strokeDasharray="4 4" strokeWidth={1.5}
                    label={{ value: `Sup. ${LIM_SUP}%`, position: 'left', offset: 34, fill: COLOR_META, fontSize: 9, fontWeight: 800 }} />
                <ReferenceLine y={LIM_INF} stroke={COLOR_LIM_INF} strokeDasharray="4 4" strokeWidth={1.5}
                    label={{ value: `Inf. ${LIM_INF}%`, position: 'left', offset: 34, fill: COLOR_LIM_INF, fontSize: 9, fontWeight: 800 }} />
                <Bar dataKey="valor" radius={[4, 4, 0, 0]} isAnimationActive={false} cursor="pointer" maxBarSize={48}>
                    {cols.map(c => <Cell key={c.key} fill={colorColectivo(c.valor)} fillOpacity={sel && sel.gran === g && sel.key !== c.key ? 0.3 : mesSeg && g === 'mes' && c.key !== mesSeg ? 0.3 : 1} />)}
                    <LabelList dataKey="valor" position="top" content={(p: any) => {
                        if (p.value == null || (cols.length > 60 && p.index % 2 === 1)) return null;
                        return <text x={p.x + p.width / 2} y={p.y - 5} textAnchor="middle" fontSize={cols.length > 24 ? 7.5 : cols.length > 20 ? 8 : 10} fontWeight={800} fill="#334155">{Number(p.value).toFixed(cols.length > 20 ? 0 : 1)}</text>;
                    }} />
                </Bar>
            </BarChart>
        </ResponsiveContainer>
    );

    // Barras horizontales de una categoría: clic = filtro cruzado; la elegida queda resaltada
    const barrasCategoria = (datos: any[], sel: string | null, onSel: (k: string | null) => void, anchoEje = 128) => (
        <ResponsiveContainer width="100%" height="100%" debounce={80} style={{ overflow: 'hidden' }}>
            <BarChart data={datos.map(d => ({ ...d, colectivo: true }))} layout="vertical" margin={{ top: 4, right: 44, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 9 }} tickFormatter={v => `${v}%`} />
                <YAxis type="category" dataKey="nombre" width={anchoEje} tick={{ fontSize: 10, fill: '#334155' }} interval={0} />
                <Tooltip content={<TooltipFlotante />} cursor={{ fill: '#f1f5f9' }} wrapperStyle={{ visibility: 'visible' }} />
                {/* Límites del semáforo, como en las gráficas en el tiempo: verde ≥ superior, amarillo entre límites, rojo < inferior */}
                <ReferenceLine x={LIM_SUP} stroke={COLOR_META} strokeDasharray="4 4" strokeWidth={1.5} />
                <ReferenceLine x={LIM_INF} stroke={COLOR_LIM_INF} strokeDasharray="4 4" strokeWidth={1.5} />
                <Bar dataKey="valor" radius={[0, 4, 4, 0]} barSize={14} isAnimationActive={false} cursor="pointer"
                    onClick={(d: any) => { const k = d?.payload?.key ?? d?.key; if (k) onSel(sel === k ? null : k); }}>
                    {datos.map(d => <Cell key={d.key} fill={colorColectivo(d.valor)} fillOpacity={sel && sel !== d.key ? 0.3 : 1} />)}
                    <LabelList dataKey="valor" position="right" formatter={(v: any) => (v == null ? 'sin dato' : `${Number(v).toFixed(1)}%`)} style={{ fontSize: 10, fontWeight: 800, fill: '#334155' }} />
                </Bar>
            </BarChart>
        </ResponsiveContainer>
    );

    return (
        <section className="bg-white rounded-2xl p-3.5 sm:p-4 shadow-sm border border-[#e2ded5]">
            {/* Alto de cada gráfica: con alto fijo, lo que queda después del encabezado, las tarjetas y los títulos, repartido en 2 filas */}
            <div className="space-y-2" style={{ ['--sp-h' as string]: altoPx ? `${Math.max(120, Math.floor((altoPx - 250) / 2))}px` : 'max(220px, calc((100dvh - 382px) / 2))' } as React.CSSProperties}>
                {/* Encabezado: título y acción a la izquierda, filtros a la derecha */}
                <div className="flex flex-wrap items-start justify-between gap-2 pb-2 border-b border-slate-100 text-xs">
                    <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-2">
                        <h2 className="text-base font-black text-[#324354] whitespace-nowrap">Cumplimiento Sistema de Producción</h2>
                        {/* Reglas de medición: a quién aplica cada herramienta, metas y cálculo */}
                        <a href="/sistema-produccion/reglas"
                            className="px-2 py-0.5 bg-white border border-[#e2ded5] hover:bg-[#F6F3EE] text-[#324354] rounded-lg text-[11px] font-bold flex items-center gap-1 whitespace-nowrap"
                            title="Ver las reglas con las que se mide el cumplimiento">
                            <BookOpenCheck className="w-3.5 h-3.5" /> Reglas de Medición del Sistema
                        </a>
                        <button type="button" onClick={borrarFiltros} disabled={!hayFiltros}
                            className="px-2 py-0.5 bg-white border border-[#e2ded5] hover:bg-[#F6F3EE] text-[#324354] rounded-lg text-[11px] font-bold flex items-center gap-1 whitespace-nowrap disabled:opacity-40 disabled:cursor-default"
                            title="Quita lo elegido en las gráficas y los filtros Planta, Mes, Semana y Día (el año vuelve al año en curso)">
                            <Eraser className="w-3.5 h-3.5" /> Borrar filtros
                        </button>
                    </div>
                    <div className="flex flex-wrap items-start gap-1.5 w-full lg:w-auto">
                        <FiltroPbi compacto titulo="Planta" seleccion={plantasSel} opciones={PLANTAS_SP.map(p => ({ value: p.value, label: `${p.value} · ${p.label}` }))}
                            onChange={v => { setPlantasSel(v); setSelPlanta(null); }} onBorrar={() => { setPlantasSel([]); setSelPlanta(null); }} puedeBorrar={plantasSel.length > 0} />
                        <FiltroPbi compacto titulo="Año" seleccion={anios.map(String)} opciones={aniosDisponibles.map(a => ({ value: String(a), label: String(a) }))} onChange={cambiarAnios} onBorrar={() => cambiarAnios([])} puedeBorrar={anios.length > 0} />
                        <FiltroPbi compacto titulo="Mes" seleccion={meses.map(String)} opciones={MESES.map((m, i) => ({ value: String(i + 1), label: m }))} onChange={cambiarMeses} onBorrar={() => cambiarMeses([])} puedeBorrar={meses.length > 0} />
                        <FiltroPbi compacto titulo="Semana" seleccion={semanasSel} opciones={opcionesSemana} onChange={cambiarSemanas} onBorrar={() => cambiarSemanas([])} puedeBorrar={semanasSel.length > 0} />
                        <FiltroPbi compacto titulo="Día" seleccion={diasSel} opciones={opcionesDia} onChange={cambiarDias} onBorrar={() => cambiarDias([])} puedeBorrar={diasSel.length > 0} />
                    </div>
                </div>

                {errores.length > 0 && (
                    <div className="p-2.5 bg-red-50 border border-red-300 rounded-xl text-xs font-bold text-red-800 space-y-0.5">
                        {errores.map(e => <p key={e} className="flex items-start gap-1.5"><AlertTriangle className="w-4 h-4 shrink-0" /> {e}</p>)}
                    </div>
                )}
                {!loading && sinPersona > 0 && (
                    <p className="text-[10px] font-semibold text-slate-500" title="Ejecuciones de Hora-Hora, OPT, OPT Sistémica, Bitácora o asistencias a la RRC de personas que no están en las Reglas de Medición (no tienen frecuencia exigida)">
                        {sinPersona} ejecución(es) de personas que no están en las Reglas de Medición no se cuentan.
                    </p>
                )}

                {chips.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="font-bold text-slate-500">Filtrando por:</span>
                        {chips.map(c => (
                            <button key={c.texto} onClick={c.quitar} className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#324354] text-white font-bold hover:bg-[#25323f]" title="Quitar este filtro">
                                <span className="capitalize">{c.texto}</span> <X className="w-3 h-3" />
                            </button>
                        ))}
                        {chips.length > 1 && <button onClick={quitarTodo} className="text-[11px] font-bold text-slate-500 hover:text-[#324354] underline">Quitar todo</button>}
                    </div>
                )}

                {/* Tarjetas: la general (filtros) y los periodos de medición: día, semana, mes y acumulado del año */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                    <div className="col-span-2 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white shadow-2xs flex flex-col justify-between min-w-0">
                        <span className="flex items-center justify-between gap-1">
                            <span className="text-[8px] font-bold uppercase truncate text-slate-500">Cumplimiento {sufijo ? `· ${sufijo}` : 'FIRPLAK'}{sel ? ` · ${nombreGran(sel.key, sel.gran)}` : ''}{mesSeg && sel?.gran !== 'mes' ? ` · ${nombreGran(mesSeg, 'mes')}` : ''}</span>
                            <span className="text-[8px] font-black px-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap" title={`Límite superior ${LIM_SUP} % · inferior ${LIM_INF} % (cumplimiento colectivo)`}>Sup. {LIM_SUP}% · Inf. {LIM_INF}%</span>
                        </span>
                        <span className="flex items-baseline justify-between gap-1">
                            <span className="text-lg sm:text-xl font-black leading-tight" style={{ color: colorColectivo(general.valor) }}>{loading ? '…' : pct(general.valor)}</span>
                            {!loading && <span className="text-[9px] font-bold text-slate-400 whitespace-nowrap">{general.programadas > 0 ? `${general.ejecutadas} hechas · ${general.programadas} exigidas${general.recuperadas ? ` · ${general.recuperadas} recuperada(s) al 50 %` : ''}` : general.semanas ? `${general.semanas} semana(s)` : 'sin datos'}</span>}
                        </span>
                    </div>
                    {kpis.map(k => (
                        <div key={k.titulo} className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white shadow-2xs flex flex-col justify-between min-w-0"
                            title={k.programadas ? `${k.ejecutadas} hechas · ${k.programadas} exigidas${k.recuperadas ? ` · ${k.recuperadas} recuperada(s) al 50 %` : ''}` : k.conHistorico ? 'Histórico del Excel ILU' : 'Sin ejecuciones exigidas en el periodo'}>
                            <span className="text-[8px] font-bold uppercase truncate text-slate-500">{k.titulo}</span>
                            <span className="flex items-baseline justify-between gap-1">
                                <span className="text-sm sm:text-base font-black leading-tight" style={{ color: colorColectivo(k.valor) }}>{loading ? '…' : pct(k.valor)}</span>
                                {!loading && k.programadas > 0 && <span className="text-[8px] font-bold text-slate-400 whitespace-nowrap">{k.ejecutadas}/{k.programadas}</span>}
                            </span>
                        </div>
                    ))}
                </div>

                {/* Fila 1 (como Calidad MS): mensual a la izquierda y seguimiento diario / semanal a la derecha.
                    Clic en una columna filtra herramienta, planta y persona por ese periodo. */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
                    <div className="lg:col-span-5 bg-white rounded-xl p-2.5 shadow-xs border border-slate-200">
                        <h3 className="min-w-0 truncate text-xs sm:text-sm font-black text-slate-800 mb-1.5">Cumplimiento {sufijo || 'FIRPLAK'} por Mes</h3>
                        <div className="h-[var(--sp-h)] w-full">
                            {loading ? cargador : !columnasMes.length ? vacio('Sin datos para los filtros elegidos.') : graficaTiempo(columnasMes, 'mes')}
                        </div>
                    </div>
                    <div className="lg:col-span-7 bg-white rounded-xl p-2.5 shadow-xs border border-slate-200">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                            <h3 className="min-w-0 truncate text-xs sm:text-sm font-black text-slate-800">
                                Seguimiento {granSeg === 'dia' ? 'Diario' : 'Semanal'} {sufijo || 'FIRPLAK'}{mesSeg ? ` · ${nombreGran(mesSeg, 'mes')}` : ''}
                            </h3>
                            <div className="flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[10px] shrink-0">
                                {([['dia', 'Diario'], ['semana', 'Semanal']] as const).map(([g, t]) => (
                                    <button key={g} onClick={() => { setGranSeg(g); if (sel && sel.gran !== 'mes') setSel(null); }}
                                        className={`px-1.5 py-0.5 rounded-md font-bold transition-all ${granSeg === g ? 'bg-[#324354] text-white shadow-xs' : 'text-slate-600 hover:text-black'}`}>{t}</button>
                                ))}
                            </div>
                        </div>
                        <div className="h-[var(--sp-h)] w-full">
                            {loading ? cargador : !columnasSeg.length ? vacio(granSeg === 'dia'
                                ? 'Sin ejecuciones exigidas por día para los filtros elegidos. El histórico del Excel es semanal: use Semanal.'
                                : 'Sin datos para los filtros elegidos.') : graficaTiempo(columnasSeg, granSeg)}
                        </div>
                    </div>
                </div>

                {/* Fila 2: por herramienta, por planta y por persona */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
                    <div className="lg:col-span-3 bg-white rounded-xl p-2.5 shadow-xs border border-slate-200">
                        <h3 className="text-xs sm:text-sm font-black text-slate-800 mb-1.5 truncate">Cumplimiento por Herramienta</h3>
                        {/* Alto mínimo por barra para que los nombres no se monten; si no caben, se desplaza */}
                        <div className="h-[var(--sp-h)] w-full overflow-y-auto overflow-x-hidden [scrollbar-gutter:stable]">
                            {loading ? cargador : !porHerramienta.length ? vacio('Sin datos por herramienta.') : (
                                <div style={{ height: `max(100%, ${porHerramienta.length * 30 + 30}px)` }}>{barrasCategoria(porHerramienta, selHerr, setSelHerr, 112)}</div>
                            )}
                        </div>
                    </div>
                    <div className="lg:col-span-4 bg-white rounded-xl p-2.5 shadow-xs border border-slate-200">
                        <h3 className="text-xs sm:text-sm font-black text-slate-800 mb-1.5 truncate">Cumplimiento por Planta</h3>
                        <div className="h-[var(--sp-h)] w-full overflow-y-auto overflow-x-hidden [scrollbar-gutter:stable]">
                            {loading ? cargador : !porPlanta.length ? vacio('Sin datos por planta.') : (
                                <div style={{ height: `max(100%, ${porPlanta.length * 20 + 30}px)` }}>{barrasCategoria(porPlanta, selPlanta, setSelPlanta, 92)}</div>
                            )}
                        </div>
                    </div>
                    <div className="lg:col-span-5 bg-white rounded-xl p-2.5 shadow-xs border border-slate-200">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                            <h3 className="min-w-0 truncate text-xs sm:text-sm font-black text-slate-800">Cumplimiento por Persona</h3>
                            <div className="flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[10px] shrink-0">
                                {([['todos', 'Todos'], ['Jefe', 'Jefes'], ['Supervisor', 'Supervisores'], ['Especialista', 'Especialistas'], ['Líder', 'Líderes']] as const).map(([r, t]) => (
                                    <button key={r} onClick={() => setRol(r)}
                                        className={`px-1.5 py-0.5 rounded-md font-bold transition-all ${rol === r ? 'bg-[#324354] text-white shadow-xs' : 'text-slate-600 hover:text-black'}`}>{t}</button>
                                ))}
                            </div>
                        </div>
                        <div className="h-[var(--sp-h)] w-full overflow-y-auto overflow-x-hidden [scrollbar-gutter:stable]">
                            {loading ? cargador : !porPersona.length ? vacio('Sin datos por persona.') : (
                                <div style={{ height: Math.max(porPersona.length * 24 + 16, 180) }}>
                                    {barrasCategoria(porPersona, selPersona, setSelPersona, 170)}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Resumen por persona y por planta: quién cumple y quién no (meta del Sistema de Producción), con los mismos filtros */}
                {([['persona', 'Resumen por persona', resumenPersona], ['planta', 'Resumen por planta', resumenPlanta], ['herramienta', 'Resumen por herramienta', resumenHerramienta]] as const).map(([tipo, tit, filas]) => (
                    <div key={tipo} className="bg-white rounded-xl p-2.5 shadow-xs border border-slate-200">
                        <h3 className="text-xs sm:text-sm font-black text-slate-800 mb-1.5">
                            {tit}
                            <span className="ml-2 text-[10px] font-bold">
                                <span className="text-emerald-700">{filas.filter(f => f.cumple).length} cumplen</span>
                                <span className="text-slate-400"> · </span>
                                <span className="text-rose-700">{filas.filter(f => !f.cumple).length} no cumplen</span>
                                <span className="text-slate-400"> (meta {META_SP} %)</span>
                            </span>
                        </h3>
                        <div className="max-h-[420px] overflow-auto">
                            <table className="w-full text-[11px]">
                                <thead className="sticky top-0 z-10 bg-[#324354] text-white text-[10px] uppercase">
                                    <tr>
                                        <th className="px-2 py-1.5 text-left font-black whitespace-nowrap">{tipo === 'persona' ? 'Persona' : tipo === 'planta' ? 'Planta' : 'Herramienta'}</th>
                                        {tipo === 'persona' && <th className="px-2 py-1.5 text-left font-black whitespace-nowrap">Rol · Planta</th>}
                                        {tipo !== 'persona' && <th className="px-2 py-1.5 text-left font-black whitespace-nowrap">Personas</th>}
                                        {tipo !== 'herramienta' && <th className="px-2 py-1.5 text-left font-black whitespace-nowrap">Herramientas (ejecutadas / exigidas)</th>}
                                        <th className="px-2 py-1.5 text-left font-black whitespace-nowrap">Fechas en que se ejecutó</th>
                                        {['Exigidas', 'Ejecutadas', 'No ejec.', 'Cumplimiento', 'Estado'].map(h => <th key={h} className="px-2 py-1.5 text-right font-black whitespace-nowrap">{h}</th>)}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 align-top">
                                    {filas.map(f => (
                                        <tr key={f.nombre} className="hover:bg-[#F6F3EE]">
                                            <td className="px-2 py-1.5 font-semibold text-[#324354] whitespace-nowrap">{f.nombre}{f.soloExcel && <span className="ml-1 text-[9px] text-slate-400">(Excel)</span>}</td>
                                            {tipo === 'persona' && <td className="px-2 py-1.5 text-slate-500 whitespace-nowrap">{[f.rol, f.plantas].filter(Boolean).join(' · ') || '—'}</td>}
                                            {tipo !== 'persona' && (
                                                <td className="px-2 py-1.5 min-w-[180px]">
                                                    <span className="font-bold text-[#324354]">{f.personas.length}</span>
                                                    {f.personasNoCumplen.length > 0 && <span className="text-rose-700" title={f.personasNoCumplen.join(', ')}> · {f.personasNoCumplen.length} no cumplen: {f.personasNoCumplen.slice(0, 4).join(', ')}{f.personasNoCumplen.length > 4 ? `, +${f.personasNoCumplen.length - 4}` : ''}</span>}
                                                </td>
                                            )}
                                            {tipo !== 'herramienta' && (
                                                <td className="px-2 py-1.5 min-w-[220px]">
                                                    <div className="flex flex-wrap gap-1">
                                                        {f.herramientas.map(h => (
                                                            <span key={h.n} className={`px-1.5 py-0.5 rounded font-bold whitespace-nowrap ${(h.pcts?.length ? promedio(h.pcts)! : h.exig ? ((h.puntos ?? h.ejec) / h.exig) * 100 : 0) >= META_SP ? 'bg-emerald-50 text-emerald-700' : h.ejec || h.pcts?.length ? 'bg-amber-50 text-amber-700' : 'bg-rose-50 text-rose-700'}`}>
                                                                {h.n} {h.pcts?.length ? `${promedio(h.pcts)!.toFixed(1)} %` : `${h.ejec + (h.extra || 0)}/${h.exig}`}
                                                            </span>
                                                        ))}
                                                        {!f.herramientas.length && <span className="text-slate-400">—</span>}
                                                    </div>
                                                </td>
                                            )}
                                            <td className="px-2 py-1.5 min-w-[200px] text-slate-600" title={f.fechas.map(x => x.split('-').reverse().join('/')).join(', ')}>
                                                {f.fechas.length ? <>{f.fechas.slice(0, 10).map(x => x.slice(8, 10) + '/' + x.slice(5, 7)).join(', ')}{f.fechas.length > 10 && <span className="text-slate-400"> +{f.fechas.length - 10} más</span>}</> : <span className="text-rose-600 font-bold">Ninguna</span>}
                                            </td>
                                            <td className="px-2 py-1.5 text-right">{f.exigidas || '—'}</td>
                                            <td className="px-2 py-1.5 text-right text-emerald-700 font-bold" title={f.adicionales ? `${f.ejecutadas} de lo exigido + ${f.adicionales} adicional(es) (no suben el cumplimiento por encima de 100 %)` : undefined}>{f.exigidas || f.adicionales ? f.ejecutadas + f.adicionales : '—'}</td>
                                            <td className="px-2 py-1.5 text-right text-rose-700 font-bold">{f.exigidas ? f.exigidas - f.ejecutadas : '—'}</td>
                                            <td className="px-2 py-1.5 text-right font-black whitespace-nowrap">{f.pct.toFixed(1)} %</td>
                                            <td className="px-2 py-1.5 text-right">
                                                <span className={`px-1.5 py-0.5 rounded font-bold whitespace-nowrap ${f.cumple ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>{f.cumple ? 'Cumple' : 'No cumple'}</span>
                                            </td>
                                        </tr>
                                    ))}
                                    {!filas.length && <tr><td colSpan={9} className="px-2 py-6 text-center text-slate-500">{loading ? 'Cargando…' : 'Sin datos para los filtros elegidos.'}</td></tr>}
                                </tbody>
                            </table>
                        </div>
                    </div>
                ))}

                {/* Detalle de lo calificado: todo lo exigido con su resultado (lo elegido en las gráficas y los filtros) */}
                <div className="bg-white rounded-xl p-2.5 shadow-xs border border-slate-200">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <h3 className="text-xs sm:text-sm font-black text-slate-800">
                            Detalle de lo calificado{chips.length ? ` · ${chips.map(c => c.texto).join(' · ')}` : ' · periodo de los filtros'}
                            <span className="ml-2 text-[10px] font-bold text-slate-500">
                                {detalle.filter(f => !f.hist && f.ok && !f.extra && f.te == null).length} de {detalle.filter(f => !f.hist && !f.extra && f.te == null).length} ejecutadas{detalle.some(f => f.extra) ? ` · ${detalle.filter(f => f.extra).length} adicional(es)` : ''}{detalle.some(f => f.hist) ? ` · ${detalle.filter(f => f.hist).length} semana(s) del Excel` : ''}
                            </span>
                        </h3>
                        <input value={buscaDetalle} onChange={e => setBuscaDetalle(e.target.value)} placeholder="Buscar persona, herramienta, planta…"
                            className="h-7 w-full sm:w-64 px-2.5 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-semibold outline-none focus:ring-2 focus:ring-[#7B8E90]" />
                    </div>
                    <div className="max-h-[520px] overflow-y-auto overflow-x-auto">
                        <table className="w-full text-[11px]">
                            <thead className="sticky top-0 bg-[#324354] text-white text-[10px] uppercase">
                                <tr>{['Fecha', 'Semana', 'Persona', 'Rol', 'Herramienta', 'Planta', 'Resultado'].map(h => <th key={h} className="px-2 py-1.5 text-left font-black whitespace-nowrap">{h}</th>)}</tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {detalleVisible.slice(0, 2000).map((f, i) => (
                                    <tr key={i} className="hover:bg-[#F6F3EE]">
                                        <td className="px-2 py-1 font-mono whitespace-nowrap">{f.fecha.split('-').reverse().join('/')}</td>
                                        <td className="px-2 py-1">{f.semana}</td>
                                        <td className="px-2 py-1 font-semibold text-[#324354] whitespace-nowrap">{f.persona}</td>
                                        <td className="px-2 py-1 text-slate-500">{f.rol}</td>
                                        <td className="px-2 py-1">{f.herr}</td>
                                        <td className="px-2 py-1 text-slate-500">{f.planta}</td>
                                        <td className="px-2 py-1">
                                            <span className={`px-1.5 py-0.5 rounded font-bold whitespace-nowrap ${f.ok === true ? 'bg-emerald-50 text-emerald-700' : f.ok === false ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'}`}>{f.resultado}</span>
                                        </td>
                                    </tr>
                                ))}
                                {!detalleVisible.length && <tr><td colSpan={7} className="px-2 py-6 text-center text-slate-500">{loading ? 'Cargando…' : 'Sin registros para los filtros elegidos.'}</td></tr>}
                            </tbody>
                        </table>
                        {detalleVisible.length > 2000 && <p className="text-[10px] text-slate-500 p-2">Se muestran 2.000 de {detalleVisible.length}: elija una semana o filtre para ver el resto.</p>}
                    </div>
                </div>
            </div>
        </section>
    );
}
