'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink, FileSpreadsheet, Info, Loader2, Plus, RefreshCw, Send, Trash2 } from 'lucide-react';
import { AgregarParo, Auto, ConSugerencias, Dato, campo, etiqueta, fechaLarga, hoyBogota, sinTildes } from './controles';
import { AvisoCopia, BotonCopiarGuardar, type ResultadoGuardar, copiarTexto, useCopiarGuardar } from './CopiarGuardar';
import { supabase } from '@/lib/supabase';
import AusentismoFila from './AusentismoFila';
import { sincronizarAusentismosTH } from '@/lib/informe-turno/ausentismosTH';
import {
    CAUSAS_PARO_MS, PROCESOS_PARO_REAL, totalMesones, sinParosNoReportados, type ListaParoReal, DatosAutoMs, FilaAusentismo, FilaParo, InformeMsGuardado, ManualMs, MOTIVOS_AUSENTISMO,
    TIPOS_EMPAQUE, TOLERANCIA_REFLEJADOS_MIN, informeAnteriorMs, INICIO_CUENTA_MESONES, kilosDelDia, mesonesFabricados, piezasDelDia, totalEmpaque, causasReflejadoMs, cargarPersonasMs, minutosParoAusentismo, personasAusentes, cargarDatosAutoMs, cargarEntregadoMs, cargarInformeAnteriorMs, cargarInformesMs, construirTextoExcelMs, construirTextoMs, guardarInformeMs,
    manualVacio, tiempoAReportarMs, ultracasterPorDefecto
} from '@/lib/informe-turno/ms';
import { catalogoParos } from '@/lib/productividad/datos';
import { registrarProductividadDesdeInformeMs } from '@/lib/productividad/desdeInformeMs';
import InputNumero from '@/components/ui/InputNumero'
import { esLunes } from '@/lib/esquema-vigencia'
import { cargarDotacionMs, conPersonalSabado, esSabadoDotacion, jornadaMs, personasSabado, tiempoRealProduccionMs } from '@/lib/informe-turno/dotacionMs'

type CampoNumero = Exclude<keyof ManualMs, 'ausentismos' | ListaParoReal | 'reflejados' | 'dotacion'>;
type ListaParos = ListaParoReal | 'reflejados';

