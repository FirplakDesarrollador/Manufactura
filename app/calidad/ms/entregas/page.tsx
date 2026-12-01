'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, ClipboardCopy, Download, Loader2, PackageX, Pencil, RefreshCw, Truck, Undo2 } from 'lucide-react';
import Header from '@/components/opt-sistemica/Header';
import { supabase } from '@/lib/supabase';
import { CORTE_ENTREGA_DESTRUCCIONES_ID, CORTE_ENTREGA_SALDOS_ID, cargarCatalogoSkuMs, costoSaldo, normalizarSku, type CatalogoSkuMs, type SkuSap } from '@/lib/calidad/skuSapMs';

// Entregas de Saldos y Destrucciones MS (las hace el operario de entregas, martes y jueves):
//  - Saldos: traslado de la bodega MP-10 a la MP-06, con SKU + descripción + cantidad
//  - Destrucciones: salida de bodega
// Pendiente = registros de Calidad MS (Saldo - X / Destrucción - X) posteriores al corte y sin entrega.
// Registrar la entrega los marca (ms_reporte_defectos.entrega_id) y ya no vuelven a salir. Anular una entrega
// la deja inactiva y libera sus registros (no se borra nada).

type Tipo = 'saldo' | 'destruccion';
const TIPOS: { id: Tipo; label: string; accion: string; corte: number }[] = [
    { id: 'saldo', label: 'Saldos', accion: 'Traslado MP-10 → MP-06', corte: CORTE_ENTREGA_SALDOS_ID },
    { id: 'destruccion', label: 'Destrucciones', accion: 'Salida de bodega', corte: CORTE_ENTREGA_DESTRUCCIONES_ID }
];

interface Registro {
    id: number;
    created_at: string;
    defecto: any;
    sku: string | null;
    sku_descripcion: string | null;
    entrega_id: number | null;
    producto_id: number | null;
    producto?: { Referencia?: string | null } | null;
}

// posibles: para los registros anteriores al SKU, los SKU de SAP de su referencia tradicional (la app no guardaba el color)
interface Grupo { clave: string; sku: string; descripcion: string; referencia: string; productoId: number | null; cantidad: number; ids: number[]; causas: string[]; desde: string; hasta: string; posibles: SkuSap[]; regs: { id: number; fecha: string; causa: string }[] }
interface ItemEntrega { sku: string; descripcion: string; referencia: string; cantidad: number; ids: number[] }
interface Entrega { id: number; tipo: Tipo; usuario_email: string | null; items: ItemEntrega[]; piezas: number; created_at: string }

const RE_SD = /^\s*(saldo|destrucci[oó]n)\s*-\s*(.+)$/i;
const textoDefecto = (d: any) => String(typeof d === 'string' ? d : d?.defecto || d?.Defecto || d?.nombre || '');
const fechaCorta = (iso: string) => new Date(iso).toLocaleDateString('es-CO', { timeZone: 'America/Bogota', day: '2-digit', month: '2-digit' });
const fechaHora = (iso: string) => new Date(iso).toLocaleString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'medium', timeStyle: 'short' });

const mensajeSql = (m: string) => /(entrega_id|sku|ms_sd_entregas)/.test(m) && /(does not exist|schema cache|not find|column)/i.test(m)
    ? 'Falta ejecutar saldos_sku_sap.sql en Supabase.' : m;

