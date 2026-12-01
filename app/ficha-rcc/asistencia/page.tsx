'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/ficha-rcc/supabaseClient';
import Header from '@/components/opt-sistemica/Header';
import Link from 'next/link';
import SubHeader from '@/components/ficha-rcc/SubHeader';
import { resolveNombreCompleto } from '@/lib/ficha-rcc/constants';

type AsistenciaEstado = 'Presente' | 'Ausente' | 'Permiso' | 'Incapacidad' | 'No Convocado';

interface RegistroAsistencia {
  responsable: string;
  estado: AsistenciaEstado;
}

export default function AsistenciaPage() {
  const router = useRouter();
  const [userEmail, setUserEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [fecha, setFecha] = useState(() => {
    const today = new Date();
    return today.toISOString().split('T')[0];
  });
  
  const [procesos, setProcesos] = useState<any[]>([]);
  const [registros, setRegistros] = useState<Record<string, AsistenciaEstado>>({});
  const [isEditing, setIsEditing] = useState(false);
  const [historicoPorcentajes, setHistoricoPorcentajes] = useState<Record<string, number>>({});
  const [historicoFilas, setHistoricoFilas] = useState<{ fecha: string; responsable: string; estado: string }[]>([]);

  useEffect(() => {
    const init = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session) {
        router.push('/ficha-rcc/');
        return;
      }
      
      const userEmail = session.user.email?.toLowerCase() || '';
      setUserEmail(session.user.email || '');
      
      const { data: userData } = await supabase
        .from('usuarios')
        .select('permisos')
        .eq('correo', userEmail)
        .single();

      const permisosFicha = userData?.permisos?.ficha_rcc || {};
      const hasAccess = permisosFicha === true || permisosFicha?.asistencia === true;

      if (!hasAccess) {
        router.push('/ficha-rcc/');
        return;
      }
      await fetchResponsables();
    };
    init();
  }, [router]);

  useEffect(() => {
    if (procesos.length > 0) {
      fetchAsistencia(fecha);
    }
  }, [fecha, procesos]);

  const fetchHistoricoPorcentajes = async () => {
    const { data, error } = await supabase
      .from('registro_asistencia')
      .select('fecha, responsable, estado');

    if (error) {
      console.error('Error fetching historical stats:', error);
      return;
    }
    setHistoricoFilas((data || []).map((r: any) => ({ fecha: String(r.fecha || '').slice(0, 10), responsable: resolveNombreCompleto(r.responsable || ''), estado: r.estado })));

    const counts: Record<string, { total: number; presente: number }> = {};
    if (data) {
      data.forEach(row => {
        if (!row.responsable) return;
        const resolvedName = resolveNombreCompleto(row.responsable);
        if (!counts[resolvedName]) {
          counts[resolvedName] = { total: 0, presente: 0 };
        }
        counts[resolvedName].total++;
        if (row.estado === 'Presente') {
          counts[resolvedName].presente++;
        }
      });
    }

    const percentages: Record<string, number> = {};
    Object.entries(counts).forEach(([name, c]) => {
      percentages[name] = c.total > 0 ? Math.round((c.presente / c.total) * 100) : 0;
    });
    setHistoricoPorcentajes(percentages);
  };

  const fetchResponsables = async () => {
    setLoading(true);
    const [_, respRes, procRes] = await Promise.all([
      fetchHistoricoPorcentajes(),
      supabase
        .from('cat_responsables')
        .select('nombre, proceso_id, cat_procesos(nombre)')
        .order('nombre', { ascending: true }),
      supabase
        .from('cat_procesos')
        .select('*')
        .order('nombre', { ascending: true })
    ]);

    const respData = respRes.data;
    const procData = procRes.data;

    if (procData && respData) {
      const grouped = procData.map(proc => ({
        ...proc,
        personal: respData.filter(r => r.proceso_id === proc.id)
      }));
      setProcesos(grouped);
    }
    setLoading(false);
  };

  const fetchAsistencia = async (fechaSeleccionada: string) => {
    const { data, error } = await supabase
      .from('registro_asistencia')
      .select('responsable, estado')
      .eq('fecha', fechaSeleccionada);
    
    if (error) {
      console.error('Error fetching asistencia:', error);
      return;
    }

    const nuevosRegistros: Record<string, AsistenciaEstado> = {};
    
    // Por defecto todos ausentes (desmarcados)
    procesos.forEach(proc => {
      proc.personal.forEach((p: any) => {
        const resolved = resolveNombreCompleto(p.nombre);
        nuevosRegistros[resolved] = 'Ausente';
        nuevosRegistros[p.nombre] = 'Ausente';
      });
    });

    // Sobrescribir con los registros existentes
    if (data && data.length > 0) {
      data.forEach(reg => {
        const resolved = resolveNombreCompleto(reg.responsable);
        nuevosRegistros[resolved] = reg.estado as AsistenciaEstado;
        nuevosRegistros[reg.responsable] = reg.estado as AsistenciaEstado;
      });
      setIsEditing(true);
    } else {
      setIsEditing(false);
    }

    setRegistros(nuevosRegistros);
  };

  const handleEstadoChange = (responsable: string, nuevoEstado: string) => {
    const resolved = resolveNombreCompleto(responsable);
    setRegistros(prev => ({
      ...prev,
      [responsable]: nuevoEstado as AsistenciaEstado,
      [resolved]: nuevoEstado as AsistenciaEstado
    }));
  };

  const handleGuardar = async () => {
    setSaving(true);
    try {
      // 1. Borrar registros existentes para esa fecha
      await supabase
        .from('registro_asistencia')
        .delete()
        .eq('fecha', fecha);

      // 2. Insertar los nuevos registros utilizando los nombres normalizados
      const uniqueEntries = new Map<string, AsistenciaEstado>();
      procesos.forEach(proc => {
        proc.personal.forEach((p: any) => {
          const resolved = resolveNombreCompleto(p.nombre);
          const estado = registros[resolved] || registros[p.nombre] || 'Ausente';
          uniqueEntries.set(resolved, estado);
        });
      });

      const registrosAInsertar = Array.from(uniqueEntries.entries()).map(([resp, est]) => ({
        fecha: fecha,
        responsable: resp,
        estado: est
      }));

      const { error } = await supabase
        .from('registro_asistencia')
        .insert(registrosAInsertar);

      if (error) throw error;
      
      alert('Asistencia guardada/actualizada correctamente.');
      await fetchHistoricoPorcentajes();
    } catch (error) {
      console.error('Error guardando asistencia:', error);
      alert('Error al guardar asistencia.');
    } finally {
      setSaving(false);
    }
  };

  const handleEliminarDia = async () => {
    if (!confirm(`¿Estás seguro de que deseas borrar TODA la asistencia del día ${fecha}?`)) return;
    
    setSaving(true);
    try {
      const { error } = await supabase
        .from('registro_asistencia')
        .delete()
        .eq('fecha', fecha);

      if (error) throw error;
      
      alert('Datos del día eliminados.');
      await fetchHistoricoPorcentajes();
      fetchAsistencia(fecha);
    } catch (error) {
      console.error('Error eliminando día:', error);
      alert('Error al eliminar.');
    } finally {
      setSaving(false);
    }
  };

  // Calcular Indicadores por PROCESO
  // Un proceso asistió si al menos una persona del proceso está "Presente"
  const statsProcesos = procesos.map(proc => {
    const personalProceso = proc.personal.map((p: any) => {
      const resolved = resolveNombreCompleto(p.nombre);
      return registros[resolved] || registros[p.nombre] || 'Ausente';
    });
    const asistio = personalProceso.some((est: any) => est === 'Presente');
    return { nombre: proc.nombre, asistio };
  });

  const totalProcesos = statsProcesos.length;
  const procesosAsistieron = statsProcesos.filter(p => p.asistio).length;
  const porcentaje = totalProcesos > 0 ? Math.round((procesosAsistieron / totalProcesos) * 100) : 0;

  // Asistencia histórica de cada proceso (planta): días registrados en que asistió al menos una persona del proceso.
  // Es la que mide el Sistema de Producción para todas las personas del proceso; la personal se muestra aparte.
  const pctProcesoHist: Record<string, number | null> = {};
  procesos.forEach(proc => {
    const miembros = new Set<string>(proc.personal.map((p: any) => resolveNombreCompleto(p.nombre)));
    const dias = new Map<string, boolean>();
    historicoFilas.forEach(r => {
      if (!r.fecha || !miembros.has(r.responsable)) return;
      dias.set(r.fecha, (dias.get(r.fecha) || false) || r.estado === 'Presente');
    });
    const total = dias.size;
    const presentes = Array.from(dias.values()).filter(Boolean).length;
    pctProcesoHist[proc.nombre] = total > 0 ? Math.round((presentes / total) * 100) : null;
  });
  const colorPct = (v: number) => (v >= 90 ? '#59a96a' : v >= 80 ? '#deb841' : '#d14747');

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
        onLogout={async () => {
          await supabase.auth.signOut();
          router.push('/login');
        }}
      />
      <SubHeader />

      <main className="flex-1 flex justify-center p-6 md:p-10 w-full">
        <div className="w-full max-w-[1100px]">
          <div className="glass-panel" style={{ padding: '40px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '30px', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <h2 style={{ color: 'var(--primary)', marginBottom: '10px' }}>Control de Asistencia Diaria</h2>
            <p style={{ color: 'var(--text-muted)', margin: 0 }}>Registra la asistencia del personal responsable principal.</p>
          </div>
        </div>

        {/* Indicadores y Filtros */}
        <div style={{ display: 'flex', gap: '30px', marginBottom: '40px', flexWrap: 'wrap' }}>
          {/* Tarjeta de Indicador */}
          <div style={{ 
            flex: 1, 
            minWidth: '250px', 
            background: 'var(--primary)', 
            borderRadius: '16px', 
            padding: '24px', 
            color: 'var(--surface)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            boxShadow: '0 8px 20px rgba(0,0,0,0.1)'
          }}>
            <div>
              <div style={{ fontSize: '14px', opacity: 0.8, marginBottom: '8px' }}>Asistencia por Procesos</div>
              <div style={{ fontSize: '36px', fontWeight: 'bold' }}>{porcentaje}%</div>
              <div style={{ fontSize: '14px', opacity: 0.8, marginTop: '4px' }}>
                {procesosAsistieron} procesos presentes de {totalProcesos} totales
              </div>
            </div>
            <div style={{ width: '80px', height: '80px', borderRadius: '50%', background: 'rgba(255,255,255,0.2)', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
              <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"></path></svg>
            </div>
          </div>

          {/* Selector de Fecha y Acciones */}
          <div style={{ flex: 1.5, minWidth: '350px', background: 'var(--surface)', borderRadius: '16px', padding: '24px', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '15px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-muted)', marginBottom: '4px', fontWeight: 600 }}>Fecha de Asistencia</label>
                <input 
                  type="date" 
                  className="input-field" 
                  style={{ marginBottom: 0, width: '200px', fontSize: '16px', fontWeight: 'bold' }} 
                  value={fecha} 
                  onChange={(e) => setFecha(e.target.value)} 
                />
              </div>
              {isEditing && (
                <div style={{ background: '#e0f2fe', color: '#0369a1', padding: '6px 12px', borderRadius: '8px', fontSize: '11px', fontWeight: 700, border: '1px solid #bae6fd', textTransform: 'uppercase' }}>
                  📝 Editando datos guardados
                </div>
              )}
            </div>
            
            <div style={{ display: 'flex', gap: '10px' }}>
              <button className="btn-primary" onClick={handleGuardar} disabled={saving} style={{ flex: 2 }}>
                {saving ? <div className="spinner"></div> : isEditing ? 'ACTUALIZAR DATOS' : 'GUARDAR ASISTENCIA'}
              </button>
              {isEditing && (
                <button 
                  className="btn-secondary" 
                  style={{ flex: 1, borderColor: '#ef4444', color: '#ef4444' }}
                  onClick={handleEliminarDia}
                  disabled={saving}
                >
                  BORRAR
                </button>
              )}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {procesos.map((proc, pIdx) => (
            <div key={pIdx} style={{ background: 'var(--surface)', borderRadius: '12px', border: '1px solid var(--border)', overflow: 'visible' }}>
              <div style={{ padding: '12px 24px', background: 'rgba(0,0,0,0.03)', borderBottom: '1px solid var(--border)', fontWeight: 'bold', color: 'var(--primary)', display: 'flex', justifyContent: 'space-between' }}>
                <span>
                  {proc.nombre}
                  {pctProcesoHist[proc.nombre] != null && (
                    <span style={{ marginLeft: '10px', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                      Asistencia planta: <span style={{ color: colorPct(pctProcesoHist[proc.nombre]!), fontWeight: 700 }}>{pctProcesoHist[proc.nombre]}%</span>
                    </span>
                  )}
                </span>
                <span style={{ fontSize: '12px', color: statsProcesos.find(s => s.nombre === proc.nombre)?.asistio ? '#10b981' : '#ef4444' }}>
                  {statsProcesos.find(s => s.nombre === proc.nombre)?.asistio ? '✓ PROCESO PRESENTE' : '✗ PROCESO AUSENTE'}
                </span>
              </div>
              {proc.personal.map((p: any, idx: number) => {
                const nombreCompleto = resolveNombreCompleto(p.nombre);
                const currentEstado = registros[nombreCompleto] || registros[p.nombre] || 'Ausente';
                const isPresent = currentEstado === 'Presente';
                
                const pct = historicoPorcentajes[nombreCompleto] !== undefined
                  ? historicoPorcentajes[nombreCompleto]
                  : (historicoPorcentajes[p.nombre] !== undefined ? historicoPorcentajes[p.nombre] : 0);

                let statusColor = '#d14747'; // Default Ausente
                if (currentEstado === 'Presente') {
                  statusColor = '#59a96a';
                } else if (currentEstado === 'Permiso' || currentEstado === 'Incapacidad') {
                  statusColor = '#deb841';
                } else if (currentEstado === 'No Convocado') {
                  statusColor = '#7B8E90';
                }

                return (
                  <div 
                    key={idx} 
                    onClick={() => handleEstadoChange(p.nombre, isPresent ? 'Ausente' : 'Presente')}
                    style={{ 
                      display: 'grid', 
                      gridTemplateColumns: '1fr auto', 
                      padding: '16px 24px', 
                      borderBottom: idx === proc.personal.length - 1 ? 'none' : '1px solid var(--border)', 
                      alignItems: 'center',
                      cursor: 'pointer',
                      userSelect: 'none',
                      backgroundColor: 'transparent',
                      transition: 'background-color 0.2s ease',
                    }}
                    className="hover:bg-black/[0.02]"
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                      <div style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{nombreCompleto}</div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'flex', flexWrap: 'wrap', gap: '4px 14px' }}>
                        {pctProcesoHist[proc.nombre] != null && (
                          <span title="Días en que asistió al menos una persona del proceso. Es la que cuenta en el Sistema de Producción.">
                            Asistencia planta: <span style={{ fontWeight: 700, color: colorPct(pctProcesoHist[proc.nombre]!) }}>{pctProcesoHist[proc.nombre]}%</span>
                          </span>
                        )}
                        <span title="Días en que asistió esta persona (seguimiento individual).">
                          Asistencia personal: <span style={{ fontWeight: 600, color: colorPct(pct) }}>{pct}%</span>
                        </span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <span style={{ 
                        fontSize: '14px', 
                        fontWeight: 600, 
                        color: statusColor,
                        textTransform: 'uppercase',
                        letterSpacing: '0.5px'
                      }}>
                        {currentEstado}
                      </span>
                      <div 
                        style={{
                          width: '24px',
                          height: '24px',
                          borderRadius: '6px',
                          border: isPresent ? `2px solid ${statusColor}` : '2px solid #7B8E90',
                          backgroundColor: isPresent ? statusColor : 'transparent',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          transition: 'all 0.2s ease',
                        }}
                      >
                        {isPresent && (
                          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="white" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12"></polyline>
                          </svg>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
              {proc.personal.length === 0 && (
                <div style={{ padding: '15px 24px', color: 'var(--text-muted)', fontSize: '14px' }}>Sin personal asignado</div>
              )}
            </div>
          ))}
          {procesos.length === 0 && (
            <div style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)' }}>No hay procesos registrados. Configúralos en el Panel de Administrador.</div>
          )}
        </div>

        <div style={{ marginTop: '30px', display: 'flex', justifyContent: 'flex-end' }}>
          <button onClick={handleGuardar} className="btn-primary" disabled={saving || procesos.length === 0} style={{ padding: '16px 32px', fontSize: '18px' }}>
            {saving ? <div className="spinner"></div> : 'Guardar Asistencia'}
          </button>
        </div>

      </div>
     </div>
    </main>
   </div>
  );
}
