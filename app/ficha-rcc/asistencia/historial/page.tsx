'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/ficha-rcc/supabaseClient';
import Header from '@/components/opt-sistemica/Header';
import SubHeader from '@/components/ficha-rcc/SubHeader';
import { resolveNombreCompleto } from '@/lib/ficha-rcc/constants';

type Fila = { fecha: string; responsable: string; estado: string };
type Persona = { nombre: string; procesoNombre: string };

const colorPct = (v: number) => (v >= 90 ? '#59a96a' : v >= 80 ? '#deb841' : '#d14747');
const hoyISO = () => new Date().toISOString().split('T')[0];
const restarDias = (iso: string, n: number) => {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() - n);
  return d.toISOString().split('T')[0];
};
const fechaCorta = (iso: string) => {
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString('es-CO', { weekday: 'short', day: '2-digit', month: 'short' });
};

export default function HistorialAsistenciaPage() {
  const router = useRouter();
  const [userEmail, setUserEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [desde, setDesde] = useState(() => restarDias(hoyISO(), 30));
  const [hasta, setHasta] = useState(hoyISO());

  const [procesos, setProcesos] = useState<{ id: any; nombre: string }[]>([]);
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [filas, setFilas] = useState<Fila[]>([]);
  // '' = todas las plantas (vista por planta); si trae una planta, se ve el detalle individual de esa planta
  const [plantaSel, setPlantaSel] = useState<string>('');
  // buscadores: por persona (nombre) y por planta (proceso)
  const [buscaPersona, setBuscaPersona] = useState('');
  const [buscaPlanta, setBuscaPlanta] = useState('');

  useEffect(() => {
    const init = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { router.push('/ficha-rcc/'); return; }
      const correo = session.user.email?.toLowerCase() || '';
      setUserEmail(session.user.email || '');

      const { data: userData } = await supabase.from('usuarios').select('permisos').eq('correo', correo).single();
      const permisosFicha = userData?.permisos?.ficha_rcc || {};
      const hasAccess = permisosFicha === true || permisosFicha?.asistencia === true;
      if (!hasAccess) { router.push('/ficha-rcc/'); return; }

      const [procRes, respRes] = await Promise.all([
        supabase.from('cat_procesos').select('id, nombre').order('nombre', { ascending: true }),
        supabase.from('cat_responsables').select('nombre, proceso_id').order('nombre', { ascending: true }),
      ]);
      const procs = (procRes.data || []).map((p: any) => ({ id: p.id, nombre: p.nombre }));
      const nombrePorProc = new Map(procs.map(p => [String(p.id), p.nombre]));
      const pers: Persona[] = (respRes.data || []).map((r: any) => ({
        nombre: resolveNombreCompleto(r.nombre),
        procesoNombre: nombrePorProc.get(String(r.proceso_id)) || '—',
      }));
      // quitar duplicados por nombre resuelto
      const vistos = new Set<string>();
      const persUnicas = pers.filter(p => (vistos.has(p.nombre) ? false : (vistos.add(p.nombre), true)));
      setProcesos(procs);
      setPersonas(persUnicas);
      setLoading(false);
    };
    init();
  }, [router]);

  useEffect(() => {
    if (loading) return;
    const cargar = async () => {
      const { data, error } = await supabase
        .from('registro_asistencia')
        .select('fecha, responsable, estado')
        .gte('fecha', desde)
        .lte('fecha', hasta);
      if (error) { console.error(error); return; }
      setFilas((data || []).map((r: any) => ({ fecha: String(r.fecha || '').slice(0, 10), responsable: resolveNombreCompleto(r.responsable || ''), estado: r.estado })));
    };
    cargar();
  }, [desde, hasta, loading]);

  // Días con registro, más recientes primero
  const dias = useMemo(() => Array.from(new Set(filas.map(f => f.fecha))).filter(Boolean).sort((a, b) => b.localeCompare(a)), [filas]);

  // estado por día+persona
  const estadoPorDiaPersona = useMemo(() => {
    const m = new Map<string, string>();
    filas.forEach(f => { if (f.fecha && f.responsable) m.set(`${f.fecha}|${f.responsable}`, f.estado); });
    return m;
  }, [filas]);

  // Planta presente un día = al menos una persona del proceso "Presente" (regla del Sistema de Producción)
  const personasDeProc = useMemo(() => {
    const m = new Map<string, string[]>();
    procesos.forEach(p => m.set(p.nombre, personas.filter(x => x.procesoNombre === p.nombre).map(x => x.nombre)));
    return m;
  }, [procesos, personas]);

  const plantaPresente = (dia: string, proc: string) => {
    const miembros = personasDeProc.get(proc) || [];
    return miembros.some(n => estadoPorDiaPersona.get(`${dia}|${n}`) === 'Presente');
  };

  // Históricos sobre el rango mostrado
  const pctPlanta = useMemo(() => {
    const r: Record<string, number | null> = {};
    procesos.forEach(p => {
      let tot = 0, pres = 0;
      dias.forEach(d => { tot++; if (plantaPresente(d, p.nombre)) pres++; });
      r[p.nombre] = tot > 0 ? Math.round((pres / tot) * 100) : null;
    });
    return r;
  }, [procesos, dias, estadoPorDiaPersona]);

  const pctPersona = useMemo(() => {
    const r: Record<string, number | null> = {};
    personas.forEach(p => {
      let tot = 0, pres = 0;
      dias.forEach(d => {
        const e = estadoPorDiaPersona.get(`${d}|${p.nombre}`);
        if (e === undefined) return; // sin registro ese día
        tot++;
        if (e === 'Presente') pres++;
      });
      r[p.nombre] = tot > 0 ? Math.round((pres / tot) * 100) : null;
    });
    return r;
  }, [personas, dias, estadoPorDiaPersona]);

  const pctDia = (dia: string) => {
    const tot = procesosVista.length;
    const pres = procesosVista.filter(p => plantaPresente(dia, p.nombre)).length;
    return tot > 0 ? Math.round((pres / tot) * 100) : 0;
  };

  const colStyle: React.CSSProperties = { padding: '8px 10px', borderBottom: '1px solid var(--border)', textAlign: 'center', whiteSpace: 'nowrap' };
  const okCell = (ok: boolean, estado?: string) => {
    // ok verde; ausente rojo; permiso/incapacidad ámbar; no convocado gris
    let color = ok ? '#59a96a' : '#d14747';
    let txt = ok ? '✓' : '✗';
    if (!ok && estado && (estado === 'Permiso' || estado === 'Incapacidad')) { color = '#deb841'; txt = '◐'; }
    if (!ok && estado === 'No Convocado') { color = '#7B8E90'; txt = '–'; }
    return <span title={estado || (ok ? 'Presente' : 'Ausente')} style={{ color, fontWeight: 800, fontSize: '16px' }}>{txt}</span>;
  };

  const normTxt = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  // Columnas a mostrar según buscadores:
  //  - buscaPersona con texto → modo "por persona": personas (de cualquier planta) que coincidan
  //  - si no, pero hay planta elegida → individual de esa planta
  //  - si no → modo "por planta" (columnas = procesos, filtrados por buscaPlanta)
  const modoPersona = buscaPersona.trim().length > 0;
  const modoColsPersona = modoPersona || plantaSel !== '';
  const procesosVista = useMemo(
    () => procesos.filter(p => !buscaPlanta.trim() || normTxt(p.nombre).includes(normTxt(buscaPlanta))),
    [procesos, buscaPlanta]
  );
  const personasVista = useMemo(() => {
    if (modoPersona) return personas.filter(p =>
      normTxt(p.nombre).includes(normTxt(buscaPersona)) &&
      (!buscaPlanta.trim() || normTxt(p.procesoNombre).includes(normTxt(buscaPlanta)))
    );
    if (plantaSel) return personas.filter(p => p.procesoNombre === plantaSel);
    return [];
  }, [modoPersona, buscaPersona, buscaPlanta, personas, plantaSel]);

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', background: 'var(--background-start)' }}>
        <div className="spinner"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F3EE] flex flex-col font-sans text-[#000000]">
      <Header
        title="Respuesta Rápida Calidad"
        subtitle="RRC"
        userEmail={userEmail}
        showLogout={true}
        onLogout={async () => { await supabase.auth.signOut(); router.push('/login'); }}
      />
      <SubHeader />

      <main className="flex-1 flex justify-center p-4 md:p-8 w-full">
        <div className="w-full max-w-[1500px]">
          <div className="glass-panel" style={{ padding: '28px' }}>
            {/* Encabezado + filtros */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '16px', marginBottom: '22px' }}>
              <div>
                <h2 style={{ color: 'var(--primary)', marginBottom: '8px' }}>Historial de Asistencia</h2>
                <p style={{ color: 'var(--text-muted)', margin: 0 }}>Verificación día a día de quién asistió, por planta y por persona. Busca por fecha, por persona o por planta. Los porcentajes se calculan sobre el rango mostrado.</p>
              </div>
              <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px', fontWeight: 600 }}>Vista</label>
                  <select className="input-field" style={{ marginBottom: 0, width: '220px', fontWeight: 600 }} value={plantaSel} onChange={e => setPlantaSel(e.target.value)}>
                    <option value="">Por planta (OK por planta)</option>
                    {procesos.map(p => <option key={String(p.id)} value={p.nombre}>Individual · {p.nombre}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px', fontWeight: 600 }}>Desde</label>
                  <input type="date" className="input-field" style={{ marginBottom: 0, width: '150px', fontWeight: 600 }} value={desde} max={hasta} onChange={e => setDesde(e.target.value)} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px', fontWeight: 600 }}>Hasta</label>
                  <input type="date" className="input-field" style={{ marginBottom: 0, width: '150px', fontWeight: 600 }} value={hasta} min={desde} onChange={e => setHasta(e.target.value)} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px', fontWeight: 600 }}>Buscar persona</label>
                  <input type="text" className="input-field" placeholder="Nombre…" style={{ marginBottom: 0, width: '190px', fontWeight: 600 }} value={buscaPersona} onChange={e => setBuscaPersona(e.target.value)} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px', fontWeight: 600 }}>Buscar planta</label>
                  <input type="text" className="input-field" placeholder="Planta / proceso…" style={{ marginBottom: 0, width: '170px', fontWeight: 600 }} value={buscaPlanta} onChange={e => setBuscaPlanta(e.target.value)} />
                </div>
                {(buscaPersona || buscaPlanta) && (
                  <button type="button" onClick={() => { setBuscaPersona(''); setBuscaPlanta(''); }}
                    style={{ height: '38px', padding: '0 12px', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text-muted)', fontWeight: 700, fontSize: '12px', cursor: 'pointer' }}>
                    Limpiar
                  </button>
                )}
              </div>
            </div>

            {/* Leyenda */}
            <div style={{ display: 'flex', gap: '18px', flexWrap: 'wrap', marginBottom: '14px', fontSize: '12px', color: 'var(--text-muted)' }}>
              <span><span style={{ color: '#59a96a', fontWeight: 800 }}>✓</span> Presente</span>
              <span><span style={{ color: '#d14747', fontWeight: 800 }}>✗</span> Ausente</span>
              <span><span style={{ color: '#deb841', fontWeight: 800 }}>◐</span> Permiso / Incapacidad</span>
              <span><span style={{ color: '#7B8E90', fontWeight: 800 }}>–</span> No convocado</span>
            </div>

            {dias.length === 0 ? (
              <div style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)' }}>No hay registros de asistencia en el rango seleccionado.</div>
            ) : modoColsPersona && personasVista.length === 0 ? (
              <div style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)' }}>
                {modoPersona ? `Ninguna persona coincide con «${buscaPersona}»${buscaPlanta ? ` en «${buscaPlanta}»` : ''}.` : 'No hay personas en esta planta.'}
              </div>
            ) : (
              <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: '12px' }}>
                <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: '13px', background: 'var(--surface)' }}>
                  <thead>
                    <tr style={{ background: 'var(--primary)', color: 'var(--surface)' }}>
                      <th style={{ ...colStyle, textAlign: 'left', position: 'sticky', left: 0, background: 'var(--primary)', zIndex: 2, minWidth: '140px' }}>Día</th>
                      {!modoColsPersona ? (
                        <>
                          {procesosVista.map(p => (
                            <th key={String(p.id)} style={{ ...colStyle, borderBottom: 'none', minWidth: '96px' }}>
                              <div style={{ fontWeight: 700 }}>{p.nombre}</div>
                              {pctPlanta[p.nombre] != null && (
                                <div style={{ fontSize: '11px', opacity: 0.85 }}>{pctPlanta[p.nombre]}%</div>
                              )}
                            </th>
                          ))}
                          <th style={{ ...colStyle, borderBottom: 'none', minWidth: '90px' }}>% del día</th>
                        </>
                      ) : (
                        <>
                          {personasVista.map((p, i) => (
                            <th key={i} style={{ ...colStyle, borderBottom: 'none', minWidth: '110px', maxWidth: '150px', whiteSpace: 'normal' }}>
                              <div style={{ fontWeight: 700, fontSize: '12px', lineHeight: 1.1 }}>{p.nombre}</div>
                              {modoPersona && <div style={{ fontSize: '10px', opacity: 0.8, fontWeight: 600 }}>{p.procesoNombre}</div>}
                              {pctPersona[p.nombre] != null && (
                                <div style={{ fontSize: '11px', opacity: 0.85 }}>{pctPersona[p.nombre]}%</div>
                              )}
                            </th>
                          ))}
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {dias.map((dia, rIdx) => (
                      <tr key={dia} style={{ background: rIdx % 2 ? 'rgba(0,0,0,0.015)' : 'transparent' }}>
                        <td style={{ ...colStyle, textAlign: 'left', fontWeight: 600, color: 'var(--text-primary)', position: 'sticky', left: 0, background: rIdx % 2 ? '#f5f3ee' : 'var(--surface)', zIndex: 1, textTransform: 'capitalize' }}>{fechaCorta(dia)}</td>
                        {!modoColsPersona ? (
                          <>
                            {procesosVista.map(p => {
                              const ok = plantaPresente(dia, p.nombre);
                              return <td key={String(p.id)} style={colStyle}>{okCell(ok)}</td>;
                            })}
                            <td style={{ ...colStyle, fontWeight: 700, color: colorPct(pctDia(dia)) }}>{pctDia(dia)}%</td>
                          </>
                        ) : (
                          <>
                            {personasVista.map((p, i) => {
                              const e = estadoPorDiaPersona.get(`${dia}|${p.nombre}`);
                              return <td key={i} style={colStyle}>{e === undefined ? <span style={{ color: '#cfcabb' }}>·</span> : okCell(e === 'Presente', e)}</td>;
                            })}
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr style={{ background: 'rgba(0,0,0,0.04)', fontWeight: 700 }}>
                      <td style={{ ...colStyle, textAlign: 'left', position: 'sticky', left: 0, background: '#ebe7df', zIndex: 1 }}>Asistencia ({dias.length} día(s))</td>
                      {!modoColsPersona ? (
                        <>
                          {procesosVista.map(p => (
                            <td key={String(p.id)} style={{ ...colStyle, color: pctPlanta[p.nombre] != null ? colorPct(pctPlanta[p.nombre]!) : 'var(--text-muted)' }}>
                              {pctPlanta[p.nombre] != null ? `${pctPlanta[p.nombre]}%` : '—'}
                            </td>
                          ))}
                          <td style={colStyle}></td>
                        </>
                      ) : (
                        <>
                          {personasVista.map((p, i) => (
                            <td key={i} style={{ ...colStyle, color: pctPersona[p.nombre] != null ? colorPct(pctPersona[p.nombre]!) : 'var(--text-muted)' }}>
                              {pctPersona[p.nombre] != null ? `${pctPersona[p.nombre]}%` : '—'}
                            </td>
                          ))}
                        </>
                      )}
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}

            {modoPersona ? (
              <p style={{ marginTop: '14px', fontSize: '12px', color: 'var(--text-muted)' }}>
                Vista por persona: {personasVista.length} persona(s) que coinciden con «{buscaPersona}»{buscaPlanta ? ` en «${buscaPlanta}»` : ''}. El % es sobre los días con registro de cada persona en el rango.
              </p>
            ) : plantaSel !== '' && (
              <p style={{ marginTop: '14px', fontSize: '12px', color: 'var(--text-muted)' }}>
                Vista individual de <strong>{plantaSel}</strong>. El indicador por planta (regla del Sistema de Producción: la planta asiste si al menos una persona del proceso está presente) se ve en la vista «Por planta».
              </p>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