// Informe de Turno → Mármol Sintético: informe final del turno que antes se escribía a mano en WhatsApp
export default function FormularioMs() {
    const [fecha, setFecha] = useState(hoyBogota());
    const [informes, setInformes] = useState<InformeMsGuardado[]>([]);
    const [errorInformes, setErrorInformes] = useState<string | null>(null);
    const [personas, setPersonas] = useState<string[]>([]);

    // Mismo atajo del Home: la app de Talento Humano recibe el correo del usuario
    const abrirTalentoHumano = async () => {
        const ventana = window.open('', '_blank');
        const { data } = await supabase.auth.getUser();
        const url = `https://talentohumano.vercel.app?email=${encodeURIComponent(data.user?.email || '')}`;
        if (ventana) ventana.location.href = url;
        else window.location.href = url;
    };

    // Personal activo de la planta para elegir los ausentes
    useEffect(() => {
        let vivo = true;
        cargarPersonasMs().then(d => { if (vivo) setPersonas(d); }).catch(() => { /* si falla, el nombre se escribe a mano */ });
        return () => { vivo = false; };
    }, []);
    const [recarga, setRecarga] = useState(0);

    const [auto, setAuto] = useState<DatosAutoMs | null>(null);
    const [cargandoAuto, setCargandoAuto] = useState(true);
    const [errorAuto, setErrorAuto] = useState<string | null>(null);

    const [m, setM] = useState<ManualMs>(manualVacio());
    const [guardando, setGuardando] = useState(false);
    const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
    // Familia más usada en el histórico de paros de MS para cada causa (sugerencia al reflejar)
    const [familiaSugerida, setFamiliaSugerida] = useState<Map<string, string>>(new Map());
    useEffect(() => {
        catalogoParos('MS').then(lista => {
            const m = new Map<string, Map<string, number>>();
            for (const p of lista) {
                const d = (p.descripcion || '').trim().toUpperCase(), f = (p.familia || '').trim().toUpperCase();
                if (!d || !f) continue;
                if (!m.has(d)) m.set(d, new Map());
                m.get(d)!.set(f, (m.get(d)!.get(f) || 0) + 1);
            }
            setFamiliaSugerida(new Map([...m.entries()].map(([d, c]) => [d, [...c.entries()].sort((a, b) => b[1] - a[1])[0][0]])));
        }).catch(() => undefined);
    }, []);
    const [copiadoExcel, setCopiadoExcel] = useState(false);
    const [listaLeida, setListaLeida] = useState(false);

    useEffect(() => {
        let vivo = true;
        cargarInformesMs(supabase)
            .then(d => { if (vivo) { setInformes(d); setErrorInformes(null); setListaLeida(true); } })
            .catch(e => { if (vivo) { setErrorInformes(e?.message || 'No se pudieron cargar los informes'); setListaLeida(true); } });
        return () => { vivo = false; };
    }, [recarga]);

    // Si se cambia de fecha mientras se lee, lo de la fecha anterior se descarta
    const fechaActual = useRef(fecha);
    const leerAuto = useCallback(async (f: string) => {
        fechaActual.current = f;
        setCargandoAuto(true);
        setErrorAuto(null);
        try {
            const d = await cargarDatosAutoMs(supabase, f);
            if (fechaActual.current === f) setAuto(d);
        } catch (e: any) {
            if (fechaActual.current !== f) return;
            setAuto(null);
            setErrorAuto(e?.message || 'No se pudieron leer los datos de Control de Piso');
        } finally {
            if (fechaActual.current === f) setCargandoAuto(false);
        }
    }, []);

    useEffect(() => { leerAuto(fecha); }, [fecha, leerAuto]);

    // Lo entregado cambia durante el turno: el informe de hoy lo vuelve a leer cada 5 minutos y al volver a la pestaña
    useEffect(() => {
        if (fecha !== hoyBogota()) return;
        const leer = async () => {
            if (document.hidden) return;
            try {
                const entregado = await cargarEntregadoMs(supabase, fecha);
                if (fechaActual.current === fecha) setAuto(p => (p ? { ...p, entregado, errorEntregado: undefined } : p));
            } catch { /* se deja el último dato leído */ }
        };
        const t = setInterval(leer, 5 * 60_000);
        document.addEventListener('visibilitychange', leer);
        return () => { clearInterval(t); document.removeEventListener('visibilitychange', leer); };
    }, [fecha]);

    // Personal del Esquema de Personal MS → meta de piezas del día (fórmula de BD_MS)
    const [cargandoDotacion, setCargandoDotacion] = useState(false);
    const [errorDotacion, setErrorDotacion] = useState<string | null>(null);
    const leerDotacion = async () => {
        const f = fecha;
        setCargandoDotacion(true);
        setErrorDotacion(null);
        try {
            const d = await cargarDotacionMs(f);
            setM(p => ({ ...p, dotacion: d }));
        } catch (e: any) {
            setErrorDotacion(e?.message || 'No se pudo leer el Esquema de Personal');
        } finally {
            setCargandoDotacion(false);
        }
    };

    const existente = useMemo(() => informes.find(i => i.fecha === fecha) || null, [informes, fecha]);

    // Al cambiar de fecha: si ya hay informe se carga para editar; si no, formulario nuevo
    useEffect(() => {
        const base = existente?.datos?.manual ? sinParosNoReportados({ ...manualVacio(), ...existente.datos.manual }) : manualVacio();
        // Informe de hoy ya guardado: si Acabado o Kilos eran los de Control de Piso, se siguen actualizando solos
        const ent = existente?.datos?.auto?.entregado;
        if (ent?.piezas && fecha === hoyBogota()) {
            if (base.acabado === String(ent.piezas)) base.acabado = '';
            if (base.kilos === String(ent.kilos)) base.kilos = '';
        }
        // Mesones, mesas y barras guardados tal como los calculó la app: se siguen calculando solos
        const fab = fecha >= INICIO_CUENTA_MESONES ? mesonesFabricados(ent, base) : null;
        if (fab) {
            if (base.mesones === String(fab.mesones)) base.mesones = '';
            if (base.mesaTrabajo === String(fab.mesas)) base.mesaTrabajo = '';
            if (base.barras === String(fab.barras)) base.barras = '';
        }
        setM(base);
        setMensaje(null);
        // Personal del Esquema de Personal y meta: un informe guardado conserva los de ese día; si no los tiene, se leen.
        // Los lunes rota el personal y el esquema se actualiza ese mismo día: se vuelven a leer siempre (solo cuentan
        // los cambios hasta las 23:59 del lunes, así que reabrirlo después no mueve la meta de ese día).
        if (!base.dotacion || esLunes(fecha)) void leerDotacion();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fecha, existente?.id]);

    // Lunes de hoy: al volver a la pestaña (p. ej. después de actualizar el esquema en otra) se relee la meta
    useEffect(() => {
        if (!esLunes(fecha) || fecha !== hoyBogota()) return;
        const leer = () => { if (!document.hidden) void leerDotacion(); };
        document.addEventListener('visibilitychange', leer);
        window.addEventListener('focus', leer);
        return () => { document.removeEventListener('visibilitychange', leer); window.removeEventListener('focus', leer); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fecha]);
    const metaGuardada = existente?.datos?.manual?.dotacion?.metaKilos ?? null;
    const metaCambio = esLunes(fecha) && metaGuardada != null && m.dotacion?.metaKilos != null && metaGuardada !== m.dotacion.metaKilos;

    // Informe anterior: se vuelve a leer al cambiar de fecha, al guardar y al volver a la pestaña, por si otra persona lo corrigió
    const [anteriorLeido, setAnteriorLeido] = useState<{ fecha: string; informe: InformeMsGuardado | null } | null>(null);
    useEffect(() => {
        let vivo = true;
        const leer = () => {
            if (document.hidden) return;
            cargarInformeAnteriorMs(supabase, fecha)
                .then(informe => { if (vivo) setAnteriorLeido({ fecha, informe }); })
                .catch(() => { /* se usa el de la lista de informes */ });
        };
        leer();
        document.addEventListener('visibilitychange', leer);
        window.addEventListener('focus', leer);
        return () => { vivo = false; document.removeEventListener('visibilitychange', leer); window.removeEventListener('focus', leer); };
    }, [fecha, recarga]);
    const anterior = useMemo(() => (anteriorLeido?.fecha === fecha ? anteriorLeido.informe : informeAnteriorMs(informes, fecha)), [anteriorLeido, informes, fecha]);
    // Acabado y Kilos: lo entregado en Control de Piso, salvo que se escriba otro valor o se borre ('-')
    const entregado = auto?.entregado?.piezas ? auto.entregado : null;
    // Empacadas del día anterior: salen siempre del último informe guardado (no se escriben)
    const antEmpaque = useMemo(() => Object.fromEntries(TIPOS_EMPAQUE.map(x => [x.ayer, anterior?.datos?.manual?.[x.hoy] || ''])) as Partial<ManualMs>, [anterior]);
    // Mesones, mesas y barras fabricados: se llenan solos desde el 16/12/2026 (entregado + empacado hoy − empacado el día anterior)
    const entregadoMes = fecha >= INICIO_CUENTA_MESONES ? entregado ?? existente?.datos?.auto?.entregado ?? null : null;
    const fabricados = useMemo(() => mesonesFabricados(entregadoMes, { ...m, ...antEmpaque }), [entregadoMes, m, antEmpaque]);
    // La meta (piezas y kilos) sale del Esquema de Personal: KG OBJETIVO DIA = OBJ PIEZAS × 10,5
    const mFinal = useMemo<ManualMs>(() => ({ ...m, programado: m.dotacion ? String(m.dotacion.meta) : m.programado, metaKilos: m.dotacion?.metaKilos != null ? String(m.dotacion.metaKilos) : '',
        acabado: m.acabado.trim() === '' && entregado ? String(entregado.piezas) : m.acabado,
        kilos: m.kilos.trim() === '' && entregado ? String(entregado.kilos) : m.kilos,
        mesones: m.mesones.trim() === '' && fabricados ? String(fabricados.mesones) : m.mesones,
        mesaTrabajo: m.mesaTrabajo.trim() === '' && fabricados ? String(fabricados.mesas) : m.mesaTrabajo,
        barras: m.barras.trim() === '' && fabricados ? String(fabricados.barras) : m.barras,
        ...antEmpaque }), [m, antEmpaque, entregado, fabricados]);
    const empHoy = totalEmpaque(mFinal, 'hoy');
    const empAyer = totalEmpaque(mFinal, 'ayer');
    const aNum = (s: string) => (s.trim() === '' || Number.isNaN(Number(s.replace(',', '.'))) ? null : Number(s.replace(',', '.')));
    const kgObjetivoDia = m.dotacion?.metaKilos ?? null;
    // Informes guardados antes del 13/12/2026 no traen el tiempo real: se usa la jornada de la fecha
    const tiempoReal = m.dotacion?.tiempoReal ?? tiempoRealProduccionMs(jornadaMs(fecha));
    const kilosReales = kilosDelDia(mFinal); // entregados + empacadas hoy − empacadas ayer
    const piezasReales = piezasDelDia(mFinal);
    // Tiempo a reflejar = TIEMPO A REPORTAR del Excel: (KG OBJETIVO DIA − kg al CEDI) × (tiempo real ÷ KG OBJETIVO DIA)
    const tiempoReflejar = tiempoAReportarMs(kgObjetivoDia, kilosReales, tiempoReal);
    // % de productividad del día (% PROD. KILOGRAMOS de BD_MS)
    const pctProductividad = kgObjetivoDia && kilosReales != null ? Math.round((kilosReales / kgObjetivoDia) * 1000) / 10 : null;
    const sumaReflejados = m.reflejados.reduce((s, p) => s + (aNum(p.minutos) ?? 0), 0);
    const limiteReflejados = tiempoReflejar == null ? null : tiempoReflejar + TOLERANCIA_REFLEJADOS_MIN;
    const excedido = limiteReflejados != null && sumaReflejados > limiteReflejados;
    const sinTiempo = tiempoReflejar != null && sumaReflejados >= tiempoReflejar;

    const texto = useMemo(() => construirTextoMs(fecha, mFinal, auto), [fecha, mFinal, auto]);

    const set = (k: CampoNumero, v: string) => setM(p => ({ ...p, [k]: v }));

    const setParo = (lista: ListaParos, i: number, k: keyof FilaParo, v: string) => setM(p => ({ ...p, [lista]: p[lista].map((x, j) => (j === i ? { ...x, [k]: v } : x)) }));
    const quitarParo = (lista: ListaParos, i: number) => setM(p => ({ ...p, [lista]: p[lista].filter((_, j) => j !== i) }));
    const agregarParo = (lista: ListaParos, causa = '', minutosDados = '') => {
        // Ausentismo en reflejados: los minutos se calculan con las personas ausentes (se pueden editar después)
        const ausentes = personasAusentes(m);
        const minutos = minutosDados || (lista === 'reflejados' && causa.startsWith('Ausentismo de') && ausentes > 0 ? String(minutosParoAusentismo(ausentes)) : '');
        setM(p => ({ ...p, [lista]: [...p[lista], { minutos, causa }] }));
        // Con la causa ya puesta solo falta escribir los minutos
        setTimeout(() => {
            const filas = document.querySelectorAll<HTMLInputElement>(`[data-paros="${lista}"] input[type="number"]`);
            filas[filas.length - 1]?.focus();
        }, 0);
    };

    // Un mismo paro no se puede repetir en la lista (ausentismo y no calidad cuentan como uno aunque cambie el detalle)
    const claveParo = (c: string) => {
        const t = c.trim().toLowerCase().replace(/\s+/g, ' ');
        if (t.startsWith('ausentismo de')) return 'ausentismo de';
        if (t.startsWith('no calidad por')) return 'no calidad por';
        return t;
    };
    const usadas = (lista: ListaParos, excepto = -1) => new Set(m[lista].filter((p, j) => j !== excepto && p.causa.trim()).map(p => claveParo(p.causa)));
    const hayRepetidos = ([...PROCESOS_PARO_REAL.map(x => x.lista), 'reflejados'] as ListaParos[])
        .some(l => m[l].some((p, i) => p.causa.trim() !== '' && usadas(l, i).has(claveParo(p.causa))));
    // Paros reales (pintura y vaciado) que aún no están en reflejados: salen en la lista de sugerencias de reflejados.
    // Alimentación y alistamiento no se reflejan. Al elegir uno, los minutos se proponen con los del paro real,
    // sin pasarse del tiempo que falta por reflejar.
    const noSeReflejan = (c: string) => /^(alimentacion|alistamiento)\b/.test(sinTildes(c.trim()));
    const sugeridosReales = (() => {
        const ya = usadas('reflejados');
        const porCausa = new Map<string, { causa: string; minutos: number }>();
        for (const p of PROCESOS_PARO_REAL.flatMap(x => m[x.lista])) {
            const causa = p.causa.trim();
            if (!causa || noSeReflejan(causa) || ya.has(claveParo(causa))) continue;
            const k = claveParo(causa);
            const previo = porCausa.get(k);
            porCausa.set(k, { causa: previo?.causa || causa, minutos: (previo?.minutos || 0) + (aNum(p.minutos) ?? 0) });
        }
        return [...porCausa.values()];
    })();
    const minutosReflejarReal = (causa: string) => {
        const s = sugeridosReales.find(x => claveParo(x.causa) === claveParo(causa));
        if (!s) return '';
        const resta = tiempoReflejar == null ? null : Math.max(0, tiempoReflejar - sumaReflejados);
        const min = resta != null && resta > 0 ? Math.min(s.minutos || resta, resta) : s.minutos;
        return min ? String(min) : '';
    };

    const avisar = (r: ResultadoGuardar) => { setMensaje(r); return r; };
    // Lo que impide guardar (null = todo bien)
    const validar = (): ResultadoGuardar | null => {
        if (cargandoAuto) return { ok: false, texto: 'Se está leyendo Control de Piso. Intente de nuevo en unos segundos.' };
        if (!listaLeida) return { ok: false, texto: 'Se están leyendo los informes anteriores. Intente de nuevo en unos segundos.' };
        if (hayRepetidos) return { ok: false, texto: 'Hay paros repetidos con la misma descripción. Sume los minutos en una sola fila y quite la repetida.' };
        if (excedido) return { ok: false, texto: `Los paros reflejados suman ${sumaReflejados} min y el tiempo a reflejar es ${tiempoReflejar} min (máximo ${limiteReflejados} min). Ajuste los minutos.` };
        return null;
    };

    const numero = (k: CampoNumero, label: string, ayuda?: string, sufijo?: string) => (
        <div>
            <label className={etiqueta} title={ayuda}>{label}{sufijo ? ` (${sufijo})` : ''}</label>
            <InputNumero type="number" inputMode="decimal" min={0} step="any" value={m[k]} onChange={e => set(k, e.target.value)} placeholder="0" className={campo} />
        </div>
    );

    // Campo que por defecto muestra el dato de Control de Piso; si se escribe otro valor, manda el escrito.
    // Si se borra, queda en BORRADO ('-'): el campo se ve vacío y el informe lo muestra sin dato,
    // en vez de volver a llenarse solo con el dato de Control de Piso.
    const BORRADO = '-';
    // nota: de dónde sale el cálculo; solo se ve al pasar el mouse o tocar la casilla
    const conDefecto = (k: CampoNumero, label: string, auto: number | undefined, origen: string, nota?: React.ReactNode) => (
        <div className={nota ? 'relative group' : undefined}>
            {nota && <div role="tooltip" className="hidden group-hover:block group-focus-within:block absolute bottom-full left-0 mb-1 z-30 w-60 rounded-lg bg-[#254153] text-white text-[11px] font-semibold leading-snug px-3 py-2 shadow-lg pointer-events-none">{nota}</div>}
            <label className={etiqueta}>{label}</label>
            <InputNumero type="number" inputMode="decimal" min={0} step="any" value={m[k] === BORRADO ? '' : m[k].trim() !== '' ? m[k] : auto != null ? String(auto) : ''} onChange={e => set(k, e.target.value === '' ? BORRADO : e.target.value)} placeholder="0" className={campo} />
            {m[k].trim() === '' ? auto != null && (
                <span className="text-[10px] font-bold text-sky-700 mt-0.5 inline-block">= {origen}</span>
            ) : auto != null && Number(m[k]) !== auto && (
                <button type="button" onClick={() => set(k, '')} className="text-[10px] font-bold text-sky-700 hover:underline mt-0.5">
                    Volver a {origen}: {auto}
                </button>
            )}
        </div>
    );

    // Cuenta de los fabricados, renglón por renglón
    const cuenta = (entregados: number | null | undefined, ayer: string, hoy: string, que: string) => fabricados && entregados != null ? (
        <>
            <span className="flex justify-between gap-2"><span>Entregado hoy a CEDI</span><b>{entregados}</b></span>
            <span className="flex justify-between gap-2"><span>− Empacado el día anterior</span><b>{aNum(ayer) ?? 0}</b></span>
            <span className="flex justify-between gap-2"><span>+ Empacado hoy</span><b>{aNum(hoy) ?? 0}</b></span>
            <span className="flex justify-between gap-2 mt-1 pt-1 border-t border-white/30 font-black"><span>= Fabricado ({que})</span><b>{Math.max(0, entregados - (aNum(ayer) ?? 0) + (aNum(hoy) ?? 0))}</b></span>
        </>
    ) : undefined;

    const listaParos = (lista: ListaParos, titulo: string, minutosOpcional = false, opciones: string[] = CAUSAS_PARO_MS, bloqueado = false) => (
        <div className="space-y-1.5" data-paros={lista}>
            <span className="text-[11px] font-black uppercase text-slate-600">{titulo}</span>
            {m[lista].map((p, i) => (
                <div key={i} className="grid grid-cols-[80px_1fr_auto] gap-2 items-start">
                    <InputNumero type="number" inputMode="decimal" min={0} step="any" value={p.minutos} onChange={e => setParo(lista, i, 'minutos', e.target.value)} placeholder={minutosOpcional ? 'min' : '0'} className={campo} title="Minutos" />
                    <div>
                        <ConSugerencias value={p.causa} onChange={v => setParo(lista, i, 'causa', v)} placeholder="Causa (ej. avería en extractor de cabina #2, se apagaba)"
                            opciones={opciones.filter(c => !usadas(lista, i).has(claveParo(c)))} invalido={p.causa.trim() !== '' && usadas(lista, i).has(claveParo(p.causa))} />
                        {p.causa.trim() !== '' && usadas(lista, i).has(claveParo(p.causa)) && (
                            <span className="text-[10px] font-bold text-rose-700">Paro repetido: sume los minutos en una sola fila.</span>
                        )}
                    </div>
                    <button type="button" onClick={() => quitarParo(lista, i)} className="w-9 flex items-center justify-center text-rose-600 hover:bg-rose-50 rounded-lg" title="Quitar"><Trash2 className="w-4 h-4" /></button>
                </div>
            ))}
            {/* Agregar paro escribiendo: se despliegan las sugerencias o se agrega el texto escrito; luego el cursor va a los minutos */}
            <div className="flex flex-wrap items-center gap-2">
                <AgregarParo opciones={opciones.filter(c => !usadas(lista).has(claveParo(c)))} onAgregar={c => agregarParo(lista, c, lista === 'reflejados' ? minutosReflejarReal(c) : '')} bloqueado={bloqueado} />
            </div>
        </div>
    );

    const guardar = async (): Promise<ResultadoGuardar> => {
        const falta = validar();
        if (falta) return avisar(falta);
        // El supervisor ya no elige el tipo de paro (familia): se toma solo la más usada en el histórico para esa causa,
        // si existe, para Productividad. Si no hay histórico queda sin familia.
        const reflejados = mFinal.reflejados.map(p => ({ ...p, familia: p.familia || familiaSugerida.get(p.causa.trim().toUpperCase()) || '' }));
        let manualFinal = { ...mFinal, reflejados };
        setGuardando(true);
        setMensaje(null);
        try {
            // Ausentismos a Talento Humano (sin doble registro); si TH falla, el informe se guarda igual
            const th = await sincronizarAusentismosTH(manualFinal.ausentismos, fecha, 'Marmol sintetico', 'Informe de Turno MS');
            manualFinal = { ...manualFinal, ausentismos: th.filas };
            setM(p => ({ ...p, ausentismos: th.filas }));
            await guardarInformeMs(supabase, { id: existente?.id, fecha, manual: manualFinal, auto, texto });
            // Registro en Productividad (antes se pegaba en el Excel): si falla, el informe ya quedó guardado
            let prod = '';
            try {
                const { data } = await supabase.auth.getUser();
                await registrarProductividadDesdeInformeMs(fecha, manualFinal, auto, data.user?.email ?? null);
                prod = ' También quedó registrado en Productividad.';
            } catch (e: any) {
                prod = ` No se pudo registrar en Productividad: ${e?.message || e}`;
            }
            setListaLeida(false);
            setRecarga(n => n + 1);
            return avisar({ ok: !prod.startsWith(' No'), texto: `Informe del ${fechaLarga(fecha)} guardado.${prod}${th.resumen}` });
        } catch (e: any) {
            return avisar({ ok: false, texto: e?.message || 'No se pudo guardar el informe' });
        } finally {
            setGuardando(false);
        }
    };

    const copiarExcel = async () => {
        const falta = validar();
        if (falta) return avisar(falta);
        await copiarTexto(construirTextoExcelMs(fecha, { ...mFinal, reflejados: mFinal.reflejados.map(p => ({ ...p, familia: p.familia || familiaSugerida.get(p.causa.trim().toUpperCase()) || '' })) }, auto));
        setCopiadoExcel(true);
        setTimeout(() => setCopiadoExcel(false), 2500);
    };

    const { estado: estadoCopia, aviso: avisoCopia, copiarGuardar } = useCopiarGuardar({
        clave: fecha, fecha, texto, manual: mFinal, existente, guardar, validar,
        cargando: !listaLeida || cargandoAuto || cargandoDotacion
    });

    // Guarda y abre WhatsApp con el informe listo para elegir el grupo
    const enviarWhatsapp = async () => {
        const falta = validar();
        if (falta) return avisar(falta);
        const ventana = window.open('', '_blank');
        await guardar();
        const url = `https://wa.me/?text=${encodeURIComponent(texto)}`;
        if (ventana) ventana.location.href = url;
        else window.location.href = url;
    };

    const a = auto;
    const cifra = (v: number | null) => (v == null ? '—' : v.toLocaleString('es-CO', { maximumFractionDigits: 1 }));
    const fechaCorta = (f: string) => f.split('-').reverse().join('/');
    const cargandoTxt = cargandoAuto ? <Loader2 className="w-4 h-4 animate-spin text-slate-400 inline" /> : '—';

    return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">

            {/* Formulario */}
            <section className={`lg:col-span-7 bg-white rounded-2xl p-3.5 sm:p-4 shadow-sm border ${existente ? 'border-amber-400 ring-4 ring-amber-100' : 'border-[#e2ded5]'} space-y-5`}>
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                    <div>
                        <span className="text-xs font-black uppercase bg-[#324354]/10 text-[#324354] px-2.5 py-1 rounded-md">MS · Mármol Sintético</span>
                        <h2 className="text-lg font-black text-[#324354] mt-1.5">Informe final de turno</h2>
                        <p className="text-xs text-slate-500 capitalize">{fechaLarga(fecha)}</p>
                    </div>
                    <div className="flex items-end gap-2">
                        {existente && (
                            <span className="text-[10px] font-black uppercase text-amber-800 bg-amber-100 border border-amber-300 rounded-md px-2 py-1" title={`Guardado por ${existente.usuario_email || '—'}`}>
                                Modo edición
                            </span>
                        )}
                        <button type="button" onClick={() => leerAuto(fecha)} disabled={cargandoAuto} className="h-[34px] px-2.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-100 flex items-center gap-1 disabled:opacity-50" title="Volver a leer Control de Piso y Calidad">
                            <RefreshCw className={`w-3.5 h-3.5 ${cargandoAuto ? 'animate-spin' : ''}`} /> Actualizar
                        </button>
                        <div>
                            <label className={etiqueta}>Fecha</label>
                            <input type="date" value={fecha} max={hoyBogota()} onChange={e => e.target.value && setFecha(e.target.value)} className={`${campo} w-40`} />
                        </div>
                    </div>
                </div>

                <p className="text-[11px] text-slate-500 flex items-start gap-1.5 -mt-2">
                    <Info className="w-3.5 h-3.5 shrink-0 mt-px" />
                    <span>Los datos con <Auto fuente="Control de Piso" /> o <Auto fuente="Calidad MS" /> se llenan solos. Solo diligencie los campos en blanco.</span>
                </p>

                {errorAuto && (
                    <p className="text-xs font-bold text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 flex items-center gap-2"><AlertTriangle className="w-4 h-4 shrink-0" /> {errorAuto}</p>
                )}

                {/* Personal del Esquema de Personal y meta del día */}
                <div className="rounded-xl border border-[#e2ded5] bg-[#F6F3EE] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2">
                            <h3 className="text-sm font-black text-[#324354]">Personal y meta del día</h3>
                            <Auto fuente="Esquema de Personal" />
                        </div>
                        <button type="button" onClick={() => void leerDotacion()} disabled={cargandoDotacion} title="Volver a leer el Esquema de Personal MS"
                            className="h-7 px-2.5 rounded-lg border border-slate-300 bg-white text-[11px] font-bold text-slate-600 hover:bg-slate-100 flex items-center gap-1 disabled:opacity-50">
                            <RefreshCw className={`w-3.5 h-3.5 ${cargandoDotacion ? 'animate-spin' : ''}`} /> Actualizar desde el esquema
                        </button>
                    </div>
                    {errorDotacion && <p className="text-xs font-bold text-rose-800 flex items-center gap-1.5 mb-2"><AlertTriangle className="w-4 h-4 shrink-0" /> {errorDotacion}</p>}
                    {metaCambio && (
                        <p className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-2 flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4 shrink-0" /> Lunes: la meta cambió con el Esquema de Personal (estaba guardada en {metaGuardada!.toLocaleString('es-CO', { maximumFractionDigits: 1 })} kg). Guarde el informe para que quede la nueva.
                        </p>
                    )}
                    {m.dotacion ? (
                        <>
                            <div className="grid grid-cols-2 gap-3 items-stretch">
                                <div className="bg-white rounded-lg border border-slate-200 px-3 py-2 text-center flex flex-col justify-center">
                                    <span className="block text-[10px] font-black uppercase text-slate-500">Personal esquema</span>
                                    <span className="text-2xl font-black text-[#324354] leading-tight">{m.dotacion.totalEsquema}</span>
                                    <span className="block text-[9px] text-slate-400">personas</span>
                                    {esSabadoDotacion(m.dotacion) && (
                                        <div className="mt-2 pt-2 border-t border-slate-200">
                                            <label className="block text-[10px] font-black uppercase text-amber-800" title="Personas del turno de sábado más quienes vienen en horas extras">Trabajan el sábado</label>
                                            <InputNumero type="number" inputMode="numeric" min={0} step={1}
                                                value={String(m.dotacion.personalSabado ?? personasSabado(m.dotacion))}
                                                onChange={e => { const v = Math.max(0, Math.round(Number(e.target.value) || 0)); setM(p => (p.dotacion ? { ...p, dotacion: conPersonalSabado(p.dotacion, v) } : p)); }}
                                                className="mt-0.5 w-20 mx-auto h-8 text-center text-lg font-black text-[#324354] bg-white border border-amber-300 rounded-lg focus:ring-2 focus:ring-amber-200 outline-none" />
                                            <span className="block text-[9px] text-slate-500 mt-0.5">incluye horas extras · 400 min</span>
                                        </div>
                                    )}
                                </div>
                                <div className="bg-[#324354] text-white rounded-lg px-3 py-2 text-center">
                                    <span className="block text-[10px] font-black uppercase text-white/70">Meta del día</span>
                                    {m.dotacion.metaKilos != null && (
                                        <span className="block text-2xl font-black leading-tight" title={`${m.dotacion.meta} piezas × ${String(m.dotacion.factorKg).replace('.', ',')} kg/pieza`}>
                                            {m.dotacion.metaKilos.toLocaleString('es-CO', { maximumFractionDigits: 1 })} <span className="text-xs font-bold text-white/70">kg</span>
                                        </span>
                                    )}
                                    <span className={`block text-[11px] text-white/80 ${m.dotacion.metaKilos != null ? 'mt-1 pt-1 border-t border-white/20' : ''}`}>
                                        <span className="font-black text-white">{m.dotacion.meta.toLocaleString('es-CO')}</span> piezas
                                    </span>
                                </div>
                            </div>
                        </>
                    ) : !errorDotacion && (
                        <p className="text-xs text-slate-500 flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Leyendo el Esquema de Personal…</p>
                    )}
                </div>

                {/* 1. Ausentismos */}
                <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <h3 className="text-sm font-black text-[#324354]">1. Ausentismos <span className="text-xs font-bold text-slate-400">({m.ausentismos.filter(x => x.nombre.trim()).length})</span></h3>
                        {/* Atajo a la app de Talento Humano, donde queda registrado el ausentismo */}
                        <button type="button" onClick={abrirTalentoHumano}
                            className="px-2.5 py-1 rounded-lg border border-[#324354] text-[#324354] text-[11px] font-black hover:bg-[#324354] hover:text-white flex items-center gap-1">
                            <ExternalLink className="w-3.5 h-3.5" /> Abrir Talento Humano
                        </button>
                    </div>
                    <div className="space-y-1.5">
                        {m.ausentismos.map((x, i) => (
                            <AusentismoFila key={i} fila={x} fecha={fecha} motivos={MOTIVOS_AUSENTISMO}
                                personas={personas.filter(n => n === x.nombre || !m.ausentismos.some(o => o.nombre === n))}
                                onCambio={c => setM(p => ({ ...p, ausentismos: p.ausentismos.map((y, j) => (j === i ? { ...y, ...c } : y)) }))}
                                onQuitar={() => setM(p => ({ ...p, ausentismos: p.ausentismos.filter((_, j) => j !== i) }))} />
                        ))}
                        <button type="button" onClick={() => setM(p => ({ ...p, ausentismos: [...p.ausentismos, { nombre: '', motivo: '' }] }))} className="w-full py-1.5 rounded-lg border-2 border-dashed border-slate-300 text-xs font-bold text-slate-500 hover:border-[#324354] hover:text-[#324354] flex items-center justify-center gap-1">
                            <Plus className="w-3.5 h-3.5" /> Agregar persona
                        </button>
                    </div>
                </div>

                {/* 2. Producción */}
                <div>
                    <h3 className="text-sm font-black text-[#324354] mb-2">2. Producción</h3>

                    <div className="flex items-center gap-2 mb-1.5"><span className="text-[11px] font-black uppercase text-slate-600">Pintura</span><Auto fuente="Control de Piso" /></div>
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 mb-3">
                        <Dato t="Total" v={a ? a.pintura.total : cargandoTxt} />
                        <Dato t="Línea 1" v={a ? a.pintura.l1 : cargandoTxt} />
                        <Dato t="Línea 2" v={a ? a.pintura.l2 : cargandoTxt} />
                        <Dato t="Línea 3" v={a ? a.pintura.l3 : cargandoTxt} />
                        <div title={a?.coloresDetalle.map(c => `${c.nombre}: ${c.cantidad}`).join('\n') || 'Piezas pintadas que no son blanco, natural ni marfil'}>
                            <Dato t="Colores" v={a ? a.colores : cargandoTxt} />
                        </div>
                    </div>

                    <div className="flex items-center gap-2 mb-1.5"><span className="text-[11px] font-black uppercase text-slate-600">Vaciado</span><Auto fuente="Control de Piso" /></div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
                        <Dato t="Total" v={a ? a.vaciado.total : cargandoTxt} />
                        <Dato t="Pequeñas" v={a ? a.vaciado.pequenas : cargandoTxt} />
                        <Dato t="Medianas" v={a ? a.vaciado.medianas : cargandoTxt} />
                        <Dato t="Grandes" v={a ? a.vaciado.grandes : cargandoTxt} />
                    </div>
                    {!!a?.vaciado.sinTamano?.length && (
                        <p className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 -mt-1.5 mb-3 flex items-start gap-2">
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            <span>
                                {a.vaciado.sinTamano.reduce((s, x) => s + x.cantidad, 0)} pieza(s) vaciada(s) sin tamaño en el maestro de productos, por eso Pequeñas + Medianas + Grandes no da el total:{' '}
                                {a.vaciado.sinTamano.map(x => `${x.nombre} × ${x.cantidad}`).join('; ')}. Corrija el tamaño del producto en Control de Piso.
                            </span>
                        </p>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mb-2.5">
                        {numero('cnc', 'Piezas ruteadas CNC')}
                        {numero('adm', 'Piezas vaciadas ADM')}
                        {conDefecto('ultracaster', 'Piezas vaciadas Ultracaster', ultracasterPorDefecto(m, a), Number(m.adm.replace(',', '.')) > 0 ? 'total de vaciado − ADM' : 'total de vaciado')}
                    </div>
                    {/* Piezas empacadas: van antes de Acabado y Kilos, para ver el total del día antes de ajustar paros */}
                    <span className="block mt-4 text-[11px] font-black uppercase text-slate-600">Piezas empacadas</span>
                    <p className="text-[11px] text-slate-500 mb-2">Piezas terminadas hoy que no se alcanzaron a entregar en Control de Piso. Suman hoy y se descuentan mañana.</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 mb-3 items-end">
                        {TIPOS_EMPAQUE.map(x => <div key={x.hoy} className="min-w-0 [&_label]:whitespace-nowrap">{numero(x.hoy, `${x.nombre} × ${x.kg} kg`)}</div>)}
                    </div>
                    {empHoy.vacio && <p className="-mt-1.5 mb-3 text-[11px] font-bold text-amber-800">Falta diligenciar. Si no quedó ninguna pieza empacada, escriba 0.</p>}

                    <span className="block mt-4 mb-1.5 text-[11px] font-black uppercase text-slate-600">Entregado en Control de Piso</span>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {conDefecto('acabado', 'Acabado', entregado?.piezas, 'Control de Piso')}
                        {conDefecto('kilos', 'Kilos entregados CEDI (kg)', entregado?.kilos, 'Control de Piso')}
                    </div>
                    {!cargandoAuto && !entregado && <p className="mt-1.5 text-[11px] font-bold text-amber-800">{a?.errorEntregado ? `No se pudo leer lo entregado: ${a.errorEntregado}. Escriba los datos.` : 'Control de Piso no tiene piezas entregadas en esta fecha.'}</p>}
                    {!!entregado?.sinPeso && <p className="mt-1.5 text-[11px] font-bold text-amber-800">Hay {entregado.sinPeso} pieza(s) entregada(s) sin peso en Control de Piso: los kilos quedan por debajo.</p>}
                    <p className="mt-1.5 text-[11px] text-slate-500 flex items-start gap-1.5">
                        <Info className="w-3.5 h-3.5 shrink-0 mt-px" />
                        <span>Se llenan solos con lo entregado en Control de Piso y se pueden corregir o borrar, <b>sin sumar ni restar las piezas empacadas</b>: eso se calcula solo en el total del día.</span>
                    </p>
                    <div className="rounded-xl border border-[#e2ded5] bg-[#F6F3EE] p-3 mt-3 overflow-x-auto">
                        <table className="w-full text-xs text-right text-slate-600">
                            <thead className="text-[10px] uppercase font-black text-slate-500"><tr><th className="text-left">Total del día</th><th>Piezas</th><th>Kilos</th></tr></thead>
                            <tbody>
                                <tr><td className="text-left py-0.5">Entregado en Control de Piso</td><td>{cifra(aNum(mFinal.acabado))}</td><td>{cifra(aNum(mFinal.kilos))}</td></tr>
                                <tr><td className="text-left py-0.5">+ Piezas empacadas hoy</td><td>{cifra(empHoy.piezas)}</td><td>{cifra(empHoy.kilos)}</td></tr>
                                <tr><td className="text-left py-0.5">− Piezas empacadas del día anterior{anterior ? ` (${fechaCorta(anterior.fecha)})` : ''}</td><td>{cifra(empAyer.piezas)}</td><td>{cifra(empAyer.kilos)}</td></tr>
                                <tr className="border-t border-slate-300 font-black text-sm text-[#324354]"><td className="text-left pt-1">Cuenta para hoy</td><td className="pt-1">{cifra(piezasReales)}</td><td className="pt-1">{cifra(kilosReales)}</td></tr>
                            </tbody>
                        </table>
                        {anterior && empAyer.vacio && (
                            <p className="mt-2 text-[11px] font-bold text-amber-800">
                                El informe del {fechaCorta(anterior.fecha)} quedó sin piezas empacadas, por eso no se resta nada.{' '}
                                <button type="button" onClick={() => setFecha(anterior.fecha)} className="underline hover:text-[#324354]">Abrir ese informe</button> para diligenciarlas y guardar (guarde primero lo que lleva en este).
                            </p>
                        )}
                    </div>
                </div>

                {/* 3. Calidad */}
                <div>
                    <div className="flex items-center gap-2 mb-2"><h3 className="text-sm font-black text-[#324354]">3. Calidad</h3><Auto fuente="Calidad MS" /></div>
                    {a?.errorCalidad && (
                        <p className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-2 flex items-center gap-2"><AlertTriangle className="w-4 h-4 shrink-0" /> Calidad MS: {a.errorCalidad}</p>
                    )}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
                        <Dato t="Calidad" v={a ? (a.calidad == null ? '—' : `${Math.round(a.calidad)}%`) : cargandoTxt} />
                        <Dato t="Revisadas en inspección" v={a ? a.revisadas : cargandoTxt} />
                    </div>
                    <span className="text-[11px] font-black uppercase text-slate-600">RRC</span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 mt-1">
                        {(a?.rrc || []).map(d => (
                            <div key={d.nombre} className="flex justify-between items-start gap-2 text-xs py-1 border-b border-slate-100">
                                <span className="text-slate-600 min-w-0">
                                    {d.nombre}
                                    {/* Defecto(s) del catálogo de Calidad MS que se contaron en esta línea */}
                                    <span className={`block text-[10px] truncate ${d.fuentes?.length ? 'text-slate-400' : 'text-amber-700 font-bold'}`} title={d.fuentes?.join('\n')}>
                                        {d.fuentes?.length ? `Cuenta: ${d.fuentes.join(' + ')}` : 'No se encontró en el catálogo de defectos'}
                                    </span>
                                </span>
                                <span className={`font-black ${d.cantidad > 0 ? 'text-[#d14747]' : 'text-slate-400'}`}>{d.cantidad}</span>
                            </div>
                        ))}
                    </div>
                    {a && a.otrosDefectos.length > 0 && (
                        <details className="mt-2">
                            <summary className="text-[11px] font-bold text-slate-500 cursor-pointer">Otros defectos registrados ese día ({a.otrosDefectos.length}) · no van en el informe</summary>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 mt-1">
                                {a.otrosDefectos.map(d => (
                                    <div key={d.nombre} className="flex justify-between text-[11px] py-0.5 text-slate-500"><span>{d.nombre}</span><span className="font-bold">{d.cantidad}</span></div>
                                ))}
                            </div>
                        </details>
                    )}
                </div>

                {/* 4. Paros */}
                <div>
                    <h3 className="text-sm font-black text-[#324354] mb-2">4. Paros reales</h3>
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                        {PROCESOS_PARO_REAL.map(x => <div key={x.lista}>{listaParos(x.lista, x.nombre)}</div>)}
                    </div>
                </div>
                <div>
                    <h3 className="text-sm font-black text-[#324354] mb-2">5. Paros reflejados</h3>
                    {/* Tiempo a reflejar: columna TIEMPO A REPORTAR de BD_MS (Excel Nivel de productividad) */}
                    <div className="rounded-xl border border-slate-200 bg-[#F6F3EE] p-3 mb-3 flow-root">
                        {/* % de productividad = % PROD. KILOGRAMOS del Excel: kg entregados al CEDI ÷ KG OBJETIVO DIA (objetivo 90 %) */}
                        {pctProductividad != null && (
                            <div className="float-right ml-3 mb-1 rounded-lg px-3 py-1.5 text-center text-white" style={{ background: pctProductividad >= 90 ? "#59a96a" : pctProductividad >= 80 ? "#deb841" : "#d14747" }}
                                title={`${kilosReales} kg del día ÷ ${kgObjetivoDia} kg meta del día (objetivo 90 %)`}>
                                <span className="block text-[9px] font-black uppercase text-white/85">% Productividad</span>
                                <span className="text-xl font-black leading-tight">{pctProductividad.toLocaleString("es-CO", { maximumFractionDigits: 1 })} %</span>
                            </div>
                        )}
                        <p className="text-[11px] text-slate-600">
                            {kgObjetivoDia == null
                                ? 'Falta la meta del día en kilos (Personal y meta del día).'
                                : kilosReales == null
                                    ? 'Escriba los kilos entregados al CEDI (sección 2) para calcular el tiempo a reflejar.'
                                    : `(${kgObjetivoDia.toLocaleString('es-CO', { maximumFractionDigits: 1 })} kg meta del día − ${kilosReales.toLocaleString('es-CO')} kg del día) × (${tiempoReal} min ÷ ${kgObjetivoDia.toLocaleString('es-CO', { maximumFractionDigits: 1 })} kg) = ${tiempoReflejar ?? '-'} min`}
                        </p>
                        {tiempoReflejar != null && (
                            tiempoReflejar === 0 ? (
                                <p className="text-[11px] font-bold text-emerald-700 mt-1">Se cumplió la meta de kilos: no hay tiempo para reflejar.</p>
                            ) : (
                                <p className={`text-sm font-black mt-1.5 flex items-center gap-1.5 ${excedido ? 'text-rose-700' : sumaReflejados >= tiempoReflejar ? 'text-emerald-700' : 'text-[#324354]'}`}>
                                    {excedido && <AlertTriangle className="w-4 h-4 shrink-0" />}
                                    Tiempo a reflejar: {tiempoReflejar} min · Reflejado: {sumaReflejados} min ·{' '}
                                    {excedido
                                        ? `Se pasa por ${sumaReflejados - tiempoReflejar} min (máximo ${TOLERANCIA_REFLEJADOS_MIN} min). Ajuste los minutos para poder guardar.`
                                        : sumaReflejados >= tiempoReflejar ? 'Completo' : `Faltan ${tiempoReflejar - sumaReflejados} min`}
                                </p>
                            )
                        )}
                    </div>
                    {listaParos('reflejados', 'Reflejados', true, [...new Set([...sugeridosReales.map(s => s.causa), ...causasReflejadoMs(m, a)])], sinTiempo)}
                </div>

                {/* 6. Otros */}
                <div>
                    <h3 className="text-sm font-black text-[#324354] mb-2">6. Otros</h3>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mb-2.5 [&_label]:flex [&_label]:items-end [&_label]:min-h-[34px]">{/* nombres de 1 o 2 renglones: las casillas quedan a la misma altura */}
                        {numero('reparacion', 'Piezas de reparación')}
                        {conDefecto('desgelcadas', 'Piezas desgelcadas', a?.desgelcadas, 'Control de Piso')}
                        {conDefecto('mesones', 'Mesones', fabricados?.mesones, 'calculado', cuenta(entregadoMes?.mesones, mFinal.antMesones, mFinal.empMesones, 'mesones'))}
                        {conDefecto('mesaTrabajo', 'Mesa de trabajo', fabricados?.mesas, 'calculado', cuenta(entregadoMes && (entregadoMes.mesas ?? 0) + (entregadoMes.barras ?? 0), mFinal.antMesasBarras, mFinal.empMesasBarras, 'mesas/barras'))}
                        {conDefecto('barras', 'Barras', fabricados?.barras, 'calculado')}
                    </div>
                    {/* Las mesas de trabajo y las barras cuentan como mesones. Misma cuenta de las piezas: entregado + empacado hoy − empacado el día anterior */}
                    {totalMesones(mFinal) != null && (
                        <p className="mb-2.5 text-xs font-black text-[#324354]">
                            Mesones+mesas/barras = {totalMesones(mFinal)}
                        </p>
                    )}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {numero('linea', 'Línea')}
                        {numero('lineaBuffer', 'Línea buffer')}
                        {numero('pulido', 'Pulido')}
                    </div>
                </div>

                <div className="-mx-3.5 sm:-mx-4 -mb-3.5 sm:-mb-4 px-4 py-3 bg-[#F6F3EE] border-t border-[#e2ded5] rounded-b-2xl flex flex-wrap items-center justify-end gap-2">
                    {mensaje && (
                        <span className={`mr-auto text-xs font-bold flex items-center gap-1.5 ${mensaje.ok ? 'text-emerald-700' : 'text-rose-700'}`}>
                            {mensaje.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />} {mensaje.texto}
                        </span>
                    )}
                    <button onClick={guardar} disabled={guardando} className="px-5 py-2 rounded-lg bg-[#324354] hover:bg-[#25323f] text-white text-sm font-bold disabled:opacity-50 flex items-center gap-1.5">
                        {guardando && <Loader2 className="w-4 h-4 animate-spin" />} {existente ? 'Guardar cambios' : 'Guardar informe'}
                    </button>
                </div>
            </section>

            {/* Vista previa del mensaje y últimos informes */}
            <aside className="lg:col-span-5 space-y-3">
                <section className="bg-[#324354] text-white rounded-2xl p-3 shadow-sm space-y-2 lg:sticky lg:top-[100px]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-[10px] font-black uppercase tracking-wider text-white/70">Mensaje para WhatsApp</h3>
                        <div className="flex gap-1.5">
                            <button onClick={() => copiarExcel()} className="px-2.5 py-1.5 rounded-lg bg-white text-[#324354] hover:bg-slate-100 text-xs font-black flex items-center gap-1" title="Copia los datos con los nombres de columna de BD_MS y BD_PAROS para pegarlos en Claude para Excel">
                                {copiadoExcel ? <CheckCircle2 className="w-3.5 h-3.5" /> : <FileSpreadsheet className="w-3.5 h-3.5" />} {copiadoExcel ? 'Copiado' : 'Pasar a Excel'}
                            </button>
                            <BotonCopiarGuardar estado={estadoCopia} onClick={copiarGuardar} disabled={guardando} />
                            <button onClick={enviarWhatsapp} disabled={guardando} className="px-2.5 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#1fb757] text-[#0b3d1f] text-xs font-black flex items-center gap-1 disabled:opacity-50" title="Guarda el informe y abre WhatsApp para elegir el grupo">
                                <Send className="w-3.5 h-3.5" /> Guardar y enviar
                            </button>
                        </div>
                    </div>
                    <AvisoCopia texto={avisoCopia} />
                    <pre className="bg-white text-[#1f2c36] rounded-xl p-3 text-[11.5px] leading-snug whitespace-pre-wrap font-sans max-h-[calc(100vh-190px)] overflow-y-auto">{texto}</pre>
                </section>

                <section className="bg-white rounded-2xl p-3 shadow-sm border border-[#e2ded5]">
                    <h3 className="text-xs font-black text-[#324354] mb-1.5">Últimos informes</h3>
                    {errorInformes ? (
                        <p className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">{errorInformes}</p>
                    ) : (
                        <>
                            <table className="w-full text-[11px]">
                                <thead className="text-[9px] uppercase text-slate-500 border-b border-slate-200">
                                    <tr><th className="text-left py-1">Fecha</th><th className="text-left">Supervisor</th></tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {informes.slice(0, 12).map(r => (
                                        <tr key={r.id} onClick={() => setFecha(r.fecha)} className={`cursor-pointer hover:bg-slate-50 ${r.fecha === fecha ? 'bg-amber-50' : ''}`} title="Abrir para editar">
                                            <td className="py-1 font-bold text-slate-700">{r.fecha.split('-').reverse().join('/')}</td>
                                            <td className="text-slate-500 truncate max-w-[200px]">{r.usuario_email || '—'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                            {!informes.length && <p className="text-xs text-slate-400 text-center py-4">Aún no hay informes guardados.</p>}
                        </>
                    )}
                </section>
            </aside>
        </div>
    );
}