export default function EntregasSaldosPage() {
    const router = useRouter();
    const [email, setEmail] = useState<string | undefined>();
    const [tipo, setTipo] = useState<Tipo>('saldo');
    const [registros, setRegistros] = useState<Registro[]>([]);
    const [entregas, setEntregas] = useState<Entrega[]>([]);
    const [cargando, setCargando] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [elegidos, setElegidos] = useState<Set<string>>(new Set());
    const [guardando, setGuardando] = useState(false);
    const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
    const [abierta, setAbierta] = useState<number | null>(null);
    const [copiado, setCopiado] = useState<string | null>(null);
    const [catalogo, setCatalogo] = useState<CatalogoSkuMs | null>(null);
    const [editando, setEditando] = useState<string | null>(null); // fila (grupo) a la que se le cambia la descripción

    // Lista de SAP con la referencia tradicional de cada SKU (para sugerir el SKU de los registros sin él)
    useEffect(() => {
        supabase.from('productos_defectos_ms').select('id, Referencia').then(({ data }) => {
            if (data) cargarCatalogoSkuMs(supabase, data as { id: number; Referencia: string }[]).then(setCatalogo).catch(() => undefined);
        });
    }, []);

    useEffect(() => {
        supabase.auth.getUser().then(({ data }) => {
            if (!data?.user) router.push('/login');
            else setEmail(data.user.email || undefined);
        });
    }, [router]);

    const cargar = useCallback(async () => {
        setCargando(true);
        setError(null);
        try {
            const desdeId = Math.min(CORTE_ENTREGA_SALDOS_ID, CORTE_ENTREGA_DESTRUCCIONES_ID);
            const filas: Registro[] = [];
            for (let d = 0; ; d += 1000) {
                const { data, error: e } = await supabase
                    .from('ms_reporte_defectos')
                    .select('id, created_at, defecto, sku, sku_descripcion, entrega_id, producto_id, producto:productos_defectos_ms (Referencia)')
                    .gt('id', desdeId)
                    .is('entrega_id', null)
                    .order('id', { ascending: true })
                    .range(d, d + 999);
                if (e) throw new Error(mensajeSql(e.message));
                filas.push(...((data || []) as unknown as Registro[]));
                if (!data || data.length < 1000) break;
            }
            setRegistros(filas);
            const { data: ent, error: e2 } = await supabase
                .from('ms_sd_entregas')
                .select('id, tipo, usuario_email, items, piezas, created_at')
                .eq('activo', true)
                .order('created_at', { ascending: false })
                .limit(60);
            if (e2) throw new Error(mensajeSql(e2.message));
            setEntregas((ent || []) as Entrega[]);
        } catch (e: any) {
            setError(e?.message || 'No se pudieron cargar los registros');
        } finally {
            setCargando(false);
        }
    }, []);

    useEffect(() => { cargar(); }, [cargar]);

    const actual = TIPOS.find(t => t.id === tipo)!;

    // Pendientes del tipo, agrupados por SKU (o por referencia en los registros anteriores al SKU)
    const grupos = useMemo<Grupo[]>(() => {
        const m = new Map<string, Grupo>();
        for (const r of registros) {
            if (r.id <= actual.corte) continue;
            const lista = Array.isArray(r.defecto) ? r.defecto : typeof r.defecto === 'string' ? [r.defecto] : [];
            const ev = lista.map(textoDefecto).map(t => t.match(RE_SD)).find(x => x && (x[1].toLowerCase().startsWith('saldo') ? 'saldo' : 'destruccion') === tipo);
            if (!ev) continue;
            const producto = Array.isArray(r.producto) ? r.producto[0] : r.producto;
            const referencia = String(producto?.Referencia || 'Sin referencia').trim();
            const clave = r.sku ? `sku:${r.sku}` : `ref:${referencia.toUpperCase()}`;
            const g = m.get(clave) || { clave, sku: r.sku || '', descripcion: r.sku ? r.sku_descripcion || '' : referencia, referencia, productoId: r.producto_id, cantidad: 0, ids: [], causas: [], desde: r.created_at, hasta: r.created_at, posibles: [], regs: [] };
            g.cantidad += 1;
            g.ids.push(r.id);
            const causa = ev[2].trim().toLowerCase();
            g.regs.push({ id: r.id, fecha: r.created_at, causa });
            if (!g.causas.includes(causa)) g.causas.push(causa);
            if (r.created_at < g.desde) g.desde = r.created_at;
            if (r.created_at > g.hasta) g.hasta = r.created_at;
            m.set(clave, g);
        }
        // SKU posibles de los registros sin SKU: blancos primero
        const esBlanco = (x: SkuSap) => /\bBLANCO\b/.test(normalizarSku(x.descripcion)) && !/GRANITO BLANCO/.test(normalizarSku(x.descripcion));
        m.forEach(g => {
            if (g.productoId == null || !catalogo) return;
            g.posibles = [...(catalogo.skusPorRef.get(g.productoId) || [])].sort((a, b) => Number(esBlanco(b)) - Number(esBlanco(a)) || a.descripcion.localeCompare(b.descripcion));
        });
        return [...m.values()].sort((a, b) => Number(!a.sku) - Number(!b.sku) || a.descripcion.localeCompare(b.descripcion));
    }, [registros, tipo, actual.corte, catalogo]);

    // Por defecto todo lo pendiente queda elegido
    useEffect(() => { setElegidos(new Set(grupos.map(g => g.clave))); setMensaje(null); }, [grupos]);

    const seleccion = grupos.filter(g => elegidos.has(g.clave));
    const piezas = seleccion.reduce((s, g) => s + g.cantidad, 0);
    const alternar = (k: string) => setElegidos(p => { const n = new Set(p); if (n.has(k)) n.delete(k); else n.add(k); return n; });

    const textoSap = (items: { sku: string; descripcion: string; cantidad: number }[]) =>
        ['SKU\tDescripción\tCantidad', ...items.map(i => `${i.sku || '(sin SKU)'}\t${i.descripcion}\t${i.cantidad}`)].join('\n');
    const copiar = async (clave: string, texto: string) => {
        try { await navigator.clipboard.writeText(texto); } catch {
            const ta = document.createElement('textarea'); ta.value = texto; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
        }
        setCopiado(clave);
        setTimeout(() => setCopiado(null), 2500);
    };

    // Excel de lo pendiente que se ve (con los SKU posibles de los registros anteriores al SKU)
    const [exportando, setExportando] = useState(false);
    const exportarExcel = async () => {
        if (!grupos.length) return;
        setExportando(true);
        try {
            const XLSX = await import('xlsx');
            const filas = grupos.flatMap(g => {
                const base = { 'Tipo': actual.label, 'Cantidad': g.cantidad, 'Referencia tradicional': g.referencia, 'Causas': g.causas.join(', '), 'Desde': fechaCorta(g.desde), 'Hasta': fechaCorta(g.hasta) };
                if (g.sku) return [{ 'SKU': g.sku, 'Descripción SAP': g.descripcion, ...base, 'Observación': '' }];
                if (!g.posibles.length) return [{ 'SKU': '', 'Descripción SAP': '', ...base, 'Observación': 'Sin SKU de SAP para la referencia' }];
                return g.posibles.map((x, i) => ({ 'SKU': x.sku, 'Descripción SAP': x.descripcion, ...base, 'Cantidad': i === 0 ? g.cantidad : '', 'Observación': `Registro sin color: SKU posible ${i + 1} de ${g.posibles.length}` }));
            });
            const ws = XLSX.utils.json_to_sheet(filas);
            ws['!cols'] = Object.keys(filas[0]).map(k => ({ wch: Math.min(60, Math.max(k.length, ...filas.map(f => String((f as Record<string, unknown>)[k] ?? '').length)) + 2) }));
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, `${actual.label} pendientes`);
            XLSX.writeFile(wb, `${actual.label.toLowerCase()}-pendientes-MS_${new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date())}.xlsx`);
        } catch (e) {
            console.error(e);
            alert('No se pudo generar el Excel.');
        } finally {
            setExportando(false);
        }
    };

    const registrar = async () => {
        if (!seleccion.length) return;
        if (!confirm(`¿Registrar la entrega de ${piezas} pieza(s) de ${actual.label.toLowerCase()} (${actual.accion})?`)) return;
        setGuardando(true);
        setMensaje(null);
        try {
            const { data: u } = await supabase.auth.getUser();
            const items: ItemEntrega[] = seleccion.map(g => ({ sku: g.sku, descripcion: g.descripcion, referencia: g.referencia, cantidad: g.cantidad, ids: g.ids }));
            const { data, error: e } = await supabase.from('ms_sd_entregas')
                .insert({ tipo, usuario_uuid: u?.user?.id ?? null, usuario_email: u?.user?.email ?? null, items, piezas })
                .select('id').single();
            if (e) throw new Error(mensajeSql(e.message));
            const entregaId = (data as { id: number }).id;
            const ids = items.flatMap(i => i.ids);
            for (let i = 0; i < ids.length; i += 200) {
                const { error: e2 } = await supabase.from('ms_reporte_defectos').update({ entrega_id: entregaId }).in('id', ids.slice(i, i + 200));
                if (e2) throw new Error(`La entrega #${entregaId} quedó creada pero no se pudieron marcar todos los registros: ${mensajeSql(e2.message)}`);
            }
            setMensaje({ ok: true, texto: `Entrega #${entregaId} registrada: ${piezas} pieza(s). Ya no salen como pendientes.` });
            await cargar();
        } catch (e: any) {
            setMensaje({ ok: false, texto: e?.message || 'No se pudo registrar la entrega' });
        } finally {
            setGuardando(false);
        }
    };

    // Asigna el SKU de SAP a registros anteriores al cambio (la app no guardaba el color). Solo llena las columnas
    // nuevas sku y sku_descripcion; el costo sigue siendo el de la referencia tradicional.
    const asignarSku = async (ids: number[], sku: string) => {
        const it = catalogo?.skus.find(x => x.sku === sku);
        if (!it) return;
        setGuardando(true);
        setMensaje(null);
        // Costo con el SKU nuevo: el de la referencia tradicional; si no tiene, el del artículo en SAP PT-02
        const g = grupos.find(x => ids.every(id => x.ids.includes(id)));
        const { costo, origen } = costoSaldo(it, g && g.referencia !== 'Sin referencia' ? g.referencia : null, catalogo!.costos, g?.posibles || []);
        const { error: e } = await supabase.from('ms_reporte_defectos')
            .update({ sku: it.sku, sku_descripcion: it.descripcion, costo_unitario: costo, costo_origen: origen }).in('id', ids);
        setEditando(null);
        setGuardando(false);
        if (e) { setMensaje({ ok: false, texto: mensajeSql(e.message) }); return; }
        setMensaje({ ok: true, texto: `${ids.length} pieza(s) quedaron como ${it.descripcion}.` });
        await cargar();
    };
    const selectorSku = (g: Grupo, ids: number[], placeholder: string) => {
        // Primero los SKU de la referencia tradicional; debajo toda la lista de SAP por si es otro producto
        const propios = new Set(g.posibles.map(x => x.sku));
        const resto = (catalogo?.skus || []).filter(x => !propios.has(x.sku));
        return (
            <select value="" disabled={guardando} onChange={e => e.target.value && asignarSku(ids, e.target.value)}
                className="flex-1 min-w-[220px] max-w-full border border-amber-300 bg-amber-50 rounded px-1.5 py-0.5 text-[10px] font-bold text-[#324354]">
                <option value="">{placeholder}</option>
                {g.posibles.length > 0 && (
                    <optgroup label="De la referencia">
                        {g.posibles.map(x => <option key={x.sku} value={x.sku} disabled={x.sku === g.sku}>{x.descripcion} · {x.sku}</option>)}
                    </optgroup>
                )}
                <optgroup label="Toda la lista de SAP">
                    {resto.map(x => <option key={x.sku} value={x.sku} disabled={x.sku === g.sku}>{x.descripcion} · {x.sku}</option>)}
                </optgroup>
            </select>
        );
    };

    const anular = async (en: Entrega) => {
        if (!confirm(`¿Anular la entrega #${en.id} (${en.piezas} piezas)? Sus registros vuelven a quedar pendientes. No se borra nada.`)) return;
        setGuardando(true);
        try {
            const { error: e1 } = await supabase.from('ms_reporte_defectos').update({ entrega_id: null }).eq('entrega_id', en.id);
            if (e1) throw new Error(e1.message);
            const { error: e2 } = await supabase.from('ms_sd_entregas').update({ activo: false }).eq('id', en.id);
            if (e2) throw new Error(e2.message);
            setMensaje({ ok: true, texto: `Entrega #${en.id} anulada.` });
            await cargar();
        } catch (e: any) {
            setMensaje({ ok: false, texto: e?.message || 'No se pudo anular' });
        } finally {
            setGuardando(false);
        }
    };

    const historial = entregas.filter(e => e.tipo === tipo);

    return (
        <div className="min-h-screen bg-[#F6F3EE] flex flex-col">
            <Header title="Entregas de saldos y destrucciones" subtitle="" compact={true} backUrl="/calidad/ms/saldos" userEmail={email} showLogout={false} />

            <div className="w-full bg-white border-b border-[#e2ded5] px-4 shadow-2xs h-10 flex items-center sticky top-12 z-40">
                <div className="max-w-[1500px] w-full mx-auto flex items-center gap-1.5">
                    {TIPOS.map(t => (
                        <button key={t.id} onClick={() => setTipo(t.id)}
                            className={`h-7 px-3 font-bold text-xs rounded-lg flex items-center gap-1.5 ${tipo === t.id ? 'bg-[#324354] text-white shadow-md' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'}`}>
                            {t.id === 'saldo' ? <PackageX size={14} /> : <AlertTriangle size={14} />} {t.label}
                        </button>
                    ))}
                    <button onClick={cargar} disabled={cargando} className="ml-auto h-7 px-2.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-100 flex items-center gap-1 disabled:opacity-50">
                        <RefreshCw className={`w-3.5 h-3.5 ${cargando ? 'animate-spin' : ''}`} /> Actualizar
                    </button>
                </div>
            </div>

            <main className="flex-1 w-full max-w-[1500px] mx-auto p-2 sm:p-4 grid grid-cols-1 lg:grid-cols-12 gap-3">
                <section className="lg:col-span-8 bg-white rounded-2xl p-3.5 sm:p-4 shadow-sm border border-[#e2ded5] space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                            <h2 className="text-lg font-black text-[#324354]">{actual.label} pendientes por entregar</h2>
                            <p className="text-xs text-slate-500">{actual.accion} · registros de Calidad MS después de la última entrega</p>
                        </div>
                        <div className="flex gap-1.5">
                        <button onClick={exportarExcel} disabled={!grupos.length || exportando}
                            className="px-2.5 py-1.5 rounded-lg border border-[#324354] text-[#324354] text-xs font-black hover:bg-[#F6F3EE] flex items-center gap-1 disabled:opacity-40">
                            <Download className="w-3.5 h-3.5" /> {exportando ? 'Generando…' : 'Excel'}
                        </button>
                        <button onClick={() => copiar('pend', textoSap(seleccion))} disabled={!seleccion.length}
                            className="px-2.5 py-1.5 rounded-lg border border-[#324354] text-[#324354] text-xs font-black hover:bg-[#F6F3EE] flex items-center gap-1 disabled:opacity-40">
                            {copiado === 'pend' ? <CheckCircle2 className="w-3.5 h-3.5" /> : <ClipboardCopy className="w-3.5 h-3.5" />} {copiado === 'pend' ? 'Copiado' : 'Copiar para SAP'}
                        </button>
                        </div>
                    </div>

                    {error && <p className="text-xs font-bold text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 flex items-center gap-2"><AlertTriangle className="w-4 h-4 shrink-0" /> {error}</p>}

                    {cargando ? (
                        <p className="text-sm text-slate-400 flex items-center gap-2 py-6 justify-center"><Loader2 className="w-4 h-4 animate-spin" /> Cargando…</p>
                    ) : !grupos.length ? (
                        <p className="text-sm text-slate-400 text-center py-8">No hay {actual.label.toLowerCase()} pendientes.</p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs">
                                <thead className="text-[10px] uppercase text-slate-500 border-b border-slate-200">
                                    <tr>
                                        <th className="py-1.5 w-8"><input type="checkbox" checked={seleccion.length === grupos.length} onChange={e => setElegidos(e.target.checked ? new Set(grupos.map(g => g.clave)) : new Set())} /></th>
                                        <th className="text-left">SKU</th><th className="text-left">Descripción</th><th className="text-left">Causas</th><th className="text-left">Fechas</th><th className="text-right pr-1">Cant.</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {grupos.map(g => (
                                        <tr key={g.clave} className={`cursor-pointer hover:bg-slate-50 ${elegidos.has(g.clave) ? '' : 'opacity-50'}`} onClick={() => alternar(g.clave)}>
                                            <td className="py-1.5 text-center"><input type="checkbox" checked={elegidos.has(g.clave)} onChange={() => alternar(g.clave)} onClick={e => e.stopPropagation()} /></td>
                                            <td className="font-mono font-bold text-slate-700 whitespace-nowrap">{g.sku || <span className="text-amber-700 font-sans text-[10px] font-black uppercase">Sin SKU</span>}</td>
                                            <td className="font-bold text-[#324354]">
                                                {g.descripcion}
                                                {g.sku && (
                                                    <span className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-400">
                                                        {g.referencia}
                                                        {catalogo && (
                                                            <button type="button" onClick={e => { e.stopPropagation(); setEditando(editando === g.clave ? null : g.clave); }}
                                                                className="inline-flex items-center gap-0.5 text-sky-700 hover:underline font-bold" title="Cambiar la descripción de SAP (SKU) de estas piezas">
                                                                <Pencil className="w-3 h-3" /> {editando === g.clave ? 'Cancelar' : 'Cambiar descripción'}
                                                            </button>
                                                        )}
                                                    </span>
                                                )}
                                                {!g.sku && (
                                                    <span className="block text-[10px] font-semibold text-amber-700">
                                                        Registrado antes del SKU de SAP (sin color): elija el SKU de cada pieza.{' '}
                                                        {!catalogo ? 'Cargando SKU de SAP…' : !g.posibles.length ? 'La referencia no se relacionó con SKU: se muestra toda la lista.' : ''}
                                                    </span>
                                                )}
                                                {/* Registros sin SKU: se asigna el SKU (color) de cada pieza; queda guardado en el registro */}
                                                {(!g.sku || editando === g.clave) && catalogo && (
                                                    <div className="mt-1 space-y-1" onClick={e => e.stopPropagation()}>
                                                        {g.regs.length > 1 && selectorSku(g, g.regs.map(x => x.id), `Asignar a las ${g.regs.length} piezas…`)}
                                                        {g.regs.map(x => (
                                                            <div key={x.id} className="flex flex-wrap items-center gap-1.5">
                                                                <span className="text-[10px] font-semibold text-slate-500 w-[150px] truncate" title={x.causa}>{fechaCorta(x.fecha)} · {x.causa}</span>
                                                                {selectorSku(g, [x.id], 'Elegir SKU de esta pieza…')}
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="text-slate-500 max-w-[220px]">{g.causas.join(', ')}</td>
                                            <td className="text-slate-500 whitespace-nowrap">{fechaCorta(g.desde)}{fechaCorta(g.desde) !== fechaCorta(g.hasta) ? ` – ${fechaCorta(g.hasta)}` : ''}</td>
                                            <td className="text-right pr-1 font-black text-[#324354] text-sm">{g.cantidad}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    <div className="-mx-3.5 sm:-mx-4 -mb-3.5 sm:-mb-4 px-4 py-3 bg-[#F6F3EE] border-t border-[#e2ded5] rounded-b-2xl flex flex-wrap items-center justify-end gap-2">
                        {mensaje && (
                            <span className={`mr-auto text-xs font-bold flex items-center gap-1.5 ${mensaje.ok ? 'text-emerald-700' : 'text-rose-700'}`}>
                                {mensaje.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />} {mensaje.texto}
                            </span>
                        )}
                        <span className="text-xs font-bold text-slate-600">{piezas} pieza(s) · {seleccion.length} producto(s)</span>
                        <button onClick={registrar} disabled={guardando || !seleccion.length} className="px-5 py-2 rounded-lg bg-[#324354] hover:bg-[#25323f] text-white text-sm font-bold disabled:opacity-50 flex items-center gap-1.5">
                            {guardando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Truck className="w-4 h-4" />} Registrar entrega
                        </button>
                    </div>
                </section>

                <aside className="lg:col-span-4 bg-white rounded-2xl p-3 shadow-sm border border-[#e2ded5] self-start">
                    <h3 className="text-xs font-black text-[#324354] mb-1.5">Entregas registradas · {actual.label}</h3>
                    {!historial.length && <p className="text-xs text-slate-400 text-center py-4">Aún no hay entregas registradas.</p>}
                    <ul className="divide-y divide-slate-100">
                        {historial.map(en => (
                            <li key={en.id} className="py-1.5">
                                <button onClick={() => setAbierta(abierta === en.id ? null : en.id)} className="w-full flex items-center gap-1.5 text-left text-xs">
                                    {abierta === en.id ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                                    <span className="font-black text-[#324354]">#{en.id}</span>
                                    <span className="text-slate-600">{fechaHora(en.created_at)}</span>
                                    <span className="ml-auto font-black text-[#324354]">{en.piezas} pzs</span>
                                </button>
                                {abierta === en.id && (
                                    <div className="pl-5 pt-1 space-y-1">
                                        <p className="text-[10px] text-slate-400">{en.usuario_email || '—'}</p>
                                        {en.items.map((i, k) => (
                                            <div key={k} className="flex justify-between gap-2 text-[11px]">
                                                <span className="text-slate-700"><span className="font-mono font-bold">{i.sku || 'sin SKU'}</span> · {i.descripcion}</span>
                                                <span className="font-black">{i.cantidad}</span>
                                            </div>
                                        ))}
                                        <div className="flex gap-1.5 pt-1">
                                            <button onClick={() => copiar(`e${en.id}`, textoSap(en.items))} className="px-2 py-1 rounded border border-slate-300 text-[10px] font-bold text-slate-600 hover:bg-slate-100 flex items-center gap-1">
                                                <ClipboardCopy className="w-3 h-3" /> {copiado === `e${en.id}` ? 'Copiado' : 'Copiar para SAP'}
                                            </button>
                                            <button onClick={() => anular(en)} disabled={guardando} className="px-2 py-1 rounded border border-rose-200 text-[10px] font-bold text-rose-700 hover:bg-rose-50 flex items-center gap-1 disabled:opacity-50">
                                                <Undo2 className="w-3 h-3" /> Anular
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </li>
                        ))}
                    </ul>
                </aside>
            </main>
        </div>
    );
}
