'use client';

import React, { useState, useEffect, useMemo, useRef, useDeferredValue } from 'react';
import { useRouter } from 'next/navigation';
import {
  Calendar,
  Clock,
  User,
  Users,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Plus,
  Trash2,
  Undo2,
  ArrowRight,
  LogOut,
  Search,
  Wrench,
  Building2,
  Cpu,
  CalendarDays,
  Layers,
  Check,
  FileSpreadsheet,
  Settings,
  BarChart3,
  Download,
  Filter,
  TrendingUp,
  Sliders,
  ShieldCheck,
  Eye,
  SlidersHorizontal,
  History,
  BookOpen,
  Hammer,
  Lightbulb,
  FileText,
  HelpCircle,
  FolderOpen,
  Pencil,
  Sparkles,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Upload,
  Camera,
  Loader2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  LayoutGrid,
  List,
  Kanban,
  PieChart,
  Activity,
  ShieldAlert,
  ExternalLink,
  Lock,
  Edit3,
  Image as ImageIcon,
  Mic,
  Square,
  Star,
  Paperclip,
  File,
  X
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { supabaseTalentoHumano } from '@/lib/supabase_talento_humano';
import PuestasAPuntoMaquina from '@/components/mantenimiento/PuestasAPuntoMaquina';
import Header from '@/components/opt-sistemica/Header';
import TarjetasTpmTab from '@/components/mantenimiento/TarjetasTpmTab';
import CalendarioSemanalPlanner from '@/components/mantenimiento/CalendarioSemanalPlanner';
import PlannerTecnicosColumnas from '@/components/mantenimiento/PlannerTecnicosColumnas';
import PhotoAnnotationEditor from '@/components/mantenimiento/PhotoAnnotationEditor';
import MachineSearchAutocomplete from '@/components/mantenimiento/MachineSearchAutocomplete';
import TiempoEjecucionInput, { minutosValidos } from '@/components/mantenimiento/TiempoEjecucionInput';
import { elegirTecnico, tecnicosCompatibles, sumarCarga, ordenPrioridad, type TecnicoAsignable, type CargaPorTecnico } from '@/lib/mantenimiento/asignacionTecnicos';
import MaquinasMultiples, { partesMaquina } from '@/components/mantenimiento/MaquinasMultiples';
import LiveCameraModal from '@/components/mantenimiento/LiveCameraModal';
import TextareaDiferida from '@/components/ui/TextareaDiferida';
import MatrizHorariosTurnos from '@/components/mantenimiento/MatrizHorariosTurnos';
import TurnosSemanales, { type PrevistaSemana } from '@/components/mantenimiento/TurnosSemanales';
import EspecialidadesTecnicos from '@/components/mantenimiento/EspecialidadesTecnicos';
import TecnicosMantenimientoPanel from '@/components/mantenimiento/TecnicosMantenimientoPanel';
import ResumenDiarioMantenimiento from '@/components/mantenimiento/ResumenDiarioMantenimiento';
import IndicadoresMantenimiento from '@/components/mantenimiento/IndicadoresMantenimiento';
import UnifiedInventoryTable from '@/components/almacen/UnifiedInventoryTable';
import LowStockChart from '@/components/almacen/LowStockChart';
import IconoRodamiento from '@/components/ui/IconoRodamiento';
import CarruselPestanas from '@/components/ui/CarruselPestanas';
import { ShoppingCart, Construction } from 'lucide-react';
import { BellRing } from 'lucide-react';
import * as XLSX from 'xlsx';
import { descargarHojaDeVidaEquipo } from '@/lib/mantenimiento/hojaDeVidaEquipo';
import RelacionadosMaquina from '@/components/mantenimiento/RelacionadosMaquina';
import RepuestosDeMaquina from '@/components/mantenimiento/RepuestosDeMaquina';
import { getNextConsecutiveCode, isCleanConsecutiveCode } from '@/lib/consecutivos';
import { useConfirmarBorrarFoto } from '@/components/mantenimiento/ConfirmarBorrarFoto';
import { obtenerCodigoPlanta, normalizarPlanta, NomenclaturaPlanta, NOMENCLATURA_PLANTAS_DEFAULT, computeNomenclatura, cleanTaskTitle, obtenerCodigosOficialesPlantas, computeSemanasFromFrecuencia, normalizarEjecutor, EJECUTORES, type Ejecutor } from '@/lib/nomenclaturaPlantas';
import InputNumero from '@/components/ui/InputNumero'
import CerrarSinEjecutarModal from '@/components/mantenimiento/CerrarSinEjecutarModal'
import FiltroColumnaExcel, { type Orden as OrdenColumna } from '@/components/ui/FiltroColumnaExcel'
import { useFiltrosColumnas, type ValorFiltro } from '@/lib/useFiltrosColumnas'

export interface Empleado {
  id: number | string;
  nombreCompleto: string;
  cargo?: string;
  planta?: string;
  activo?: boolean;
}

export const formatFechaDDMMAAAA = (rawDate?: string | null): string => {
  if (!rawDate || rawDate === '—' || rawDate === '-' || rawDate === 'null' || rawDate === 'undefined') return '—';
  const clean = String(rawDate).trim();
  if (!clean) return '—';

  // Format YYYY-MM-DD (e.g. 2026-09-21 20:58:00+00:00 or 2026-09-22T01:57:00 or 2026-09-22)
  if (clean.length >= 10 && clean[4] === '-' && clean[7] === '-') {
    const yyyy = clean.slice(0, 4);
    const mm = clean.slice(5, 7);
    const dd = clean.slice(8, 10);
    return `${dd}/${mm}/${yyyy}`;
  }

  // Fallback Date object parsing
  try {
    const d = new Date(clean);
    if (!isNaN(d.getTime())) {
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const yyyy = d.getFullYear();
      return `${dd}/${mm}/${yyyy}`;
    }
  } catch {}

  return clean;
};

export const parseTechPlantas = (val?: string | string[] | null, catalogo: NomenclaturaPlanta[] = []): string[] => {
  if (!val) return ['MS'];
  if (Array.isArray(val)) {
    const list = val
      .map(v => obtenerCodigoPlanta(v, catalogo))
      .filter(c => c && c.toUpperCase() !== 'MECÁNICO' && c.toUpperCase() !== 'MECANICO');
    return list.length > 0 ? Array.from(new Set(list)) : ['MS'];
  }
  const parts = val.toString().split(',').map(s => s.trim()).filter(Boolean);
  if (parts.length === 0) return ['MS'];
  const list = parts
    .map(p => obtenerCodigoPlanta(p, catalogo))
    .filter(c => c && c.toUpperCase() !== 'MECÁNICO' && c.toUpperCase() !== 'MECANICO');
  return list.length > 0 ? Array.from(new Set(list)) : ['MS'];
};

export const getHistoryRecordCategory = (row: any): 'TPM' | 'Correctivo' | 'Preventivo' => {
  if (!row) return 'Preventivo';
  const origRaw = (row['TIPO'] || row.tipo || row['ORIGEN'] || row.origen || '').toString().toUpperCase();
  const codRaw = (row['CODIGO'] || row.codigo || '').toString().toUpperCase();
  const titRaw = (row['Título'] || row.titulo || row.descripcion_que || '').toString().toUpperCase();

  if (
    origRaw.includes('TPM') || 
    origRaw.includes('TARJETA') || 
    titRaw.includes('TPM') || 
    titRaw.includes('TARJETA') || 
    codRaw.startsWith('TPM-') || 
    codRaw.startsWith('TFA-') ||
    row.id_tarjeta_falla
  ) {
    return 'TPM';
  }

  if (
    titRaw.includes('[CORRECTIVO') || 
    titRaw.includes('CORRECTIVO DIRECTO') || 
    codRaw.startsWith('CORR-') || 
    codRaw.startsWith('MC-') || 
    row.id_correctivo
  ) {
    return 'Correctivo';
  }

  return 'Preventivo';
};

export const getHistoryRecordCode = (row: any, idx?: number): string => {
  if (!row) return 'PREV-1';
  const rawCode = (row.codigo || row['CODIGO'] || row.codigo_tarjeta || '').toString().trim();
  if (rawCode && isCleanConsecutiveCode(rawCode)) {
    return rawCode;
  }
  const category = getHistoryRecordCategory(row);
  const numDigits = rawCode.replace(/[^0-9]/g, '');
  let numVal = numDigits ? parseInt(numDigits, 10) : (row.id || (idx !== undefined ? idx + 1 : 1));
  if (isNaN(numVal) || numVal >= 100000) {
    numVal = row.id ? (row.id % 1000) : (idx !== undefined ? idx + 1 : 1);
  }

  if (category === 'TPM') return `TPM-${numVal}`;
  if (category === 'Correctivo') return `CORR-${numVal}`;
  return `PREV-${numVal}`;
};

// Helper to strip brackets [...] from Description text
export const cleanDescriptionText = (raw?: string | null): string => {
  if (!raw) return 'Mantenimiento General';
  let cleaned = String(raw).replace(/\[[^\]]*\]/g, '').trim();
  if (!cleaned) {
    cleaned = String(raw).replace(/[\[\]]/g, '').trim() || 'Mantenimiento General';
  }
  return cleaned;
};

// Interfaces
interface Technician {
  id: number;
  name: string;
  capacity: number; // 7.2h base standard
  turno: string;
  documento?: string;
  planta?: string; // Código corto oficial o lista separada por comas (ej: MS, CEFI, ACR)
  plantas?: string[]; // Array de códigos cortos asignados
  especialidad?: string;
  authorizedTitles: string[];
  overloadMarginPercent?: number; // e.g. 10 for 10% extra buffer
  activo?: boolean;
  /** MT = técnico de mantenimiento, OP = operativo / producción (ej. encargada de planta) */
  ejecutor?: Ejecutor;
  /** % del turno de hoy en producción (0 a 1), de la tabla de Turnos */
  pctProduccion?: number | null;
}

interface SystemSettings {
  baseCapacity: number; // default 7.2
  defaultOverloadMargin: number; // default 10%
  warningThresholdPercent: number; // default 80%
  turnoMode: 'strict' | 'flexible';
}

interface MaintenanceTask {
  id: number;
  csvId: string;
  code: string;
  nomenclatura: string;
  title: string;
  durationMinutes: number;
  durationHours: number;
  idtecs: number;
  idtecsCandidates: number[];
  tipoIntervencion: string;
  techTurno?: string;
  frecuencia: number;
  refFrecuencia: number;
  errors: string[];
  adelantada: boolean;
  isDue: boolean;
  detalle: string;
  maquina: string;
  codigoMaquina?: string | null;
  idMaquina?: number | null;
  planta: string;
  plantas?: string[];
  especialidad?: string;
  status: 'Pendiente' | 'Incompleto' | 'Completado' | string;
  observations?: string;
  fechaApertura?: string | null;
  fechaCierre?: string | null;
  /** Fecha de cierre que muestra la tarjeta (27/11/2026): la real si está completada; si no, la prevista
   *  (mantenimiento_ordenes.fecha_programada, que se cambia en el detalle con "Fecha / Hora de Cierre") */
  fechaCompromiso?: string | null;
  fotos?: string[];
  activo?: boolean;
  /** Orden de trabajo (PREV-xxxx) vigente del plan, o la que se abrió desde Órdenes de Trabajo */
  codigoOT?: string | null;
  ordenId?: number | null;
  /** minutos reales de la orden (mantenimiento_ordenes.tiempo_ejecucion_min) */
  tiempoEjecucionMin?: number | null;
  /** Nota fija del sistema (mantenimiento_ordenes.nota_sistema): no la edita el técnico */
  notaSistema?: string | null;
  /** Quién ejecuta el plan: MT técnicos / OP producción */
  ejecutor?: Ejecutor;
  /** Técnico que le tocaría al próximo ciclo según las reglas del generador (si no tiene orden abierta) */
  idtecsSugerido?: number;
}

// Notas que escribe el sistema al crear la orden (las viejas quedaron al inicio de comentarios_ejecucion)
const RE_NOTA_SISTEMA = /^\s*(Orden generada automáticamente por plan preventivo ciclo \(\d+ días\)\.|⚡ Mantenimiento preventivo forzado\/adelantado desde el catálogo PMP\.)\s*/;
/** Separa la nota del sistema de las observaciones del técnico. Solo si la orden ya tiene la columna nota_sistema. */
function separarNotaSistema(orden: any, obsRespaldo = ''): { nota: string | null; obs: string } {
  const obs = (orden?.comentarios_ejecucion ?? obsRespaldo ?? '') as string;
  if (!orden || !('nota_sistema' in orden)) return { nota: null, obs };
  const m = obs.match(RE_NOTA_SISTEMA);
  const notaCol = (orden.nota_sistema || '').trim();
  if (m) return { nota: notaCol || m[1], obs: obs.slice(m[0].length) };
  return { nota: notaCol || null, obs };
}

interface HistoryRecord {
  id?: number | string;
  'Título'?: string;
  'ESTADO'?: string;
  'TECNICO'?: string;
  'TIPO'?: string;
  tipo?: string;
  'ORIGEN'?: string;
  origen?: string;
  'CODIGO'?: string;
  codigo?: string;
  'FECHA DE APERTURA'?: string;
  fecha_apertura?: string;
  'FECHA DE CIERRE'?: string;
  fecha_cierre?: string;
  'COMENTARIO DE EJECUCION'?: string;
  created_at?: string;
  [key: string]: any;
}

interface CorrectiveRecord {
  id: number | string;
  codigo: string;
  maquina: string;
  planta: string;
  origen?: string;
  sintoma: string;
  prioridad: 'Alta' | 'Media' | 'Baja';
  tecnico_asignado?: string;
  estado: 'Abierta' | 'En Processo' | 'Resuelta' | string;
  fecha_reporte: string;
  fecha_limite?: string | null;
  fecha_cierre?: string | null;
  accion_tomada?: string;
  fotos?: string[];
  fotos_solucion?: string[];
  /** Tiempo asignado (minutos, mantenimiento_ordenes.duracion_estimada_min) y tiempo real al cerrar (tiempo_ejecucion_min) */
  duracion_estimada_min?: number | null;
  tiempo_ejecucion_min?: number | null;
  /** Quién reportó el correctivo / la tarjeta TPM (mantenimiento_ordenes.reportado_por o tarjeta.detectada_por) */
  reportado_por?: string | null;
}

type TabType = 'planificador' | 'novedades' | 'repuestos' | 'pedidos' | 'tecnico' | 'total_tareas' | 'preventivo' | 'correctivo' | 'historial' | 'configuracion' | 'indicadores' | 'maquinas' | 'turnos';

const DAILY_CAPACITY_LIMIT = 7.2;

export default function GestionMantenimientoPage() {
  const router = useRouter();

  // Navigation State
  const [activeTab, setActiveTab] = useState<TabType>('planificador');
  const [isSubHeaderOpen, setIsSubHeaderOpen] = useState(true);
  // null = todas las pestañas; si el usuario tiene pestañas marcadas en sus permisos, solo esas
  const [pestanasPermitidas, setPestanasPermitidas] = useState<TabType[] | null>(null);
  // Máquinas y Equipos: "ver" solo consulta; crear, editar y eliminar requieren "Máquinas y Equipos (editar)"
  const [puedeEditarMaquinas, setPuedeEditarMaquinas] = useState(true);
  // Repuestos: asignar máquinas a un repuesto (permiso "Repuestos (asignar máquinas)")
  const [puedeAsignarMaquinasRep, setPuedeAsignarMaquinasRep] = useState(true);
  // Planificador: "Planificador (editar)" reasigna, crea y cierra; el resto lo ve en modo solo vista (03/12/2026).
  // Solo administradores/desarrolladores o quien tenga marcado "planificador" editan.
  const [puedeEditarPlanificador, setPuedeEditarPlanificador] = useState(false);
  // % del turno de hoy en producción por técnico (Turnos + Horario de plantas) para el reparto real de los NPPR
  const [pctProduccionHoy, setPctProduccionHoy] = useState<Record<number, number | null>>({});
  // Distribución prevista de la próxima semana (Turnos → Cuadrilla, vista "Próxima semana")
  const [previstaSemana, setPrevistaSemana] = useState<PrevistaSemana | null>(null);
  // Semana actual / próxima: una sola para Turnos, Horario de las Plantas y Cuadrilla (cambia en las tres a la vez)
  const [semanaConfig, setSemanaConfig] = useState<'actual' | 'proxima'>('actual');
  useEffect(() => {
    if (pestanasPermitidas && pestanasPermitidas.length && !pestanasPermitidas.includes(activeTab)) setActiveTab(pestanasPermitidas[0]);
  }, [pestanasPermitidas, activeTab]);

  // Core Data State
  // Técnicos: en todo Mantenimiento se muestran por abecedario (listas, reasignar, filtros, columnas); el "Super técnico"
  // (9999) al final. Turnos y Horarios reciben la lista en su orden original (tecnicosOrdenOriginal).
  const [tecnicosOrdenOriginal, setTechnicians] = useState<Technician[]>([]);
  const technicians = useMemo(() => [...tecnicosOrdenOriginal].sort((a, b) =>
    Number(a.id === 9999) - Number(b.id === 9999) || a.name.localeCompare(b.name, 'es', { sensitivity: 'base' })), [tecnicosOrdenOriginal]);
  const [tasks, setTasks] = useState<MaintenanceTask[]>([]);
  // Órdenes PREV abiertas de los planes (todas, también las acumuladas): una tarjeta por orden en el Planificador
  const [ordenesPlanAbiertas, setOrdenesPlanAbiertas] = useState<any[]>([]);
  const cargarOrdenesPlanAbiertas = async () => {
    const filas: any[] = [];
    let cols = 'id, id_plan_preventivo, codigo, titulo, estado, planta, id_tecnico, tecnico_nombre, fecha_programada, fecha_apertura, fecha_cierre, comentarios_ejecucion, fotos_despues, tiempo_ejecucion_min, duracion_estimada_min, adelantada, nota_sistema';
    for (let desde = 0; ; desde += 1000) {
      const { data, error } = await supabase.from('mantenimiento_ordenes')
        .select(cols)
        .not('id_plan_preventivo', 'is', null).not('estado', 'in', '("Completado","No ejecutada","Cancelada")').ilike('codigo', 'PREV-%')
        .order('fecha_programada', { ascending: true }).order('id', { ascending: true })
        .range(desde, desde + 999);
      // Sin la columna nota_sistema (falta mant_nota_sistema.sql): se vuelve a pedir sin ella
      if (error && /nota_sistema/i.test(error.message) && cols.includes('nota_sistema')) { cols = cols.replace(', nota_sistema', ''); filas.length = 0; desde = -1000; continue; }
      if (error) { console.warn('No se pudieron leer las órdenes preventivas abiertas:', error); return; }
      filas.push(...(data || []));
      if (!data || data.length < 1000) break;
    }
    setOrdenesPlanAbiertas(filas);
  };
  const [maquinasCatalogo, setMaquinasCatalogo] = useState<any[]>([]);
  const [plantasNomenclatura, setPlantasNomenclatura] = useState<NomenclaturaPlanta[]>(NOMENCLATURA_PLANTAS_DEFAULT);
  const [historyRows, setHistoryRows] = useState<HistoryRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [userEmail, setUserEmail] = useState<string>('');
  // Nombre del usuario (tabla usuarios): queda como "Reportado por" en correctivos y TPM
  const [nombreUsuario, setNombreUsuario] = useState<string>('');
  // Cerrar una orden PREV sin ejecutar (No ejecutada / Cancelada), 07/12/2026: solo Planificador (editar)
  const [cerrarSinEjecutar, setCerrarSinEjecutar] = useState<false | 'No ejecutada' | 'Cancelada'>(false);
  const [cerrarCorrSinEjecutar, setCerrarCorrSinEjecutar] = useState<false | 'No ejecutada' | 'Cancelada'>(false);

  // Planner View State
  const [selectedTechId, setSelectedTechId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAdvanceModal, setShowAdvanceModal] = useState(false);
  const [advanceSearch, setAdvanceSearch] = useState('');

  // Preventivo (PMP) View State & Filters (Base Maestra Fija)
  const [preventivoSearch, setPreventivoSearch] = useState('');
  const [preventivoPlanta, setPreventivoPlanta] = useState('Todas');
  const [preventivoFrecuencia, setPreventivoFrecuencia] = useState('Todas');
  const [preventivoTurno, setPreventivoTurno] = useState('Todos');
  type PmpSortField = 'id' | 'code' | 'nomenclatura' | 'title' | 'detalle' | 'planta' | 'plantas' | 'maquina' | 'frecuencia' | 'refFrecuencia' | 'durationMinutes' | 'tipoIntervencion' | 'tecnicos' | 'activo';
  const [pmpSortField, setPmpSortField] = useState<PmpSortField>('id');
  const [pmpSortAsc, setPmpSortAsc] = useState<boolean>(true);

  const handlePmpSort = (field: PmpSortField) => {
    if (pmpSortField === field) {
      setPmpSortAsc(!pmpSortAsc);
    } else {
      setPmpSortField(field);
      setPmpSortAsc(true);
    }
  };

  // Edit Task & Detail View (Preventivo Base) State
  const [editingTask, setEditingTask] = useState<MaintenanceTask | null>(null);
  const [showEditTaskModal, setShowEditTaskModal] = useState(false);
  const [viewingTask, setViewingTask] = useState<MaintenanceTask | null>(null);
  const [deletingTaskConfirm, setDeletingTaskConfirm] = useState<MaintenanceTask | null>(null);

  // Historial View State & Filters
  const [historySearch, setHistorySearch] = useState('');
  const [historyEstado, setHistoryEstado] = useState('Todos');
  const [historyTecnico, setHistoryTecnico] = useState('Todos');
  // Rango de fechas de apertura (AAAA-MM-DD); vacío = sin límite
  const [historyDesde, setHistoryDesde] = useState('');
  const [historyHasta, setHistoryHasta] = useState('');
  const [historyTipo, setHistoryTipo] = useState('Todos');
  const [viewingHistoryRecord, setViewingHistoryRecord] = useState<HistoryRecord | null>(null);
  type HistorySortField = 'id' | 'codigo' | 'titulo' | 'planta' | 'maquina' | 'tecnico' | 'tipo' | 'estado' | 'plazo' | 'apertura' | 'cierre';
  const [historySortField, setHistorySortField] = useState<HistorySortField>('apertura');
  const [historySortAsc, setHistorySortAsc] = useState<boolean>(false);
  const [historyPage, setHistoryPage] = useState<number>(1);
  const [historyPageSize, setHistoryPageSize] = useState<number>(30);
  const [historySummaryFilter, setHistorySummaryFilter] = useState<'ayer' | 'hoy'>('hoy');
  const isFetchingHistoryRef = useRef(false);
  // Evita crear el mismo correctivo dos veces con doble clic en Guardar (CORR-43 quedó duplicado, 10/12/2026)
  const creandoCorrectivoRef = useRef(false);
  // Historial y correctivos leen las mismas tablas al mismo tiempo: comparten la descarga que esté en curso
  // (al terminar se borra, así un refresco posterior trae datos nuevos)
  const consultasEnCurso = useRef<Record<string, Promise<any>>>({});
  const consultaCompartida = (clave: string, hacer: () => PromiseLike<any>): Promise<any> => {
    const enCurso = consultasEnCurso.current[clave];
    if (enCurso) return enCurso;
    const p = Promise.resolve(hacer()).finally(() => { delete consultasEnCurso.current[clave]; });
    consultasEnCurso.current[clave] = p;
    return p;
  };

  const handleHistorySort = (field: HistorySortField) => {
    if (historySortField === field) {
      setHistorySortAsc(!historySortAsc);
    } else {
      setHistorySortField(field);
      setHistorySortAsc(true);
    }
  };

  // Correctivo View State & Filters
  const [correctivoSearch, setCorrectivoSearch] = useState('');
  const [correctivoPrioridad, setCorrectivoPrioridad] = useState('Todas');
  const [correctivoEstado, setCorrectivoEstado] = useState('Todos');
  const [showCorrectivoModal, setShowCorrectivoModal] = useState(false);

  // TPM Card Form Modal State (Matching /mantenimiento/tarjetas-falla)
  const [showCreateTpmModal, setShowCreateTpmModal] = useState(false);
  const [tpmFormData, setTpmFormData] = useState<{
    tipo_tarjeta: 'roja' | 'azul' | 'amarilla' | 'verde';
    maquina: string;
    planta: string;
    detectada_por: string;
    descripcion_que: string;
    prioridad: 'Alta' | 'Media' | 'Baja';
    accion_inmediata: string;
    fotos: string[];
  }>({
    tipo_tarjeta: 'roja',
    maquina: '',
    planta: 'Mármol Sintético',
    detectada_por: '',
    descripcion_que: '',
    prioridad: 'Alta',
    accion_inmediata: '',
    fotos: []
  });
  const [isTpmListening, setIsTpmListening] = useState(false);
  const tpmRecognitionRef = useRef<any>(null);
  const [annotatingTpmImage, setAnnotatingTpmImage] = useState<{ src: string; index?: number } | null>(null);
  const [showTpmLiveCamera, setShowTpmLiveCamera] = useState(false);
  const tpmFileInputRef = useRef<HTMLInputElement | null>(null);
  const [tpmValidationMsg, setTpmValidationMsg] = useState<string | null>(null);
  const [submittingTpm, setSubmittingTpm] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [showCorrectivoLiveCamera, setShowCorrectivoLiveCamera] = useState(false);
  // Cámara en vivo para la foto de la solución (correctivo/TPM) y de la ejecución (preventivo); luego abre el editor
  const [camaraFotoDetalle, setCamaraFotoDetalle] = useState<null | 'solucion' | 'preventivo'>(null);
  // Confirmación antes de eliminar una foto de evidencia (evita borrar por error)
  const { pedirBorrarFoto, modalBorrarFoto } = useConfirmarBorrarFoto();
  const [annotatingCorrectivoImage, setAnnotatingCorrectivoImage] = useState<{ src: string; index?: number } | null>(null);
  const correctivoFileInputRef = useRef<HTMLInputElement | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [viewingCorrectivo, setViewingCorrectivo] = useState<CorrectiveRecord | null>(null);
  const [editingCorrectivoForm, setEditingCorrectivoForm] = useState<{
    tecnico_asignado: string;
    estado: 'Abierta' | 'En Proceso' | 'Resuelta';
    fecha_limite: string;
    accion_tomada: string;
    prioridad: 'Alta' | 'Media' | 'Baja';
    fotos_solucion: string[];
    /** minutos reales (texto del campo); obligatorio al cerrar */
    tiempo_min: string;
    /** minutos estimados / asignados (duracion_estimada_min); obligatorio */
    estimado_min?: string;
  } | null>(null);
  // Se intentó cerrar sin tiempo de ejecución (resalta el campo)
  const [faltaTiempo, setFaltaTiempo] = useState(false);
  const [annotatingSolutionImage, setAnnotatingSolutionImage] = useState<{ src: string; index?: number } | null>(null);
  const solutionCameraInputRef = useRef<HTMLInputElement | null>(null);
  const solutionFileInputRef = useRef<HTMLInputElement | null>(null);
  const [savingCorrectivoModal, setSavingCorrectivoModal] = useState(false);
  const [correctivoModalFeedback, setCorrectivoModalFeedback] = useState<string | null>(null);

  // Detalle abierto desde Total Tareas: se ve todo pero no se edita ni se guarda
  const [detalleSoloLectura, setDetalleSoloLectura] = useState(false);

  // Preventivo Execution Modal State (Portal Técnicos / Planificador)
  const [executingPreventivo, setExecutingPreventivo] = useState<MaintenanceTask | null>(null);
  const [executingPreventivoForm, setExecutingPreventivoForm] = useState<{
    status: 'Pendiente' | 'Incompleto' | 'Completado';
    observations: string;
    fechaApertura: string;
    fechaCierre: string;
    /** Fecha/hora mínima del cierre: no se permite ponerla hacia atrás */
    cierreMin?: string;
    /** minutos reales (texto del campo); obligatorio al completar */
    tiempoMin?: string;
    fotos?: string[];
  } | null>(null);
  const [annotatingPreventivoImage, setAnnotatingPreventivoImage] = useState<{ src: string; index?: number } | null>(null);
  const preventivoCameraInputRef = useRef<HTMLInputElement | null>(null);
  const preventivoFileInputRef = useRef<HTMLInputElement | null>(null);
  const [savingPreventivoModal, setSavingPreventivoModal] = useState(false);
  const [preventivoModalFeedback, setPreventivoModalFeedback] = useState<string | null>(null);

  const [portalFilterType, setPortalFilterType] = useState<'todos' | 'correctivos' | 'preventivos'>('todos');
  const [portalSearchQuery, setPortalSearchQuery] = useState('');
  const [portalViewMode, setPortalViewMode] = useState<'board' | 'list' | 'charts'>('board');
  const [plannerViewMode, setPlannerViewMode] = useState<'calendar' | 'classic' | 'tecnicos'>('calendar');
  const [expandedCards, setExpandedCards] = useState<{ [id: string | number]: boolean }>({});
  const [collapsedColumns, setCollapsedColumns] = useState<{ [colKey: string]: boolean }>({});
  const toggleColumnCollapse = (colKey: string) => {
    setCollapsedColumns(prev => ({ ...prev, [colKey]: !prev[colKey] }));
  };
  const [correctiveRecords, setCorrectiveRecords] = useState<CorrectiveRecord[]>([
    {
      id: 1,
      codigo: 'CORR-0101',
      maquina: 'Prensa Hidráulica 02',
      planta: 'Mármol Sintético',
      sintoma: 'Fuga de aceite hidráulico en manguera de retorno',
      prioridad: 'Alta',
      tecnico_asignado: 'Anderson David Plata Peña',
      estado: 'En Proceso',
      fecha_reporte: '2026-09-08 08:30',
      fecha_limite: '2026-09-20',
      accion_tomada: 'Ajuste de acople rápido y reemplazo de empaque O-Ring',
      fotos: []
    },
    {
      id: 2,
      codigo: 'CORR-0102',
      maquina: 'Cabina de Pintura C-0154',
      planta: 'Mármol Sintético',
      sintoma: 'Pérdida de presión en regulador neumático secundario',
      prioridad: 'Media',
      tecnico_asignado: 'Carlos Alberto Giraldo Mazo',
      estado: 'Resuelta',
      fecha_reporte: '2026-09-07 14:15',
      fecha_limite: '2026-09-10',
      accion_tomada: 'Limpieza de filtro sinterizado y purga de condensado',
      fotos: []
    },
    {
      id: 3,
      codigo: 'CORR-0103',
      maquina: 'Sierra Escuadradora 01',
      planta: 'Muebles',
      sintoma: 'Vibración anómala en eje de disco incisor',
      prioridad: 'Alta',
      tecnico_asignado: 'Gustavo Adolfo Gonzalez Londoño',
      estado: 'Abierta',
      fecha_reporte: '2026-09-08 11:20',
      fecha_limite: null,
      accion_tomada: 'Pendiente de inspección de rodamientos de alta velocidad',
      fotos: []
    }
  ]);

  // Tiempo asignado del correctivo nuevo (minutos, obligatorio)
  const [nuevoCorrMin, setNuevoCorrMin] = useState('30'); // estimado por defecto 30 min (editable)
  const [faltaTiempoNuevoCorr, setFaltaTiempoNuevoCorr] = useState(false);
  const [newCorrectivoForm, setNewCorrectivoForm] = useState<{
    maquina: string;
    planta: string;
    sintoma: string;
    prioridad: 'Alta' | 'Media' | 'Baja';
    tecnico_asignado: string;
    fecha_limite: string;
    accion_tomada: string;
    fotos: string[];
  }>({
    maquina: '',
    planta: 'Mármol Sintético',
    sintoma: '',
    prioridad: 'Alta',
    tecnico_asignado: '',
    fecha_limite: '',
    accion_tomada: '',
    fotos: []
  });

  // System Settings State
  const [systemSettings, setSystemSettings] = useState<SystemSettings>({
    baseCapacity: 7.2,
    defaultOverloadMargin: 10,
    warningThresholdPercent: 80,
    turnoMode: 'strict'
  });
  const [systemSavedFeedback, setSystemSavedFeedback] = useState(false);

  // Edit Technician State
  const [editingTech, setEditingTech] = useState<Technician | null>(null);
  const [showEditTechModal, setShowEditTechModal] = useState(false);
  const [techConfigSearch, setTechConfigSearch] = useState('');

  // Empleados State (Talento Humano DB)
  const [empleadosList, setEmpleadosList] = useState<Empleado[]>([]);
  const [showAddEmpDropdown, setShowAddEmpDropdown] = useState(false);
  const [showEditEmpDropdown, setShowEditEmpDropdown] = useState(false);

  // Máquinas y Equipos View State & Filters
  const [maquinasSearch, setMaquinasSearch] = useState('');
  const [maquinasPlanta, setMaquinasPlanta] = useState('Todas');
  const [maquinasCriticidad, setMaquinasCriticidad] = useState('Todas');
  const [maquinasEstado, setMaquinasEstado] = useState('Todos');
  const [maquinasSortColumn, setMaquinasSortColumn] = useState<string>('nombre_equipo');
  const [maquinasSortAsc, setMaquinasSortAsc] = useState<boolean>(true);
  const [maquinasPage, setMaquinasPage] = useState<number>(1);
  const [maquinasPageSize, setMaquinasPageSize] = useState<number>(50);
  const [selectedMachineModal, setSelectedMachineModal] = useState<any | null>(null);
  const [editandoFicha, setEditandoFicha] = useState(false);
  useEffect(() => { if (!selectedMachineModal) setEditandoFicha(false); }, [selectedMachineModal]);
  const [machineInterventionSearch, setMachineInterventionSearch] = useState('');
  const [machineInterventionCategory, setMachineInterventionCategory] = useState('Todos');
  const [machineInterventionSortAsc, setMachineInterventionSortAsc] = useState(false);
  const [zoomMachineImage, setZoomMachineImage] = useState<string | null>(null);
  const [machineToDelete, setMachineToDelete] = useState<{ id: number; nombre: string; codigo?: string; planta?: string } | null>(null);
  const [deletingMachine, setDeletingMachine] = useState<boolean>(false);

  // Machine Create / Edit Modal State
  const [showMachineFormModal, setShowMachineFormModal] = useState(false);
  const [machineFormMode, setMachineFormMode] = useState<'create' | 'edit'>('create');
  const [editingMachineId, setEditingMachineId] = useState<number | null>(null);
  const [savingMachine, setSavingMachine] = useState(false);
  const [uploadingMachinePhoto, setUploadingMachinePhoto] = useState(false);
  const [showMachineLiveCamera, setShowMachineLiveCamera] = useState(false);
  const machineFileInputRef = useRef<HTMLInputElement>(null);
  const machineCameraInputRef = useRef<HTMLInputElement>(null);
  const [machineFormTab, setMachineFormTab] = useState<'general' | 'specs' | 'financial' | 'media'>('general');
  const [machineFormData, setMachineFormData] = useState({
    nombre_equipo: '',
    nombre_alterno: '',
    codigo_equipo: '',
    activo_fijo: '',
    tipo: '',
    estado: 'ACTIVO',
    marca: '',
    modelo: '',
    caracteristicas: '',
    fecha_compra: '',
    fecha_instalacion: '',
    valor_compra: '',
    valor_nuevo: '',
    planta: 'Mármol Sintético',
    proceso: '',
    clasificacion: '',
    criticidad: '',
    bodega: '',
    factura: '',
    fotos: '',
    planos: '',
    manuales: '',
    estandares: '',
    proveedor_nombre: '',
    proveedor_contacto: '',
    proveedor_telefono: '',
    proveedor_email: '',
    notas: ''
  });

  const formatCOP = (val?: number | null) => {
    if (!val || isNaN(val)) return 'Sin registro';
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      maximumFractionDigits: 0
    }).format(val);
  };

  const renderMachineCriticidad = (criticidad?: string | null) => {
    switch (criticidad?.toUpperCase()) {
      case 'A':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-rose-50 text-rose-700 border border-rose-200">A · Alta</span>;
      case 'B':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-amber-50 text-amber-800 border border-amber-200">B · Media</span>;
      case 'C':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200">C · Baja</span>;
      default:
        return <span className="text-gray-400 font-bold text-xs">-</span>;
    }
  };

  // Fecha de referencia del equipo: la de compra y, si no la tiene, la de instalación
  const fechaEquipo = (m: any): { iso: string; fecha: string; origen: 'Compra' | 'Instalación' } | null => {
    for (const [campo, origen] of [['fecha_compra', 'Compra'], ['fecha_instalacion', 'Instalación']] as const) {
      const s = String(m?.[campo] ?? '').trim();
      if (!s) continue;
      const d = new Date(s.length === 10 ? `${s}T00:00:00` : s);
      if (isNaN(d.getTime())) continue;
      return { iso: d.toISOString(), fecha: d.toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' }), origen };
    }
    return null;
  };

  const renderMachineEstado = (estado?: string | null) => {
    const est = (estado || '').trim().toUpperCase();

    // 1. DE BAJA / OBSOLETO
    if (est.includes('BAJA') || est.includes('OBSOLET')) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-rose-50 text-rose-700 border border-rose-200 shadow-2xs">
          DE BAJA / OBSOLETO
        </span>
      );
    }

    // 2. INACTIVO (Must check BEFORE ACTIVO because "INACTIVO" contains "ACTIVO")
    if (est.includes('INACTIVO') || est.includes('INACTIVA') || est.includes('FUERA')) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-amber-50 text-amber-800 border border-amber-200 shadow-2xs">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
          INACTIVO
        </span>
      );
    }

    // 3. ACTIVO (Operativo)
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
        ACTIVO
      </span>
    );
  };

  const getPmpForMachine = (m: any) => {
    if (!m || !tasks || tasks.length === 0) return [];
    const code = (m.codigo_equipo || '').trim().toUpperCase();
    const name = normalize(m.nombre_equipo || '');
    const alt = normalize(m.nombre_alterno || '');

    return tasks.filter(p => {
      // 1. Direct Machine ID match
      if (p.idMaquina && p.idMaquina === m.id) return true;

      const pTitle = normalize(p.title || (p as any).titulo || '');
      const pCodMaq = (p.codigoMaquina || (p as any).codigo_maquina || '').toUpperCase();
      const pMaq = normalize(p.maquina || '');

      // 2. Specific machine code match (e.g. "0976" in pMaq, pCodMaq, or pTitle)
      // NOT pCode (which is the PMP plan consecutive number, e.g. PMP-0026)
      if (code && code !== '-' && code !== 'N/A' && code !== '0' && code.length >= 2) {
        const escaped = code.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
        const regex = new RegExp(`(^|[^a-zA-Z0-9])${escaped}([^a-zA-Z0-9]|$)`, 'i');
        if (regex.test(pTitle) || regex.test(pCodMaq) || regex.test(pMaq)) {
          return true;
        }
      }

      // 3 y 4. Nombre exacto (o alterno) o sub-nombre específico, con CADA equipo del plan (puede tener varios: "A | B")
      for (const parte of partesMaquina(p.maquina).map(normalize)) {
        if (parte === name || (alt && parte === alt)) return true;
        if (parte.length >= 8 && name.length >= 8 && (parte.includes(name) || parte.startsWith(name) || name.startsWith(parte))) return true;
      }

      return false;
    });
  };

  // Helper to fetch all work orders created from/linked to a specific PMP Preventive Plan
  const getOrdersForPmp = (pmpTask: any) => {
    if (!pmpTask) return [];

    const pmpId = pmpTask.id;
    const pmpCode = (pmpTask.code || pmpTask.csvId || '').toString().toUpperCase().trim();
    const pmpCsvId = (pmpTask.csvId || '').toString().toUpperCase().trim();
    const pmpTitleNorm = normalize(pmpTask.title || pmpTask.titulo || '');

    const combined: any[] = [];
    const seenKeys = new Set<string>();

    const checkTitleMatch = (rawTitle: string) => {
      const norm = normalize(rawTitle || '');
      if (!norm || !pmpTitleNorm) return false;
      return norm === pmpTitleNorm || norm.includes(pmpTitleNorm) || pmpTitleNorm.includes(norm);
    };

    const checkCodeMatch = (rawCode: string) => {
      const c = (rawCode || '').toUpperCase().trim();
      if (!c) return false;
      if (pmpCode && pmpCode.length >= 2 && (c === pmpCode || c.includes(pmpCode) || pmpCode.includes(c))) return true;
      if (pmpCsvId && pmpCsvId.length >= 2 && (c === pmpCsvId || c.includes(pmpCsvId))) return true;
      return false;
    };

    // 1. Check historyRows (records from DB & generated work orders)
    historyRows.forEach((row: any, idx: number) => {
      let isMatch = false;

      if (row.id_plan_preventivo && (row.id_plan_preventivo === pmpId || String(row.id_plan_preventivo) === String(pmpId))) {
        isMatch = true;
      } else if (row.plan_id && (row.plan_id === pmpId || String(row.plan_id) === String(pmpId))) {
        isMatch = true;
      } else if (checkCodeMatch(row.codigo || row['CODIGO'] || '')) {
        isMatch = true;
      } else if (checkTitleMatch(row['Título'] || row.titulo || '')) {
        isMatch = true;
      }

      if (isMatch) {
        const key = row.codigo || `HIST-${row.id || idx}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          const category = getHistoryRecordCategory(row);
          const codigoDisplay = row.codigoDisplay || getHistoryRecordCode(row, idx);
          combined.push({
            ...row,
            codigoDisplay,
            category,
            fechaCreada: row['FECHA DE APERTURA'] || row.fecha_apertura || (row.created_at ? row.created_at.slice(0, 16).replace('T', ' ') : 'Sin fecha'),
            tecnicoNombre: row['TECNICO'] || row.tecnico_asignado || row.tecnico_nombre || 'Sin asignar',
            estadoDisplay: row['ESTADO'] || row.estado || 'Pendiente'
          });
        }
      }
    });

    return combined.sort((a: any, b: any) => {
      const dateA = new Date(a.fechaCreada || a['FECHA DE APERTURA'] || a.created_at || '1970-01-01').getTime();
      const dateB = new Date(b.fechaCreada || b['FECHA DE APERTURA'] || b.created_at || '1970-01-01').getTime();
      return dateB - dateA;
    });
  };

  // Helper to fetch all intervention records (Correctivos, Preventivos, TPM, Autónomo) related to a specific Machine
  const getInterventionsForMachine = (m: any) => {
    if (!m) return [];

    const mId = m.id;
    const code = (m.codigo_equipo || m.codigo_maquina || m.codigo || '').trim().toUpperCase();
    const name = normalize(m.nombre_equipo || m.maquina || m.nombre || '');
    const alt = normalize(m.nombre_alterno || '');
    const af = (m.activo_fijo || '').trim().toLowerCase();

    const combined: any[] = [];
    const seenKeys = new Set<string>();

    const checkMatch = (rec: any) => {
      if (!rec) return false;

      // 1. Direct machine ID match
      if (rec.id_maquina && rec.id_maquina === mId) return true;
      if (rec.maquina_id && rec.maquina_id === mId) return true;
      if (rec.equipo_id && rec.equipo_id === mId) return true;
      if (rec.id_equipo && rec.id_equipo === mId) return true;
      if (rec.maquinaId && rec.maquinaId === mId) return true;

      // 2. Machine Code regex boundary match
      if (code && code !== '-' && code !== 'N/A' && code !== '0' && code.length >= 2) {
        const escaped = code.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
        const regex = new RegExp(`(^|[^a-zA-Z0-9])${escaped}([^a-zA-Z0-9]|$)`, 'i');
        const recCodMaq = (rec.codigo_maquina || rec.codigoMaquina || '').toUpperCase();
        const recMaq = (rec.maquina || rec.equipo || rec.maquina_nombre || rec.equipo_nombre || '').toUpperCase();
        const recTit = (rec['Título'] || rec.titulo || rec.sintoma || rec.descripcion_que || rec.falla || '').toUpperCase();
        const recCod = (rec.codigo || rec.codigo_tarjeta || '').toUpperCase();

        if (regex.test(recCodMaq) || regex.test(recMaq) || regex.test(recTit) || regex.test(recCod)) {
          return true;
        }
      }

      // 3. Activo Fijo match
      if (af && af.length >= 3) {
        const recAf = (rec.activo_fijo || rec.af || rec.activoFijo || '').trim().toLowerCase();
        if (recAf && recAf.includes(af)) return true;
      }

      // 4. Nombre exacto o sub-nombre, con CADA equipo del registro (un preventivo puede ser de varios: "A | B";
      //    así la ejecución queda en la hoja de vida de todos)
      for (const recMaqNorm of partesMaquina(rec.maquina || rec.equipo || rec.maquina_nombre || rec.equipo_nombre || '').map(normalize)) {
        if (recMaqNorm === name || (alt && recMaqNorm === alt)) return true;
        if (recMaqNorm.length >= 8 && name.length >= 8 && (recMaqNorm.includes(name) || name.includes(recMaqNorm))) return true;
      }

      return false;
    };

    // Filter from historyRows
    historyRows.forEach((row, idx) => {
      if (checkMatch(row)) {
        const key = row.codigo || `HIST-${row.id || idx}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          const category = getHistoryRecordCategory(row);
          const codigoDisplay = getHistoryRecordCode(row, idx);
          combined.push({
            ...row,
            codigoDisplay,
            category,
            sourceDate: row['FECHA DE APERTURA'] || row.fecha_apertura || row.created_at || row.fecha || ''
          });
        }
      }
    });

    // Filter from correctiveRecords state
    correctiveRecords.forEach((c: any, idx: number) => {
      if (checkMatch(c)) {
        const key = c.codigo || c.codigo_tarjeta || `CORR-${c.id || idx}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          const isTpm = c.origen === 'TARJETA_TPM' || (c.codigo && c.codigo.startsWith('TPM-')) || c.id_tarjeta_falla != null;
          const category = isTpm ? 'TPM' : 'Correctivo';
          const codigoDisplay = c.codigo || c.codigo_tarjeta || (isTpm ? `TPM-${String(c.id || idx + 1).padStart(4, '0')}` : `CORR-${String(c.id || idx + 1).padStart(4, '0')}`);
          combined.push({
            ...c,
            codigoDisplay,
            category,
            'Título': c.titulo || c.sintoma || c.descripcion_que || c.descripcion_anomalia || 'Mantenimiento Correctivo',
            'ESTADO': c.estado || 'Pendiente',
            'TECNICO': c.tecnico_asignado || c.tecnico_nombre || 'Sin asignar',
            'FECHA DE APERTURA': c.fecha_apertura || (c.created_at ? c.created_at.slice(0, 10) : ''),
            'FECHA DE CIERRE': c.fecha_cierre || '',
            'COMENTARIO DE EJECUCION': c.accion_realizada || c.accion_correctiva || c.comentarios_ejecucion || '',
            sourceDate: c.fecha_apertura || c.created_at || ''
          });
        }
      }
    });

    return combined;
  };

  // Helper to compute effective capacity with overload margin
  const getTechEffectiveCapacity = (tech: Technician) => {
    if (tech.id === 9999) return 999;
    const base = tech.capacity || systemSettings.baseCapacity;
    const margin = tech.overloadMarginPercent !== undefined ? tech.overloadMarginPercent : systemSettings.defaultOverloadMargin;
    return base * (1 + margin / 100);
  };

  // Technician Portal State
  const [activeTechId, setActiveTechId] = useState<number | null>(null);
  const [portalDocSearch, setPortalDocSearch] = useState('');
  const [portalError, setPortalError] = useState('');

  // Modals & Feedback
  const [showTechModal, setShowTechModal] = useState(false);
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{ [taskId: number]: boolean }>({});
  const [forcingTaskId, setForcingTaskId] = useState<number | null>(null);
  const [forceTaskFeedback, setForceTaskFeedback] = useState<string | null>(null);

  // Form states for manual additions
  const [newTechForm, setNewTechForm] = useState<{
    id: string;
    name: string;
    turno: string;
    documento: string;
    planta: string;
    plantas: string[];
    capacity: string;
    overloadMarginPercent: string;
    ejecutor: Ejecutor;
  }>({
    ejecutor: 'MT',
    id: '',
    name: '',
    turno: 'PR',
    documento: '',
    planta: 'MS',
    plantas: ['MS'],
    capacity: '7.2',
    overloadMarginPercent: '10'
  });

  const [newTaskForm, setNewTaskForm] = useState<{
    title: string;
    durationMinutes: number;
    frecuencia: number;
    refFrecuencia: number;
    intervencion: string;
    planta: string;
    plantas: string[];
    especialidad: string;
    maquina: string;
    detalle: string;
    ejecutor: Ejecutor;
  }>({
    ejecutor: 'MT',
    title: '',
    durationMinutes: 60,
    frecuencia: 30,
    refFrecuencia: 30,
    intervencion: 'PR',
    planta: 'MS',
    plantas: ['MS'],
    especialidad: 'MS',
    maquina: '',
    detalle: ''
  });

  // Debounce ref for Supabase auto-saving observations & timestamps
  const debounceTimers = useRef<{ [taskId: number]: NodeJS.Timeout }>({});

  // Normalize string for loose comparison
  const normalize = (str: string) => {
    return (str || '')
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();
  };

  const getCol = (row: any, ...keys: string[]) => {
    if (!row) return '';
    const rowKeys = Object.keys(row);
    for (const k of keys) {
      const match = rowKeys.find(rk => normalize(rk) === normalize(k));
      if (match && row[match] !== undefined && row[match] !== null) {
        return row[match];
      }
    }
    return '';
  };

  const parseNumeric = (val: any) => {
    if (typeof val === 'number') return val;
    if (!val) return 0;
    const str = val.toString().replace(/[^0-9.-]+/g, "");
    const parsed = parseFloat(str);
    return isNaN(parsed) ? 0 : parsed;
  };

  const areTurnosCompatible = (taskTurno?: string, techTurno?: string) => {
    if (!taskTurno || !techTurno) return true;
    const tTask = normalize(taskTurno);
    const tTech = normalize(techTurno);

    if (tTask.includes('prnp') || tTech.includes('prnp') || tTech.includes('general')) return true;
    if (tTask === 'pr' || tTask.includes('produccion')) {
      return tTech === 'pr' || tTech.includes('produccion') || tTech.includes('prnp');
    }
    if (tTask === 'np' || tTask.includes('paro')) {
      return tTech === 'np' || tTech.includes('paro') || tTech.includes('prnp');
    }
    return true;
  };

  const getTurnoLabel = (turno?: string) => {
    if (!turno) return 'General';
    const t = turno.toUpperCase();
    if (t === 'PR') return 'Producción (PR)';
    if (t === 'NP') return 'Paro de Planta (NP)';
    if (t === 'PRNP') return 'Producción y Paro (PRNP)';
    if (t === 'INACTIVO') return 'Inactivo';
    return turno;
  };

  const getLocalDatetimeString = () => {
    const now = new Date();
    const tzOffset = now.getTimezoneOffset() * 60000;
    const localISOTime = new Date(now.getTime() - tzOffset).toISOString().slice(0, 16);
    return localISOTime;
  };

  const formatDateForSupabase = (dateStr: string | null | undefined) => {
    if (!dateStr) return null;
    return dateStr.replace('T', ' ') + ':00';
  };

  // 1. Check Auth & Load Local / Supabase Data
  useEffect(() => {
    const checkAuth = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) {
          router.push('/login');
          return;
        }
        setUserEmail(session.user.email || '');
        // Pestañas permitidas (Configuración → Usuarios → Gestor de Mantenimiento). Sin ninguna marcada: todas.
        const { data: u } = await supabase.from('usuarios').select('rol, permisos, nombre').ilike('correo', session.user.email || '').maybeSingle();
        if (u?.nombre) setNombreUsuario(String(u.nombre).trim());
        const rol = String(u?.rol || '').toLowerCase();
        const gm = (u?.permisos as Record<string, unknown> | null)?.gestor_mantenimiento;
        const MAPA: Record<string, TabType[]> = {
          planificador: ['planificador', 'novedades'], mis_tareas: ['tecnico', 'planificador'], total_tareas: ['planificador', 'novedades'], preventivo: ['preventivo'], ordenes_trabajo: ['historial', 'correctivo'],
          indicadores: ['indicadores'], maquinas: ['maquinas', 'repuestos', 'pedidos'], maquinas_editar: ['maquinas', 'repuestos', 'pedidos'], repuestos: ['repuestos', 'pedidos'], repuestos_editar: ['repuestos', 'pedidos'], configuracion: ['configuracion'],
        };
        const marcadas = gm && typeof gm === 'object' ? Object.entries(gm as Record<string, boolean>).filter(([, v]) => v).map(([k]) => k) : [];
        // "total_tareas" en los permisos = Planificador (solo vista)
        setPuedeEditarPlanificador(rol === 'admin' || rol === 'desarrollador' || marcadas.includes('planificador'));
        if (rol !== 'admin' && rol !== 'desarrollador' && marcadas.length) {
          setPestanasPermitidas(marcadas.flatMap(k => MAPA[k] || []));
          setPuedeEditarMaquinas(marcadas.includes('maquinas_editar'));
          setPuedeAsignarMaquinasRep(marcadas.includes('repuestos_editar'));
        }
      } catch (err) {
        console.error('Auth verification failed:', err);
      } finally {
        setLoading(false);
      }
    };
    checkAuth();

    const savedSettings = localStorage.getItem('techflow_system_settings');
    if (savedSettings) {
      try {
        setSystemSettings(JSON.parse(savedSettings));
      } catch (e) {}
    }
  }, [router]);

  // Realtime subscription & initial fetch for nomenclatura_plantas (auto-syncs with configuration changes)
  useEffect(() => {
    const fetchPlantas = async () => {
      try {
        const { data } = await supabase
          .from('nomenclatura_plantas')
          .select('*')
          .order('nombre_oficial', { ascending: true });
        if (data && data.length > 0) {
          setPlantasNomenclatura(data);
        } else if (data && data.length === 0) {
          setPlantasNomenclatura([]);
        }
      } catch (e) {
        console.warn('Error loading nomenclatura_plantas:', e);
      }
    };
    fetchPlantas();

    const channel = supabase
      .channel('plantas_realtime_sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'nomenclatura_plantas' }, () => {
        fetchPlantas();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // Realtime / initial fetch for empleados from Talento Humano
  useEffect(() => {
    const fetchEmpleados = async () => {
      try {
        const { data, error } = await supabaseTalentoHumano
          .from('empleados')
          .select('id, nombreCompleto, cargo, planta, activo')
          .eq('activo', true)
          .order('nombreCompleto', { ascending: true });
        if (data && data.length > 0) {
          setEmpleadosList(data);
        }
      } catch (err) {
        console.warn('Error loading empleados from Talento Humano:', err);
      }
    };
    fetchEmpleados();
  }, []);

  // Auto-fetch records when switching tabs
  useEffect(() => {
    if (activeTab === 'correctivo' || activeTab === 'planificador') {
      fetchCorrectivoRecords();
    }
    if (activeTab === 'historial') {
      if (historyRows.length === 0) {
        fetchHistoryRecords();
      }
      if (correctiveRecords.length === 0) {
        fetchCorrectivoRecords();
      }
    }
  }, [activeTab]);

  // Auto-fetch intervention history when a machine modal is selected
  useEffect(() => {
    if (selectedMachineModal) {
      if (historyRows.length === 0) fetchHistoryRecords();
      if (correctiveRecords.length === 0) fetchCorrectivoRecords();
    }
  }, [selectedMachineModal]);

  // Auto-fetch history records when viewing a PMP task modal
  useEffect(() => {
    if (viewingTask) {
      if (historyRows.length === 0) fetchHistoryRecords();
    }
  }, [viewingTask]);

  // Fetch Supabase History Records from mantenimiento_ordenes + tarjetas_falla_anomalia
  const fetchHistoryRecords = async (force = false) => {
    if (isFetchingHistoryRef.current) return;
    if (!force && historyRows.length > 0) return;

    isFetchingHistoryRef.current = true;
    setHistoryLoading(true);
    try {
      // 1. Query ordenes
      const { data: ordenesData, error: ordErr } = await consultaCompartida('ordenes', () => supabase
        .from('mantenimiento_ordenes')
        .select('*')
        .order('created_at', { ascending: false }));

      if (ordErr) console.warn('Aviso consultando mantenimiento_ordenes en historial:', ordErr);

      // 2. Query tarjetas
      const { data: tarjetasData, error: tarjErr } = await consultaCompartida('tarjetas', () => supabase
        .from('tarjetas_falla_anomalia')
        .select('*')
        .order('created_at', { ascending: false }));

      if (tarjErr) console.warn('Aviso consultando tarjetas_falla_anomalia en historial:', tarjErr);

      const historyMap = new Map<string, HistoryRecord>();

      // A. Populate from mantenimiento_ordenes
      if (ordenesData && ordenesData.length > 0) {
        ordenesData.forEach((d: any, idx: number) => {
          const category = getHistoryRecordCategory(d);
          const cleanCode = getHistoryRecordCode(d, idx);

          let fotosArr: string[] = [];
          if (Array.isArray(d.fotos_antes) && d.fotos_antes.length > 0) fotosArr = d.fotos_antes;
          else if (Array.isArray(d.fotos) && d.fotos.length > 0) fotosArr = d.fotos;
          else if (typeof d.fotos === 'string' && d.fotos.trim().startsWith('[')) {
            try { fotosArr = JSON.parse(d.fotos); } catch {}
          } else if (typeof d.fotos === 'string' && d.fotos.trim().length > 0) {
            fotosArr = [d.fotos];
          } else if (d.foto_url) fotosArr = [d.foto_url];
          else if (d.foto) fotosArr = [d.foto];

          let fotosSolucionArr: string[] = [];
          if (Array.isArray(d.fotos_despues) && d.fotos_despues.length > 0) fotosSolucionArr = d.fotos_despues;
          else if (Array.isArray(d.fotos_solucion) && d.fotos_solucion.length > 0) fotosSolucionArr = d.fotos_solucion;
          else if (typeof d.fotos_despues === 'string' && d.fotos_despues.trim().startsWith('[')) {
            try { fotosSolucionArr = JSON.parse(d.fotos_despues); } catch {}
          } else if (typeof d.fotos_solucion === 'string' && d.fotos_solucion.trim().startsWith('[')) {
            try { fotosSolucionArr = JSON.parse(d.fotos_solucion); } catch {}
          }

          historyMap.set(cleanCode, {
            ...d,
            id: d.id || idx + 1,
            codigo: cleanCode,
            'Título': d.titulo || d['Título'] || 'Mantenimiento',
            'ESTADO': d.estado || d['ESTADO'] || 'Abierta',
            'TECNICO': d.tecnico_nombre || d.tecnico_asignado || d['TECNICO'] || 'Sin asignar',
            'TIPO': category,
            tipo: category,
            origen: category,
            'FECHA DE APERTURA': d.fecha_apertura || d['FECHA DE APERTURA'] || (d.created_at ? d.created_at.slice(0, 10) : ''),
            'FECHA DE CIERRE': d.fecha_cierre || d['FECHA DE CIERRE'] || '',
            'COMENTARIO DE EJECUCION': d.comentarios_ejecucion || d.accion_realizada || d['COMENTARIO DE EJECUCION'] || '',
            fotos: fotosArr,
            fotos_solucion: fotosSolucionArr,
            created_at: d.created_at
          });
        });
      }

      // B. Populate / Merge from tarjetas_falla_anomalia
      if (tarjetasData && tarjetasData.length > 0) {
        tarjetasData.forEach((d: any, idx: number) => {
          const cod = d.codigo_tarjeta || d.codigo || `TPM-${idx + 1}`;
          if (!isCleanConsecutiveCode(cod)) return;
          const existing = historyMap.get(cod);

          let fotosArr: string[] = [];
          if (Array.isArray(d.fotos) && d.fotos.length > 0) fotosArr = d.fotos;
          else if (typeof d.fotos === 'string' && d.fotos.trim().startsWith('[')) {
            try { fotosArr = JSON.parse(d.fotos); } catch {}
          } else if (typeof d.fotos === 'string' && d.fotos.trim().length > 0) {
            fotosArr = [d.fotos];
          } else if (d.foto_url) fotosArr = [d.foto_url];
          else if (d.foto) fotosArr = [d.foto];

          let fotosSolucionArr: string[] = [];
          if (Array.isArray(d.fotos_despues) && d.fotos_despues.length > 0) fotosSolucionArr = d.fotos_despues;
          else if (Array.isArray(d.fotos_solucion) && d.fotos_solucion.length > 0) fotosSolucionArr = d.fotos_solucion;

          const rawEstado = (d.estado || '').toLowerCase();
          const estado = rawEstado === 'resuelta' || rawEstado === 'cerrada' || rawEstado === 'completado' ? 'Completado' :
                         rawEstado === 'en proceso' || rawEstado === 'en_proceso' ? 'En Proceso' : 'Abierta';

          const rawTitle = d.descripcion_que || d.descripcion_anomalia || d.sintoma || d.falla || d.titulo || 'Anomalía reportada';

          if (!existing) {
            historyMap.set(cod, {
              ...d,
              id: d.id || idx + 5000,
              codigo: cod,
              'Título': rawTitle.startsWith('[') ? rawTitle : `[Tarjeta TPM] ${rawTitle}`,
              'ESTADO': estado,
              'TECNICO': d.tecnico_asignado || d.responsable_tecnico || 'Sin asignar',
              'TIPO': 'TPM',
              tipo: 'TPM',
              origen: 'TPM',
              'FECHA DE APERTURA': d.fecha_apertura || (d.created_at ? d.created_at.slice(0, 10) : ''),
              'FECHA DE CIERRE': d.fecha_cierre || '',
              'COMENTARIO DE EJECUCION': d.accion_inmediata || d.accion_correctiva || d.comentarios_ejecucion || '',
              fotos: fotosArr,
              fotos_solucion: fotosSolucionArr,
              created_at: d.created_at
            });
          } else {
            if (d.tecnico_asignado && d.tecnico_asignado !== 'Sin asignar') {
              existing['TECNICO'] = d.tecnico_asignado;
            }
            if (fotosArr.length > 0 && (!existing.fotos || existing.fotos.length === 0)) {
              existing.fotos = fotosArr;
              existing.fotos_antes = fotosArr;
            }
            if (fotosSolucionArr.length > 0 && (!existing.fotos_solucion || existing.fotos_solucion.length === 0)) {
              existing.fotos_solucion = fotosSolucionArr;
              existing.fotos_despues = fotosSolucionArr;
            }
            if (!existing.sintoma) {
              existing.sintoma = rawTitle;
            }
            if (d.maquina && (!existing.maquina || existing.maquina === 'Equipo General')) {
              existing.maquina = d.maquina;
            }
            if (d.planta && !existing.planta) {
              existing.planta = d.planta;
            }
          }
        });
      }

      // C. Include LocalStorage records if present to guarantee matching counts
      if (typeof window !== 'undefined') {
        const localSaved = localStorage.getItem('firplak_tarjetas_tpm_records');
        if (localSaved) {
          try {
            const parsed = JSON.parse(localSaved);
            if (Array.isArray(parsed)) {
              parsed.forEach((item: any, idx: number) => {
                const cod = item.codigo || item.codigo_tarjeta;
                if (cod && isCleanConsecutiveCode(cod)) {
                  const existing = historyMap.get(cod);
                  const rawTitle = item.sintoma || item.descripcion_que || item.titulo || 'Anomalía local';
                  const itemFotos = Array.isArray(item.fotos) ? item.fotos : [];
                  const itemSol = Array.isArray(item.fotos_solucion) ? item.fotos_solucion : (Array.isArray(item.fotos_despues) ? item.fotos_despues : []);

                  if (!existing) {
                    historyMap.set(cod, {
                      id: item.id || idx + 9000,
                      codigo: cod,
                      'Título': rawTitle.startsWith('[') ? rawTitle : `[Tarjeta TPM] ${rawTitle}`,
                      'ESTADO': item.estado || 'Abierta',
                      'TECNICO': item.tecnico_asignado || 'Sin asignar',
                      'TIPO': 'TPM',
                      tipo: 'TPM',
                      origen: 'TPM',
                      'FECHA DE APERTURA': item.fecha_apertura || item.fecha_reporte || '',
                      'FECHA DE CIERRE': item.fecha_cierre || '',
                      'COMENTARIO DE EJECUCION': item.accion_tomada || '',
                      fotos: itemFotos,
                      fotos_solucion: itemSol,
                      created_at: item.created_at
                    });
                  } else {
                    if (itemFotos.length > 0 && (!existing.fotos || existing.fotos.length === 0)) {
                      existing.fotos = itemFotos;
                      existing.fotos_antes = itemFotos;
                    }
                    if (itemSol.length > 0 && (!existing.fotos_solucion || existing.fotos_solucion.length === 0)) {
                      existing.fotos_solucion = itemSol;
                      existing.fotos_despues = itemSol;
                    }
                  }
                }
              });
            }
          } catch (e) {}
        }
      }

      setHistoryRows(Array.from(historyMap.values()));
    } catch (e) {
      console.warn('Error fetching Supabase history:', e);
    } finally {
      setHistoryLoading(false);
      isFetchingHistoryRef.current = false;
    }
  };

  // Fetch Correctivo Records from Supabase (mantenimiento_ordenes + tarjetas_falla_anomalia)
  // Tarjetas viejas guardaban el reportante solo en comentarios: "Reportado por: Nombre (correo)"
  const reportanteDeComentario = (c?: string | null) => { const m = String(c || '').match(/Reportado por(?: empleado)?:\s*([^(\n]+)/i); return m ? m[1].trim() : null; };

  const fetchCorrectivoRecords = async () => {
    try {
      // 1. Query Correctivos and TPM Cards from mantenimiento_ordenes
      const { data: ordenesData, error: ordErr } = await consultaCompartida('ordenes', () => supabase
        .from('mantenimiento_ordenes')
        .select('*')
        .order('created_at', { ascending: false }));

      if (ordErr) {
        console.warn('Aviso consultando mantenimiento_ordenes:', ordErr);
      }

      // 2. Query tarjetas_falla_anomalia
      const { data: tarjetasData, error: tarjErr } = await consultaCompartida('tarjetas', () => supabase
        .from('tarjetas_falla_anomalia')
        .select('*')
        .order('created_at', { ascending: false }));

      if (tarjErr) {
        console.warn('Aviso consultando tarjetas_falla_anomalia:', tarjErr);
      }

      const recordsMap = new Map<string, CorrectiveRecord>();

      if (ordenesData && ordenesData.length > 0) {
        const correctivos = ordenesData.filter((d: any) => {
          const tOrd = (d.tipo_orden || d.tipo || d.tipo_mantenimiento || '').toUpperCase();
          const orig = (d.origen || '').toUpperCase();
          const cod = (d.codigo || '').toUpperCase();
          const tit = (d.titulo || '').toUpperCase();
          return tOrd.includes('CORRECTIVO') || orig.includes('TARJETA') || orig.includes('TPM') || orig.includes('CORRECTIVO') || cod.startsWith('TPM-') || cod.startsWith('CORR-') || tit.includes('TARJETA') || tit.includes('CORRECTIVO') || d.id_tarjeta_falla != null || d.id_correctivo != null;
        });

        correctivos.forEach((d: any, index: number) => {
          let fotosArr: string[] = [];
          if (Array.isArray(d.fotos_antes)) fotosArr = d.fotos_antes;
          else if (Array.isArray(d.fotos)) fotosArr = d.fotos;
          else if (typeof d.fotos === 'string' && d.fotos.trim().startsWith('[')) {
            try { fotosArr = JSON.parse(d.fotos); } catch {}
          } else if (typeof d.fotos === 'string' && d.fotos.trim().length > 0) {
            fotosArr = [d.fotos];
          }

          const rawEstado = (d.estado || '').toLowerCase();
          const estado: 'Abierta' | 'En Proceso' | 'Resuelta' = 
            rawEstado === 'resuelta' || rawEstado === 'cerrada' || rawEstado === 'completado' ? 'Resuelta' :
            rawEstado === 'en proceso' || rawEstado === 'en_proceso' ? 'En Proceso' : 'Abierta';

          const isTpm = d.origen === 'TARJETA_TPM' || (d.codigo && d.codigo.startsWith('TPM-')) || d.id_tarjeta_falla != null || (d.titulo && d.titulo.includes('Tarjeta'));
          const origen = isTpm ? 'Tarjeta TPM' : 'Correctivo Directo';
          const codigo = d.codigo || (isTpm ? `TPM-${d.id || index + 1}` : `CORR-${d.id || index + 1}`);

          let cleanSintoma = d.sintoma_falla || d.titulo || 'Falla reportada';
          if (cleanSintoma.startsWith('[')) {
            const closingIdx = cleanSintoma.indexOf(']');
            if (closingIdx !== -1 && closingIdx < cleanSintoma.length - 1) {
              cleanSintoma = cleanSintoma.slice(closingIdx + 1).trim();
            }
          }

          let fotosSolucionArr: string[] = [];
          if (Array.isArray(d.fotos_despues)) fotosSolucionArr = d.fotos_despues;
          else if (Array.isArray(d.fotos_solucion)) fotosSolucionArr = d.fotos_solucion;
          else if (typeof d.fotos_despues === 'string' && d.fotos_despues.trim().startsWith('[')) {
            try { fotosSolucionArr = JSON.parse(d.fotos_despues); } catch {}
          } else if (typeof d.fotos_solucion === 'string' && d.fotos_solucion.trim().startsWith('[')) {
            try { fotosSolucionArr = JSON.parse(d.fotos_solucion); } catch {}
          }

          recordsMap.set(codigo, {
            id: d.id || index + 1,
            codigo: codigo,
            maquina: d.maquina || 'Equipo General',
            planta: d.planta || 'Mármol Sintético',
            origen: origen,
            sintoma: cleanSintoma,
            prioridad: (d.prioridad as any) || 'Alta',
            tecnico_asignado: d.tecnico_nombre || (d.id_tecnico ? `Técnico #${d.id_tecnico}` : 'Sin asignar'),
            estado,
            fecha_reporte: d.created_at ? d.created_at.slice(0, 16).replace('T', ' ') : getLocalDatetimeString().replace('T', ' '),
            fecha_limite: d.fecha_limite || d.fecha_programada || d.fecha_plazo || d.fecha_compromiso || null,
            fecha_cierre: d.fecha_cierre || null,
            accion_tomada: d.accion_realizada || d.comentarios_ejecucion || '',
            fotos: fotosArr,
            fotos_solucion: fotosSolucionArr,
            duracion_estimada_min: d.duracion_estimada_min ?? null,
            tiempo_ejecucion_min: d.tiempo_ejecucion_min ?? null,
            reportado_por: d.reportado_por || reportanteDeComentario(d.comentarios_ejecucion) || null
          });
        });
      }

      if (tarjetasData && tarjetasData.length > 0) {
        tarjetasData.forEach((d: any, index: number) => {
          const cod = d.codigo || d.codigo_tarjeta || `TPM-${d.id || index + 1}`;
          const existing = recordsMap.get(cod);

          let fotosArr: string[] = [];
          if (Array.isArray(d.fotos)) fotosArr = d.fotos;
          else if (typeof d.fotos === 'string' && d.fotos.trim().startsWith('[')) {
            try { fotosArr = JSON.parse(d.fotos); } catch {}
          } else if (typeof d.fotos === 'string' && d.fotos.trim().length > 0) {
            fotosArr = [d.fotos];
          } else if (d.foto_url) fotosArr = [d.foto_url];
          else if (d.foto) fotosArr = [d.foto];

          let fotosSolucionArr: string[] = [];
          if (Array.isArray(d.fotos_despues)) fotosSolucionArr = d.fotos_despues;
          else if (Array.isArray(d.fotos_solucion)) fotosSolucionArr = d.fotos_solucion;

          const rawEstado = (d.estado || '').toLowerCase();
          const estado: 'Abierta' | 'En Proceso' | 'Resuelta' = 
            rawEstado === 'resuelta' || rawEstado === 'cerrada' || rawEstado === 'completado' ? 'Resuelta' :
            rawEstado === 'en proceso' || rawEstado === 'en_proceso' ? 'En Proceso' : 'Abierta';

          if (!existing) {
            recordsMap.set(cod, {
              id: d.id || index + 1000,
              codigo: cod,
              maquina: d.maquina || d.equipo || 'Equipo General',
              planta: d.planta || d.planta_proceso || 'Mármol Sintético',
              origen: 'Tarjeta TPM',
              sintoma: d.descripcion_que || d.descripcion_anomalia || d.sintoma || d.falla || 'Anomalía reportada',
              prioridad: (d.prioridad as any) || 'Alta',
              tecnico_asignado: d.tecnico_asignado || d.responsable_tecnico || 'Sin asignar',
              estado,
              fecha_reporte: d.fecha_apertura || (d.created_at ? d.created_at.slice(0, 16).replace('T', ' ') : getLocalDatetimeString().replace('T', ' ')),
              fecha_limite: d.fecha_limite || d.fecha_plazo || d.fecha_compromiso || d.fecha_cierre || null,
              fecha_cierre: d.fecha_cierre || null,
              accion_tomada: d.accion_inmediata || d.accion_correctiva || '',
              fotos: fotosArr,
              fotos_solucion: fotosSolucionArr,
              reportado_por: d.detectada_por || null
            });
          } else {
            if (!existing.reportado_por && d.detectada_por) existing.reportado_por = d.detectada_por;
            const techInDb = d.tecnico_asignado || d.responsable_tecnico;
            if (techInDb && techInDb !== 'Sin asignar' && (!existing.tecnico_asignado || existing.tecnico_asignado === 'Sin asignar')) {
              existing.tecnico_asignado = techInDb;
            }
            if (fotosSolucionArr.length > 0 && (!existing.fotos_solucion || existing.fotos_solucion.length === 0)) {
              existing.fotos_solucion = fotosSolucionArr;
            }
          }
        });
      }

      // 3. Read LocalStorage TPM & Correctivo records to guarantee zero data loss
      if (typeof window !== 'undefined') {
        const localSaved = localStorage.getItem('firplak_tarjetas_tpm_records');
        if (localSaved) {
          try {
            const parsed = JSON.parse(localSaved);
            if (Array.isArray(parsed)) {
              parsed.forEach((t: any) => {
                if (t && t.codigo && isCleanConsecutiveCode(t.codigo)) {
                  // Tarjeta que solo existe en el navegador: no se muestra (la base manda; evitaba ensayos fantasma)
                  if (!recordsMap.has(t.codigo) && false) {
                    recordsMap.set(t.codigo, {
                      id: t.id || Date.now(),
                      codigo: t.codigo,
                      maquina: t.maquina || 'Equipo General',
                      planta: t.planta || 'Mármol Sintético',
                      origen: 'Tarjeta TPM',
                      sintoma: t.descripcion_que || 'Anomalía reportada',
                      prioridad: t.prioridad || 'Alta',
                      tecnico_asignado: t.tecnico_asignado || t.responsable_tecnico || 'Sin asignar',
                      estado: t.estado === 'cerrada' ? 'Resuelta' : t.estado === 'en_proceso' ? 'En Proceso' : 'Abierta',
                      fecha_reporte: t.fecha_apertura || getLocalDatetimeString().replace('T', ' '),
                      fecha_limite: t.fecha_cierre || null,
                      fecha_cierre: t.fecha_cierre || null,
                      accion_tomada: t.accion_inmediata || '',
                      fotos: t.fotos || [],
                      fotos_solucion: t.fotos_solucion || t.fotos_despues || []
                    });
                  } else {
                    const current = recordsMap.get(t.codigo)!;
                    const techInLocal = t.tecnico_asignado || t.responsable_tecnico;
                    if (techInLocal && techInLocal !== 'Sin asignar' && (!current.tecnico_asignado || current.tecnico_asignado === 'Sin asignar')) {
                      current.tecnico_asignado = techInLocal;
                    }
                    if ((t.fotos_solucion || t.fotos_despues) && (!current.fotos_solucion || current.fotos_solucion.length === 0)) {
                      current.fotos_solucion = t.fotos_solucion || t.fotos_despues || [];
                    }
                  }
                }
              });
            }
          } catch (e) {}
        }

        // Also merge any assigned technical data from firplak_correctivos_records
        const corrSaved = localStorage.getItem('firplak_correctivos_records');
        if (corrSaved) {
          try {
            const parsedCorr = JSON.parse(corrSaved);
            if (Array.isArray(parsedCorr)) {
              parsedCorr.forEach((c: any) => {
                if (c && c.codigo && recordsMap.has(c.codigo)) {
                  const current = recordsMap.get(c.codigo)!;
                  // La base manda: la copia del navegador solo completa lo que falte (antes pisaba el estado y una
                  // copia vieja dejaba "Abierta" una orden ya Resuelta en la base)
                  const vacio = (v: any) => v === null || v === undefined || v === '' || v === 'Sin asignar' || (Array.isArray(v) && v.length === 0);
                  recordsMap.set(c.codigo, {
                    ...current,
                    tecnico_asignado: vacio(current.tecnico_asignado) ? (c.tecnico_asignado || current.tecnico_asignado) : current.tecnico_asignado,
                    prioridad: current.prioridad || c.prioridad,
                    fecha_limite: vacio(current.fecha_limite) && c.fecha_limite !== undefined ? c.fecha_limite : current.fecha_limite,
                    accion_tomada: current.accion_tomada || c.accion_tomada || '',
                    fotos_solucion: vacio(current.fotos_solucion) ? (c.fotos_solucion || []) : current.fotos_solucion
                  });
                }
                // Lo que solo está en el navegador ya no se agrega: eran ensayos que cada equipo veía distinto
                // (p. ej. CORR-7278 / TFA-2026-000147, inexistentes en la base)
              });
            }
          } catch (e) {}
        }
      }

      const initialMocks: CorrectiveRecord[] = [
        {
          id: 'mock_tpm_1',
          codigo: 'TPM-0101',
          maquina: 'Prensa Hidráulica 02',
          planta: 'Mármol Sintético',
          origen: 'Tarjeta TPM',
          sintoma: 'Fuga de aceite hidráulico en manguera de retorno del pistón principal',
          prioridad: 'Alta',
          tecnico_asignado: 'Carlos Alberto Giraldo Mazo',
          estado: 'En Proceso',
          fecha_reporte: '2026-09-08 08:30',
          fecha_limite: '2026-09-20',
          accion_tomada: 'Contención con paño absorbente y ajuste preliminar',
          fotos: []
        },
        {
          id: 'mock_tpm_2',
          codigo: 'TPM-0102',
          maquina: 'Cabina de Pintura C-0154',
          planta: 'Mármol Sintético',
          origen: 'Tarjeta TPM',
          sintoma: 'Filtro de aire saturado y guías con polvo acumulado',
          prioridad: 'Media',
          tecnico_asignado: 'Anderson David Plata Peña',
          estado: 'Resuelta',
          fecha_reporte: '2026-09-07 14:15',
          fecha_limite: '2026-09-10',
          accion_tomada: 'Limpieza básica de ducto y purga de condensado',
          fotos: []
        },
        {
          id: 'mock_tpm_3',
          codigo: 'TPM-0103',
          maquina: 'Sierra Escuadradora 01',
          planta: 'Muebles',
          origen: 'Tarjeta TPM',
          sintoma: 'Guarda de seguridad del disco suelta y falta de demarcación en piso',
          prioridad: 'Alta',
          tecnico_asignado: 'Gustavo Adolfo Gonzalez Londoño',
          estado: 'Abierta',
          fecha_reporte: '2026-09-08 11:20',
          fecha_limite: null,
          accion_tomada: 'Aseguramiento temporal con perno y aviso de advertencia',
          fotos: []
        },
        {
          id: 'mock_tpm_4',
          codigo: 'TPM-0104',
          maquina: 'Rotoflex MS-01',
          planta: 'Mármol Sintético',
          origen: 'Tarjeta TPM',
          sintoma: 'Sugerencia de guía de alineación rápida para cambio de moldes',
          prioridad: 'Baja',
          tecnico_asignado: 'Sin asignar',
          estado: 'Abierta',
          fecha_reporte: '2026-09-08 16:45',
          fecha_limite: null,
          accion_tomada: 'Boceto de soporte para validación técnica',
          fotos: []
        },
        {
          id: 'mock_corr_1',
          codigo: 'CORR-0101',
          maquina: 'Prensa Hidráulica 02',
          planta: 'Mármol Sintético',
          origen: 'Correctivo Directo',
          sintoma: 'Fuga de aceite hidráulico en manguera de retorno',
          prioridad: 'Alta',
          tecnico_asignado: 'Anderson David Plata Peña',
          estado: 'En Proceso',
          fecha_reporte: '2026-09-08 08:30',
          fecha_limite: '2026-09-20',
          accion_tomada: 'Ajuste de acople rápido y reemplazo de empaque O-Ring',
          fotos: []
        },
        {
          id: 'mock_corr_2',
          codigo: 'CORR-0102',
          maquina: 'Cabina de Pintura C-0154',
          planta: 'Mármol Sintético',
          origen: 'Correctivo Directo',
          sintoma: 'Pérdida de presión en regulador neumático secundario',
          prioridad: 'Media',
          tecnico_asignado: 'Carlos Alberto Giraldo Mazo',
          estado: 'Resuelta',
          fecha_reporte: '2026-09-07 14:15',
          fecha_limite: '2026-09-10',
          accion_tomada: 'Limpieza de filtro sinterizado y purga de condensado',
          fotos: []
        },
        {
          id: 'mock_corr_3',
          codigo: 'CORR-0103',
          maquina: 'Sierra Escuadradora 01',
          planta: 'Muebles',
          origen: 'Correctivo Directo',
          sintoma: 'Vibración anómala en eje de disco incisor',
          prioridad: 'Alta',
          tecnico_asignado: 'Gustavo Adolfo Gonzalez Londoño',
          estado: 'Abierta',
          fecha_reporte: '2026-09-08 11:20',
          fecha_limite: null,
          accion_tomada: 'Pendiente de inspección de rodamientos de alta velocidad',
          fotos: []
        }
      ];

      // Correctivos cerrados sin ejecutar (No ejecutada / Cancelada, 07/12/2026): salen de las listas de trabajo
      // (quedan en el historial de Órdenes). La tarjeta TPM o la copia local no los vuelven a abrir.
      const sinEjecutar = new Set<string>((ordenesData || []).filter((d: any) => ['no ejecutada', 'cancelada'].includes(String(d.estado || '').toLowerCase())).map((d: any) => String(d.codigo || '')));
      sinEjecutar.forEach(c => recordsMap.delete(c));
      const dbRecords = Array.from(recordsMap.values());
      const combined = [...dbRecords];
      // Los registros de demostración (TPM-0101…CORR-0103) ya no se agregan: salían como trabajo real de los técnicos
      void initialMocks;

      // Sort combined descending by date (newest first)
      combined.sort((a, b) => {
        const tA = new Date(a.fecha_reporte).getTime() || 0;
        const tB = new Date(b.fecha_reporte).getTime() || 0;
        return tB - tA;
      });

      setCorrectiveRecords(combined);
    } catch (e) {
      console.warn('Error fetching Supabase corrective cards:', e);
    }
  };

  // Helper to cross-match a preventive plan with the official machines catalog
  const matchPlanWithMaquina = (p: any, catalog: any[]): { matched: any | null; codigo: string | null; nombre: string } => {
    const rawMaq = (p.maquina || '').trim();
    const rawTitle = (p.titulo || '').trim();
    const rawCode = (p.codigo || '').trim();
    const isGenericMaq = !rawMaq || rawMaq === 'Equipo General' || rawMaq === 'Planta' || rawMaq === 'General' || rawMaq === 'undefined' || rawMaq === 'null';

    // Helper: try to extract code like [C-1230], C-1230, [0978], etc.
    const extractCode = (str: string): string | null => {
      if (!str) return null;
      const bracketMatch = str.match(/\[([A-Z0-9_\-\.\/]+)\]/i);
      if (bracketMatch && bracketMatch[1] && !bracketMatch[1].startsWith('S0') && !bracketMatch[1].startsWith('D0') && !bracketMatch[1].startsWith('M0')) {
        return bracketMatch[1].trim();
      }
      const cMatch = str.match(/\b(C-\d{2,5})\b/i);
      if (cMatch && cMatch[1]) {
        return cMatch[1].trim().toUpperCase();
      }
      return null;
    };

    if (!catalog || catalog.length === 0) {
      const extracted = extractCode(rawMaq) || extractCode(rawTitle) || extractCode(rawCode);
      return { matched: null, codigo: extracted, nombre: rawMaq || 'Equipo General' };
    }

    const normMaq = normalize(rawMaq);
    const normTitle = normalize(rawTitle);
    const normPlant = normalize(p.planta || '');

    // Regla de negocio explícita para Ultracaster:
    // Cualquier mantenimiento de Ultracaster / C-0402 debe asignarse siempre a
    // "Maquina de vaciado Ultracaster 2 - Azul C-0402" con código "0402"
    const isTargetUltracaster =
      normMaq === 'ultracaster' ||
      normMaq.includes('ultracaster') ||
      normTitle.includes('c 0402') ||
      normTitle.includes('c0402') ||
      (normTitle.includes('ultracaster') && !normTitle.includes('rotoflex'));

    if (isTargetUltracaster) {
      const targetInCatalog = catalog?.find(m => {
        const c = String(m.codigo_equipo || '').trim().toUpperCase();
        const n = normalize(m.nombre_equipo || '');
        return c === '0402' || c === 'C-0402' || (n.includes('ultracaster') && (n.includes('azul') || n.includes('0402') || n.includes('2')));
      });

      return {
        matched: targetInCatalog || null,
        codigo: targetInCatalog?.codigo_equipo || '0402',
        nombre: targetInCatalog?.nombre_equipo || 'Maquina de vaciado Ultracaster 2 - Azul C-0402'
      };
    }

    // 1. Check if machine code (codigo_equipo) is present in machine catalog
    const withCodes = catalog.filter(m => {
      const c = (m.codigo_equipo || '').trim();
      return c && c !== '-' && c !== 'N/A' && c !== '0' && c.length >= 2;
    });

    // Sort by code length descending so "C-0244" matches before "02"
    withCodes.sort((a, b) => (b.codigo_equipo?.length || 0) - (a.codigo_equipo?.length || 0));

    // =========================================================================
    // STEP 1: If machine is already specifically defined, prioritize p.maquina
    // =========================================================================
    if (!isGenericMaq) {
      // 1.1 Match by catalog machine code inside p.maquina
      for (const m of withCodes) {
        const c = (m.codigo_equipo || '').trim().toUpperCase();
        const escaped = c.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
        const regex = new RegExp(`(^|[^a-zA-Z0-9])${escaped}([^a-zA-Z0-9]|$)`, 'i');
        if (regex.test(rawMaq.toUpperCase())) {
          return {
            matched: m,
            codigo: m.codigo_equipo,
            nombre: rawMaq
          };
        }
      }

      // 1.2 Exact or alternate name match against catalog
      for (const m of catalog) {
        const mNameNorm = normalize(m.nombre_equipo || '');
        const mAltNorm = normalize(m.nombre_alterno || '');
        if (normMaq && (mNameNorm === normMaq || mAltNorm === normMaq)) {
          return {
            matched: m,
            codigo: m.codigo_equipo || null,
            nombre: rawMaq
          };
        }
      }

      // 1.3 Same plant partial match
      const samePlant = catalog.filter(m => {
        const mPlantNorm = normalize(m.planta || '');
        return normPlant && mPlantNorm && (mPlantNorm.includes(normPlant) || normPlant.includes(mPlantNorm));
      });

      for (const m of samePlant) {
        const mNameNorm = normalize(m.nombre_equipo || '');
        if (normMaq.length >= 4 && (mNameNorm.includes(normMaq) || normMaq.includes(mNameNorm))) {
          return {
            matched: m,
            codigo: m.codigo_equipo || null,
            nombre: rawMaq
          };
        }
      }

      // 1.4 Any plant partial match
      for (const m of catalog) {
        const mNameNorm = normalize(m.nombre_equipo || '');
        if (normMaq.length >= 5 && (mNameNorm.includes(normMaq) || normMaq.includes(mNameNorm))) {
          return {
            matched: m,
            codigo: m.codigo_equipo || null,
            nombre: rawMaq
          };
        }
      }

      // If not in catalog, preserve explicit user-set machine and any extracted code
      return {
        matched: null,
        codigo: extractCode(rawMaq),
        nombre: rawMaq
      };
    }

    // =========================================================================
    // STEP 2: Only if p.maquina is generic/empty, try to infer from title or code
    // =========================================================================
    for (const m of withCodes) {
      const c = (m.codigo_equipo || '').trim().toUpperCase();
      // Avoid false matching spreadsheet row numbers (like "0197 - ")
      if (/^\d{3,4}$/.test(c) && /^\d{3,4}\s*[-–]/.test(rawTitle)) {
        continue;
      }
      const escaped = c.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
      const regex = new RegExp(`(^|[^a-zA-Z0-9])${escaped}([^a-zA-Z0-9]|$)`, 'i');
      if (regex.test(rawTitle.toUpperCase()) || regex.test(rawCode.toUpperCase())) {
        return {
          matched: m,
          codigo: m.codigo_equipo,
          nombre: m.nombre_equipo || rawMaq || 'Equipo General'
        };
      }
    }

    // Exact or partial name match in title
    for (const m of catalog) {
      const mNameNorm = normalize(m.nombre_equipo || '');
      if (normTitle.length >= 5 && mNameNorm.length >= 5 && normTitle.includes(mNameNorm)) {
        return {
          matched: m,
          codigo: m.codigo_equipo || null,
          nombre: m.nombre_equipo
        };
      }
    }

    return {
      matched: null,
      codigo: extractCode(rawTitle) || extractCode(rawCode),
      nombre: rawMaq || 'Equipo General'
    };
  };

  // Helper to resolve clean machine code and name for any history or intervention record
  const resolveHistoryRowMachine = (row: any, catalog: any[]) => {
    if (!row) return { code: null, name: 'General' };

    let code = row.codigo_maquina || row.codigoMaquina || row.codigo_equipo || null;
    let name = row.maquina || row.equipo || row.maquina_nombre || row.maquinas || '';

    const isGenericName = !name || name === 'Planta' || name === 'General' || name === 'undefined' || name === 'null';

    // 1. Check match against official machines catalog
    if (catalog && catalog.length > 0) {
      const match = matchPlanWithMaquina(row, catalog);
      if (match && match.matched) {
        return {
          code: match.codigo || code || match.matched.codigo_equipo || null,
          name: match.nombre || (isGenericName ? match.matched.nombre_equipo : name)
        };
      }
    }

    const title = row['Título'] || row.titulo || '';

    // 2. Extract code in brackets like [S01MBLNPT240] or [S02MBLPRT120]
    if (!code) {
      const bracketMatch = title.match(/\[([A-Z0-9_-]+)\]/i);
      if (bracketMatch && bracketMatch[1]) {
        code = bracketMatch[1].toUpperCase();
      }
    }

    // 3. Extract machine code like C-0139 or C-0243
    if (!code) {
      const cCodeMatch = title.match(/\b(C-\d{3,4})\b/i);
      if (cCodeMatch && cCodeMatch[1]) {
        code = cCodeMatch[1].toUpperCase();
      }
    }

    // 4. Derive machine name from title if original name is generic ("Planta")
    if (isGenericName) {
      if (title) {
        let cleanTitle = title
          .replace(/^Mantenimiento\s+de\s+/i, '')
          .replace(/^Mantenimiento\s+/i, '')
          .replace(/^Inspeccion,\s*limpieza\s*y\s*lubricacion\s*de\s*/i, '')
          .replace(/^Limpieza\s*e\s*inspección\s*/i, '')
          .replace(/\s*\[.*?\]/g, '')
          .trim();

        if (cleanTitle.length > 0) {
          name = cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1);
        } else {
          name = row.planta || row.especialidad || 'Equipo General';
        }
      } else {
        name = row.planta || row.especialidad || 'Equipo General';
      }
    }

    return { code, name };
  };

  // 2. Fetch Data 100% from Supabase Native Tables
  const fetchData = async (showNotification = false) => {
    setSyncing(true);
    try {
      // 0. Nomenclatura Maestra de Plantas desde Supabase (16 plantas activas o las que existan en la DB)
      try {
        const { data: plantasData } = await supabase
          .from('nomenclatura_plantas')
          .select('*')
          .order('nombre_oficial', { ascending: true });
        if (plantasData && plantasData.length > 0) {
          setPlantasNomenclatura(plantasData);
        } else if (plantasData && plantasData.length === 0) {
          setPlantasNomenclatura([]);
        }
      } catch (pErr) {
        console.warn('Error cargando nomenclatura_plantas:', pErr);
      }

      // 1. Configuración del sistema
      const { data: configData } = await supabase
        .from('mantenimiento_configuracion')
        .select('*')
        .single();
      if (configData) {
        setSystemSettings({
          baseCapacity: parseFloat(configData.capacidad_base_horas) || 7.2,
          defaultOverloadMargin: parseFloat(configData.margen_sobrecarga_pct) || 10,
          warningThresholdPercent: parseFloat(configData.umbral_alerta_pct) || 80,
          turnoMode: configData.modo_turnos === 'strict' ? 'strict' : 'flexible'
        });
      }

      // 2. Técnicos desde Supabase (Activos e Inactivos)
      const { data: tecnicosData, error: tecErr } = await supabase
        .from('mantenimiento_tecnicos')
        .select('*')
        .order('id', { ascending: true });

      // Técnicos en pantalla de una vez (Mis Tareas los necesita para reconocer al usuario); el resto de la carga
      // (máquinas, preventivos, órdenes) los vuelve a calcular con la capacidad y las tareas al terminar
      if (tecnicosData && tecnicosData.length) {
        setTechnicians(prev => (prev.length ? prev : tecnicosData.map((t: any) => {
          const pList = parseTechPlantas(t.planta || t.especialidad, plantasNomenclatura);
          return {
            id: t.id, name: t.nombre, capacity: parseFloat(t.capacidad_horas) || systemSettings.baseCapacity || DAILY_CAPACITY_LIMIT,
            turno: t.activo === false ? 'INACTIVO' : (t.modalidad_operativa || t.turno || 'PR'), documento: t.documento || '',
            planta: pList.join(', '), plantas: pList, especialidad: pList.join(', '),
            authorizedTitles: (t.titulos_autorizados || []).map(normalize), overloadMarginPercent: 10, activo: t.activo !== false,
            ejecutor: normalizarEjecutor(t.ejecutor),
            pctProduccion: t.pct_produccion != null ? Number(t.pct_produccion) : null,
          } as Technician;
        })));
      }

      // 4 y 5 (preventivos del día, planes y órdenes) van al mismo tiempo que el catálogo de máquinas
      // Las órdenes PREV ya NO se generan al abrir el Gestor: las crea la tarea diaria de las 5:00 a. m.
      const planesYOrdenes = (async () => {
        return Promise.all([
          // Todos los planes (también los inactivos, para verlos y reactivarlos en Preventivo PMP);
          // los inactivos no se generan ni salen en el Planificador ni en Mis Tareas
          supabase.from('mantenimiento_planes_preventivos').select('*').order('id', { ascending: true }),
          (async () => {
            const cols = 'id, id_plan_preventivo, codigo, titulo, estado, id_tecnico, adelantada, comentarios_ejecucion, fecha_programada, fecha_apertura, fecha_cierre, tiempo_ejecucion_min, created_at';
            const r = await supabase.from('mantenimiento_ordenes').select(`${cols}, nota_sistema`).order('created_at', { ascending: false });
            // Sin la columna nota_sistema (falta mant_nota_sistema.sql) se pide sin ella
            return r.error && /nota_sistema/i.test(r.error.message) ? await supabase.from('mantenimiento_ordenes').select(cols).order('created_at', { ascending: false }) : r;
          })(),
        ]);
      })();

      // 3. Catálogo Oficial de Máquinas y Equipos
      let allMaquinas: any[] = [];
      let fromMaq = 0;
      const stepMaq = 1000;
      let hasMoreMaq = true;

      while (hasMoreMaq) {
        let mRes = await supabase
          .from('mantenimiento_maquinas_equipos')
          .select('*')
          .range(fromMaq, fromMaq + stepMaq - 1)
          .order('nombre_equipo', { ascending: true });

        if (mRes.error) {
          mRes = await supabase
            .from('maquinas_equipos')
            .select('*')
            .range(fromMaq, fromMaq + stepMaq - 1)
            .order('nombre_equipo', { ascending: true });
        }

        const mData = mRes.data;

        if (mData && mData.length > 0) {
          allMaquinas = allMaquinas.concat(mData);
          if (mData.length < stepMaq) hasMoreMaq = false;
          else fromMaq += stepMaq;
        } else {
          hasMoreMaq = false;
        }
      }

      // La base de datos es la única fuente: la antigua copia local de fichas editadas
      // tapaba los cambios guardados (p. ej. el estado volvía a ACTIVO), así que se elimina
      try { localStorage.removeItem('firplak_maquinas_catalogo_cache'); } catch (cErr) {}

      // Deduplicar máquinas por ID para evitar registros duplicados en memoria
      const seenMaqIds = new Set<string>();
      allMaquinas = allMaquinas.filter(m => {
        if (!m) return false;
        const key = m.id !== undefined && m.id !== null ? String(m.id) : (m.codigo_equipo ? `code_${m.codigo_equipo}` : JSON.stringify(m));
        if (seenMaqIds.has(key)) return false;
        seenMaqIds.add(key);
        return true;
      });

      setMaquinasCatalogo(allMaquinas);

      // 4. Planes Preventivos Maestros (PMP) y 5. Órdenes del día (ya pedidos en paralelo arriba)
      const [{ data: preventivosData, error: prevErr }, { data: ordenesData }] = await planesYOrdenes;

      if (tecnicosData && preventivosData) {
        processSupabaseData(preventivosData, tecnicosData, ordenesData || [], allMaquinas);
        cargarOrdenesPlanAbiertas();
        fetchHistoryRecords();
        fetchCorrectivoRecords();
        if (showNotification) {
          alert('¡Datos sincronizados y actualizados desde Supabase!');
        }
      } else {
        throw new Error(tecErr?.message || prevErr?.message || 'Error cargando datos de Supabase');
      }
    } catch (err: any) {
      console.warn('Error fetching Supabase:', err);
      const localTechs = localStorage.getItem('techflow_v2_technicians');
      const localTasks = localStorage.getItem('techflow_v2_tasks');
      if (localTechs && localTasks) {
        setTechnicians(JSON.parse(localTechs));
        setTasks(JSON.parse(localTasks));
      }
      fetchHistoryRecords();
      fetchCorrectivoRecords();
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const rawParam = (params.get('tab') || '').toLowerCase();
      const validTabs: TabType[] = ['planificador', 'novedades', 'repuestos', 'pedidos', 'tecnico', 'total_tareas', 'preventivo', 'correctivo', 'historial', 'configuracion', 'indicadores', 'maquinas', 'turnos'];
      if (rawParam && validTabs.includes(rawParam as TabType)) {
        setActiveTab(rawParam === 'correctivo' ? 'historial' : rawParam === 'turnos' ? 'configuracion' : rawParam === 'total_tareas' ? 'planificador' : (rawParam as TabType));
      }
    }
  }, []);

  // La pestaña activa queda en la dirección (?tab=) para que al actualizar la página siga en la misma
  const tabLeidaDeUrl = useRef(false);
  useEffect(() => {
    if (!tabLeidaDeUrl.current) { tabLeidaDeUrl.current = true; return; }
    const url = new URL(window.location.href);
    if (url.searchParams.get('tab') === activeTab) return;
    url.searchParams.set('tab', activeTab);
    window.history.replaceState(window.history.state, '', url.toString());
  }, [activeTab]);



  useEffect(() => {
    if (!loading) {
      fetchData();
      const savedTech = sessionStorage.getItem('techflow_active_tech_id');
      if (savedTech) {
        setActiveTechId(parseInt(savedTech));
      }
    }
  }, [loading]);

  // Pestaña que se deja abierta (PC) o celular que vuelve de segundo plano: al regresar se recargan los datos
  // si pasó más de un minuto, para que todos los equipos vean lo mismo sin tener que actualizar a mano
  const fetchDataRef = useRef(fetchData);
  fetchDataRef.current = fetchData;
  useEffect(() => {
    if (loading) return;
    let ultimaCarga = Date.now();
    const alVolver = () => {
      if (document.visibilityState !== 'visible' || Date.now() - ultimaCarga < 60_000) return;
      ultimaCarga = Date.now();
      fetchDataRef.current();
    };
    document.addEventListener('visibilitychange', alVolver);
    window.addEventListener('focus', alVolver);
    return () => {
      document.removeEventListener('visibilitychange', alVolver);
      window.removeEventListener('focus', alVolver);
    };
  }, [loading]);

  // 3. Process Supabase Data & Planner Scheduling Algorithm
  const processSupabaseData = (preventivosRaw: any[], tecnicosRaw: any[], ordenesRaw: any[], maquinasRaw?: any[]) => {
    const machinesList = maquinasRaw && maquinasRaw.length > 0 ? maquinasRaw : maquinasCatalogo;
    const newTechnicians: Technician[] = tecnicosRaw.map(t => {
      const pList = parseTechPlantas(t.planta || t.especialidad, plantasNomenclatura);
      const pStr = pList.join(', ');
      return {
        id: t.id,
        name: t.nombre,
        capacity: parseFloat(t.capacidad_horas) || systemSettings.baseCapacity || DAILY_CAPACITY_LIMIT,
        turno: t.activo === false ? 'INACTIVO' : (t.modalidad_operativa || t.turno || 'PR'),
        documento: t.documento || '',
        planta: pStr,
        plantas: pList,
        especialidad: pStr,
        authorizedTitles: (t.titulos_autorizados || []).map(normalize),
        overloadMarginPercent: 10,
        activo: t.activo !== false,
        ejecutor: normalizarEjecutor(t.ejecutor),
        pctProduccion: t.pct_produccion != null ? Number(t.pct_produccion) : null
      };
    });

    if (!newTechnicians.find(t => t.id === 9999)) {
      newTechnicians.push({
        id: 9999,
        name: 'Super técnico (Reasignaciones)',
        capacity: 999,
        turno: 'General',
        authorizedTitles: []
      });
    }

    const techHoursMap: { [techId: number]: number } = {};
    newTechnicians.forEach(t => { techHoursMap[t.id] = 0; });
    // Mismos datos que usa el generador para asignar (lib/mantenimiento/asignacionTecnicos)
    const tecnicosAsignables: TecnicoAsignable[] = newTechnicians.filter(t => t.id !== 9999).map(t => ({
      id: t.id, nombre: t.name, ejecutor: t.ejecutor, plantas: t.plantas || parseTechPlantas(t.planta || t.especialidad, plantasNomenclatura),
      turno: t.turno, capacidadHoras: t.capacity, activo: t.activo, pctProduccion: t.pctProduccion,
    }));
    // Carga para la asignación sugerida (total y parte NP / PR), con las mismas reglas del generador
    const cargaAsig: CargaPorTecnico = {};

    // Con datos de Supabase NO se mezcla la copia guardada en el navegador: cada equipo (PC, celular) tenía su propia
    // fecha, técnico y estado para los planes sin orden, y el planificador mostraba cifras distintas en cada uno
    const localTasks: MaintenanceTask[] = [];

    const newTasks: MaintenanceTask[] = [];

    const ordenOriginal = new Map<number, number>(preventivosRaw.map((p, i) => [p.id, i]));
    preventivosRaw.map((p, pIdx) => ({ p, pIdx }))
      .sort((a, b) => ordenPrioridad(a.p.frecuencia_dias, b.p.frecuencia_dias) || a.pIdx - b.pIdx)
      .forEach(({ p, pIdx }) => {
      const title = p.titulo;
      const tiempoMinutos = p.duracion_minutos || 60;
      const id = p.id;
      const consecutiveNum = pIdx + 1;
      const codeFormatted = (p.codigo && String(p.codigo).trim().startsWith('PMP-')) 
        ? String(p.codigo).trim() 
        : `PMP-${String(consecutiveNum).padStart(4, '0')}`;
      const detalle = p.detalle_instrucciones || '';
      const maquina = p.maquina || 'Equipo General';
      const tipoIntervencion = p.tipo_intervencion || 'NP';
      const frecuencia = Number(p.frecuencia_dias) || 15;
      const rawRef = p.ref_frecuencia !== undefined && p.ref_frecuencia !== null ? Number(p.ref_frecuencia) : frecuencia;
      const refFrecuencia = Math.min(rawRef, frecuencia);

      if (!title) return;

      // Cross-match with official catalog for machine info
      const matchResult = matchPlanWithMaquina(p, machinesList);
      // Plan de varios equipos ("A | B"): se conservan todos y sus códigos (cada uno lo ve en su hoja de vida)
      const variosEquipos = partesMaquina(maquina).length > 1;
      const codigosVarios = variosEquipos
        ? partesMaquina(maquina).map(n => matchPlanWithMaquina({ ...p, maquina: n, titulo: '', codigo: '', codigo_maquina: null }, machinesList).codigo).filter(Boolean).join(' | ')
        : '';
      const codigoMaquina = variosEquipos ? (codigosVarios || p.codigo_maquina || null) : (matchResult.codigo || null);
      const idMaquina = matchResult.matched?.id || null;
      const finalMaquinaName = variosEquipos ? maquina : (matchResult.nombre || maquina);

      // Resolve assigned Planta(s) and Especialidad for this PMP
      let taskPlantas: string[] = [];
      const pmpCodeStr = (codigoMaquina || codeFormatted || title).toUpperCase();
      // Un solo equipo reconocido en el catálogo: manda la planta de la MÁQUINA (la del plan puede estar desactualizada)
      const plantaMaquina = !variosEquipos && matchResult.matched?.planta ? parseTechPlantas(matchResult.matched.planta, plantasNomenclatura) : [];
      if (plantaMaquina.length > 0) {
        taskPlantas = plantaMaquina;
      } else if (p.plantas && Array.isArray(p.plantas) && p.plantas.length > 0) {
        taskPlantas = parseTechPlantas(p.plantas, plantasNomenclatura);
      } else if (p.plantas && typeof p.plantas === 'string') {
        taskPlantas = parseTechPlantas(p.plantas, plantasNomenclatura);
      } else if (p.planta) {
        taskPlantas = parseTechPlantas(p.planta, plantasNomenclatura);
      } else if (matchResult.matched?.planta) {
        taskPlantas = parseTechPlantas(matchResult.matched.planta, plantasNomenclatura);
      } else if (pmpCodeStr.includes('RTM')) {
        taskPlantas = ['RTM'];
      } else if (pmpCodeStr.includes('MBL') || pmpCodeStr.includes('CEFI')) {
        taskPlantas = ['CEFI'];
      } else if (pmpCodeStr.includes('ACR')) {
        taskPlantas = ['ACR'];
      } else if (pmpCodeStr.includes('FV')) {
        taskPlantas = ['FV'];
      } else {
        taskPlantas = ['MS'];
      }

      const finalPlanta = taskPlantas.join(', ');
      const finalEspecialidad = p.especialidad || finalPlanta;
      const ejecutorPlan = normalizarEjecutor(p.ejecutor);

      // Técnico con las MISMAS reglas del generador: ejecutor → planta → turno → disponibilidad → reserva
      const solicitudAsig = { ejecutor: ejecutorPlan, plantas: taskPlantas, turno: tipoIntervencion, horas: tiempoMinutos / 60 };
      const idtecsList: number[] = tecnicosCompatibles(solicitudAsig, tecnicosAsignables).map(t => t.id);
      // Ventana constante de 3 días adelantados para planificación (sin alterar el contador real en BD)
      const DIAS_VENTANA_ADELANTO = 3;
      const isValidFrequency = (refFrecuencia + DIAS_VENTANA_ADELANTO) >= frecuencia || frecuencia <= 1;
      const asignacionSugerida = elegirTecnico(solicitudAsig, tecnicosAsignables, cargaAsig, systemSettings.defaultOverloadMargin ?? 10);
      const bestCandidate: number = asignacionSugerida.id ?? 9999;
      const bestErrors: string[] = asignacionSugerida.motivo === 'sin_tecnico' ? ['requiere_asignacion_manual'] : [];

      // Copia local del navegador: solo del MISMO plan (por título se cruzaban planes distintos con el mismo nombre)
      const matchingLocal = localTasks.find(t => t.id === id);
      // La orden más reciente DEL PLAN (vienen de la más nueva a la más vieja); por título solo si no hay ninguna ligada
      // Las cerradas sin ejecutar (No ejecutada / Cancelada) no cuentan en ninguno de los dos cruces: por título la
      // orden vieja cancelada (PREV-297) seguía saliendo como tarea del técnico
      const vigente = (o: any) => o.estado !== 'No ejecutada' && o.estado !== 'Cancelada';
      const matchingOrden = ordenesRaw.find(o => o.id_plan_preventivo === id && vigente(o)) || ordenesRaw.find(o => !o.id_plan_preventivo && o.titulo === title && vigente(o));

      const wasAdelantada = matchingOrden ? !!matchingOrden.adelantada : (matchingLocal ? !!matchingLocal.adelantada : false);
      // Plan inactivo: nunca queda pendiente ni suma carga
      const isDueFinal = p.activo !== false && (isValidFrequency || wasAdelantada);
      const finalCandidate = (matchingOrden && matchingOrden.id_tecnico) 
        ? matchingOrden.id_tecnico 
        // Una asignación vieja del navegador solo vale si el técnico es compatible (ejecutor, planta, turno); si no, las reglas
        : ((matchingLocal && matchingLocal.idtecs && matchingLocal.idtecs !== 9999 && idtecsList.includes(matchingLocal.idtecs)) ? matchingLocal.idtecs : bestCandidate);

      if (isDueFinal && finalCandidate !== 9999) {
        techHoursMap[finalCandidate] = (techHoursMap[finalCandidate] || 0) + (tiempoMinutos / 60);
        sumarCarga(cargaAsig, finalCandidate, tiempoMinutos / 60, tipoIntervencion);
      }

      if (!isDueFinal) {
        bestErrors.push('frecuencia_insuficiente');
      }

      const assignedTechObj = newTechnicians.find(t => t.id === finalCandidate);
      const techTurno = assignedTechObj ? assignedTechObj.turno : '';

      const finalStatus = matchingOrden?.estado || matchingLocal?.status || 'Pendiente';
      const sepNota = separarNotaSistema(matchingOrden, matchingLocal?.observations || '');
      const finalObs = sepNota.obs;
      // Sin orden no hay fecha real: la columna (Atrasadas / Hoy / Próximas) sale del contador del plan, igual en todo equipo
      const finalApertura = matchingOrden?.fecha_apertura || matchingLocal?.fechaApertura || null;
      const finalCierre = matchingOrden?.fecha_cierre || matchingLocal?.fechaCierre || null;

      const nomenclaturaCalculated = computeNomenclatura(finalPlanta, tipoIntervencion, tiempoMinutos, p.codigo || title, frecuencia, ejecutorPlan);
      const cleanTitle = cleanTaskTitle(title, nomenclaturaCalculated);

      newTasks.push({
        id: id,
        csvId: `MP-${id}`,
        code: codeFormatted,
        nomenclatura: nomenclaturaCalculated,
        title: cleanTitle,
        durationMinutes: tiempoMinutos,
        durationHours: tiempoMinutos / 60,
        idtecs: finalCandidate,
        idtecsCandidates: idtecsList,
        idtecsSugerido: bestCandidate,
        tipoIntervencion: tipoIntervencion,
        techTurno: techTurno,
        frecuencia: frecuencia,
        refFrecuencia: refFrecuencia,
        errors: wasAdelantada ? bestErrors.filter(e => e !== 'frecuencia_insuficiente') : bestErrors,
        adelantada: wasAdelantada,
        isDue: isDueFinal,
        detalle: detalle,
        maquina: finalMaquinaName,
        codigoMaquina: codigoMaquina,
        idMaquina: idMaquina,
        planta: finalPlanta,
        plantas: taskPlantas,
        especialidad: finalEspecialidad,
        status: finalStatus,
        observations: finalObs,
        fechaApertura: finalApertura,
        fechaCierre: finalCierre,
        // Fecha prevista de la orden (la que se cambia arrastrando); sin ella la tarjeta usaba la fecha de apertura y una
        // orden vieja no ligada al plan (p. ej. PREV-260) se quedaba siempre en Atrasadas
        fechaCompromiso: (matchingOrden?.estado === 'Completado' ? matchingOrden?.fecha_cierre : null) || matchingOrden?.fecha_programada || null,
        activo: p.activo !== false,
        codigoOT: matchingOrden?.codigo || null,
        ordenId: matchingOrden?.id ?? null,
        tiempoEjecucionMin: matchingOrden?.tiempo_ejecucion_min ?? null,
        notaSistema: sepNota.nota,
        ejecutor: ejecutorPlan
      });
    });

    setTechnicians(newTechnicians);
    newTasks.sort((a, b) => (ordenOriginal.get(a.id) ?? 0) - (ordenOriginal.get(b.id) ?? 0));
    setTasks(newTasks);

    if (newTechnicians.length > 0 && (selectedTechId === null || !newTechnicians.some(t => t.id === selectedTechId))) {
      setSelectedTechId(newTechnicians[0].id);
    }

    try {
      localStorage.setItem('techflow_v2_technicians', JSON.stringify(newTechnicians));
      localStorage.setItem('techflow_v2_tasks', JSON.stringify(newTasks));
    } catch (lsErr) {
      console.warn('Aviso guardando en localStorage (cuota excedida):', lsErr);
    }
  };

  const persistState = (updatedTasks: MaintenanceTask[], updatedTechs: Technician[]) => {
    setTasks(updatedTasks);
    setTechnicians(updatedTechs);
    try {
      localStorage.setItem('techflow_v2_tasks', JSON.stringify(updatedTasks));
      localStorage.setItem('techflow_v2_technicians', JSON.stringify(updatedTechs));
      localStorage.setItem('techflow_v2_techs', JSON.stringify(updatedTechs));
    } catch (lsErr) {
      console.warn('Aviso persistiendo en localStorage:', lsErr);
    }
  };

  // Código consecutivo PREV-n para una orden nueva creada desde la app. Debe ser PREV- porque cargarOrdenesPlanAbiertas
  // solo lee 'PREV-%'; con el código del plan (PMP-) la orden quedaba invisible y la tarjeta volvía a Pendientes por Asignar.
  const siguienteCodigoPrev = async (): Promise<string> => {
    const { data } = await supabase.from('mantenimiento_ordenes')
      .select('codigo').ilike('codigo', 'PREV-%').order('id', { ascending: false }).limit(2000);
    let maxNum = 0;
    (data || []).forEach(r => { const m = (r.codigo || '').trim().match(/^PREV-(\d+)$/i); if (m) { const n = parseInt(m[1], 10); if (n > maxNum) maxNum = n; } });
    return `PREV-${maxNum + 1}`;
  };

  const handleUpdateStatus = async (taskId: number, newStatus: string) => {
    let currentTask: MaintenanceTask | null = null;
    const updated = tasks.map(t => {
      if (t.id === taskId) {
        const item = { ...t, status: newStatus };
        if (newStatus === 'Completado' && !item.fechaCierre) {
          item.fechaCierre = getLocalDatetimeString();
        }
        if (newStatus === 'Completado') {
          // El contador ref_frecuencia lo reinicia el generador al crear la OT (ciclo por calendario)
          item.isDue = false;
        }
        currentTask = item;
        return item;
      }
      return t;
    });

    persistState(updated, technicians);

    if (currentTask) {
      const task = currentTask as MaintenanceTask;
      const tech = technicians.find(t => t.id === task.idtecs);
      const techName = tech ? tech.name : 'Super técnico';

      try {
        // Verificar si ya existe una orden pendiente para este plan preventivo
        const { data: existingOrd } = await supabase
          .from('mantenimiento_ordenes')
          .select('id')
          .eq('id_plan_preventivo', task.id)
          .eq('estado', 'Pendiente')
          .order('id', { ascending: false })
          .limit(1);

        if (existingOrd && existingOrd.length > 0) {
          await supabase
            .from('mantenimiento_ordenes')
            .update({
              estado: task.status,
              id_tecnico: tech?.id !== 9999 ? tech?.id : null,
              tecnico_nombre: techName,
              fecha_cierre: formatDateForSupabase(task.fechaCierre),
              comentarios_ejecucion: task.observations || '',
              ...(task.notaSistema ? { nota_sistema: task.notaSistema } : {}),
              updated_at: new Date().toISOString()
            })
            .eq('id', existingOrd[0].id);
        } else {
          await supabase.from('mantenimiento_ordenes').insert({
            id_plan_preventivo: task.id,
            codigo: await siguienteCodigoPrev(),
            titulo: task.title,
            maquina: task.maquina,
            planta: obtenerCodigoPlanta(task.planta, plantasNomenclatura),
            // Solo un técnico compatible con el plan (ejecutor, planta, turno); si no, queda en Pendientes por Asignar
            id_tecnico: tech && tech.id !== 9999 && (task.idtecsCandidates || []).includes(tech.id) ? tech.id : null,
            tecnico_nombre: tech && tech.id !== 9999 && (task.idtecsCandidates || []).includes(tech.id) ? techName : 'Sin asignar',
            turno: tech?.turno || 'General',
            fecha_programada: new Date().toISOString().slice(0, 10),
            duracion_estimada_min: task.durationMinutes,
            estado: task.status,
            fecha_apertura: formatDateForSupabase(task.fechaApertura),
            fecha_cierre: formatDateForSupabase(task.fechaCierre),
            comentarios_ejecucion: task.observations || '',
            adelantada: !!task.adelantada
          });
        }

        setSaveFeedback(prev => ({ ...prev, [taskId]: true }));
        fetchHistoryRecords();
        setTimeout(() => {
          setSaveFeedback(prev => ({ ...prev, [taskId]: false }));
        }, 2000);
      } catch (err) {
        console.error('Error actualizando estado en Supabase:', err);
      }
    }
  };

  const handleUpdateDetails = (taskId: number, obs: string, fechaApertura: string | null, fechaCierre: string | null) => {
    let currentTask: MaintenanceTask | null = null;
    const updated = tasks.map(t => {
      if (t.id === taskId) {
        const item = {
          ...t,
          observations: obs,
          fechaApertura: fechaApertura,
          fechaCierre: fechaCierre
        };
        currentTask = item;
        return item;
      }
      return t;
    });

    persistState(updated, technicians);

    if (debounceTimers.current[taskId]) {
      clearTimeout(debounceTimers.current[taskId]);
    }

    debounceTimers.current[taskId] = setTimeout(async () => {
      if (!currentTask) return;
      const task = currentTask as MaintenanceTask;
      const tech = technicians.find(t => t.id === task.idtecs);
      const techName = tech ? tech.name : 'Super técnico';

      try {
        await supabase.from('mantenimiento_ordenes').insert({
          id_plan_preventivo: task.id,
          codigo: await siguienteCodigoPrev(),
          titulo: task.title,
          maquina: task.maquina,
          planta: obtenerCodigoPlanta(task.planta, plantasNomenclatura),
          id_tecnico: tech && tech.id !== 9999 && (task.idtecsCandidates || []).includes(tech.id) ? tech.id : null,
          tecnico_nombre: tech && tech.id !== 9999 && (task.idtecsCandidates || []).includes(tech.id) ? techName : 'Sin asignar',
          turno: tech?.turno || 'General',
          fecha_programada: new Date().toISOString().slice(0, 10),
          duracion_estimada_min: task.durationMinutes,
          estado: task.status || 'Pendiente',
          fecha_apertura: formatDateForSupabase(task.fechaApertura),
          fecha_cierre: formatDateForSupabase(task.fechaCierre),
          comentarios_ejecucion: task.observations || '',
          adelantada: !!task.adelantada
        });

        setSaveFeedback(prev => ({ ...prev, [taskId]: true }));
        fetchHistoryRecords();
        setTimeout(() => {
          setSaveFeedback(prev => ({ ...prev, [taskId]: false }));
        }, 2500);
      } catch (err) {
        console.error('Error guardando detalles en Supabase:', err);
      }
    }, 800);
  };

  // =========================================================================
  // SAVE TASK (PREVENTIVO) FROM PLANNER EDIT MODAL
  // =========================================================================
  const handleSavePreventivoFromPlanner = async (
    taskId: number,
    updates: Partial<MaintenanceTask>
  ): Promise<boolean> => {
    try {
      const payload: Record<string, unknown> = {};
      if (updates.title !== undefined) payload.titulo = updates.title;
      if (updates.detalle !== undefined) payload.detalle = updates.detalle;
      if (updates.durationMinutes !== undefined) payload.duracion_minutos = updates.durationMinutes;
      if (updates.status !== undefined) payload.status = updates.status;
      if (updates.observations !== undefined) payload.observations = updates.observations;
      if (updates.fechaApertura !== undefined) payload.fecha_apertura = updates.fechaApertura || null;
      // Fecha real de cierre: no se escoge. Al pasar a Completado = ahora; si ya estaba cerrada se conserva; si se reabre, vacía.
      if (updates.status !== undefined) {
        const { data: actual } = await supabase.from('mantenimiento_ordenes').select('estado, fecha_cierre').eq('id', taskId).maybeSingle();
        const yaCerrada = actual?.estado === 'Completado' && !!actual?.fecha_cierre;
        payload.fecha_cierre = updates.status === 'Completado' ? (yaCerrada ? actual!.fecha_cierre : formatDateForSupabase(getLocalDatetimeString())) : null;
        updates = { ...updates, fechaCierre: (payload.fecha_cierre as string | null) ?? undefined };
      } else {
        updates = { ...updates, fechaCierre: undefined };
      }
      if (updates.idtecs !== undefined) payload.idtecs = updates.idtecs === 9999 ? null : updates.idtecs;
      if (updates.maquina !== undefined) payload.maquina = updates.maquina;
      if (updates.planta !== undefined) payload.planta = obtenerCodigoPlanta(updates.planta, plantasNomenclatura);

      const { error } = await supabase
        .from('mantenimiento_ordenes')
        .update(payload)
        .eq('id', taskId);

      if (error) throw error;

      setTasks(prev => prev.map(t =>
        t.id === taskId ? {
          ...t,
          title: updates.title ?? t.title,
          detalle: updates.detalle ?? t.detalle,
          durationMinutes: updates.durationMinutes ?? t.durationMinutes,
          status: updates.status ?? t.status,
          observations: updates.observations ?? t.observations,
          fechaApertura: updates.fechaApertura ?? t.fechaApertura,
          fechaCierre: updates.fechaCierre ?? t.fechaCierre,
          idtecs: updates.idtecs ?? t.idtecs,
          maquina: updates.maquina ?? t.maquina,
          planta: updates.planta ?? t.planta,
        } : t
      ));
      return true;
    } catch (err) {
      console.error('[Planner] Error guardando OT preventiva:', err);
      return false;
    }
  };

  // =========================================================================
  // SAVE CORRECTIVO FROM PLANNER EDIT MODAL
  // =========================================================================
  // Planificador: clic en la fecha de la tarjeta → nueva fecha de cierre (27/11/2026).
  // Preventivo: fecha prevista de cierre de su orden (fecha_programada). Correctivo: su plazo (fecha_programada en la
  // orden y fecha_limite en la tarjeta TPM/correctivo).
  const cambiarFechaCierrePlanificador = async (tipo: 'preventivo' | 'correctivo', item: any, fecha: string) => {
    if (tipo === 'preventivo') {
      const ordenId = (item as MaintenanceTask).ordenId
      if (!ordenId) { alert('Este preventivo todavía no tiene orden de trabajo (PREV): asígnelo o ábralo para generarla y luego cambie la fecha.'); return }
      let { error } = await supabase.from('mantenimiento_ordenes').update({ fecha_programada: fecha, asignacion_manual: true }).eq('id', ordenId)
      if (error && /asignacion_manual/i.test(error.message)) ({ error } = await supabase.from('mantenimiento_ordenes').update({ fecha_programada: fecha }).eq('id', ordenId))
      if (error) { alert(`No se cambió la fecha: ${error.message}`); return }
      // También en la tarjeta del plan (las órdenes que no están ligadas a su plan no vienen en las órdenes abiertas)
      setTasks(prev => prev.map(t => t.ordenId === ordenId ? { ...t, fechaCompromiso: fecha } : t))
      await cargarOrdenesPlanAbiertas()
      return
    }
    const corr = item as CorrectiveRecord
    const { error } = await supabase.from('mantenimiento_ordenes').update({ fecha_programada: fecha }).eq('codigo', corr.codigo)
    if (error) { alert(`No se cambió la fecha: ${error.message}`); return }
    await supabase.from('tarjetas_falla_anomalia').update({ fecha_limite: fecha }).eq('codigo', corr.codigo)
    setCorrectiveRecords(prev => prev.map(c => c.codigo === corr.codigo ? { ...c, fecha_limite: fecha } : c))
  };

  const handleSaveCorrectivoFromPlanner = async (
    corrId: number | string,
    updates: Partial<CorrectiveRecord>
  ): Promise<boolean> => {
    try {
      const payload: Record<string, unknown> = {};
      if (updates.sintoma !== undefined) payload.sintoma = updates.sintoma;
      if (updates.maquina !== undefined) payload.maquina = updates.maquina;
      if (updates.planta !== undefined) payload.planta = obtenerCodigoPlanta(updates.planta, plantasNomenclatura);
      if (updates.prioridad !== undefined) payload.prioridad = updates.prioridad;
      if (updates.estado !== undefined) payload.estado = updates.estado;
      if (updates.tecnico_asignado !== undefined) payload.tecnico_asignado = updates.tecnico_asignado;
      if (updates.fecha_limite !== undefined) payload.fecha_limite = updates.fecha_limite || null;
      // Fecha real de cierre: no se escoge. Al resolver = ahora; si ya estaba resuelta se conserva; si se reabre, vacía.
      {
        const previo = correctiveRecords.find(c => c.id === corrId);
        const estadoNuevo = updates.estado ?? previo?.estado;
        const yaResuelta = previo?.estado === 'Resuelta' && !!previo?.fecha_cierre;
        const cierre = estadoNuevo === 'Resuelta' ? (yaResuelta ? previo!.fecha_cierre! : getLocalDatetimeString().replace('T', ' ')) : null;
        if (updates.estado !== undefined || updates.fecha_cierre !== undefined) payload.fecha_cierre = cierre;
        updates = { ...updates, fecha_cierre: cierre };
      }
      if (updates.accion_tomada !== undefined) payload.accion_tomada = updates.accion_tomada;

      await Promise.allSettled([
        supabase.from('tarjetas_falla_anomalia').update(payload).eq('id', corrId),
        supabase.from('mantenimiento_ordenes').update(payload).eq('id', corrId),
      ]);
      // Tiempo asignado y tiempo ejecutado (solo en la orden; se busca por su código)
      const tiempos: Record<string, number> = {};
      if (updates.duracion_estimada_min) tiempos.duracion_estimada_min = updates.duracion_estimada_min;
      if (updates.tiempo_ejecucion_min) tiempos.tiempo_ejecucion_min = updates.tiempo_ejecucion_min;
      const codigoCorr = correctiveRecords.find(c => c.id === corrId)?.codigo;
      if (Object.keys(tiempos).length && codigoCorr) {
        const { error: tErr } = await supabase.from('mantenimiento_ordenes').update(tiempos).eq('codigo', codigoCorr);
        if (tErr) { alert(`No se guardó el tiempo: ${tErr.message}`); return false; }
      }

      setCorrectiveRecords(prev => prev.map(c =>
        c.id === corrId ? { ...c, ...updates } : c
      ));
      return true;
    } catch (err) {
      console.error('[Planner] Error guardando OT correctiva:', err);
      return false;
    }
  };

  const handleAssignTask = async (taskId: number, techId: number, forceAdvance = false, stayOnCurrentTech = false) => {
    const assignedTech = technicians.find(t => t.id === techId);
    let assignedTask: MaintenanceTask | null = null;

    const updated = tasks.map(t => {
      if (t.id === taskId) {
        const isAdvance = forceAdvance || t.adelantada || (!t.isDue && techId !== 9999);
        const isDue = isAdvance || (t.refFrecuencia >= t.frecuencia);

        let errors = t.errors.filter(e =>
          e !== 'tecnico_no_encontrado' &&
          e !== 'turno_incorrecto' &&
          e !== 'no_autorizado' &&
          e !== 'exceso_capacidad' &&
          e !== 'requiere_asignacion_manual' &&
          e !== 'exceso_capacidad_reorganizado' &&
          (isDue ? e !== 'frecuencia_insuficiente' : true)
        );

        if (!isDue && !errors.includes('frecuencia_insuficiente')) {
          errors.push('frecuencia_insuficiente');
        }

        if (assignedTech && assignedTech.id !== 9999) {
          if (!areTurnosCompatible(t.tipoIntervencion, assignedTech.turno)) {
            errors.push('turno_incorrecto');
          }
          if (assignedTech.authorizedTitles.length > 0 && !assignedTech.authorizedTitles.includes(normalize(t.title))) {
            errors.push('no_autorizado');
          }
          const currentTechHours = tasks
            .filter(other => other.idtecs === techId && other.id !== taskId && other.isDue)
            .reduce((sum, other) => sum + other.durationHours, 0);
          const effectiveCap = getTechEffectiveCapacity(assignedTech);
          if (isDue && (currentTechHours + t.durationHours) > (effectiveCap + 0.0001)) {
            errors.push('exceso_capacidad');
          }
        } else if (!assignedTech || techId === 9999) {
          errors.push('tecnico_no_encontrado');
        }

        const newFechaApertura = t.fechaApertura ? t.fechaApertura : getLocalDatetimeString();

        assignedTask = {
          ...t,
          idtecs: techId,
          adelantada: isAdvance,
          isDue: isDue,
          errors: errors,
          fechaApertura: newFechaApertura
        };
        return assignedTask;
      }
      return t;
    });

    persistState(updated, technicians);
    if (!stayOnCurrentTech && techId !== 9999) setSelectedTechId(techId);

    if (assignedTask && assignedTech && assignedTech.id !== 9999) {
      const task = assignedTask as MaintenanceTask;
      try {
        // ¿El plan ya tiene una orden abierta? Si el Planificador no la mostraba (tarjeta de plan sin orden), es porque
        // quedó con código viejo PMP- del bug anterior (cargarOrdenesPlanAbiertas solo lee 'PREV-%'). En ese caso se
        // REPARA y se reasigna esa misma orden en vez de crear una duplicada.
        const { data: abiertasPlan } = await supabase.from('mantenimiento_ordenes')
          .select('id, codigo')
          .eq('id_plan_preventivo', task.id)
          .not('estado', 'in', '("Completado","No ejecutada","Cancelada")')
          .order('id', { ascending: false });
        const existente = (abiertasPlan || [])[0];
        const cols = 'id, id_plan_preventivo, codigo, titulo, estado, planta, id_tecnico, tecnico_nombre, fecha_programada, fecha_apertura, fecha_cierre, comentarios_ejecucion, fotos_despues, tiempo_ejecucion_min, duracion_estimada_min, adelantada';
        if (existente) {
          const upd: any = { id_tecnico: assignedTech.id, tecnico_nombre: assignedTech.name, turno: assignedTech.turno };
          if (!/^PREV-/i.test((existente.codigo || '').trim())) upd.codigo = await siguienteCodigoPrev();
          const { error: errUpd } = await supabase.from('mantenimiento_ordenes').update(upd).eq('id', existente.id);
          if (errUpd) alert(`No se guardó la asignación de ${task.title}: ${errUpd.message}`);
          await cargarOrdenesPlanAbiertas();
        } else {
          // Sin orden abierta: se crea una nueva con código PREV-n (ver siguienteCodigoPrev).
          const { data: nueva, error: errIns } = await supabase.from('mantenimiento_ordenes').insert({
            id_plan_preventivo: task.id,
            codigo: await siguienteCodigoPrev(),
            titulo: task.title,
            maquina: task.maquina,
            planta: obtenerCodigoPlanta(task.planta, plantasNomenclatura),
            id_tecnico: assignedTech.id,
            tecnico_nombre: assignedTech.name,
            turno: assignedTech.turno,
            fecha_programada: new Date().toISOString().slice(0, 10),
            duracion_estimada_min: task.durationMinutes,
            estado: task.status || 'Pendiente',
            fecha_apertura: formatDateForSupabase(task.fechaApertura),
            adelantada: !!task.adelantada
          }).select(cols).maybeSingle();
          if (errIns) {
            alert(`No se guardó la asignación de ${task.title}: ${errIns.message}`);
          } else if (nueva) {
            setOrdenesPlanAbiertas(prev => [...prev.filter(o => o.id !== nueva.id), nueva]);
          } else {
            // El insert pasó pero no devolvió la fila (p. ej. RLS sobre el retorno): se recarga para reflejar el estado real.
            await cargarOrdenesPlanAbiertas();
          }
        }
        fetchHistoryRecords();
      } catch (err: any) {
        console.error('Error al registrar asignación en Supabase:', err);
        alert(`No se guardó la asignación de ${task.title}: ${err?.message || err}`);
      }
    }
  };

  const handleToggleAdvance = (taskId: number, isChecked: boolean) => {
    let assignedTechId: number | null = null;
    const updated = tasks.map(t => {
      if (t.id === taskId) {
        const isDue = isChecked || (t.refFrecuencia >= t.frecuencia);
        let errors = t.errors.filter(e => e !== 'frecuencia_insuficiente');
        if (!isDue) {
          errors.push('frecuencia_insuficiente');
        }
        if (isChecked && t.idtecs && t.idtecs !== 9999 && technicians.some(tech => tech.id === t.idtecs && tech.id !== 9999)) {
          assignedTechId = t.idtecs;
          errors = errors.filter(e => e !== 'tecnico_no_encontrado' && e !== 'requiere_asignacion_manual');
        }
        return {
          ...t,
          adelantada: isChecked,
          isDue: isDue,
          errors: errors,
          fechaApertura: isChecked && !t.fechaApertura ? getLocalDatetimeString() : t.fechaApertura
        };
      }
      return t;
    });

    persistState(updated, technicians);
    if (assignedTechId) setSelectedTechId(assignedTechId);
  };

  // Handler to Force/Trigger a Maintenance Task immediately (Forzar Mantenimiento)
  const handleForceTask = async (taskToForce: MaintenanceTask) => {
    if (!taskToForce) return;
    setForcingTaskId(taskToForce.id);
    setForceTaskFeedback(null);

    // 1. Identify best technician
    const taskPlantas = taskToForce.plantas && taskToForce.plantas.length > 0 
      ? taskToForce.plantas 
      : parseTechPlantas(taskToForce.planta || taskToForce.especialidad, plantasNomenclatura);
    
    const candidateTechs = technicians.filter(t => {
      if (t.id === 9999 || t.activo === false || t.turno === 'INACTIVO') return false;
      if (normalizarEjecutor(t.ejecutor) !== normalizarEjecutor(taskToForce.ejecutor)) return false;
      const tPlantas = t.plantas || parseTechPlantas(t.planta || t.especialidad, plantasNomenclatura);
      const matchesPlanta = tPlantas.some(tp => taskPlantas.includes(tp) || tp === 'Todas');
      const matchesTurno = areTurnosCompatible(taskToForce.tipoIntervencion, t.turno);
      return matchesPlanta && matchesTurno;
    });

    let assignedTechId = (taskToForce.idtecs && taskToForce.idtecs !== 9999) 
      ? taskToForce.idtecs 
      : (candidateTechs[0]?.id || 9999);
    
    const assignedTech = technicians.find(t => t.id === assignedTechId);
    const assignedTechName = assignedTech ? assignedTech.name : 'Super técnico';
    const assignedTechTurno = assignedTech ? assignedTech.turno : 'General';

    const nowIso = getLocalDatetimeString();
    const todayStr = new Date().toISOString().slice(0, 10);

    // 2. Generate clean consecutive code for the work order (e.g. PREV-362)
    const generatedCode = await getNextConsecutiveCode('PREV');

    // 3. Update local state
    const updatedTasks = tasks.map(t => {
      if (t.id === taskToForce.id) {
        return {
          ...t,
          idtecs: assignedTechId,
          adelantada: true,
          isDue: true,
          status: 'Pendiente',
          errors: t.errors.filter(e => e !== 'frecuencia_insuficiente' && e !== 'tecnico_no_encontrado'),
          fechaApertura: t.fechaApertura || nowIso
        };
      }
      return t;
    });

    setTasks(updatedTasks);
    persistState(updatedTasks, technicians);

    // 4. Register immediately into local History tab and PMP modal work orders
    const newHistoryEntry: HistoryRecord = {
      id: Date.now(),
      id_plan_preventivo: taskToForce.id,
      codigo: generatedCode,
      codigoDisplay: generatedCode,
      'Título': taskToForce.title,
      'ESTADO': 'Pendiente',
      'TECNICO': assignedTechName,
      'TIPO': 'Preventivo',
      tipo: 'Preventivo',
      origen: 'PLAN_PREVENTIVO',
      maquina: taskToForce.maquina,
      planta: taskToForce.planta,
      'FECHA DE APERTURA': nowIso,
      'FECHA DE CIERRE': '',
      'COMENTARIO DE EJECUCION': '⚡ Mantenimiento preventivo forzado/adelantado desde el catálogo PMP.',
      created_at: new Date().toISOString()
    };
    setHistoryRows(prev => [newHistoryEntry, ...prev]);

    // Update viewingTask if currently open
    if (viewingTask && viewingTask.id === taskToForce.id) {
      setViewingTask({
        ...viewingTask,
        idtecs: assignedTechId,
        adelantada: true,
        isDue: true,
        status: 'Pendiente',
        errors: viewingTask.errors.filter(e => e !== 'frecuencia_insuficiente' && e !== 'tecnico_no_encontrado'),
        fechaApertura: viewingTask.fechaApertura || nowIso
      });
    }

    // 5. Persist to Supabase mantenimiento_ordenes
    try {
      const { error } = await supabase.from('mantenimiento_ordenes').insert([{
        id_plan_preventivo: taskToForce.id,
        origen: 'PLAN_PREVENTIVO',
        tipo_orden: 'PREVENTIVO',
        codigo: generatedCode,
        titulo: taskToForce.title,
        maquina: taskToForce.maquina,
        planta: obtenerCodigoPlanta(taskToForce.planta, plantasNomenclatura),
        id_tecnico: assignedTechId !== 9999 ? assignedTechId : null,
        tecnico_nombre: assignedTechName,
        turno: assignedTechTurno,
        fecha_programada: todayStr,
        duracion_estimada_min: taskToForce.durationMinutes,
        estado: 'Pendiente',
        fecha_apertura: formatDateForSupabase(nowIso),
        adelantada: true,
        comentarios_ejecucion: '⚡ Mantenimiento preventivo forzado/adelantado desde el catálogo PMP.'
      }]);

      if (error) {
        console.warn('Advertencia insertando en mantenimiento_ordenes:', error);
      }

      setForceTaskFeedback(`¡Orden de trabajo ${generatedCode} generada y registrada en el historial!`);
      fetchHistoryRecords();
    } catch (err: any) {
      console.warn('Error al forzar orden en Supabase:', err);
      setForceTaskFeedback(`Orden ${generatedCode} creada localmente.`);
    } finally {
      setForcingTaskId(null);
      setTimeout(() => {
        setForceTaskFeedback(null);
      }, 4000);
    }
  };

  const handleUnassignTask = (taskId: number) => {
    const updated = tasks.map(t => {
      if (t.id === taskId) {
        const isDue = t.refFrecuencia >= t.frecuencia;
        let errors = ['tecnico_no_encontrado'].concat(
          t.errors.filter(e => e !== 'turno_incorrecto' && e !== 'no_autorizado' && e !== 'tecnico_no_encontrado' && e !== 'frecuencia_insuficiente')
        );
        if (!isDue) errors.push('frecuencia_insuficiente');
        return {
          ...t,
          idtecs: 9999,
          adelantada: false,
          isDue: isDue,
          errors: errors
        };
      }
      return t;
    });
    persistState(updated, technicians);
  };

  const handleDeleteTech = async (techId: number) => {
    const current = technicians.find(t => t.id === techId);
    if (!current) return;
    if (confirm(`¿Estás seguro de desactivar a "${current.name}"?`)) {
      const updatedTasks = tasks.map(t =>
        t.idtecs === techId
          ? {
              ...t,
              idtecs: 9999,
              errors: ['tecnico_no_encontrado'].concat(t.errors.filter(e => e !== 'tecnico_no_encontrado'))
            }
          : t
      );
      const updatedTechs = technicians.filter(t => t.id !== techId);
      persistState(updatedTasks, updatedTechs);
      if (selectedTechId === techId) {
        setSelectedTechId(updatedTechs.length > 0 ? updatedTechs[0].id : null);
      }
      try {
        await supabase.from('mantenimiento_tecnicos').update({ activo: false }).eq('id', techId);
      } catch (err) {
        console.warn('Error desactivando técnico en Supabase:', err);
      }
    }
  };

  const handleAddTechSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newTechForm.name.trim();
    if (!name) return;

    let newTechId = parseInt(newTechForm.id) || Date.now();
    const isInactive = newTechForm.turno === 'INACTIVO';
    const pList = newTechForm.plantas && newTechForm.plantas.length > 0 ? newTechForm.plantas : ['MS'];
    const pStr = pList.join(', ');

    try {
      const payload: any = {
        nombre: name,
        documento: newTechForm.documento.trim() || undefined,
        modalidad_operativa: newTechForm.turno,
        especialidad: pStr,
        capacidad_horas: parseFloat(newTechForm.capacity) || systemSettings.baseCapacity,
        ejecutor: newTechForm.ejecutor,
        activo: !isInactive
      };

      let { data, error } = await supabase.from('mantenimiento_tecnicos').insert([payload]).select().single();
      if (error && error.message.includes('modalidad_operativa')) {
        delete payload.modalidad_operativa;
        const fallbackRes = await supabase.from('mantenimiento_tecnicos').insert([payload]).select().single();
        data = fallbackRes.data;
        error = fallbackRes.error;
      }

      if (error) {
        console.error('Error guardando técnico en Supabase:', error);
      } else if (data) {
        newTechId = data.id;
      }
    } catch (err) {
      console.warn('Error guardando técnico en Supabase:', err);
    }

    const newTech: Technician = {
      id: newTechId,
      name: name,
      turno: newTechForm.turno,
      documento: newTechForm.documento.trim() || undefined,
      planta: pStr,
      plantas: pList,
      especialidad: pStr,
      capacity: parseFloat(newTechForm.capacity) || systemSettings.baseCapacity,
      overloadMarginPercent: parseFloat(newTechForm.overloadMarginPercent) || systemSettings.defaultOverloadMargin,
      authorizedTitles: [],
      activo: !isInactive
    };

    const updatedTechs = [...technicians.filter(t => t.id !== 9999), newTech];
    const superTech = technicians.find(t => t.id === 9999);
    if (superTech) updatedTechs.push(superTech);

    persistState(tasks, updatedTechs);
    setSelectedTechId(newTechId);
    setShowTechModal(false);
    setNewTechForm({ id: '', name: '', turno: 'PR', documento: '', planta: 'MS', plantas: ['MS'], capacity: '7.2', overloadMarginPercent: '10', ejecutor: 'MT' });
  };

  // Helper to determine next consecutive ID (#) and Code (PMP-XXXX)
  const getNextPmpConsecutives = () => {
    let maxId = 0;
    let maxCodeNum = 0;

    tasks.forEach(t => {
      const numId = Number(t.id);
      if (!isNaN(numId) && numId > 0 && numId < 1000000) {
        if (numId > maxId) maxId = numId;
      }
      if (t.code) {
        const match = String(t.code).match(/PMP-(\d+)/i);
        if (match) {
          const num = parseInt(match[1], 10);
          if (!isNaN(num) && num > maxCodeNum) maxCodeNum = num;
        }
      }
    });

    const nextId = maxId > 0 ? maxId + 1 : tasks.length + 1;
    const nextCodeNum = maxCodeNum > 0 ? maxCodeNum + 1 : tasks.length + 1;
    const nextCode = `PMP-${String(nextCodeNum).padStart(4, '0')}`;

    return { nextId, nextCode };
  };

  const handleAddTaskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskForm.title.trim()) return;

    const taskPlantas = (newTaskForm.plantas && newTaskForm.plantas.length > 0)
      ? newTaskForm.plantas
      : parseTechPlantas(newTaskForm.planta, plantasNomenclatura);
    const plantaStr = taskPlantas.join(', ');

    const nomenclaturaGen = computeNomenclatura(plantaStr, newTaskForm.intervencion, newTaskForm.durationMinutes, null, newTaskForm.frecuencia, newTaskForm.ejecutor);
    const cleanTitle = cleanTaskTitle(newTaskForm.title.trim(), nomenclaturaGen);

    // Candidate technicians matching Planta/Especialidad & Turno
    const candidateTechsForTask = technicians.filter(t => {
      if (t.id === 9999 || t.activo === false) return false;
      const tPlantas = t.plantas || parseTechPlantas(t.planta || t.especialidad, plantasNomenclatura);
      const matchesPlanta = tPlantas.some(tp => taskPlantas.includes(tp) || tp === 'Todas');
      const matchesTurno = areTurnosCompatible(newTaskForm.intervencion, t.turno);
      return matchesPlanta && matchesTurno && normalizarEjecutor(t.ejecutor) === newTaskForm.ejecutor;
    });

    // 1. Calculate next consecutives based on current tasks & Supabase
    const { nextId: localNextId, nextCode: localNextCode } = getNextPmpConsecutives();
    let targetId = localNextId;
    let targetCode = localNextCode;

    try {
      const { data: dbRecords } = await supabase
        .from('mantenimiento_planes_preventivos')
        .select('id, codigo')
        .order('id', { ascending: false })
        .limit(10);

      if (dbRecords && dbRecords.length > 0) {
        let dbMaxId = targetId - 1;
        let dbMaxCode = parseInt(targetCode.replace('PMP-', ''), 10) - 1;

        dbRecords.forEach((r: any) => {
          const rId = Number(r.id);
          if (!isNaN(rId) && rId > dbMaxId && rId < 1000000) dbMaxId = rId;
          if (r.codigo) {
            const m = String(r.codigo).match(/PMP-(\d+)/i);
            if (m) {
              const num = parseInt(m[1], 10);
              if (!isNaN(num) && num > dbMaxCode) dbMaxCode = num;
            }
          }
        });

        targetId = Math.max(targetId, dbMaxId + 1);
        const codeNum = Math.max(parseInt(targetCode.replace('PMP-', ''), 10), dbMaxCode + 1);
        targetCode = `PMP-${String(codeNum).padStart(4, '0')}`;
      }
    } catch (dbErr) {
      console.warn('Aviso verificando consecutivos en Supabase:', dbErr);
    }

    let createdId = targetId;
    let finalCode = targetCode;

    try {
      const insertPayload: any = {
        id: targetId,
        codigo: targetCode,
        titulo: cleanTitle,
        duracion_minutos: newTaskForm.durationMinutes,
        tipo_intervencion: newTaskForm.intervencion,
        turno_requerido: newTaskForm.intervencion || 'General',
        frecuencia_dias: newTaskForm.frecuencia,
        ref_frecuencia: Math.min(newTaskForm.refFrecuencia ?? newTaskForm.frecuencia, newTaskForm.frecuencia),
        id_tecnicos_autorizados: [],
        detalle_instrucciones: newTaskForm.detalle.trim(),
        maquina: newTaskForm.maquina.trim() || 'General',
        planta: plantaStr,
        ejecutor: newTaskForm.ejecutor,
        activo: true
      };

      let { data, error } = await supabase
        .from('mantenimiento_planes_preventivos')
        .insert([insertPayload])
        .select()
        .single();

      if (error) {
        // Fallback retry without explicit id if database identity sequence forbids manual id
        const { id: _, ...payloadWithoutId } = insertPayload;
        const retry = await supabase
          .from('mantenimiento_planes_preventivos')
          .insert([payloadWithoutId])
          .select()
          .single();
        if (retry.data) {
          data = retry.data;
          error = null;
        } else {
          console.error('Error insertando PMP en Supabase:', retry.error || error);
        }
      }

      if (data) {
        createdId = Number(data.id) || targetId;
        if (data.codigo) finalCode = data.codigo;
      }
    } catch (err) {
      console.warn('Excepción guardando PMP en Supabase:', err);
    }

    const newTask: MaintenanceTask = {
      id: createdId,
      csvId: `MP-${createdId}`,
      code: finalCode,
      nomenclatura: nomenclaturaGen,
      title: cleanTitle,
      durationMinutes: newTaskForm.durationMinutes,
      durationHours: newTaskForm.durationMinutes / 60,
      idtecs: 9999,
      idtecsCandidates: candidateTechsForTask.map(t => t.id),
      tipoIntervencion: newTaskForm.intervencion,
      ejecutor: newTaskForm.ejecutor,
      frecuencia: newTaskForm.frecuencia,
      refFrecuencia: newTaskForm.refFrecuencia,
      errors: newTaskForm.refFrecuencia >= newTaskForm.frecuencia ? [] : ['frecuencia_insuficiente'],
      adelantada: false,
      isDue: newTaskForm.refFrecuencia >= newTaskForm.frecuencia,
      detalle: newTaskForm.detalle.trim(),
      maquina: newTaskForm.maquina.trim() || 'General',
      planta: plantaStr,
      plantas: taskPlantas,
      especialidad: plantaStr,
      status: 'Pendiente',
      observations: '',
      fechaApertura: null,
      fechaCierre: null
    };

    const updatedTasks = [newTask, ...tasks];
    persistState(updatedTasks, technicians);
    setShowTaskModal(false);
    setNewTaskForm({
      ejecutor: 'MT',
      title: '',
      durationMinutes: 60,
      frecuencia: 30,
      refFrecuencia: 30,
      intervencion: 'PR',
      planta: 'MS',
      plantas: ['MS'],
      especialidad: 'MS',
      maquina: '',
      detalle: ''
    });
  };

  // Preventivo Task Edit & Delete Handlers
  const handleOpenEditTask = (task: MaintenanceTask) => {
    const taskPlantas = (task.plantas && task.plantas.length > 0)
      ? task.plantas
      : parseTechPlantas(task.planta || task.especialidad, plantasNomenclatura);
    setEditingTask({
      ...task,
      plantas: taskPlantas,
      planta: taskPlantas.join(', ')
    });
    setShowEditTaskModal(true);
  };

  const handleSaveTaskEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTask) return;

    const durHours = (editingTask.durationMinutes || 60) / 60;
    const clampedRef = Math.min(editingTask.refFrecuencia ?? editingTask.frecuencia, editingTask.frecuencia);
    const isDue = editingTask.adelantada || (clampedRef >= editingTask.frecuencia);
    const taskPlantas = (editingTask.plantas && editingTask.plantas.length > 0)
      ? editingTask.plantas
      : parseTechPlantas(editingTask.planta, plantasNomenclatura);
    const plantaStr = taskPlantas.join(', ');

    // Recompute candidate technicians based on updated Planta / Especialidad & Turno
    const candidateTechsForTask = technicians.filter(t => {
      if (t.id === 9999 || t.activo === false) return false;
      const tPlantas = t.plantas || parseTechPlantas(t.planta || t.especialidad, plantasNomenclatura);
      const matchesPlanta = tPlantas.some(tp => taskPlantas.includes(tp) || tp === 'Todas');
      const matchesTurno = areTurnosCompatible(editingTask.tipoIntervencion, t.turno);
      return matchesPlanta && matchesTurno && normalizarEjecutor(t.ejecutor) === normalizarEjecutor(editingTask.ejecutor);
    });

    const updatedNom = computeNomenclatura(plantaStr, editingTask.tipoIntervencion, editingTask.durationMinutes, editingTask.code || editingTask.title, editingTask.frecuencia, editingTask.ejecutor);

    const updatedTask: MaintenanceTask = {
      ...editingTask,
      nomenclatura: updatedNom,
      refFrecuencia: clampedRef,
      plantas: taskPlantas,
      planta: plantaStr,
      especialidad: plantaStr,
      idtecsCandidates: candidateTechsForTask.map(t => t.id),
      durationHours: durHours,
      isDue: isDue
    };

    const updatedTasks = tasks.map(t => (t.id === editingTask.id ? updatedTask : t));
    persistState(updatedTasks, technicians);
    setShowEditTaskModal(false);

    try {
      const updatePayload: any = {
        codigo: editingTask.code,
        titulo: editingTask.title,
        maquina: editingTask.maquina,
        planta: plantaStr,
        duracion_minutos: editingTask.durationMinutes,
        tipo_intervencion: editingTask.tipoIntervencion,
        frecuencia_dias: editingTask.frecuencia,
        ref_frecuencia: clampedRef,
        id_tecnicos_autorizados: [],
        detalle_instrucciones: editingTask.detalle,
        ejecutor: normalizarEjecutor(editingTask.ejecutor),
        // Inactivo: el generador de preventivos solo toma planes activos (no se crean más órdenes)
        activo: editingTask.activo !== false
      };

      const { error } = await supabase
        .from('mantenimiento_planes_preventivos')
        .update(updatePayload)
        .eq('id', editingTask.id);

      if (error) {
        console.error('Error actualizando PMP en Supabase:', error);
        alert(`No se guardó el plan ${editingTask.code || ''} en la base de datos: ${error.message}`);
      }
    } catch (err: any) {
      console.warn('Excepción actualizando PMP en Supabase:', err);
      alert(`No se guardó el plan ${editingTask.code || ''} en la base de datos: ${err?.message || err}`);
    }

    setEditingTask(null);
  };

  const handleDeleteTask = async (taskId: number) => {
    const taskToDelete = tasks.find(t => t.id === taskId);
    if (!taskToDelete) return;
    const updatedTasks = tasks.filter(t => t.id !== taskId);
    persistState(updatedTasks, technicians);
    try {
      await supabase.from('mantenimiento_planes_preventivos').delete().eq('id', taskId);
    } catch (err) {
      console.warn('Error eliminando PMP en Supabase:', err);
    }
  };

  const handleToggleTaskActive = async (taskId: number) => {
    const taskToToggle = tasks.find(t => t.id === taskId);
    if (!taskToToggle) return;
    const newActive = taskToToggle.activo === false ? true : false;

    const updatedTasks = tasks.map(t => t.id === taskId ? { ...t, activo: newActive } : t);
    setTasks(updatedTasks);
    if (viewingTask && viewingTask.id === taskId) {
      setViewingTask({ ...viewingTask, activo: newActive });
    }
    persistState(updatedTasks, technicians);

    try {
      const { error } = await supabase
        .from('mantenimiento_planes_preventivos')
        .update({ activo: newActive })
        .eq('id', taskId);
      if (error) throw error;
    } catch (err: any) {
      console.warn('Error actualizando estado activo en Supabase:', err);
      // No se guardó: vuelve a como estaba para no mostrar un estado falso
      setTasks(prev => prev.map(t => t.id === taskId ? { ...t, activo: !newActive } : t));
      setViewingTask(v => v && v.id === taskId ? { ...v, activo: !newActive } : v);
      alert(`No se guardó el estado del plan en la base de datos: ${err?.message || err}`);
    }
  };

  // Photo Selection & Upload for Correctivos (Max 4)
  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const currentCount = newCorrectivoForm.fotos?.length || 0;
    const remaining = 4 - currentCount;
    if (remaining <= 0) {
      alert('Máximo 4 fotos por reporte correctivo.');
      return;
    }

    const selectedFiles = Array.from(files).slice(0, remaining);
    setUploadingPhotos(true);

    try {
      const newUrls: string[] = [];
      for (const file of selectedFiles) {
        let uploaded = false;
        try {
          const fileExt = file.name.split('.').pop() || 'jpg';
          const fileName = `correctivo_${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`;
          const { error: uploadError } = await supabase.storage
            .from('tarjetas-falla')
            .upload(fileName, file);

          if (!uploadError) {
            const { data: urlData } = supabase.storage
              .from('tarjetas-falla')
              .getPublicUrl(fileName);
            if (urlData?.publicUrl) {
              newUrls.push(urlData.publicUrl);
              uploaded = true;
            }
          }
        } catch (storageErr) {
          console.warn('Supabase storage fallback to data url:', storageErr);
        }

        if (!uploaded) {
          // Fallback: Read as base64 Data URL
          const base64 = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.readAsDataURL(file);
          });
          newUrls.push(base64);
        }
      }

      setNewCorrectivoForm(prev => ({
        ...prev,
        fotos: [...(prev.fotos || []), ...newUrls].slice(0, 4)
      }));
    } catch (err) {
      console.error('Error procesando imágenes:', err);
    } finally {
      setUploadingPhotos(false);
      e.target.value = '';
    }
  };

  // Corrective Add Handler
  const handleAddCorrectivoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCorrectivoForm.maquina.trim() || !newCorrectivoForm.sintoma.trim()) return;
    // Todo correctivo lleva tiempo asignado (minutos)
    const minutosAsignados = minutosValidos(nuevoCorrMin);
    if (!minutosAsignados) { setFaltaTiempoNuevoCorr(true); return; }
    setFaltaTiempoNuevoCorr(false);
    if (creandoCorrectivoRef.current) return;
    creandoCorrectivoRef.current = true;
    setTimeout(() => { creandoCorrectivoRef.current = false; }, 3000);

    const generatedCode = await getNextConsecutiveCode('CORR');
    const newRecord: CorrectiveRecord = {
      id: Date.now(),
      codigo: generatedCode,
      maquina: newCorrectivoForm.maquina.trim(),
      planta: newCorrectivoForm.planta,
      sintoma: newCorrectivoForm.sintoma.trim(),
      prioridad: newCorrectivoForm.prioridad,
      tecnico_asignado: newCorrectivoForm.tecnico_asignado || 'Por asignar',
      estado: 'Abierta',
      fecha_reporte: getLocalDatetimeString().replace('T', ' '),
      fecha_limite: newCorrectivoForm.fecha_limite.trim() ? newCorrectivoForm.fecha_limite.trim() : null,
      accion_tomada: newCorrectivoForm.accion_tomada.trim(),
      fotos: newCorrectivoForm.fotos || [],
      duracion_estimada_min: minutosAsignados,
      reportado_por: nombreUsuario || userEmail || null
    };

    setCorrectiveRecords([newRecord, ...correctiveRecords]);
    setShowCorrectivoModal(false);
    setNuevoCorrMin('30');
    setNewCorrectivoForm({
      maquina: '',
      planta: 'Mármol Sintético',
      sintoma: '',
      prioridad: 'Alta',
      tecnico_asignado: '',
      fecha_limite: '',
      accion_tomada: '',
      fotos: []
    });

    try {
      // 1. Insert into mantenimiento_ordenes
      await supabase.from('mantenimiento_ordenes').insert([{
        origen: 'CORRECTIVO_DIRECTO',
        tipo_orden: 'CORRECTIVO',
        codigo: generatedCode,
        titulo: `[Correctivo Directo] ${newRecord.sintoma}`,
        maquina: newRecord.maquina,
        planta: obtenerCodigoPlanta(newRecord.planta, plantasNomenclatura),
        tecnico_nombre: newRecord.tecnico_asignado || 'Sin asignar',
        turno: 'General',
        prioridad: newRecord.prioridad,
        estado: 'Abierta',
        fecha_programada: newRecord.fecha_limite || new Date().toISOString().slice(0, 10),
        duracion_estimada_min: minutosAsignados,
        sintoma_falla: newRecord.sintoma,
        accion_realizada: newRecord.accion_tomada || undefined,
        reportado_por: newRecord.reportado_por,
        fotos_antes: newRecord.fotos || []
      }]);

      // 2. Also insert into tarjetas_falla_anomalia
      await supabase.from('tarjetas_falla_anomalia').insert([{
        codigo: generatedCode,
        codigo_tarjeta: generatedCode,
        equipo: newRecord.maquina,
        maquina: newRecord.maquina,
        planta: obtenerCodigoPlanta(newRecord.planta, plantasNomenclatura),
        descripcion_anomalia: newRecord.sintoma,
        descripcion_que: newRecord.sintoma,
        prioridad: newRecord.prioridad,
        tecnico_asignado: newRecord.tecnico_asignado,
        responsable: newRecord.tecnico_asignado,
        estado: 'abierta',
        accion_correctiva: newRecord.accion_tomada,
        detectada_por: newRecord.reportado_por,
        fotos: newRecord.fotos
      }]);

      fetchCorrectivoRecords();
    } catch (err) {
      console.warn('Error guardando correctivo en Supabase:', err);
    }
  };

  // Helper: Open file for solution annotation (Camera / Upload)
  const handleSolutionFileForAnnotation = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAnnotatingSolutionImage({ src: reader.result });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Helper: Save annotated solution photo
  const handleSaveAnnotatedSolutionPhoto = (annotatedDataUrl: string) => {
    if (annotatingSolutionImage?.index !== undefined) {
      setEditingCorrectivoForm(prev => prev ? ({
        ...prev,
        fotos_solucion: (prev.fotos_solucion || []).map((f, i) => i === annotatingSolutionImage.index ? annotatedDataUrl : f)
      }) : null);
    } else {
      setEditingCorrectivoForm(prev => prev ? ({
        ...prev,
        fotos_solucion: [...(prev.fotos_solucion || []), annotatedDataUrl].slice(0, 3)
      }) : null);
    }
    setAnnotatingSolutionImage(null);
  };

  // Handler to open the Correctivo Detail Pop-up / Modal
  const handleOpenCorrectivoDetail = (item: CorrectiveRecord) => {
    setDetalleSoloLectura(false);
    setViewingCorrectivo(item);
    setEditingCorrectivoForm({
      tecnico_asignado: item.tecnico_asignado && item.tecnico_asignado !== 'Por asignar' ? item.tecnico_asignado : 'Sin asignar',
      estado: item.estado as any,
      fecha_limite: item.fecha_limite ? item.fecha_limite.slice(0, 10) : '',
      accion_tomada: item.accion_tomada || '',
      prioridad: item.prioridad,
      fotos_solucion: item.fotos_solucion || [],
      tiempo_min: (item as any).tiempo_ejecucion_min ? String((item as any).tiempo_ejecucion_min) : '',
      estimado_min: item.duracion_estimada_min ? String(item.duracion_estimada_min) : ''
    });
    setFaltaTiempo(false);
    setCorrectivoModalFeedback(null);
  };

  // Handler to open full interactive detail modal from the Órdenes de Trabajo table (or anywhere)
  const handleOpenHistoryRowDetail = (row: any) => {
    if (!row) return;
    const category = row._category || getHistoryRecordCategory(row);
    const code = row._codeDisplay || row.codigo || getHistoryRecordCode(row);

    if (category === 'TPM' || category === 'Correctivo') {
      // 1. Check if correctiveRecords has this record
      const foundInCorrectivos = correctiveRecords.find(c => 
        (c.codigo && (c.codigo === code || c.codigo === row.codigo)) || 
        c.id === row.id
      );

      if (foundInCorrectivos) {
        handleOpenCorrectivoDetail(foundInCorrectivos);
        return;
      }

      // 2. Build full CorrectiveRecord from row
      let fotosArr: string[] = [];
      if (Array.isArray(row.fotos_antes) && row.fotos_antes.length > 0) fotosArr = row.fotos_antes;
      else if (Array.isArray(row.fotos) && row.fotos.length > 0) fotosArr = row.fotos;
      else if (typeof row.fotos === 'string' && row.fotos.trim().startsWith('[')) {
        try { fotosArr = JSON.parse(row.fotos); } catch {}
      } else if (typeof row.fotos === 'string' && row.fotos.trim().length > 0) {
        fotosArr = [row.fotos];
      } else if (row.foto_url) fotosArr = [row.foto_url];
      else if (row.foto) fotosArr = [row.foto];

      let fotosSolucionArr: string[] = [];
      if (Array.isArray(row.fotos_despues) && row.fotos_despues.length > 0) fotosSolucionArr = row.fotos_despues;
      else if (Array.isArray(row.fotos_solucion) && row.fotos_solucion.length > 0) fotosSolucionArr = row.fotos_solucion;
      else if (typeof row.fotos_despues === 'string' && row.fotos_despues.trim().startsWith('[')) {
        try { fotosSolucionArr = JSON.parse(row.fotos_despues); } catch {}
      } else if (typeof row.fotos_solucion === 'string' && row.fotos_solucion.trim().startsWith('[')) {
        try { fotosSolucionArr = JSON.parse(row.fotos_solucion); } catch {}
      }

      const rawEstado = (row._estadoDisplay || row['ESTADO'] || row.estado || 'Abierta').toLowerCase();
      const estadoMapped: 'Abierta' | 'En Proceso' | 'Resuelta' = 
        rawEstado === 'resuelta' || rawEstado === 'cerrada' || rawEstado === 'completado' ? 'Resuelta' :
        rawEstado === 'en proceso' || rawEstado === 'en_proceso' ? 'En Proceso' : 'Abierta';

      const resolvedMachine = row._resolvedMachine || resolveHistoryRowMachine(row, maquinasCatalogo);

      const builtRecord: CorrectiveRecord = {
        id: row.id,
        codigo: code || row.codigo,
        maquina: resolvedMachine?.name || row.maquina || 'Equipo General',
        planta: row.planta || row['Planta'] || 'Mármol Sintético',
        origen: category === 'TPM' ? 'Tarjeta TPM' : 'Correctivo Directo',
        sintoma: cleanDescriptionText(row['Título'] || row.sintoma || row.titulo || row.descripcion_que),
        prioridad: (row.prioridad as any) || 'Alta',
        tecnico_asignado: row._techName || row['TECNICO'] || row.tecnico_asignado || 'Sin asignar',
        estado: estadoMapped,
        fecha_reporte: row['FECHA DE APERTURA'] || row.fecha_apertura || row.fecha_reporte || row.created_at || getLocalDatetimeString().replace('T', ' '),
        fecha_limite: row._rawPlazo ? String(row._rawPlazo).slice(0, 10) : null,
        fecha_cierre: row['FECHA DE CIERRE'] || row.fecha_cierre || null,
        accion_tomada: row['COMENTARIO DE EJECUCION'] || row.accion_realizada || row.accion_tomada || '',
        fotos: fotosArr,
        fotos_solucion: fotosSolucionArr
      };
      (builtRecord as any).tiempo_ejecucion_min = row.tiempo_ejecucion_min ?? null;
      (builtRecord as any).duracion_estimada_min = row.duracion_estimada_min ?? null;

      handleOpenCorrectivoDetail(builtRecord);
      return;
    }

    // 3. If Preventivo (PMP): se abre ESA orden (PREV-xxxx) con los datos de su plan
    const esOrdenDeTabla = !!row.id_plan_preventivo;
    const foundTask = esOrdenDeTabla
      ? tasks.find(t => t.id === row.id_plan_preventivo)
      : tasks.find(t => t.code === code || t.csvId === code || t.title === row['Título']);

    if (foundTask) {
      if (!esOrdenDeTabla) { handleOpenPreventivoExecution(foundTask); return; }
      let fotosOrden: string[] = [];
      if (Array.isArray(row.fotos_despues)) fotosOrden = row.fotos_despues;
      else if (Array.isArray(row.fotos_solucion)) fotosOrden = row.fotos_solucion;
      handleOpenPreventivoExecution({
        ...foundTask,
        ordenId: row.id,
        codigoOT: row.codigo || code,
        planta: row.planta || foundTask.planta,
        status: (row._estadoDisplay || row.estado || 'Pendiente') as any,
        observations: separarNotaSistema(row, row['COMENTARIO DE EJECUCION'] || '').obs,
        notaSistema: separarNotaSistema(row).nota,
        fechaApertura: row.fecha_apertura || row['FECHA DE APERTURA'] || null,
        fechaCierre: row.fecha_cierre || row['FECHA DE CIERRE'] || null,
        fotos: fotosOrden,
        tiempoEjecucionMin: row.tiempo_ejecucion_min ?? null
      });
      return;
    }

    let pmpFotos: string[] = [];
    if (Array.isArray(row.fotos)) pmpFotos = row.fotos;
    else if (typeof row.fotos === 'string' && row.fotos.trim().startsWith('[')) {
      try { pmpFotos = JSON.parse(row.fotos); } catch {}
    } else if (typeof row.fotos === 'string' && row.fotos.trim().length > 0) {
      pmpFotos = [row.fotos];
    }

    const resolvedMachine = row._resolvedMachine || resolveHistoryRowMachine(row, maquinasCatalogo);

    const builtTask: MaintenanceTask = {
      id: row.id || 1,
      idtecs: 0,
      title: row['Título'] || row.titulo || 'Mantenimiento Preventivo',
      detalle: row.detalle || row.descripcion || '',
      planta: row.planta || row['Planta'] || 'Mármol Sintético',
      maquina: resolvedMachine?.name || row.maquina || 'Equipo General',
      frecuencia: row.frecuencia || 15,
      refFrecuencia: row.refFrecuencia || 0,
      durationHours: 1,
      status: (row._estadoDisplay || row['ESTADO'] || row.estado || 'Pendiente') as any,
      code: code || row.codigo,
      csvId: code || row.codigo,
      tipoIntervencion: 'NP',
      observations: row['COMENTARIO DE EJECUCION'] || row.accion_realizada || '',
      fechaApertura: row['FECHA DE APERTURA'] || row.fecha_apertura,
      fechaCierre: row['FECHA DE CIERRE'] || row.fecha_cierre,
      fotos: pmpFotos,
      ordenId: esOrdenDeTabla ? row.id : null,
      tiempoEjecucionMin: row.tiempo_ejecucion_min ?? null,
      codigoOT: /^PREV-/i.test(String(code || row.codigo || '')) ? (code || row.codigo) : null
    };
    handleOpenPreventivoExecution(builtTask);
  };

  // Handler to save changes from the Correctivo Detail Modal
  const handleSaveCorrectivoModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!viewingCorrectivo || !editingCorrectivoForm || detalleSoloLectura) return;
    // Al cerrar es obligatorio el tiempo real de ejecución
    const minutosCorr = minutosValidos(editingCorrectivoForm.tiempo_min);
    // Todo correctivo lleva tiempo estimado; solo se cambia desde el Planificador
    const puedeEstimado = activeTab === 'planificador';
    const minutosEstimados = puedeEstimado ? minutosValidos(editingCorrectivoForm.estimado_min) : (viewingCorrectivo?.duracion_estimada_min ?? null);
    if (puedeEstimado && !minutosEstimados) {
      setFaltaTiempo(true);
      setCorrectivoModalFeedback('Falta el tiempo estimado de ejecución en minutos.');
      return;
    }
    if (editingCorrectivoForm.estado === 'Resuelta' && !minutosCorr) {
      setFaltaTiempo(true);
      setCorrectivoModalFeedback('Falta el tiempo de ejecución en minutos para cerrar la orden.');
      return;
    }

    setSavingCorrectivoModal(true);
    const form = editingCorrectivoForm;
    const isUnassigned = !form.tecnico_asignado || form.tecnico_asignado === 'Sin asignar' || form.tecnico_asignado === 'Por asignar';
    const finalTechName = isUnassigned ? 'Sin asignar' : form.tecnico_asignado;
    const selectedTech = technicians.find(t => t.name === form.tecnico_asignado);
    const techIdToSave = !isUnassigned && selectedTech && selectedTech.id !== 9999 ? selectedTech.id : null;

    const updatedRecord: CorrectiveRecord = {
      ...viewingCorrectivo,
      tecnico_asignado: finalTechName,
      estado: form.estado,
      fecha_limite: form.fecha_limite.trim() ? form.fecha_limite.trim() : null,
      prioridad: form.prioridad,
      accion_tomada: form.accion_tomada.trim(),
      fotos_solucion: form.fotos_solucion || []
    };

    const updatedList = correctiveRecords.map(c => (c.id === viewingCorrectivo.id || c.codigo === viewingCorrectivo.codigo) ? updatedRecord : c);
    setCorrectiveRecords(updatedList);
    setViewingCorrectivo(updatedRecord);

    const dbTpmStatus = form.estado === 'Resuelta' ? 'cerrada' : form.estado === 'En Proceso' ? 'en_proceso' : 'abierta';
    // Fecha real de cierre: el momento de resolver (no se escoge); si ya estaba resuelta se conserva la suya
    const fechaCierreVal = form.estado === 'Resuelta'
      ? (viewingCorrectivo.estado === 'Resuelta' && viewingCorrectivo.fecha_cierre ? viewingCorrectivo.fecha_cierre : getLocalDatetimeString().replace('T', ' '))
      : null;

    // Update historyRows in real time so the Órdenes de Trabajo table updates immediately
    setHistoryRows(prev => prev.map(h => {
      const match = h.codigo === viewingCorrectivo.codigo || 
                    h.id === viewingCorrectivo.id ||
                    (h.codigo && viewingCorrectivo.codigo && h.codigo.trim().toUpperCase() === viewingCorrectivo.codigo.trim().toUpperCase());
      if (match) {
        const newEstado = form.estado === 'Resuelta' ? 'Completado' : form.estado === 'En Proceso' ? 'En Proceso' : 'Abierta';
        return {
          ...h,
          'ESTADO': newEstado,
          estado: newEstado,
          'TECNICO': finalTechName,
          tecnico_asignado: finalTechName,
          tecnico_nombre: finalTechName,
          'FECHA DE CIERRE': fechaCierreVal || h['FECHA DE CIERRE'] || '',
          fecha_cierre: fechaCierreVal || h.fecha_cierre || '',
          fecha_limite: form.fecha_limite.trim() || h.fecha_limite,
          prioridad: form.prioridad,
          'COMENTARIO DE EJECUCION': form.accion_tomada.trim() || h['COMENTARIO DE EJECUCION'] || '',
          accion_realizada: form.accion_tomada.trim() || h.accion_realizada || '',
          fotos_solucion: form.fotos_solucion || h.fotos_solucion || [],
          fotos_despues: form.fotos_solucion || h.fotos_despues || []
        };
      }
      return h;
    }));

    // 1. Persist directly to LocalStorage (firplak_correctivos_records & firplak_tarjetas_tpm_records)
    if (typeof window !== 'undefined') {
      try {
        const corrSaved = localStorage.getItem('firplak_correctivos_records');
        let corrList: any[] = corrSaved ? JSON.parse(corrSaved) : [];
        if (!Array.isArray(corrList)) corrList = [];
        const existingCorrIdx = corrList.findIndex((c: any) => c && (c.codigo === viewingCorrectivo.codigo || c.id === viewingCorrectivo.id));
        if (existingCorrIdx >= 0) {
          corrList[existingCorrIdx] = updatedRecord;
        } else {
          corrList.push(updatedRecord);
        }
        localStorage.setItem('firplak_correctivos_records', JSON.stringify(corrList));

        const tpmSaved = localStorage.getItem('firplak_tarjetas_tpm_records');
        if (tpmSaved) {
          let tpmList = JSON.parse(tpmSaved);
          if (Array.isArray(tpmList)) {
            tpmList = tpmList.map((t: any) => {
              if (t && (t.codigo === viewingCorrectivo.codigo || t.id === viewingCorrectivo.id)) {
                return {
                  ...t,
                  tecnico_asignado: finalTechName,
                  responsable_tecnico: finalTechName,
                  estado: dbTpmStatus,
                  prioridad: form.prioridad,
                  accion_inmediata: form.accion_tomada.trim() || t.accion_inmediata,
                  accion_correctiva: form.accion_tomada.trim() || t.accion_correctiva,
                  fecha_cierre: fechaCierreVal,
                  fecha_limite: form.fecha_limite.trim() || t.fecha_limite,
                  fotos_despues: form.fotos_solucion || t.fotos_despues || [],
                  fotos_solucion: form.fotos_solucion || t.fotos_solucion || []
                };
              }
              return t;
            });
            localStorage.setItem('firplak_tarjetas_tpm_records', JSON.stringify(tpmList));
          }
        }
      } catch (lsErr) {
        console.warn('Error guardando en localStorage:', lsErr);
      }
    }

    try {
      // 2. Update or Insert in mantenimiento_ordenes
      // limit(1) y no maybeSingle(): con códigos repetidos maybeSingle() falla, se tomaba como "no existe" y cada
      // guardado insertaba OTRA copia (CORR-43 llegó a 7 filas, 10/12/2026). Si la consulta falla, no se inserta.
      const { data: filasOrd, error: errOrd } = await supabase
        .from('mantenimiento_ordenes')
        .select('id')
        .eq('codigo', viewingCorrectivo.codigo)
        .limit(1);
      if (errOrd) throw new Error(errOrd.message);
      const existingOrd = filasOrd?.[0] || null;

      if (existingOrd) {
        await supabase
          .from('mantenimiento_ordenes')
          .update({
            id_tecnico: techIdToSave,
            tecnico_nombre: isUnassigned ? null : finalTechName,
            estado: form.estado,
            prioridad: form.prioridad,
            accion_realizada: form.accion_tomada.trim() || null,
            fecha_programada: form.fecha_limite.trim() || null,
            fecha_cierre: fechaCierreVal,
            fotos_despues: form.fotos_solucion || []
          })
          .eq('codigo', viewingCorrectivo.codigo);
      } else {
        await supabase.from('mantenimiento_ordenes').insert([{
          codigo: viewingCorrectivo.codigo,
          origen: viewingCorrectivo.origen === 'Tarjeta TPM' ? 'TARJETA_TPM' : 'CORRECTIVO_DIRECTO',
          tipo_orden: 'CORRECTIVO',
          titulo: `[Correctivo] ${viewingCorrectivo.sintoma}`,
          maquina: viewingCorrectivo.maquina,
          planta: viewingCorrectivo.planta,
          id_tecnico: techIdToSave,
          tecnico_nombre: isUnassigned ? null : finalTechName,
          turno: 'General',
          prioridad: form.prioridad,
          estado: form.estado,
          fecha_programada: form.fecha_limite.trim() || new Date().toISOString().slice(0, 10),
          duracion_estimada_min: 30, // estimado por defecto de correctivos/TPM (28/11/2026)
          sintoma_falla: viewingCorrectivo.sintoma,
          accion_realizada: form.accion_tomada.trim() || null,
          fecha_cierre: fechaCierreVal,
          fotos_antes: viewingCorrectivo.fotos || [],
          fotos_despues: form.fotos_solucion || []
        }]);
      }

      // 2a. Tiempo estimado (asignado) de la orden
      if (puedeEstimado && minutosEstimados) await supabase.from('mantenimiento_ordenes').update({ duracion_estimada_min: minutosEstimados }).eq('codigo', viewingCorrectivo.codigo);
      setCorrectiveRecords(prev => prev.map(c => c.codigo === viewingCorrectivo.codigo ? { ...c, duracion_estimada_min: minutosEstimados, tiempo_ejecucion_min: minutosCorr ?? c.tiempo_ejecucion_min } : c));

      // 2b. Tiempo real de ejecución (aparte: si falta la columna no se pierde el resto del guardado)
      if (minutosCorr) {
        const { error: tErr } = await supabase.from('mantenimiento_ordenes')
          .update({ tiempo_ejecucion_min: minutosCorr }).eq('codigo', viewingCorrectivo.codigo);
        if (tErr) alert(`La orden se guardó, pero NO el tiempo de ejecución: ${tErr.message}\n(Falta ejecutar mant_tiempo_ejecucion.sql en Supabase).`);
        else setHistoryRows(prev => prev.map(h => h.codigo === viewingCorrectivo.codigo ? { ...h, tiempo_ejecucion_min: minutosCorr } : h));
      }

      // 3. Update tarjetas_falla_anomalia by all possible identifiers
      const tpmUpdatePayload = {
        tecnico_asignado: isUnassigned ? null : finalTechName,
        responsable_tecnico: isUnassigned ? null : finalTechName,
        estado: dbTpmStatus,
        prioridad: form.prioridad,
        accion_correctiva: form.accion_tomada.trim() || null,
        fecha_cierre: fechaCierreVal,
        fotos_despues: form.fotos_solucion || []
      };

      await Promise.allSettled([
        supabase.from('tarjetas_falla_anomalia').update(tpmUpdatePayload).eq('codigo', viewingCorrectivo.codigo),
        supabase.from('tarjetas_falla_anomalia').update(tpmUpdatePayload).eq('codigo_tarjeta', viewingCorrectivo.codigo),
        typeof viewingCorrectivo.id === 'number' && viewingCorrectivo.id < 1000000000
          ? supabase.from('tarjetas_falla_anomalia').update(tpmUpdatePayload).eq('id', viewingCorrectivo.id)
          : Promise.resolve()
      ]);

      setCorrectivoModalFeedback('¡Mantenimiento correctivo guardado exitosamente!');
    } catch (err) {
      console.warn('Error guardando en Supabase:', err);
      setCorrectivoModalFeedback('Guardado localmente. Se sincronizará con la nube.');
    } finally {
      setSavingCorrectivoModal(false);
      setTimeout(() => {
        setCorrectivoModalFeedback(null);
        setViewingCorrectivo(null);
        setEditingCorrectivoForm(null);
      }, 1200);
    }
  };

  // Helpers for Preventivo photo upload and annotation
  const handlePreventivoPhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAnnotatingPreventivoImage({ src: reader.result });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSaveAnnotatedPreventivoPhoto = (annotatedDataUrl: string) => {
    if (annotatingPreventivoImage?.index !== undefined) {
      setExecutingPreventivoForm(prev => prev ? ({
        ...prev,
        fotos: (prev.fotos || []).map((f, i) => i === annotatingPreventivoImage.index ? annotatedDataUrl : f)
      }) : null);
    } else {
      setExecutingPreventivoForm(prev => prev ? ({
        ...prev,
        fotos: [...(prev.fotos || []), annotatedDataUrl].slice(0, 3)
      }) : null);
    }
    setAnnotatingPreventivoImage(null);
  };

  // Handler to open the Preventivo Execution Modal (Portal Técnicos / Planificador)
  const handleOpenPreventivoExecution = (task: MaintenanceTask) => {
    setDetalleSoloLectura(false);
    setExecutingPreventivo(task);
    // Cierre: por defecto ahora mismo; si ya estaba cerrada se conserva la suya. Nunca hacia atrás.
    const ahora = getLocalDatetimeString().slice(0, 16);
    const cierreGuardado = task.status === 'Completado' && task.fechaCierre ? task.fechaCierre.replace(' ', 'T').slice(0, 16) : '';
    const prevista = task.status !== 'Completado' && task.fechaCompromiso && task.fechaCompromiso.slice(0, 10) > ahora.slice(0, 10)
      ? `${task.fechaCompromiso.slice(0, 10)}T${ahora.slice(11, 16)}` : '';
    setExecutingPreventivoForm({
      status: (task.status as any) || 'Pendiente',
      observations: task.observations || '',
      fechaApertura: task.fechaApertura ? task.fechaApertura.slice(0, 16) : ahora,
      fechaCierre: cierreGuardado || prevista || ahora,
      cierreMin: cierreGuardado || ahora,
      tiempoMin: task.tiempoEjecucionMin ? String(task.tiempoEjecucionMin) : '',
      fotos: task.fotos || []
    });
    setFaltaTiempo(false);
    setPreventivoModalFeedback(null);
  };

  // Handler to save Preventivo Execution from the Modal
  const handleSavePreventivoExecution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (detalleSoloLectura) return;
    if (!executingPreventivo || !executingPreventivoForm) return;
    // Al completar es obligatorio el tiempo real de ejecución
    const minutosPrev = minutosValidos(executingPreventivoForm.tiempoMin);
    if (executingPreventivoForm.status === 'Completado' && !minutosPrev) {
      setFaltaTiempo(true);
      setPreventivoModalFeedback('Falta el tiempo de ejecución en minutos para completar la orden.');
      return;
    }

    setSavingPreventivoModal(true);
    const form = executingPreventivoForm;
    const isCompleted = form.status === 'Completado';
    const nowStr = getLocalDatetimeString();
    // Fecha real de cierre (30/11/2026): SIEMPRE la fecha y hora del momento en que se cierra; no se puede escoger.
    // Si la orden ya estaba cerrada se conserva su cierre.
    const yaCerrada = executingPreventivo.status === 'Completado' && !!executingPreventivo.fechaCierre;
    const finalFechaCierre = !isCompleted ? null : yaCerrada ? (executingPreventivo.fechaCierre || nowStr) : nowStr;
    const finalFechaApertura = form.fechaApertura ? form.fechaApertura : nowStr;

    const updatedTask: MaintenanceTask = {
      ...executingPreventivo,
      status: form.status,
      observations: form.observations.trim(),
      fechaApertura: finalFechaApertura,
      fechaCierre: finalFechaCierre,
      fotos: form.fotos || [],
      refFrecuencia: executingPreventivo.refFrecuencia,
      isDue: isCompleted ? false : executingPreventivo.isDue,
      tiempoEjecucionMin: minutosPrev ?? executingPreventivo.tiempoEjecucionMin ?? null
    };

    // El plan en el Planificador solo cambia si se cerró su orden vigente (no una vieja abierta desde Órdenes de Trabajo)
    const planActual = tasks.find(t => t.id === executingPreventivo.id);
    const esOrdenVigente = !executingPreventivo.ordenId || !planActual?.ordenId || planActual.ordenId === executingPreventivo.ordenId;
    if (esOrdenVigente) {
      const updatedTasks = tasks.map(t => t.id === executingPreventivo.id ? updatedTask : t);
      setTasks(updatedTasks);
      persistState(updatedTasks, technicians);
    }
    setExecutingPreventivo(updatedTask);

    try {
      const tech = technicians.find(t => t.id === updatedTask.idtecs);
      const techName = tech ? tech.name : 'Super técnico';

      // La orden que se abrió (PREV-xxxx); si no se sabe, la última pendiente del plan
      const { data: existingOrd } = executingPreventivo.ordenId
        ? { data: [{ id: executingPreventivo.ordenId }] }
        : await supabase
          .from('mantenimiento_ordenes')
          .select('id')
          .eq('id_plan_preventivo', updatedTask.id)
          .eq('estado', 'Pendiente')
          .order('id', { ascending: false })
          .limit(1);

      let ordenGuardadaId: number | null = null;
      if (existingOrd && existingOrd.length > 0) {
        ordenGuardadaId = existingOrd[0].id;
        await supabase
          .from('mantenimiento_ordenes')
          .update({
            estado: form.status,
            id_tecnico: tech?.id !== 9999 ? tech?.id : null,
            tecnico_nombre: techName,
            fecha_apertura: formatDateForSupabase(finalFechaApertura),
            // Pendiente y con la fecha de cierre cambiada: queda como fecha prevista de cierre (la que muestra la tarjeta)
            ...(!isCompleted && form.fechaCierre && form.fechaCierre !== form.cierreMin ? { fecha_programada: form.fechaCierre.slice(0, 10) } : {}),
            fecha_cierre: formatDateForSupabase(finalFechaCierre),
            comentarios_ejecucion: form.observations.trim(),
            fotos_despues: form.fotos || [],
            updated_at: new Date().toISOString()
          })
          .eq('id', existingOrd[0].id);
      } else {
        const { data: nueva } = await supabase.from('mantenimiento_ordenes').insert({
          id_plan_preventivo: updatedTask.id,
          codigo: updatedTask.code,
          titulo: updatedTask.title,
          maquina: updatedTask.maquina,
          planta: updatedTask.planta,
          id_tecnico: tech && tech.id !== 9999 && (updatedTask.idtecsCandidates || []).includes(tech.id) ? tech.id : null,
          tecnico_nombre: tech && tech.id !== 9999 && (updatedTask.idtecsCandidates || []).includes(tech.id) ? techName : 'Sin asignar',
          turno: tech?.turno || 'General',
          fecha_programada: new Date().toISOString().slice(0, 10),
          duracion_estimada_min: updatedTask.durationMinutes,
          estado: form.status,
          fecha_apertura: formatDateForSupabase(finalFechaApertura),
          fecha_cierre: formatDateForSupabase(finalFechaCierre),
          comentarios_ejecucion: form.observations.trim(),
          fotos_despues: form.fotos || [],
          adelantada: !!updatedTask.adelantada
        }).select('id');
        ordenGuardadaId = nueva?.[0]?.id ?? null;
      }

      // Nota del sistema en su columna (las órdenes viejas la traían dentro de las observaciones)
      if (executingPreventivo.notaSistema && ordenGuardadaId) {
        await supabase.from('mantenimiento_ordenes')
          .update({ nota_sistema: executingPreventivo.notaSistema }).eq('id', ordenGuardadaId);
      }

      // Tiempo real de ejecución (aparte: si falta la columna no se pierde el resto del guardado)
      if (minutosPrev && ordenGuardadaId) {
        const { error: tErr } = await supabase.from('mantenimiento_ordenes')
          .update({ tiempo_ejecucion_min: minutosPrev }).eq('id', ordenGuardadaId);
        if (tErr) alert(`La orden se guardó, pero NO el tiempo de ejecución: ${tErr.message}\n(Falta ejecutar mant_tiempo_ejecucion.sql en Supabase).`);
      }

      fetchHistoryRecords();
      cargarOrdenesPlanAbiertas();
      setPreventivoModalFeedback('¡Ejecución de mantenimiento preventivo guardada exitosamente!');
      setTimeout(() => {
        setPreventivoModalFeedback(null);
        setExecutingPreventivo(null);
        setExecutingPreventivoForm(null);
      }, 1200);
    } catch (err) {
      console.warn('Error guardando ejecución en Supabase:', err);
      setPreventivoModalFeedback('Guardado localmente. (Error sincronizando con Supabase)');
      setTimeout(() => {
        setPreventivoModalFeedback(null);
      }, 2500);
    } finally {
      setSavingPreventivoModal(false);
    }
  };

  // Handler to update Correctivo Status from portal or table
  const handleUpdateCorrectivoStatus = async (correctivoId: number | string, newStatus: 'Abierta' | 'En Proceso' | 'Resuelta') => {
    const updated = correctiveRecords.map(c => {
      if (c.id === correctivoId) {
        return { ...c, estado: newStatus };
      }
      return c;
    });
    setCorrectiveRecords(updated);

    const found = updated.find(c => c.id === correctivoId);
    if (found) {
      const dbStatus = newStatus === 'Resuelta' ? 'cerrada' : newStatus === 'En Proceso' ? 'en_proceso' : 'abierta';
      const previoCorr = correctiveRecords.find(c => c.id === correctivoId);
      const fechaCierreVal = newStatus === 'Resuelta'
        ? (previoCorr?.estado === 'Resuelta' && previoCorr.fecha_cierre ? previoCorr.fecha_cierre : getLocalDatetimeString().replace('T', ' '))
        : null;

      // Update LocalStorage
      if (typeof window !== 'undefined') {
        try {
          const corrSaved = localStorage.getItem('firplak_correctivos_records');
          let corrList: any[] = corrSaved ? JSON.parse(corrSaved) : [];
          if (!Array.isArray(corrList)) corrList = [];
          const idx = corrList.findIndex((c: any) => c && (c.codigo === found.codigo || c.id === found.id));
          if (idx >= 0) {
            corrList[idx] = { ...corrList[idx], estado: newStatus, fecha_cierre: fechaCierreVal };
          } else {
            corrList.push({ ...found, estado: newStatus, fecha_cierre: fechaCierreVal });
          }
          localStorage.setItem('firplak_correctivos_records', JSON.stringify(corrList));

          const tpmSaved = localStorage.getItem('firplak_tarjetas_tpm_records');
          if (tpmSaved) {
            let tpmList = JSON.parse(tpmSaved);
            if (Array.isArray(tpmList)) {
              tpmList = tpmList.map((t: any) => {
                if (t && (t.codigo === found.codigo || t.id === found.id)) {
                  return { ...t, estado: dbStatus, fecha_cierre: fechaCierreVal };
                }
                return t;
              });
              localStorage.setItem('firplak_tarjetas_tpm_records', JSON.stringify(tpmList));
            }
          }
        } catch (lsErr) {}
      }

      setSaveFeedback(prev => ({ ...prev, [`corr_${correctivoId}`]: true }));
      try {
        // Update mantenimiento_ordenes
        await supabase
          .from('mantenimiento_ordenes')
          .update({ 
            estado: newStatus,
            accion_realizada: found.accion_tomada,
            fecha_cierre: fechaCierreVal
          })
          .eq('codigo', found.codigo);

        // Update tarjetas_falla_anomalia
        const tpmUpdate = { 
          estado: dbStatus,
          accion_correctiva: found.accion_tomada,
          fecha_cierre: fechaCierreVal
        };

        await Promise.allSettled([
          supabase.from('tarjetas_falla_anomalia').update(tpmUpdate).eq('codigo', found.codigo),
          supabase.from('tarjetas_falla_anomalia').update(tpmUpdate).eq('codigo_tarjeta', found.codigo),
          typeof correctivoId === 'number' && correctivoId < 1000000000
            ? supabase.from('tarjetas_falla_anomalia').update(tpmUpdate).eq('id', correctivoId)
            : Promise.resolve()
        ]);
      } catch (err) {
        console.warn('Error actualizando estado de correctivo en Supabase:', err);
      } finally {
        setTimeout(() => {
          setSaveFeedback(prev => ({ ...prev, [`corr_${correctivoId}`]: false }));
        }, 2000);
      }
    }
  };

  // Handler to assign / reassign technician to a Correctivo or TPM Card (only in Correctivo module)
  const handleAssignTechToCorrectivo = async (correctivoId: number | string, newTechName: string, newTechId?: number | null) => {
    const isUnassigned = !newTechName || newTechName === 'Sin asignar' || newTechName === 'Por asignar';
    const finalTechName = isUnassigned ? 'Sin asignar' : newTechName;

    const updated = correctiveRecords.map(c => {
      if (c.id === correctivoId) {
        return { ...c, tecnico_asignado: finalTechName };
      }
      return c;
    });
    setCorrectiveRecords(updated);

    const found = updated.find(c => c.id === correctivoId);
    if (found) {
      // 1. Update localStorage immediately
      if (typeof window !== 'undefined') {
        try {
          const corrSaved = localStorage.getItem('firplak_correctivos_records');
          let corrList: any[] = corrSaved ? JSON.parse(corrSaved) : [];
          if (!Array.isArray(corrList)) corrList = [];
          const idx = corrList.findIndex((c: any) => c && (c.codigo === found.codigo || c.id === found.id));
          if (idx >= 0) {
            corrList[idx] = { ...corrList[idx], ...found, tecnico_asignado: finalTechName };
          } else {
            corrList.push({ ...found, tecnico_asignado: finalTechName });
          }
          localStorage.setItem('firplak_correctivos_records', JSON.stringify(corrList));

          const tpmSaved = localStorage.getItem('firplak_tarjetas_tpm_records');
          if (tpmSaved) {
            let tpmList = JSON.parse(tpmSaved);
            if (Array.isArray(tpmList)) {
              tpmList = tpmList.map((t: any) => {
                if (t && (t.codigo === found.codigo || t.id === found.id)) {
                  return {
                    ...t,
                    tecnico_asignado: finalTechName,
                    responsable_tecnico: finalTechName
                  };
                }
                return t;
              });
              localStorage.setItem('firplak_tarjetas_tpm_records', JSON.stringify(tpmList));
            }
          }
        } catch (lsErr) {}
      }

      setSaveFeedback(prev => ({ ...prev, [`corr_tech_${correctivoId}`]: true }));
      try {
        const techIdToSave = !isUnassigned && newTechId !== undefined && newTechId !== null ? newTechId : null;

        // 1. Update or Insert in mantenimiento_ordenes
        // limit(1) y no maybeSingle(): con códigos repetidos maybeSingle() falla, se tomaba como "no existe" y cada
        // guardado insertaba OTRA copia (CORR-43 llegó a 7 filas, 10/12/2026). Si la consulta falla, no se inserta.
        const { data: filasOrd, error: errOrd } = await supabase
          .from('mantenimiento_ordenes')
          .select('id')
          .eq('codigo', found.codigo)
          .limit(1);
        if (errOrd) throw new Error(errOrd.message);
        const existingOrd = filasOrd?.[0] || null;

        if (existingOrd) {
          await supabase
            .from('mantenimiento_ordenes')
            .update({
              id_tecnico: techIdToSave,
              tecnico_nombre: isUnassigned ? null : finalTechName
            })
            .eq('codigo', found.codigo);
        } else {
          await supabase.from('mantenimiento_ordenes').insert([{
            codigo: found.codigo,
            origen: found.origen === 'Tarjeta TPM' ? 'TARJETA_TPM' : 'CORRECTIVO_DIRECTO',
            tipo_orden: 'CORRECTIVO',
            titulo: `[Correctivo] ${found.sintoma}`,
            maquina: found.maquina,
            planta: found.planta,
            id_tecnico: techIdToSave,
            tecnico_nombre: isUnassigned ? null : finalTechName,
            turno: 'General',
            prioridad: found.prioridad,
            estado: found.estado,
            fecha_programada: found.fecha_limite || new Date().toISOString().slice(0, 10),
            duracion_estimada_min: 30, // estimado por defecto de correctivos/TPM (28/11/2026)
            sintoma_falla: found.sintoma,
            accion_realizada: found.accion_tomada || null,
            fotos_antes: found.fotos || []
          }]);
        }

        // 2. Update tarjetas_falla_anomalia by all possible identifiers
        const tpmUpdatePayload = {
          tecnico_asignado: isUnassigned ? null : finalTechName,
          responsable_tecnico: isUnassigned ? null : finalTechName
        };

        await Promise.allSettled([
          supabase.from('tarjetas_falla_anomalia').update(tpmUpdatePayload).eq('codigo', found.codigo),
          supabase.from('tarjetas_falla_anomalia').update(tpmUpdatePayload).eq('codigo_tarjeta', found.codigo),
          typeof correctivoId === 'number' && correctivoId < 1000000000
            ? supabase.from('tarjetas_falla_anomalia').update(tpmUpdatePayload).eq('id', correctivoId)
            : Promise.resolve()
        ]);
      } catch (err) {
        console.warn('Error reasignando técnico en Supabase:', err);
      } finally {
        setTimeout(() => {
          setSaveFeedback(prev => ({ ...prev, [`corr_tech_${correctivoId}`]: false }));
        }, 2000);
      }
    }
  };

  // Handler to assign / reassign technician to an order in History / Órdenes de Trabajo view
  const handleAssignTechToHistoryRecord = async (
    record: HistoryRecord,
    newTechName: string,
    newTechId?: number | null
  ) => {
    const isUnassigned = !newTechName || newTechName === 'Sin asignar' || newTechName === 'Por asignar';
    const finalTechName = isUnassigned ? 'Sin asignar' : newTechName;

    let finalTechId = newTechId;
    if (finalTechId === undefined) {
      const matched = technicians.find(t => t.name === finalTechName);
      finalTechId = matched ? matched.id : null;
    }
    if (isUnassigned) finalTechId = null;

    const recordCode = record.codigo || record['CODIGO'] || (record.id ? String(record.id) : '');
    const feedbackKey = `hist_tech_${recordCode || record.id}`;

    // 1. Update historyRows state
    setHistoryRows(prev =>
      prev.map(r => {
        const rCode = r.codigo || r['CODIGO'] || (r.id ? String(r.id) : '');
        if ((recordCode && rCode === recordCode) || (record.id && r.id === record.id)) {
          return {
            ...r,
            'TECNICO': finalTechName,
            tecnico_asignado: finalTechName,
            tecnico_nombre: isUnassigned ? null : finalTechName,
            id_tecnico: finalTechId
          };
        }
        return r;
      })
    );

    // 2. If viewingHistoryRecord is open, update it
    setViewingHistoryRecord(prev => {
      if (!prev) return null;
      const prevCode = prev.codigo || prev['CODIGO'] || (prev.id ? String(prev.id) : '');
      if ((recordCode && prevCode === recordCode) || (record.id && prev.id === record.id)) {
        return {
          ...prev,
          'TECNICO': finalTechName,
          tecnico_asignado: finalTechName,
          tecnico_nombre: isUnassigned ? null : finalTechName,
          id_tecnico: finalTechId
        };
      }
      return prev;
    });

    // 3. Also update correctiveRecords state if matching
    setCorrectiveRecords(prev =>
      prev.map(c => {
        if (c.codigo === recordCode || c.id === record.id) {
          return { ...c, tecnico_asignado: finalTechName };
        }
        return c;
      })
    );

    // 4. Update localStorage
    if (typeof window !== 'undefined') {
      try {
        const corrSaved = localStorage.getItem('firplak_correctivos_records');
        if (corrSaved) {
          let corrList = JSON.parse(corrSaved);
          if (Array.isArray(corrList)) {
            corrList = corrList.map((c: any) => {
              if (c && (c.codigo === recordCode || c.id === record.id)) {
                return { ...c, tecnico_asignado: finalTechName };
              }
              return c;
            });
            localStorage.setItem('firplak_correctivos_records', JSON.stringify(corrList));
          }
        }

        const tpmSaved = localStorage.getItem('firplak_tarjetas_tpm_records');
        if (tpmSaved) {
          let tpmList = JSON.parse(tpmSaved);
          if (Array.isArray(tpmList)) {
            tpmList = tpmList.map((t: any) => {
              if (t && (t.codigo === recordCode || t.codigo_tarjeta === recordCode || t.id === record.id)) {
                return {
                  ...t,
                  tecnico_asignado: finalTechName,
                  responsable_tecnico: finalTechName
                };
              }
              return t;
            });
            localStorage.setItem('firplak_tarjetas_tpm_records', JSON.stringify(tpmList));
          }
        }
      } catch (e) {}
    }

    // 5. Update in Supabase
    setSaveFeedback(prev => ({ ...prev, [feedbackKey]: true }));
    try {
      const techIdToSave = !isUnassigned && finalTechId !== undefined && finalTechId !== null ? finalTechId : null;

      let query = supabase.from('mantenimiento_ordenes').select('id');
      if (recordCode) {
        query = query.eq('codigo', recordCode);
      } else if (record.id) {
        query = query.eq('id', record.id);
      }
      // limit(1): con códigos repetidos maybeSingle() fallaba y se insertaba otra copia (10/12/2026)
      const { data: filasOrd, error: errOrd } = await query.limit(1);
      if (errOrd) throw new Error(errOrd.message);
      const existingOrd = filasOrd?.[0] || null;

      if (existingOrd) {
        await supabase
          .from('mantenimiento_ordenes')
          .update({
            id_tecnico: techIdToSave,
            tecnico_nombre: isUnassigned ? null : finalTechName
          })
          .eq('id', existingOrd.id);
      } else if (recordCode) {
        await supabase.from('mantenimiento_ordenes').insert([{
          codigo: recordCode,
          origen: (record.origen || record.tipo || '').toUpperCase().includes('TPM') ? 'TARJETA_TPM' : 'CORRECTIVO_DIRECTO',
          tipo_orden: (record.tipo || record.origen || 'CORRECTIVO').toUpperCase(),
          titulo: record['Título'] || record.titulo || record.sintoma || 'Orden de Trabajo',
          maquina: record.maquina || record.nombre_maquina || '',
          planta: record.planta || '',
          id_tecnico: techIdToSave,
          tecnico_nombre: isUnassigned ? null : finalTechName,
          turno: record.turno || 'General',
          prioridad: record.prioridad || 'Media',
          estado: record['ESTADO'] || record.estado || 'Abierta',
          fecha_programada: record.fecha_limite || record.fecha_programada || new Date().toISOString().slice(0, 10),
          duracion_estimada_min: 30, // estimado por defecto de correctivos/TPM (28/11/2026)
          sintoma_falla: record.sintoma || record['Título'] || record.titulo || '',
          accion_realizada: record['COMENTARIO DE EJECUCION'] || record.accion_realizada || null,
          fotos_antes: Array.isArray(record.fotos) ? record.fotos : []
        }]);
      }

      const tpmUpdatePayload = {
        tecnico_asignado: isUnassigned ? null : finalTechName,
        responsable_tecnico: isUnassigned ? null : finalTechName
      };

      const tpmPromises = [];
      if (recordCode) {
        tpmPromises.push(supabase.from('tarjetas_falla_anomalia').update(tpmUpdatePayload).eq('codigo', recordCode));
        tpmPromises.push(supabase.from('tarjetas_falla_anomalia').update(tpmUpdatePayload).eq('codigo_tarjeta', recordCode));
      }
      if (typeof record.id === 'number' && record.id < 1000000000) {
        tpmPromises.push(supabase.from('tarjetas_falla_anomalia').update(tpmUpdatePayload).eq('id', record.id));
      }
      if (tpmPromises.length > 0) {
        await Promise.allSettled(tpmPromises);
      }
    } catch (err) {
      console.warn('Error reasignando técnico en historial OT:', err);
    } finally {
      setTimeout(() => {
        setSaveFeedback(prev => ({ ...prev, [feedbackKey]: false }));
      }, 2000);
    }
  };

  // Handler to update Correctivo Action / Observations from portal
  const handleUpdateCorrectivoAction = async (correctivoId: number | string, newAction: string) => {
    const updated = correctiveRecords.map(c => {
      if (c.id === correctivoId) {
        return { ...c, accion_tomada: newAction };
      }
      return c;
    });
    setCorrectiveRecords(updated);

    const found = updated.find(c => c.id === correctivoId);
    if (found) {
      if (typeof window !== 'undefined') {
        try {
          const corrSaved = localStorage.getItem('firplak_correctivos_records');
          let corrList: any[] = corrSaved ? JSON.parse(corrSaved) : [];
          if (!Array.isArray(corrList)) corrList = [];
          const idx = corrList.findIndex((c: any) => c && (c.codigo === found.codigo || c.id === found.id));
          if (idx >= 0) {
            corrList[idx] = { ...corrList[idx], accion_tomada: newAction };
          } else {
            corrList.push({ ...found, accion_tomada: newAction });
          }
          localStorage.setItem('firplak_correctivos_records', JSON.stringify(corrList));
        } catch (lsErr) {}
      }

      setSaveFeedback(prev => ({ ...prev, [`corr_${correctivoId}`]: true }));
      try {
        await supabase
          .from('mantenimiento_ordenes')
          .update({ accion_realizada: newAction })
          .eq('codigo', found.codigo);

        await Promise.allSettled([
          supabase.from('tarjetas_falla_anomalia').update({ accion_correctiva: newAction }).eq('codigo', found.codigo),
          supabase.from('tarjetas_falla_anomalia').update({ accion_correctiva: newAction }).eq('codigo_tarjeta', found.codigo),
          typeof correctivoId === 'number' && correctivoId < 1000000000
            ? supabase.from('tarjetas_falla_anomalia').update({ accion_correctiva: newAction }).eq('id', correctivoId)
            : Promise.resolve()
        ]);
      } catch (err) {
        console.warn('Error actualizando acción correctiva en Supabase:', err);
      } finally {
        setTimeout(() => {
          setSaveFeedback(prev => ({ ...prev, [`corr_${correctivoId}`]: false }));
        }, 2000);
      }
    }
  };

  // Edit Technician Handlers
  const handleOpenEditTech = (tech: Technician) => {
    const currentPlantas = parseTechPlantas(tech.planta || tech.especialidad, plantasNomenclatura);
    setEditingTech({
      ...tech,
      plantas: currentPlantas,
      planta: currentPlantas.join(', ')
    });
    setShowEditTechModal(true);
  };

  const handleSaveTechEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTech) return;

    const isInactive = editingTech.turno === 'INACTIVO';
    const plantasArray = editingTech.plantas && editingTech.plantas.length > 0
      ? editingTech.plantas
      : (editingTech.planta ? parseTechPlantas(editingTech.planta, plantasNomenclatura) : ['MS']);
    const plantasStr = plantasArray.join(', ');

    const updatedTech: Technician = {
      ...editingTech,
      plantas: plantasArray,
      planta: plantasStr,
      especialidad: plantasStr,
      activo: !isInactive
    };

    const updatedTechs = technicians.map(t => (t.id === editingTech.id ? updatedTech : t));
    persistState(tasks, updatedTechs);
    setShowEditTechModal(false);

    try {
      const updatePayload: any = {
        nombre: updatedTech.name,
        documento: updatedTech.documento,
        modalidad_operativa: updatedTech.turno,
        especialidad: plantasStr,
        capacidad_horas: updatedTech.capacity,
        ejecutor: normalizarEjecutor(updatedTech.ejecutor),
        activo: !isInactive
      };

      let { error } = await supabase.from('mantenimiento_tecnicos').update(updatePayload).eq('id', editingTech.id);
      if (error && error.message.includes('modalidad_operativa')) {
        delete updatePayload.modalidad_operativa;
        const fallbackRes = await supabase.from('mantenimiento_tecnicos').update(updatePayload).eq('id', editingTech.id);
        error = fallbackRes.error;
      }

      if (error) {
        console.error('Error actualizando técnico en Supabase:', error);
        alert(`No se guardó el técnico en la base de datos: ${error.message}`);
      }
    } catch (err) {
      console.warn('Error actualizando técnico en Supabase:', err);
    }

    setEditingTech(null);
  };

  // System Settings Handler
  const handleSaveSystemSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    localStorage.setItem('techflow_system_settings', JSON.stringify(systemSettings));
    setSystemSavedFeedback(true);

    try {
      await supabase.from('mantenimiento_configuracion').upsert({
        id: 1,
        capacidad_base_horas: systemSettings.baseCapacity,
        margen_sobrecarga_pct: systemSettings.defaultOverloadMargin,
        umbral_alerta_pct: systemSettings.warningThresholdPercent,
        modo_turnos: systemSettings.turnoMode
      });
    } catch (err) {
      console.warn('Error guardando configuración en Supabase:', err);
    }

    setTimeout(() => setSystemSavedFeedback(false), 3000);
  };

  // Máquinas y Equipos Handlers (Creación, Edición y Guardado en Supabase)
  const resetMachineForm = () => {
    setMachineFormData({
      nombre_equipo: '',
      nombre_alterno: '',
      codigo_equipo: '',
      activo_fijo: '',
      tipo: '',
      estado: 'ACTIVO',
      marca: '',
      modelo: '',
      caracteristicas: '',
      fecha_compra: '',
      fecha_instalacion: '',
      valor_compra: '',
      valor_nuevo: '',
      planta: uniqueMaquinasPlantas[0] || 'Mármol Sintético',
      proceso: '',
      clasificacion: '',
      criticidad: '',
      bodega: '',
      factura: '',
      fotos: '',
      planos: '',
      manuales: '',
      estandares: '',
      proveedor_nombre: '',
      proveedor_contacto: '',
      proveedor_telefono: '',
      proveedor_email: '',
      notas: ''
    });
    setEditingMachineId(null);
    setMachineFormTab('general');
    if (machineFileInputRef.current) {
      machineFileInputRef.current.value = '';
    }
    if (machineCameraInputRef.current) {
      machineCameraInputRef.current.value = '';
    }
  };

  const getMachinePhotosList = (fotosStr?: string): string[] => {
    if (!fotosStr) return [];
    if (fotosStr.trim().startsWith('[')) {
      try {
        const parsed = JSON.parse(fotosStr);
        if (Array.isArray(parsed)) return parsed.filter(Boolean);
      } catch {}
    }
    return fotosStr.split(',').map(s => s.trim()).filter(Boolean);
  };

  const currentMachinePhotos = useMemo(() => getMachinePhotosList(machineFormData.fotos), [machineFormData.fotos]);

  const handleMachinePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const currentPhotos = getMachinePhotosList(machineFormData.fotos);
    if (currentPhotos.length >= 5) {
      alert('Ya has alcanzado el límite máximo de 5 fotos o archivos adjuntos.');
      if (e.target) e.target.value = '';
      return;
    }

    const availableSlots = 5 - currentPhotos.length;
    const filesToUpload = Array.from(files).slice(0, availableSlots);

    if (files.length > availableSlots) {
      alert(`Solo se procesarán ${availableSlots} archivo(s) para no exceder el límite máximo de 5.`);
    }

    setUploadingMachinePhoto(true);
    try {
      const newUrls: string[] = [];

      for (const file of filesToUpload) {
        if (file.size > 15 * 1024 * 1024) {
          alert(`El archivo "${file.name}" supera el tamaño máximo permitido de 15MB.`);
          continue;
        }

        const cleanFileName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
        const randomSuffix = Math.random().toString(36).substring(2, 7);
        const fileName = `maquinas/${Date.now()}_${randomSuffix}_${cleanFileName}`;

        const { data: uploadData, error: uploadError } = await supabase.storage
          .from('fichas-media')
          .upload(fileName, file, {
            cacheControl: '3600',
            upsert: true
          });

        if (uploadError) {
          console.warn('Error subiendo a Supabase Storage (fichas-media), usando base64 fallback:', uploadError);
          const base64 = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result as string);
            reader.readAsDataURL(file);
          });
          if (base64) newUrls.push(base64);
        } else {
          const { data: urlData } = supabase.storage.from('fichas-media').getPublicUrl(fileName);
          if (urlData?.publicUrl) {
            newUrls.push(urlData.publicUrl);
          }
        }
      }

      if (newUrls.length > 0) {
        const updatedPhotos = [...currentPhotos, ...newUrls].slice(0, 5);
        setMachineFormData(prev => ({
          ...prev,
          fotos: updatedPhotos.join(', ')
        }));
      }
    } catch (err: any) {
      console.error('Error procesando archivos adjuntos de máquina:', err);
      alert('Ocurrió un error al procesar las fotos o archivos adjuntos.');
    } finally {
      setUploadingMachinePhoto(false);
      if (machineFileInputRef.current) {
        machineFileInputRef.current.value = '';
      }
      if (machineCameraInputRef.current) {
        machineCameraInputRef.current.value = '';
      }
    }
  };

  const handleCaptureMachineCamera = async (dataUrl: string) => {
    const currentPhotos = getMachinePhotosList(machineFormData.fotos);
    if (currentPhotos.length >= 5) {
      alert('Ya has alcanzado el límite máximo de 5 fotos o archivos adjuntos.');
      setShowMachineLiveCamera(false);
      return;
    }

    setUploadingMachinePhoto(true);
    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const fileName = `maquinas/cam_${Date.now()}_${Math.random().toString(36).substring(2, 7)}.jpg`;

      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('fichas-media')
        .upload(fileName, blob, {
          contentType: 'image/jpeg',
          cacheControl: '3600',
          upsert: true
        });

      let finalUrl = dataUrl;
      if (!uploadError) {
        const { data: urlData } = supabase.storage.from('fichas-media').getPublicUrl(fileName);
        if (urlData?.publicUrl) {
          finalUrl = urlData.publicUrl;
        }
      }

      const updatedPhotos = [...currentPhotos, finalUrl].slice(0, 5);
      setMachineFormData(prev => ({
        ...prev,
        fotos: updatedPhotos.join(', ')
      }));
    } catch (err) {
      console.error('Error guardando foto de cámara:', err);
      const updatedPhotos = [...currentPhotos, dataUrl].slice(0, 5);
      setMachineFormData(prev => ({
        ...prev,
        fotos: updatedPhotos.join(', ')
      }));
    } finally {
      setUploadingMachinePhoto(false);
      setShowMachineLiveCamera(false);
    }
  };

  const handleRemoveMachinePhoto = (indexToRemove: number) => {
    const currentPhotos = getMachinePhotosList(machineFormData.fotos);
    const updatedPhotos = currentPhotos.filter((_, idx) => idx !== indexToRemove);
    setMachineFormData(prev => ({
      ...prev,
      fotos: updatedPhotos.join(', ')
    }));
  };

  const handleSetPrimaryMachinePhoto = (indexToPrimary: number) => {
    const currentPhotos = getMachinePhotosList(machineFormData.fotos);
    if (indexToPrimary <= 0 || indexToPrimary >= currentPhotos.length) return;
    const target = currentPhotos[indexToPrimary];
    const rest = currentPhotos.filter((_, idx) => idx !== indexToPrimary);
    const updatedPhotos = [target, ...rest];
    setMachineFormData(prev => ({
      ...prev,
      fotos: updatedPhotos.join(', ')
    }));
  };

  // Helper to calculate the next consecutive code and identify gaps for machines
  const getNextMachineConsecutiveInfo = () => {
    let maxNum = 0;
    const existingNums = new Set<number>();

    maquinasCatalogo.forEach(m => {
      const codeStr = (m.codigo_equipo || '').trim();
      if (codeStr) {
        const match = codeStr.match(/(\d+)/);
        if (match) {
          const num = parseInt(match[1], 10);
          if (!isNaN(num) && num > 0 && num < 100000) {
            existingNums.add(num);
            if (num > maxNum) maxNum = num;
          }
        }
      }
    });

    const nextMax = maxNum > 0 ? maxNum + 1 : 1;
    const nextMaxCode = String(nextMax).padStart(4, '0');

    // Find gaps in sequence between 1 and maxNum
    const gaps: number[] = [];
    if (maxNum > 1) {
      for (let i = 1; i < maxNum; i++) {
        if (!existingNums.has(i)) {
          gaps.push(i);
        }
      }
    }

    const firstGap = gaps.length > 0 ? gaps[0] : null;
    const firstGapCode = firstGap ? String(firstGap).padStart(4, '0') : null;

    return {
      maxNum,
      nextMaxCode,
      gaps,
      firstGapCode,
      totalGaps: gaps.length
    };
  };

  const handleOpenCreateMachine = () => {
    if (!puedeEditarMaquinas) return;
    resetMachineForm();
    const { firstGapCode, nextMaxCode } = getNextMachineConsecutiveInfo();
    const suggestedCode = firstGapCode || nextMaxCode;
    setMachineFormData(prev => ({
      ...prev,
      codigo_equipo: suggestedCode
    }));
    setMachineFormMode('create');
    setShowMachineFormModal(true);
  };

  const handleOpenEditMachine = (m: any) => {
    if (!puedeEditarMaquinas) return;
    if (!m) return;
    setEditingMachineId(m.id);
    setMachineFormMode('edit');
    setMachineFormTab('general');

    let initialEstado = 'ACTIVO';
    const rawEst = (m.estado || '').trim().toUpperCase();
    if (rawEst.includes('BAJA') || rawEst.includes('OBSOLET')) {
      initialEstado = 'DE BAJA / OBSOLETO';
    } else if (rawEst.includes('INACTIVO') || rawEst.includes('INACTIVA') || rawEst.includes('FUERA')) {
      initialEstado = 'INACTIVO';
    } else {
      initialEstado = 'ACTIVO';
    }

    setMachineFormData({
      nombre_equipo: m.nombre_equipo || '',
      nombre_alterno: m.nombre_alterno || '',
      codigo_equipo: m.codigo_equipo || '',
      activo_fijo: m.activo_fijo || '',
      tipo: m.tipo || '',
      estado: initialEstado,
      marca: m.marca || '',
      modelo: m.modelo || '',
      caracteristicas: m.caracteristicas || '',
      fecha_compra: m.fecha_compra || '',
      fecha_instalacion: m.fecha_instalacion || '',
      valor_compra: m.valor_compra ? String(m.valor_compra) : '',
      valor_nuevo: m.valor_nuevo ? String(m.valor_nuevo) : '',
      planta: m.planta || 'Mármol Sintético',
      proceso: m.proceso || '',
      clasificacion: m.clasificacion || '',
      criticidad: m.criticidad || '',
      bodega: m.bodega || '',
      factura: m.factura || '',
      fotos: m.fotos || '',
      planos: m.planos || '',
      manuales: m.manuales || '',
      estandares: m.estandares || '',
      proveedor_nombre: m.proveedor_nombre || '',
      proveedor_contacto: m.proveedor_contacto || '',
      proveedor_telefono: m.proveedor_telefono || '',
      proveedor_email: m.proveedor_email || '',
      notas: m.notas || ''
    });
    // La edición se hace en la misma ficha (modo edición), no en otra ventana
    setSelectedMachineModal(m);
    setEditandoFicha(true);
  };

  // Ficha de la máquina: cada dato se ve como valor y, en modo edición, como campo dentro de la misma caja
  type CampoFicha = keyof typeof machineFormData;
  const fichaInputCls = 'w-full mt-0.5 px-2 py-1.5 bg-white border border-amber-300 rounded-lg text-xs font-semibold text-[#324354] focus:outline-none focus:ring-2 focus:ring-amber-200';
  const setCampoFicha = (k: CampoFicha) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setMachineFormData(prev => ({ ...prev, [k]: e.target.value }));
  const fichaCaja = (label: string, vista: React.ReactNode, edicion: React.ReactNode, fondo = 'bg-[#F6F3EE]', clase = '') => (
    <div className={`p-3 rounded-xl border min-w-0 ${editandoFicha ? 'bg-amber-50/40 border-amber-200' : `${fondo} border-gray-200`} ${clase}`}>
      <span className="text-gray-400 font-bold block text-[10px] uppercase mb-0.5">{label}</span>
      {editandoFicha ? edicion : vista}
    </div>
  );
  const fichaValor = (v: any, vacio = 'Sin registro') => (
    <strong className="text-[#324354] text-xs sm:text-sm block break-words">{v !== null && v !== undefined && String(v).trim() !== '' ? String(v) : vacio}</strong>
  );
  const fichaTexto = (label: string, k: CampoFicha, opts: { tipo?: string; vista?: React.ReactNode; vacio?: string; fondo?: string; clase?: string } = {}) =>
    fichaCaja(
      label,
      opts.vista ?? fichaValor(selectedMachineModal?.[k], opts.vacio),
      <input
        type={opts.tipo || 'text'}
        value={opts.tipo === 'date' ? String(machineFormData[k] || '').slice(0, 10) : String(machineFormData[k] ?? '')}
        onChange={setCampoFicha(k)}
        className={fichaInputCls}
      />,
      opts.fondo,
      opts.clase
    );
  // Solo las direcciones web se vuelven enlace; hay fichas con "Si" / "No" en estos campos
  const fichaEnlace = (url?: string | null) =>
    url && /^https?:\/\//i.test(String(url).trim())
      ? <a href={String(url).trim()} target="_blank" rel="noreferrer" className="text-xs font-bold text-blue-700 hover:underline break-all">{String(url).trim()}</a>
      : fichaValor(url);

  const handleSaveMachineSubmit = async (e: React.FormEvent) => {
    if (!puedeEditarMaquinas) { e.preventDefault(); return; }
    e.preventDefault();
    if (!machineFormData.nombre_equipo.trim()) {
      alert('El nombre del equipo o máquina es obligatorio.');
      return;
    }

    setSavingMachine(true);
    try {
      const payload: any = {
        nombre_equipo: machineFormData.nombre_equipo.trim(),
        nombre_alterno: machineFormData.nombre_alterno.trim() || null,
        codigo_equipo: machineFormData.codigo_equipo.trim().toUpperCase() || null,
        activo_fijo: machineFormData.activo_fijo.trim() || null,
        tipo: machineFormData.tipo.trim() || null,
        estado: machineFormData.estado || 'ACTIVO',
        marca: machineFormData.marca.trim() || null,
        modelo: machineFormData.modelo.trim() || null,
        caracteristicas: machineFormData.caracteristicas.trim() || null,
        fecha_compra: machineFormData.fecha_compra || null,
        fecha_instalacion: machineFormData.fecha_instalacion || null,
        valor_compra: machineFormData.valor_compra ? parseFloat(machineFormData.valor_compra) : null,
        valor_nuevo: machineFormData.valor_nuevo ? parseFloat(machineFormData.valor_nuevo) : null,
        planta: machineFormData.planta || null,
        proceso: machineFormData.proceso.trim() || null,
        clasificacion: machineFormData.clasificacion || null,
        criticidad: machineFormData.criticidad || null,
        bodega: machineFormData.bodega.trim() || null,
        factura: machineFormData.factura.trim() || null,
        fotos: machineFormData.fotos.trim() || null,
        planos: machineFormData.planos.trim() || null,
        manuales: machineFormData.manuales.trim() || null,
        estandares: machineFormData.estandares.trim() || null,
        proveedor_nombre: machineFormData.proveedor_nombre.trim() || null,
        proveedor_contacto: machineFormData.proveedor_contacto.trim() || null,
        proveedor_telefono: machineFormData.proveedor_telefono.trim() || null,
        proveedor_email: machineFormData.proveedor_email.trim() || null,
        notas: machineFormData.notas.trim() || null
      };

      if (machineFormMode === 'create') {
        let { data, error } = await supabase
          .from('mantenimiento_maquinas_equipos')
          .insert(payload)
          .select();

        if (error) {
          const fallback = await supabase
            .from('maquinas_equipos')
            .insert(payload)
            .select();
          if (!fallback.error) {
            data = fallback.data;
            error = null;
          }
        }

        if (error) throw error;
        const newRecord = (data && data[0]) ? data[0] : { ...payload, id: Date.now() };
        setMaquinasCatalogo(prev => [newRecord, ...prev]);
        setSelectedMachineModal(newRecord);
        alert('¡Máquina o equipo creado exitosamente en Supabase!');
      } else if (machineFormMode === 'edit' && editingMachineId) {
        const targetId = editingMachineId;
        const numId = Number(targetId);

        const { data, error } = await supabase
          .from('mantenimiento_maquinas_equipos')
          .update(payload)
          .eq('id', isNaN(numId) ? targetId : numId)
          .select();

        if (error) throw error;
        // Sin filas devueltas = la base no cambió nada (registro inexistente o sin permiso de edición)
        if (!data || data.length === 0) {
          throw new Error(`la base de datos no actualizó la ficha #${targetId}. Verifica que tu usuario tenga permiso para editar máquinas.`);
        }

        // Lo que quedó guardado en la base es lo que se muestra
        const updatedRecord = data[0];
        setMaquinasCatalogo(prev => prev.map(m => (String(m.id) === String(targetId) ? { ...m, ...updatedRecord } : m)));
        if (selectedMachineModal && String(selectedMachineModal.id) === String(targetId)) {
          setSelectedMachineModal(prev => (prev ? { ...prev, ...updatedRecord } : updatedRecord));
        }

        alert(`¡Ficha técnica actualizada correctamente! Estado guardado: ${updatedRecord.estado || '—'}`);
      }

      setShowMachineFormModal(false);
      setEditandoFicha(false);
      resetMachineForm();
    } catch (err: any) {
      console.error('Error guardando máquina en Supabase:', err);
      alert('Error al guardar la máquina: ' + (err.message || 'Error desconocido'));
    } finally {
      setSavingMachine(false);
    }
  };

  const handleRequestDeleteMachine = (m: any) => {
    if (!puedeEditarMaquinas) return;
    if (!m) return;
    setMachineToDelete({
      id: m.id,
      nombre: m.nombre_equipo || 'Equipo sin nombre',
      codigo: m.codigo_equipo || '',
      planta: m.planta || ''
    });
  };

  const handleConfirmDeleteMachine = async () => {
    if (!puedeEditarMaquinas) return;
    if (!machineToDelete) return;
    const { id, nombre } = machineToDelete;

    setDeletingMachine(true);
    try {
      const { error } = await supabase
        .from('mantenimiento_maquinas_equipos')
        .delete()
        .eq('id', id);

      if (error) throw error;

      setMaquinasCatalogo(prev => prev.filter(m => m.id !== id));
      if (selectedMachineModal && selectedMachineModal.id === id) {
        setSelectedMachineModal(null);
      }
      setShowMachineFormModal(false);
      setMachineToDelete(null);
      alert(`¡La máquina "${nombre}" fue eliminada permanentemente de Supabase!`);
    } catch (err: any) {
      console.error('Error eliminando máquina en Supabase:', err);
      alert('Error al eliminar la máquina: ' + (err.message || 'Error desconocido'));
    } finally {
      setDeletingMachine(false);
    }
  };

  // Portal Login Handler
  const handlePortalLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const query = normalize(portalDocSearch);
    if (!query) return;

    const found = technicians.find(t =>
      (t.documento && normalize(t.documento) === query) ||
      t.id.toString() === query ||
      normalize(t.name).includes(query)
    );

    if (found) {
      setActiveTechId(found.id);
      sessionStorage.setItem('techflow_active_tech_id', found.id.toString());
      setPortalError('');
      setPortalDocSearch('');
    } else {
      setPortalError('No se encontró ningún técnico con esa identificación o ID.');
    }
  };

  // Memoized Planner Calculations
  const filteredTechs = useMemo(() => {
    if (!searchQuery.trim()) return technicians;
    const q = normalize(searchQuery);
    return technicians.filter(t =>
      normalize(t.name).includes(q) ||
      t.id.toString().includes(q) ||
      normalize(t.turno).includes(q)
    );
  }, [technicians, searchQuery]);

  const currentSelectedTech = useMemo(() => {
    return technicians.find(t => t.id === selectedTechId) || null;
  }, [technicians, selectedTechId]);

  const selectedTechTasks = useMemo(() => {
    if (!selectedTechId) return [];
    return tasks.filter(t => t.idtecs === selectedTechId && t.isDue);
  }, [tasks, selectedTechId]);

  const waitingTasks = useMemo(() => {
    return tasks.filter(t => t.idtecs === 9999 && t.activo !== false);
  }, [tasks]);

  const activeTasks = useMemo(() => {
    return tasks.filter(t => t.isDue && t.idtecs !== 9999);
  }, [tasks]);

  const conflictedTasks = useMemo(() => {
    return tasks.filter(t => t.errors.length > 0 && t.isDue);
  }, [tasks]);

  const hasOverload = useMemo(() => {
    return technicians.some(tech => {
      if (tech.id === 9999) return false;
      const totalHours = tasks
        .filter(t => t.idtecs === tech.id && t.isDue)
        .reduce((sum, t) => sum + t.durationHours, 0);
      return totalHours > getTechEffectiveCapacity(tech);
    });
  }, [technicians, tasks, systemSettings]);

  // Preventivo (PMP) Memoized Calculations & Filtered Data
  const plantOptions = useMemo(() => {
    return ['Todas', ...obtenerCodigosOficialesPlantas(plantasNomenclatura)];
  }, [plantasNomenclatura]);

  const frecuenciaOptions = useMemo(() => {
    const set = new Set<number>();
    tasks.forEach(t => { if (t.frecuencia) set.add(t.frecuencia); });
    return ['Todas', ...Array.from(set).sort((a, b) => a - b).map(f => `${f}d`)];
  }, [tasks]);

  const preventivoBase = useMemo(() => {
    const filtered = tasks.filter(task => {
      if (preventivoSearch.trim()) {
        const q = normalize(preventivoSearch);
        const matches =
          normalize(task.title).includes(q) ||
          normalize(task.code).includes(q) ||
          normalize(task.nomenclatura || '').includes(q) ||
          normalize(String(task.id)).includes(q) ||
          normalize(task.csvId).includes(q) ||
          normalize(task.maquina).includes(q) ||
          normalize(task.codigoMaquina || '').includes(q) ||
          normalize(task.detalle).includes(q) ||
          normalize(task.planta).includes(q);
        if (!matches) return false;
      }

      if (preventivoPlanta !== 'Todas') {
        const tPlantas = (task.plantas && task.plantas.length > 0)
          ? task.plantas
          : parseTechPlantas(task.planta, plantasNomenclatura);
        const selCode = obtenerCodigoPlanta(preventivoPlanta, plantasNomenclatura);
        const taskPlantCodes = tPlantas.map(tp => obtenerCodigoPlanta(tp, plantasNomenclatura));
        const singlePlantCode = obtenerCodigoPlanta(task.planta, plantasNomenclatura);
        const matchesSel = taskPlantCodes.includes(selCode) || singlePlantCode === selCode;
        if (!matchesSel) {
          return false;
        }
      }

      if (preventivoFrecuencia !== 'Todas') {
        const freqNum = parseInt(preventivoFrecuencia.replace('d', ''));
        if (task.frecuencia !== freqNum) return false;
      }

      if (preventivoTurno !== 'Todos') {
        const tInter = normalize(task.tipoIntervencion || '');
        const pTurno = normalize(preventivoTurno);
        if (!tInter.includes(pTurno) && !pTurno.includes(tInter)) return false;
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      let valA: any = '';
      let valB: any = '';

      switch (pmpSortField) {
        case 'id':
          valA = a.id || 0;
          valB = b.id || 0;
          break;
        case 'code':
          valA = (a.code || a.csvId || '').toLowerCase();
          valB = (b.code || b.csvId || '').toLowerCase();
          break;
        case 'nomenclatura':
          valA = (a.nomenclatura || '').toLowerCase();
          valB = (b.nomenclatura || '').toLowerCase();
          break;
        case 'title':
          valA = (a.title || '').toLowerCase();
          valB = (b.title || '').toLowerCase();
          break;
        case 'detalle':
          valA = (a.detalle || '').toLowerCase();
          valB = (b.detalle || '').toLowerCase();
          break;
        case 'planta':
        case 'plantas':
          valA = (a.plantas || parseTechPlantas(a.planta, plantasNomenclatura)).join(', ').toLowerCase();
          valB = (b.plantas || parseTechPlantas(b.planta, plantasNomenclatura)).join(', ').toLowerCase();
          break;
        case 'maquina':
          valA = `${a.codigoMaquina || ''} ${a.maquina || ''}`.toLowerCase();
          valB = `${b.codigoMaquina || ''} ${b.maquina || ''}`.toLowerCase();
          break;
        case 'frecuencia':
          valA = a.frecuencia || 0;
          valB = b.frecuencia || 0;
          break;
        case 'refFrecuencia':
          valA = a.refFrecuencia || 0;
          valB = b.refFrecuencia || 0;
          break;
        case 'durationMinutes':
          valA = a.durationMinutes || 0;
          valB = b.durationMinutes || 0;
          break;
        case 'tipoIntervencion':
          valA = (a.tipoIntervencion || '').toLowerCase();
          valB = (b.tipoIntervencion || '').toLowerCase();
          break;
        case 'tecnicos':
          valA = (a.plantas || parseTechPlantas(a.planta, plantasNomenclatura)).join(', ').toLowerCase();
          valB = (b.plantas || parseTechPlantas(b.planta, plantasNomenclatura)).join(', ').toLowerCase();
          break;
        case 'activo':
          valA = a.activo !== false ? 1 : 0;
          valB = b.activo !== false ? 1 : 0;
          break;
        default:
          valA = a.id || 0;
          valB = b.id || 0;
      }

      if (valA < valB) return pmpSortAsc ? -1 : 1;
      if (valA > valB) return pmpSortAsc ? 1 : -1;
      return 0;
    });
  }, [tasks, preventivoSearch, preventivoPlanta, preventivoFrecuencia, preventivoTurno, pmpSortField, pmpSortAsc]);

  // Filtros por columna estilo Excel (encabezado de la tabla de Preventivo) — 03/12/2026
  const plantasDePreventivo = (t: MaintenanceTask): string => {
    const lista = t.plantas && t.plantas.length > 0 ? t.plantas : parseTechPlantas(t.planta || t.especialidad, plantasNomenclatura);
    const activas = plantasNomenclatura.filter(p => p.activo !== false).length;
    if (!lista.length) return 'Sin asignar';
    return activas > 0 && lista.length >= activas ? 'Todas' : lista.join(', ');
  };
  const fcPrev = useFiltrosColumnas<MaintenanceTask>(preventivoBase, {
    id: t => `#${t.id}`,
    code: t => t.code || `PMP-${String(t.id).padStart(4, '0')}`,
    nomenclatura: t => computeNomenclatura(t.planta, t.tipoIntervencion, t.durationMinutes, t.nomenclatura || t.code, t.frecuencia, t.ejecutor),
    title: t => t.title || '',
    planta: t => obtenerCodigoPlanta(t.planta, plantasNomenclatura) || '',
    maquina: t => t.maquina || '',
    frecuencia: t => `${t.frecuencia}d`,
    refFrecuencia: t => `${t.refFrecuencia}d`,
    durationMinutes: t => `${t.durationMinutes}m`,
    tipoIntervencion: t => t.tipoIntervencion || 'Gen',
    plantas: plantasDePreventivo,
    activo: t => (t.activo !== false ? 'Activo' : 'Inactivo'),
  });
  const filteredPreventivoTasks = fcPrev.filtradas;
  const ordenPrev: OrdenColumna = pmpSortField === 'id' && pmpSortAsc ? null : { col: pmpSortField, dir: pmpSortAsc ? 'asc' : 'desc' };
  const onOrdenPrev = (o: OrdenColumna) => { if (!o) { setPmpSortField('id'); setPmpSortAsc(true); } else { setPmpSortField(o.col as PmpSortField); setPmpSortAsc(o.dir === 'asc'); } };

  // Próxima orden por plan (18/12/2026): la fecha de la OT abierta más temprana del plan, para ver el escalonado en la
  // tabla de Preventivo (el CONTADOR no lo refleja: se reinicia al generar). Rojo si está atrasada; verde si es futura.
  const proximaOrdenPorPlan = useMemo(() => {
    const hoyCol = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());
    const m = new Map<number, { fecha: string; atrasada: boolean }>();
    for (const o of ordenesPlanAbiertas) {
      const pid = o.id_plan_preventivo as number | null;
      const f = String(o.fecha_programada || '').slice(0, 10);
      if (!pid || !f) continue;
      const prev = m.get(pid);
      if (!prev || f < prev.fecha) m.set(pid, { fecha: f, atrasada: f < hoyCol });
    }
    return m;
  }, [ordenesPlanAbiertas]);

  // Active Technicians List memoized (avoids .filter in every row)
  const activeTechniciansList = useMemo(() => {
    return technicians.filter(t => t.id !== 9999 && t.name);
  }, [technicians]);

  // Pre-process & Index all History Records (resolves machines, pre-computes normalized search strings, formats dates once)
  const processedHistoryRecords = useMemo(() => {
    // Día (AAAA-MM-DD, hora Colombia) para filtrar por rango y textos de fecha para la búsqueda (24/11/2026, 24/11/26)
    const fmtDia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' });
    const diaDe = (t: number, raw: string) => {
      if (t && !isNaN(t)) return fmtDia.format(new Date(t));
      const m = String(raw || '').match(/^(\d{4}-\d{2}-\d{2})/);
      return m ? m[1] : '';
    };
    const textosFecha = (dia: string) => {
      if (!dia) return '';
      const [a, m, d] = dia.split('-');
      return `${d}/${m}/${a} ${d}/${m}/${a.slice(2)} ${d}-${m}-${a} ${dia}`;
    };
    return historyRows.map((row, idx) => {
      const category = getHistoryRecordCategory(row);
      const codigoDisplay = getHistoryRecordCode(row, idx);
      const resolvedMaq = resolveHistoryRowMachine(row, maquinasCatalogo);
      const cleanDesc = cleanDescriptionText(row['Título'] || row.sintoma || row.titulo);
      const plantaCode = obtenerCodigoPlanta(row.planta || row['Planta'], plantasNomenclatura);
      const estado = row['ESTADO'] || row.estado || 'Pendiente';
      const estadoLower = estado.toLowerCase();
      const isComplete = estadoLower === 'completado' || estadoLower === 'resuelta' || estadoLower === 'cerrada';
      const isIncomplete = estadoLower === 'incompleto';
      const techName = row['TECNICO'] || row.tecnico_asignado || row.tecnico_nombre || 'Sin asignar';
      const isUnassignedTech = !techName || techName.toLowerCase().includes('sin asignar') || techName.toLowerCase().includes('por asignar');

      let photoUrl: string | null = null;
      if (Array.isArray(row.fotos) && row.fotos.length > 0 && typeof row.fotos[0] === 'string' && row.fotos[0].trim()) {
        photoUrl = row.fotos[0];
      } else if (typeof row.fotos === 'string' && row.fotos.trim().startsWith('http')) {
        photoUrl = row.fotos;
      } else if (row.foto_url && typeof row.foto_url === 'string' && row.foto_url.trim()) {
        photoUrl = row.foto_url;
      } else if (row.foto && typeof row.foto === 'string' && row.foto.trim()) {
        photoUrl = row.foto;
      }

      const rawPlazo = row.fecha_limite || row.fecha_plazo || row.fecha_programada || row.fecha_compromiso || row.plazo || null;
      const rawApertura = row['FECHA DE APERTURA'] || row.fecha_apertura || row.fecha_reporte || row.created_at || '';
      const rawCierre = row['FECHA DE CIERRE'] || row.fecha_cierre || '';

      const tPlazo = rawPlazo ? new Date(rawPlazo).getTime() : 0;
      const tApertura = rawApertura ? new Date(rawApertura).getTime() : 0;
      const tCierre = rawCierre ? new Date(rawCierre).getTime() : 0;
      const diaApertura = rawApertura ? diaDe(tApertura, rawApertura) : '';
      const diaCierre = rawCierre ? diaDe(tCierre, rawCierre) : '';

      const searchTokens = normalize([
        textosFecha(diaApertura),
        textosFecha(diaCierre),
        codigoDisplay,
        row.codigo || '',
        row['CODIGO'] || '',
        cleanDesc,
        row['Título'] || '',
        row.titulo || '',
        row.sintoma || '',
        row.planta || '',
        row['Planta'] || '',
        plantaCode,
        resolvedMaq.name,
        resolvedMaq.code || '',
        row.maquina || '',
        techName,
        category,
        estado,
        rawApertura,
        rawCierre,
        row['COMENTARIO DE EJECUCION'] || '',
        row.accion_tomada || '',
        row.observaciones || ''
      ].join(' '));

      return {
        ...row,
        _codeDisplay: codigoDisplay,
        _category: category,
        _isTpm: category === 'TPM',
        _isCorrectivo: category === 'Correctivo',
        _resolvedMachine: resolvedMaq,
        _cleanDesc: cleanDesc,
        _plantaCode: plantaCode,
        _estadoDisplay: estado,
        _isComplete: isComplete,
        _isIncomplete: isIncomplete,
        // Cerrada sin ejecutar (07/12/2026): No ejecutada (incumplida) o Cancelada (no debía existir)
        _sinEjecutar: estadoLower === 'no ejecutada' || estadoLower === 'cancelada',
        _techName: techName,
        _isUnassignedTech: isUnassignedTech,
        _photoUrl: photoUrl,
        _rawPlazo: rawPlazo,
        _fechaAperturaDDMM: formatFechaDDMMAAAA(rawApertura),
        _fechaPlazoDDMM: rawPlazo ? formatFechaDDMMAAAA(rawPlazo) : '—',
        _fechaCierreDDMM: formatFechaDDMMAAAA(rawCierre),
        _plazoTime: isNaN(tPlazo) ? 0 : tPlazo,
        _aperturaTime: isNaN(tApertura) ? 0 : tApertura,
        _cierreTime: isNaN(tCierre) ? 0 : tCierre,
        _diaApertura: diaApertura,
        _searchString: searchTokens
      };
    });
  }, [historyRows, maquinasCatalogo, plantasNomenclatura]);

  // Resumen dinámico de órdenes generadas (Ayer y Hoy)
  const historySummaryCounts = useMemo(() => {
    const todayStr = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Bogota',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date());

    const yestDate = new Date();
    yestDate.setDate(yestDate.getDate() - 1);
    const yestStr = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Bogota',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(yestDate);

    const getRowDate = (row: any): string => {
      const raw = row.created_at || row.fecha_apertura || row['FECHA DE APERTURA'];
      if (!raw) return '';
      try {
        const d = new Date(raw);
        if (isNaN(d.getTime())) return String(raw).slice(0, 10);
        return new Intl.DateTimeFormat('en-CA', {
          timeZone: 'America/Bogota',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit'
        }).format(d);
      } catch {
        return String(raw).slice(0, 10);
      }
    };

    let ayerPrev = 0, ayerCorr = 0, ayerTpm = 0;
    let hoyPrev = 0, hoyCorr = 0, hoyTpm = 0;

    historyRows.forEach(row => {
      const d = getRowDate(row);
      const cat = row._category || getHistoryRecordCategory(row);

      if (d === yestStr) {
        if (cat === 'Preventivo') ayerPrev++;
        else if (cat === 'Correctivo') ayerCorr++;
        else if (cat === 'TPM') ayerTpm++;
      } else if (d === todayStr) {
        if (cat === 'Preventivo') hoyPrev++;
        else if (cat === 'Correctivo') hoyCorr++;
        else if (cat === 'TPM') hoyTpm++;
      }
    });

    return {
      ayer: {
        fecha: yestStr,
        preventivas: ayerPrev,
        correctivas: ayerCorr,
        tpm: ayerTpm,
        total: ayerPrev + ayerCorr + ayerTpm
      },
      hoy: {
        fecha: todayStr,
        preventivas: hoyPrev,
        correctivas: hoyCorr,
        tpm: hoyTpm,
        total: hoyPrev + hoyCorr + hoyTpm
      }
    };
  }, [historyRows]);

  const activeHistorySummary = historySummaryFilter === 'ayer' ? historySummaryCounts.ayer : historySummaryCounts.hoy;

  const deferredHistorySearch = useDeferredValue(historySearch);

  // Historial Memoized Filtered & Sorted Records (Fast substring search & zero regex)
  const historyBase = useMemo(() => {
    const q = normalize(deferredHistorySearch.trim());

    const list = processedHistoryRecords.filter(row => {
      if (q && !row._searchString.includes(q)) {
        return false;
      }
      if (historyTipo !== 'Todos' && row._category !== historyTipo) {
        return false;
      }
      if (historyEstado !== 'Todos' && row._estadoDisplay !== historyEstado) {
        return false;
      }
      if (historyTecnico !== 'Todos' && row._techName !== historyTecnico) {
        return false;
      }
      // Rango de fechas (fecha de apertura)
      if (historyDesde && (!row._diaApertura || row._diaApertura < historyDesde)) return false;
      if (historyHasta && (!row._diaApertura || row._diaApertura > historyHasta)) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      let valA: any = '';
      let valB: any = '';

      switch (historySortField) {
        case 'id':
          valA = a.id || 0;
          valB = b.id || 0;
          break;
        case 'codigo':
          valA = a._codeDisplay.toLowerCase();
          valB = b._codeDisplay.toLowerCase();
          break;
        case 'titulo':
          valA = a._cleanDesc.toLowerCase();
          valB = b._cleanDesc.toLowerCase();
          break;
        case 'planta':
          valA = a._plantaCode.toLowerCase();
          valB = b._plantaCode.toLowerCase();
          break;
        case 'maquina':
          valA = a._resolvedMachine.name.toLowerCase();
          valB = b._resolvedMachine.name.toLowerCase();
          break;
        case 'tecnico':
          valA = a._techName.toLowerCase();
          valB = b._techName.toLowerCase();
          break;
        case 'tipo':
          valA = a._category.toLowerCase();
          valB = b._category.toLowerCase();
          break;
        case 'estado':
          valA = a._estadoDisplay.toLowerCase();
          valB = b._estadoDisplay.toLowerCase();
          break;
        case 'plazo':
          valA = a._plazoTime;
          valB = b._plazoTime;
          break;
        case 'apertura':
          valA = a._aperturaTime;
          valB = b._aperturaTime;
          break;
        case 'cierre':
          valA = a._cierreTime;
          valB = b._cierreTime;
          break;
        default:
          valA = a.id || 0;
          valB = b.id || 0;
      }

      if (valA < valB) return historySortAsc ? -1 : 1;
      if (valA > valB) return historySortAsc ? 1 : -1;
      return 0;
    });
  }, [processedHistoryRecords, deferredHistorySearch, historyTipo, historyEstado, historyTecnico, historyDesde, historyHasta, historySortField, historySortAsc]);

  // Filtros por columna estilo Excel (encabezado de Órdenes de Trabajo) — 03/12/2026. Fechas: escribir "12/2026" en el filtro marca el mes
  const fcHist = useFiltrosColumnas<any>(historyBase, {
    codigo: r => r._codeDisplay || '',
    tipo: r => r._category || '',
    titulo: r => r._cleanDesc || '',
    planta: r => r._plantaCode || '',
    maquina: r => r._resolvedMachine?.name || 'General',
    tecnico: r => (r._isUnassignedTech ? 'Sin asignar' : r._techName || ''),
    estado: r => r._estadoDisplay || 'Pendiente',
    apertura: r => r._fechaAperturaDDMM || '',
    plazo: r => (r._fechaPlazoDDMM && r._fechaPlazoDDMM !== '—' ? r._fechaPlazoDDMM : ''),
    cierre: r => r._fechaCierreDDMM || '',
  }, { fechas: ['apertura', 'plazo', 'cierre'] });
  const filteredHistoryRows = fcHist.filtradas;
  useEffect(() => { setHistoryPage(1); }, [fcHist.filtros]);
  const ordenHist: OrdenColumna = historySortField === 'apertura' && !historySortAsc ? null : { col: historySortField, dir: historySortAsc ? 'asc' : 'desc' };
  const onOrdenHist = (o: OrdenColumna) => { if (!o) { setHistorySortField('apertura'); setHistorySortAsc(false); } else { setHistorySortField(o.col as HistorySortField); setHistorySortAsc(o.dir === 'asc'); } };

  // Total pages and paginated slice for buttery smooth rendering
  const totalHistoryPages = useMemo(() => {
    if (historyPageSize <= 0) return 1;
    return Math.max(1, Math.ceil(filteredHistoryRows.length / historyPageSize));
  }, [filteredHistoryRows.length, historyPageSize]);

  // Reset page when filters change
  useEffect(() => {
    setHistoryPage(1);
  }, [deferredHistorySearch, historyTipo, historyEstado, historyTecnico]);

  // Clamp current page if it exceeds total pages
  useEffect(() => {
    if (historyPage > totalHistoryPages) {
      setHistoryPage(totalHistoryPages);
    }
  }, [totalHistoryPages, historyPage]);

  // Paginated rows passed directly to table DOM
  const paginatedHistoryRows = useMemo(() => {
    if (historyPageSize <= 0) return filteredHistoryRows;
    const startIndex = (historyPage - 1) * historyPageSize;
    return filteredHistoryRows.slice(startIndex, startIndex + historyPageSize);
  }, [filteredHistoryRows, historyPage, historyPageSize]);

  // Correctivo Filtered Records
  const filteredCorrectivos = useMemo(() => {
    return correctiveRecords.filter(c => {
      if (correctivoSearch.trim()) {
        const q = normalize(correctivoSearch);
        const matches =
          normalize(c.codigo).includes(q) ||
          normalize(c.maquina).includes(q) ||
          normalize(c.sintoma).includes(q) ||
          normalize(c.tecnico_asignado || '').includes(q);
        if (!matches) return false;
      }

      if (correctivoPrioridad !== 'Todas' && c.prioridad !== correctivoPrioridad) {
        return false;
      }

      if (correctivoEstado !== 'Todos' && c.estado !== correctivoEstado) {
        return false;
      }

      return true;
    });
  }, [correctiveRecords, correctivoSearch, correctivoPrioridad, correctivoEstado]);

  // Máquinas y Equipos Memoized Filtered & Sorted Records
  const uniqueMaquinasPlantas = useMemo(() => {
    return obtenerCodigosOficialesPlantas(plantasNomenclatura);
  }, [plantasNomenclatura]);

  // Pre-indexed PMP counts per machine (O(1) Instant Lookup - Eliminates all search lag)
  const machinePmpCountsMap = useMemo(() => {
    const counts = new Map<number, number>();
    if (!tasks || tasks.length === 0 || !maquinasCatalogo || maquinasCatalogo.length === 0) return counts;

    const tasksByName = new Map<string, number>();
    const tasksById = new Map<number, number>();

    tasks.forEach(t => {
      if (t.idMaquina) {
        tasksById.set(t.idMaquina, (tasksById.get(t.idMaquina) || 0) + 1);
      }
      const tMaq = normalize(t.maquina || '');
      if (tMaq) tasksByName.set(tMaq, (tasksByName.get(tMaq) || 0) + 1);
    });

    maquinasCatalogo.forEach(m => {
      if (tasksById.has(m.id)) {
        counts.set(m.id, tasksById.get(m.id)!);
        return;
      }
      const code = (m.codigo_equipo || '').toUpperCase().trim();
      const name = normalize(m.nombre_equipo || '');
      const alt = normalize(m.nombre_alterno || '');

      let cnt = 0;
      if (code && code !== '-' && code !== 'N/A' && code !== '0' && code.length >= 2) {
        for (let i = 0; i < tasks.length; i++) {
          const p = tasks[i];
          const pCodMaq = (p.codigoMaquina || (p as any).codigo_maquina || '').toUpperCase();
          const pTitle = (p.title || '').toUpperCase();
          const pMaq = (p.maquina || '').toUpperCase();
          if (pCodMaq.includes(code) || pTitle.includes(code) || pMaq.includes(code)) {
            cnt++;
          }
        }
      } else {
        cnt = (tasksByName.get(name) || 0) + (alt ? (tasksByName.get(alt) || 0) : 0);
      }
      counts.set(m.id, cnt);
    });

    return counts;
  }, [tasks, maquinasCatalogo]);

  const maquinasBase = useMemo(() => {
    const q = maquinasSearch.trim().toLowerCase();

    const list = maquinasCatalogo.filter(m => {
      if (q) {
        const qNorm = normalize(q);
        const code = (m.codigo_equipo || '').toLowerCase();
        const name = (m.nombre_equipo || '').toLowerCase();
        const alt = (m.nombre_alterno || '').toLowerCase();
        const brand = (m.marca || '').toLowerCase();
        const model = (m.modelo || '').toLowerCase();
        const plant = (m.planta || '').toLowerCase();
        const proc = (m.proceso || '').toLowerCase();
        const af = (m.activo_fijo || '').toLowerCase();

        const matchPlain =
          code.includes(q) ||
          name.includes(q) ||
          alt.includes(q) ||
          brand.includes(q) ||
          model.includes(q) ||
          plant.includes(q) ||
          proc.includes(q) ||
          af.includes(q);

        const matchNorm = qNorm
          ? normalize(m.codigo_equipo || '').includes(qNorm) ||
            normalize(m.nombre_equipo || '').includes(qNorm) ||
            normalize(m.nombre_alterno || '').includes(qNorm) ||
            normalize(m.marca || '').includes(qNorm) ||
            normalize(m.modelo || '').includes(qNorm) ||
            normalize(m.planta || '').includes(qNorm) ||
            normalize(m.proceso || '').includes(qNorm) ||
            normalize(m.activo_fijo || '').includes(qNorm)
          : false;

        if (!matchPlain && !matchNorm) {
          return false;
        }
      }

      if (maquinasPlanta !== 'Todas') {
        const mPlantaCode = obtenerCodigoPlanta(m.planta, plantasNomenclatura);
        if (mPlantaCode !== maquinasPlanta) {
          return false;
        }
      }

      if (maquinasCriticidad !== 'Todas' && m.criticidad !== maquinasCriticidad) {
        return false;
      }

      if (maquinasEstado !== 'Todos') {
        const est = (m.estado || '').trim().toUpperCase();
        const isBaja = est.includes('BAJA') || est.includes('OBSOLET');
        const isInact = (est.includes('INACTIVO') || est.includes('INACTIVA') || est.includes('FUERA')) && !isBaja;
        const isAct = !isBaja && !isInact;

        if (maquinasEstado === 'Activos' && !isAct) return false;
        if (maquinasEstado === 'Inactivos' && !isInact) return false;
        if (maquinasEstado === 'Baja' && !isBaja) return false;
      }

      return true;
    });

    return [...list].sort((a, b) => {
      let valA: any = '';
      let valB: any = '';
      switch (maquinasSortColumn) {
        case 'codigo_equipo': {
          const numA = parseInt((a.codigo_equipo || '').replace(/\D/g, ''), 10);
          const numB = parseInt((b.codigo_equipo || '').replace(/\D/g, ''), 10);
          if (!isNaN(numA) && !isNaN(numB)) {
            return maquinasSortAsc ? numA - numB : numB - numA;
          }
          valA = (a.codigo_equipo || '').toLowerCase();
          valB = (b.codigo_equipo || '').toLowerCase();
          break;
        }
        case 'nombre_equipo':
          valA = (a.nombre_equipo || '').toLowerCase();
          valB = (b.nombre_equipo || '').toLowerCase();
          break;
        case 'marca':
          valA = `${a.marca || ''} ${a.modelo || ''}`.toLowerCase();
          valB = `${b.marca || ''} ${b.modelo || ''}`.toLowerCase();
          break;
        case 'planta':
          valA = (a.planta || '').toLowerCase();
          valB = (b.planta || '').toLowerCase();
          break;
        case 'criticidad':
          valA = a.criticidad || 'Z';
          valB = b.criticidad || 'Z';
          break;
        case 'fecha_equipo':
          // Las máquinas sin fecha quedan al final
          valA = fechaEquipo(a)?.iso || '9999';
          valB = fechaEquipo(b)?.iso || '9999';
          break;
        case 'estado':
          valA = (a.estado || '').toLowerCase();
          valB = (b.estado || '').toLowerCase();
          break;
        case 'pmp':
          valA = machinePmpCountsMap.get(a.id) || 0;
          valB = machinePmpCountsMap.get(b.id) || 0;
          break;
        default:
          valA = (a.nombre_equipo || '').toLowerCase();
          valB = (b.nombre_equipo || '').toLowerCase();
      }
      if (valA < valB) return maquinasSortAsc ? -1 : 1;
      if (valA > valB) return maquinasSortAsc ? 1 : -1;
      return 0;
    });
  }, [maquinasCatalogo, maquinasSearch, maquinasPlanta, maquinasCriticidad, maquinasEstado, maquinasSortColumn, maquinasSortAsc, machinePmpCountsMap]);

  // Filtros por columna estilo Excel (encabezado de Máquinas y Equipos) — 03/12/2026. Por defecto: solo activos
  const estadoMaquina = (m: any) => {
    const est = (m.estado || '').trim().toUpperCase();
    const baja = est.includes('BAJA') || est.includes('OBSOLET');
    if (baja) return 'De baja / Obsoleto';
    return est.includes('INACTIVO') || est.includes('INACTIVA') || est.includes('FUERA') ? 'Inactivo' : 'Activo';
  };
  const fcMaq = useFiltrosColumnas<any>(maquinasBase, {
    codigo_equipo: m => m.codigo_equipo || '',
    nombre_equipo: m => m.nombre_equipo || '',
    marca: m => m.marca || '',
    planta: m => obtenerCodigoPlanta(m.planta, plantasNomenclatura) || '',
    fecha_equipo: m => fechaEquipo(m)?.iso?.slice(0, 4) || '',
    criticidad: m => (m.criticidad ? `${m.criticidad} · ${m.criticidad === 'A' ? 'Alta' : m.criticidad === 'B' ? 'Media' : 'Baja'}` : ''),
    estado: estadoMaquina,
    pmp: m => ((machinePmpCountsMap.get(m.id) || 0) > 0 ? 'Con rutinas' : 'Sin rutinas'),
  }, { inicial: { estado: ['Activo'] } });
  const filteredMaquinasList = fcMaq.filtradas;
  useEffect(() => { setMaquinasPage(1); }, [fcMaq.filtros]);
  const ordenMaq: OrdenColumna = maquinasSortColumn === 'nombre_equipo' && maquinasSortAsc ? null : { col: maquinasSortColumn, dir: maquinasSortAsc ? 'asc' : 'desc' };
  const onOrdenMaq = (o: OrdenColumna) => { if (!o) { setMaquinasSortColumn('nombre_equipo'); setMaquinasSortAsc(true); } else { setMaquinasSortColumn(o.col); setMaquinasSortAsc(o.dir === 'asc'); } };

  // Encabezado de columna con filtro y orden (mismo patrón de Repuestos)
  const cabExcel = (fc: { valores: Record<string, ValorFiltro[]>; filtros: Record<string, string[]>; setFiltro: (c: string, v: string[]) => void },
    col: string, titulo: string, orden: OrdenColumna, onOrden: (o: OrdenColumna) => void, alinear: 'left' | 'center' = 'left', compacto = false) => (
    <FiltroColumnaExcel col={col} titulo={titulo} valores={fc.valores[col] || []} seleccion={fc.filtros[col] || []}
      onSeleccion={v => fc.setFiltro(col, v)} orden={orden} onOrden={onOrden} alinear={alinear} compacto={compacto} />
  );
  // Encabezado compacto para la tabla de Preventivo (muchas columnas): letra más pequeña para que no se encimen
  const cabPrev = (col: string, titulo: string, alinear: 'left' | 'center' = 'left') =>
    cabExcel(fcPrev, col, titulo, ordenPrev, onOrdenPrev, alinear, true);

  const totalMaquinasPages = Math.ceil(filteredMaquinasList.length / maquinasPageSize) || 1;

  const paginatedMaquinasList = useMemo(() => {
    const start = (maquinasPage - 1) * maquinasPageSize;
    return filteredMaquinasList.slice(start, start + maquinasPageSize);
  }, [filteredMaquinasList, maquinasPage, maquinasPageSize]);

  // Excel de máquinas y equipos: las filas filtradas en pantalla con todos los campos de la ficha en columnas
  const handleDownloadMaquinasExcel = () => {
    if (filteredMaquinasList.length === 0) {
      alert('No hay máquinas ni equipos para exportar con los filtros actuales.');
      return;
    }

    try {
      const campos: string[] = [];
      for (const m of filteredMaquinasList) {
        for (const k of Object.keys(m)) if (!campos.includes(k)) campos.push(k);
      }
      const encabezado = (k: string) => k.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
      const valor = (v: any) => (v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : v);

      const dataToExport = filteredMaquinasList.map(m => {
        const fila: Record<string, any> = {
          'Código Planta': obtenerCodigoPlanta(m.planta, plantasNomenclatura),
          'Rutinas PMP': machinePmpCountsMap.get(m.id) || 0
        };
        for (const k of campos) fila[encabezado(k)] = valor(m[k]);
        return fila;
      });

      const ws = XLSX.utils.json_to_sheet(dataToExport);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Máquinas y Equipos');

      ws['!cols'] = Object.keys(dataToExport[0]).map(key => ({
        wch: Math.min(60, Math.max(key.length, ...dataToExport.map(row => String(row[key] ?? '').length)) + 2)
      }));

      XLSX.writeFile(wb, `Maquinas_Equipos_FIRPLAK_${new Date().toISOString().split('T')[0]}.xlsx`);
    } catch (err) {
      console.error('Error exportando máquinas a Excel:', err);
      alert('Hubo un error al generar el archivo Excel.');
    }
  };

  // Excel Export for Preventivo
  const handleDownloadPreventivoExcel = () => {
    if (filteredPreventivoTasks.length === 0) {
      alert('No hay datos en el plan preventivo para exportar con los filtros actuales.');
      return;
    }

    try {
      const dataToExport = filteredPreventivoTasks.map(t => {
        const candidateNames = (t.idtecsCandidates || [])
          .map(cid => {
            const tech = technicians.find(tc => tc.id === cid);
            return tech ? tech.name : `#${cid}`;
          })
          .join(', ');

        const taskPlantas = t.plantas || parseTechPlantas(t.planta || t.especialidad, plantasNomenclatura);
        const plantasLabel = taskPlantas.join(', ');

        return {
          '#': t.id,
          'Código': t.code || `PMP-${String(t.id).padStart(4, '0')}`,
          'Nomenclatura': computeNomenclatura(t.planta, t.tipoIntervencion, t.durationMinutes, t.nomenclatura || t.code, t.frecuencia, t.ejecutor),
          'Mantenimiento / Tarea': t.title,
          'Detalle / Instrucciones': t.detalle || '',
          'Planta / Especialidad': plantasLabel || t.planta,
          'Máquinas y Equipos': t.maquina,
          'Frecuencia Base (Días)': t.frecuencia,
          'Contador (Días Acumulados)': t.refFrecuencia,
          'Duración (Min)': t.durationMinutes,
          'Duración (Hrs)': Number(t.durationHours.toFixed(2)),
          'Turno Requerido': t.tipoIntervencion || 'General',
          'Técnicos Compatibles': candidateNames || 'Todos',
          'Estado': t.activo !== false ? 'Activo' : 'Inactivo'
        };
      });

      const ws = XLSX.utils.json_to_sheet(dataToExport);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Preventivo PMP');

      const colWidths = Object.keys(dataToExport[0]).map(key => ({
        wch: Math.max(key.length, ...dataToExport.map(row => String(row[key as keyof typeof row] || '').length)) + 2
      }));
      ws['!cols'] = colWidths;

      XLSX.writeFile(wb, `Plan_Preventivo_PMP_FIRPLAK_${new Date().toISOString().split('T')[0]}.xlsx`);
    } catch (err) {
      console.error('Error exportando preventivo a Excel:', err);
      alert('Hubo un error al generar el archivo Excel.');
    }
  };

  // Modal Trigger Handlers for + Correctivo & + TPM
  const handleOpenNewCorrectivo = () => {
    setNewCorrectivoForm({
      maquina: '',
      planta: 'Mármol Sintético',
      sintoma: '',
      prioridad: 'Alta',
      tecnico_asignado: '',
      fecha_limite: '',
      accion_tomada: '',
      fotos: []
    });
    setShowCorrectivoModal(true);
  };

  const handleOpenNewTpm = () => {
    const defaultUser = userEmail ? userEmail.split('@')[0].replace(/[._-]/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : '';
    setTpmFormData({
      tipo_tarjeta: 'roja',
      maquina: '',
      planta: 'Mármol Sintético',
      detectada_por: nombreUsuario || defaultUser || '',
      descripcion_que: '',
      prioridad: 'Alta',
      accion_inmediata: '',
      fotos: []
    });
    setTpmValidationMsg(null);
    setShowCreateTpmModal(true);
  };

  const handleToggleTpmVoice = () => {
    if (typeof window === 'undefined') return;
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('El reconocimiento de voz no está soportado en este navegador. Usa Chrome o Edge.');
      return;
    }
    if (isTpmListening) {
      if (tpmRecognitionRef.current) tpmRecognitionRef.current.stop();
      setIsTpmListening(false);
      return;
    }
    try {
      const recognition = new SpeechRecognition();
      recognition.lang = 'es-CO';
      recognition.continuous = true;
      recognition.interimResults = true;
      let initialText = tpmFormData.descripcion_que;

      recognition.onresult = (event: any) => {
        let transcript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        const newText = initialText ? `${initialText} ${transcript}` : transcript;
        setTpmFormData(prev => ({ ...prev, descripcion_que: newText }));
      };

      recognition.onerror = (e: any) => {
        console.warn('Speech recognition error:', e);
        setIsTpmListening(false);
      };

      recognition.onend = () => {
        setIsTpmListening(false);
      };

      recognition.start();
      tpmRecognitionRef.current = recognition;
      setIsTpmListening(true);
    } catch (err) {
      console.error('Error starting speech recognition:', err);
      setIsTpmListening(false);
    }
  };

  const handleTpmFileAttach = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const currentCount = tpmFormData.fotos?.length || 0;
    if (currentCount >= 4) {
      alert('Máximo 4 fotos por reporte de anomalía.');
      return;
    }
    const remaining = 4 - currentCount;
    const filesToProcess = Array.from(files).slice(0, remaining);

    filesToProcess.forEach(file => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const dataUrl = event.target?.result as string;
        if (dataUrl) {
          setTpmFormData(prev => ({
            ...prev,
            fotos: [...(prev.fotos || []), dataUrl].slice(0, 4)
          }));
        }
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const handleCreateTpmSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tpmFormData.maquina || !tpmFormData.maquina.trim()) {
      setTpmValidationMsg('Por favor selecciona o escribe la máquina o equipo.');
      return;
    }
    if (!tpmFormData.descripcion_que || !tpmFormData.descripcion_que.trim()) {
      setTpmValidationMsg('Por favor describe la anomalía o síntoma.');
      return;
    }

    setSubmittingTpm(true);
    setTpmValidationMsg(null);

    const generatedCode = await getNextConsecutiveCode('TPM');
    const fechaApertura = new Date().toISOString();
    const cleanMaquina = tpmFormData.maquina.trim();
    const cleanDescripcion = tpmFormData.descripcion_que.trim();

    try {
      const colorTitleMap = {
        roja: '🔴 Tarjeta Roja (Mantenimiento)',
        azul: '🔵 Tarjeta Azul (Autónomo)',
        amarilla: '🟡 Tarjeta Amarilla (Seguridad/5S)',
        verde: '🟢 Tarjeta Verde (Mejora Kaizen)'
      };

      // 1. Insert into Supabase tarjetas_falla_anomalia
      try {
        await supabase.from('tarjetas_falla_anomalia').insert([{
          codigo: generatedCode,
          tipo_tarjeta: tpmFormData.tipo_tarjeta,
          tipo_aviso: tpmFormData.tipo_tarjeta === 'roja' ? 'Mantenimiento' : tpmFormData.tipo_tarjeta === 'azul' ? 'Autónomo' : tpmFormData.tipo_tarjeta === 'amarilla' ? 'Seguridad/5S' : 'Mejora Kaizen',
          maquina: cleanMaquina,
          planta: tpmFormData.planta,
          detectada_por: tpmFormData.detectada_por || 'Empleado FIRPLAK',
          descripcion_que: cleanDescripcion,
          prioridad: tpmFormData.prioridad,
          accion_inmediata: tpmFormData.accion_inmediata || null,
          estado: 'abierta',
          fecha_apertura: fechaApertura,
          fotos: tpmFormData.fotos || []
        }]);
      } catch (e) {
        console.warn('Sync tarjetas_falla_anomalia notice:', e);
      }

      // 2. Insert into Supabase mantenimiento_ordenes
      try {
        await supabase.from('mantenimiento_ordenes').insert([{
          origen: 'TARJETA_TPM',
          tipo_orden: 'CORRECTIVO',
          codigo: generatedCode,
          titulo: `[${colorTitleMap[tpmFormData.tipo_tarjeta]}] ${cleanDescripcion}`,
          maquina: cleanMaquina,
          planta: tpmFormData.planta,
          tecnico_nombre: 'Sin asignar',
          turno: 'General',
          prioridad: tpmFormData.prioridad,
          estado: 'Abierta',
          fecha_programada: fechaApertura,
          duracion_estimada_min: 30, // estimado por defecto de correctivos/TPM (28/11/2026)
          sintoma_falla: cleanDescripcion,
          reportado_por: tpmFormData.detectada_por,
          fotos_antes: tpmFormData.fotos || []
        }]);
      } catch (e) {
        console.warn('Sync mantenimiento_ordenes notice:', e);
      }

      // 3. Add to historyRows
      const newHistoryItem: HistoryRecord = {
        id: generatedCode,
        codigo: generatedCode,
        'Título': cleanDescripcion,
        titulo: cleanDescripcion,
        'TECNICO': 'Sin asignar',
        tecnico: 'Sin asignar',
        'TIPO': 'TPM',
        tipo: 'TPM',
        'ESTADO': 'Abierta',
        estado: 'Abierta',
        'FECHA DE APERTURA': fechaApertura,
        fecha_apertura: fechaApertura,
        'FECHA DE CIERRE': '—',
        fecha_cierre: '—',
        planta: tpmFormData.planta,
        'Planta': tpmFormData.planta,
        maquina: cleanMaquina,
        'Máquina / Equipo': cleanMaquina,
        sintoma: cleanDescripcion
      };

      setHistoryRows(prev => [newHistoryItem, ...prev]);

      // 4. Add to correctiveRecords
      const newCorrectivoItem: CorrectiveRecord = {
        id: Date.now(),
        codigo: generatedCode,
        maquina: cleanMaquina,
        planta: tpmFormData.planta,
        sintoma: cleanDescripcion,
        prioridad: tpmFormData.prioridad,
        tecnico_asignado: '',
        estado: 'Abierta',
        fecha_reporte: fechaApertura,
        fotos: tpmFormData.fotos || []
      };
      setCorrectiveRecords(prev => [newCorrectivoItem, ...prev]);

      if (isTpmListening && tpmRecognitionRef.current) {
        tpmRecognitionRef.current.stop();
        setIsTpmListening(false);
      }

      setShowCreateTpmModal(false);
    } catch (err) {
      console.error('Error al crear tarjeta TPM:', err);
      alert('Error al guardar la tarjeta TPM.');
    } finally {
      setSubmittingTpm(false);
    }
  };

  // Excel Export for Historial
  const handleDownloadHistorialExcel = () => {
    if (filteredHistoryRows.length === 0) {
      alert('No hay registros en el historial para exportar.');
      return;
    }

    try {
      const dataToExport = filteredHistoryRows.map((r, index) => ({
        '#': index + 1,
        'Mantenimiento': r['Título'] || '',
        'Técnico Responsable': r['TECNICO'] || '',
        'Clasificación': r['TIPO'] || 'Preventivo',
        'Estado': r['ESTADO'] || 'Pendiente',
        'Fecha Apertura': r['FECHA DE APERTURA'] || '',
        'Fecha Cierre': r['FECHA DE CIERRE'] || '',
        'Comentarios / Observaciones': r['COMENTARIO DE EJECUCION'] || ''
      }));

      const ws = XLSX.utils.json_to_sheet(dataToExport);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Historial Mantenimientos');

      const colWidths = Object.keys(dataToExport[0]).map(key => ({
        wch: Math.max(key.length, ...dataToExport.map(row => String(row[key as keyof typeof row] || '').length)) + 2
      }));
      ws['!cols'] = colWidths;

      XLSX.writeFile(wb, `Historial_Ejecuciones_FIRPLAK_${new Date().toISOString().split('T')[0]}.xlsx`);
    } catch (err) {
      console.error('Error exportando historial a Excel:', err);
      alert('Hubo un error al generar el archivo Excel de historial.');
    }
  };

  // Excel Export for Correctivo
  const handleDownloadCorrectivoExcel = () => {
    if (filteredCorrectivos.length === 0) {
      alert('No hay registros correctivos para exportar.');
      return;
    }

    try {
      const dataToExport = filteredCorrectivos.map(c => ({
        'Código': c.codigo,
        'Máquinas y Equipos': c.maquina,
        'Planta': c.planta,
        'Síntoma / Falla': c.sintoma,
        'Prioridad': c.prioridad,
        'Plazo / Fecha Límite': c.fecha_limite || 'Sin asignar',
        'Técnico Asignado': c.tecnico_asignado || 'Sin asignar',
        'Estado': c.estado,
        'Fecha Reporte': c.fecha_reporte,
        'Acción Correctiva': c.accion_tomada || ''
      }));

      const ws = XLSX.utils.json_to_sheet(dataToExport);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Correctivos');

      const colWidths = Object.keys(dataToExport[0]).map(key => ({
        wch: Math.max(key.length, ...dataToExport.map(row => String(row[key as keyof typeof row] || '').length)) + 2
      }));
      ws['!cols'] = colWidths;

      XLSX.writeFile(wb, `Mantenimientos_Correctivos_FIRPLAK_${new Date().toISOString().split('T')[0]}.xlsx`);
    } catch (err) {
      console.error('Error exportando correctivos a Excel:', err);
      alert('Hubo un error al generar el archivo Excel.');
    }
  };

  // Portal Technician Object
  // Técnico del usuario con sesión: el correo nombre.apellido@firplak.com contra el nombre del técnico
  // (cada parte del correo debe ser el comienzo de una palabra del nombre; solo si hay un único técnico así)
  const techDelUsuario = useMemo(() => {
    const n = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const partes = n(userEmail.split('@')[0] || '').split(/[._-]+/).filter(p => p.length >= 2);
    if (partes.length < 2) return null;
    const cand = technicians.filter(t => t.id !== 9999).filter(t => {
      const pal = n(t.name).split(/\s+/);
      return partes.every(p => pal.some(w => w.startsWith(p)));
    });
    return cand.length === 1 ? cand[0] : null;
  }, [technicians, userEmail]);

  // "Ver" del Planificador (28/11/2026): abre Mis Tareas tal como la ve ese técnico, aunque quien mira también sea
  // técnico (antes se quedaba en el tablero propio). Se sale al cambiar de pestaña o con "Salir".
  const [verComoId, setVerComoId] = useState<number | null>(null);
  useEffect(() => { if (activeTab !== 'tecnico') setVerComoId(null); }, [activeTab]);
  const verComoTech = useMemo(() => (verComoId != null ? technicians.find(t => t.id === verComoId) || null : null), [technicians, verComoId]);

  const currentPortalTech = useMemo(() => {
    if (verComoTech) return verComoTech;
    if (techDelUsuario) return techDelUsuario;
    return technicians.find(t => t.id === activeTechId) || null;
  }, [technicians, activeTechId, techDelUsuario, verComoTech]);

  // Planes activos (los inactivos no salen en el Planificador)
  const tasksActivas = useMemo(() => tasks.filter(t => t.activo !== false), [tasks]);

  // Planificador / Mis Tareas / Total Tareas: UNA TARJETA POR CADA ORDEN PREV ABIERTA (se ven todas las acumuladas),
  // con el técnico que le asignó el generador. Un plan sin orden abierta sale como su próximo ciclo con el técnico
  // que le tocaría por las mismas reglas (en Mis Tareas se conserva su última orden completada).
  const tareasConOrdenes = useMemo(() => {
    const porPlan = new Map<number, any[]>();
    ordenesPlanAbiertas.forEach(o => {
      const l = porPlan.get(o.id_plan_preventivo) || [];
      l.push(o);
      porPlan.set(o.id_plan_preventivo, l);
    });
    const planificador: MaintenanceTask[] = [];
    const misTareas: MaintenanceTask[] = [];
    tasksActivas.forEach(t => {
      const abiertas = porPlan.get(t.id) || [];
      if (abiertas.length) {
        abiertas.forEach(o => {
          const sep = separarNotaSistema(o);
          const tarjeta: MaintenanceTask = {
            ...t,
            ordenId: o.id,
            codigoOT: o.codigo || null,
            idtecs: o.id_tecnico || 9999,
            status: o.estado || 'Pendiente',
            observations: sep.obs,
            notaSistema: sep.nota,
            fechaApertura: o.fecha_apertura || o.fecha_programada || null,
            fechaCierre: o.fecha_cierre || null,
            fechaCompromiso: (o.estado === 'Completado' ? o.fecha_cierre : null) || o.fecha_programada || o.fecha_apertura || null,
            fotos: Array.isArray(o.fotos_despues) ? o.fotos_despues : [],
            tiempoEjecucionMin: o.tiempo_ejecucion_min ?? null,
            planta: o.planta || t.planta,
            isDue: true,
            errors: t.errors.filter(e => e !== 'frecuencia_insuficiente'),
          };
          planificador.push(tarjeta);
          misTareas.push(tarjeta);
        });
      } else {
        // Plan sin orden abierta: se muestra igual en las dos vistas. Un plan cumplido (sin nueva orden) se queda
        // como Completado y va a Completadas en ambas; ya NO se regenera como pendiente/atrasado en el Planificador
        // (antes se recreaba bajo el técnico sugerido e inflaba las atrasadas vs. Mis Tareas).
        misTareas.push(t);
        planificador.push(t);
      }
    });
    return { planificador, misTareas };
  }, [tasksActivas, ordenesPlanAbiertas]);

  // Botón "Repartir" del pool (10/12/2026): reparte ya las órdenes preventivas sin técnico entre los técnicos con
  // turno y horas libres, con las reglas del generador de las 5:00 a. m. (lib/mantenimiento/generarPreventivos.ts, paso 10)
  const repartirPendientes = async () => {
    try {
      const r = await fetch('/api/mantenimiento/repartir-pendientes', { method: 'POST' });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.success) { alert(`No se pudo repartir: ${j.error || r.statusText}`); return; }
      await fetchData();
      alert(j.reasignadas > 0
        ? `Se repartieron ${j.reasignadas} orden(es) entre los técnicos con horas libres.`
        : 'Ningún técnico tiene horas libres para las órdenes pendientes: siguen en el pool.');
    } catch (e: any) {
      alert(`No se pudo repartir: ${e?.message || e}`);
    }
  };

  // Reasignar desde el Planificador: si la tarjeta es una orden, se cambia el técnico DE ESA ORDEN (no se crea otra)
  const handleReasignarTarea = async (task: MaintenanceTask, techId: number) => {
    if (!task.ordenId) { handleAssignTask(task.id, techId); return; }
    const tech = technicians.find(t => t.id === techId);
    const idTec = techId === 9999 || !tech ? null : techId;
    const nombre = idTec && tech ? tech.name : 'Sin asignar';
    // Aviso de sobrecarga al asignar a mano (18/12/2026): si el técnico queda por encima de su tope del día, pedir confirmación
    if (idTec && tech) {
      const dia = String(task.fechaCompromiso || '').slice(0, 10);
      const cap = tech.capacity || systemSettings.baseCapacity || DAILY_CAPACITY_LIMIT;
      const margen = (tech.overloadMarginPercent ?? systemSettings.defaultOverloadMargin ?? 10) / 100;
      const tope = cap * (1 + margen);
      const abiertas = ['Pendiente', 'En Proceso', 'En proceso', 'Incompleto'];
      const yaHoras = dia ? ordenesPlanAbiertas
        .filter(o => o.id_tecnico === idTec && String(o.fecha_programada || '').slice(0, 10) === dia && o.id !== task.ordenId && abiertas.includes(String(o.estado)))
        .reduce((s, o) => s + (Number(o.duracion_estimada_min) || 60) / 60, 0) : 0;
      const nuevo = yaHoras + (task.durationHours || 0);
      if (dia && nuevo > tope + 0.01) {
        const ok = window.confirm(
          `${nombre} quedaría con ${nuevo.toFixed(1)} h el ${dia.split('-').reverse().join('/')} ` +
          `(tope ${cap.toFixed(1)} h${margen ? ` +${Math.round(margen * 100)}%` : ''} = ${tope.toFixed(1)} h).\n\n¿Asignar de todas formas?`
        );
        if (!ok) return;
      }
    }
    setOrdenesPlanAbiertas(prev => prev.map(o => o.id === task.ordenId ? { ...o, id_tecnico: idTec, tecnico_nombre: nombre } : o));
    let { error } = await supabase.from('mantenimiento_ordenes').update({ id_tecnico: idTec, tecnico_nombre: nombre, asignacion_manual: true }).eq('id', task.ordenId);
    if (error && /asignacion_manual/i.test(error.message)) ({ error } = await supabase.from('mantenimiento_ordenes').update({ id_tecnico: idTec, tecnico_nombre: nombre }).eq('id', task.ordenId));
    if (error) {
      alert(`No se reasignó la orden ${task.codigoOT || ''}: ${error.message}`);
      cargarOrdenesPlanAbiertas();
      return;
    }
    fetchHistoryRecords(true);
  };

  // Mis Tareas: las órdenes abiertas del técnico (todas) + sus planes sin orden abierta
  const portalTechTasks = useMemo(() => {
    if (!currentPortalTech) return [];
    return tareasConOrdenes.misTareas.filter(t => t.idtecs === currentPortalTech.id);
  }, [tareasConOrdenes, currentPortalTech]);

  const portalTechCorrectivos = useMemo(() => {
    if (!currentPortalTech) return [];
    const techNorm = normalize(currentPortalTech.name);
    return correctiveRecords.filter(c => {
      if (!c.tecnico_asignado || c.tecnico_asignado === 'Por asignar' || c.tecnico_asignado === 'Sin asignar') return false;
      const cNorm = normalize(c.tecnico_asignado);
      return cNorm.includes(techNorm) || techNorm.includes(cNorm);
    });
  }, [correctiveRecords, currentPortalTech]);

  // Filtered Portal Tech Records based on portalSearchQuery
  const filteredPortalTechCorrectivos = useMemo(() => {
    if (!portalSearchQuery.trim()) return portalTechCorrectivos;
    const q = normalize(portalSearchQuery);
    return portalTechCorrectivos.filter(c => 
      normalize(c.codigo).includes(q) ||
      normalize(c.maquina).includes(q) ||
      normalize(c.sintoma).includes(q) ||
      normalize(c.planta).includes(q)
    );
  }, [portalTechCorrectivos, portalSearchQuery]);

  // Completadas de Mis Tareas: las órdenes PREV cerradas por el técnico en los últimos 30 días (las abiertas se cargan
  // aparte; al cerrar una orden sale de las abiertas y se vuelve a leer esta lista)
  const [ordenesCompletadasTec, setOrdenesCompletadasTec] = useState<any[]>([]);
  // Técnico vigente: una respuesta solo se descarta si llegó para otro técnico (no por recargas de las órdenes abiertas)
  const tecCompletadasRef = useRef<number | null>(null);
  const recargaCompletadas = ordenesPlanAbiertas.filter(o => o.id_tecnico === currentPortalTech?.id).length;
  useEffect(() => {
    const idTec = currentPortalTech?.id;
    tecCompletadasRef.current = idTec ?? null;
    if (!idTec) { setOrdenesCompletadasTec([]); return; }
    const desde = new Date(); desde.setDate(desde.getDate() - 30);
    supabase.from('mantenimiento_ordenes')
      .select('id, id_plan_preventivo, codigo, titulo, estado, planta, id_tecnico, fecha_programada, fecha_apertura, fecha_cierre, comentarios_ejecucion, fotos_despues, tiempo_ejecucion_min, duracion_estimada_min')
      .eq('id_tecnico', idTec).eq('estado', 'Completado').not('id_plan_preventivo', 'is', null).ilike('codigo', 'PREV-%')
      .gte('fecha_cierre', desde.toISOString().slice(0, 10))
      .order('fecha_cierre', { ascending: false }).limit(500)
      .then(({ data, error }) => {
        if (tecCompletadasRef.current !== idTec) return;
        if (error) { console.warn('No se pudieron leer las órdenes completadas del técnico:', error); return; }
        setOrdenesCompletadasTec(data || []);
      });
  }, [currentPortalTech?.id, recargaCompletadas]);

  const portalTechCompletadas = useMemo(() => {
    const porId = new Map(tasks.map(t => [t.id, t]));
    const lista: MaintenanceTask[] = [];
    ordenesCompletadasTec.forEach(o => {
      const t = porId.get(o.id_plan_preventivo);
      if (!t) return;
      const sep = separarNotaSistema(o);
      lista.push({
        ...t,
        ordenId: o.id,
        codigoOT: o.codigo || null,
        idtecs: o.id_tecnico || t.idtecs,
        status: 'Completado',
        observations: sep.obs,
        notaSistema: sep.nota,
        fechaApertura: o.fecha_apertura || o.fecha_programada || null,
        fechaCierre: o.fecha_cierre || null,
        fechaCompromiso: o.fecha_cierre || o.fecha_programada || null,
        fotos: Array.isArray(o.fotos_despues) ? o.fotos_despues : [],
        tiempoEjecucionMin: o.tiempo_ejecucion_min ?? null,
        planta: o.planta || t.planta,
        errors: t.errors.filter(e => e !== 'frecuencia_insuficiente'),
      });
    });
    if (!portalSearchQuery.trim()) return lista;
    const q = normalize(portalSearchQuery);
    return lista.filter(t =>
      normalize(t.code || t.csvId || '').includes(q) ||
      normalize(t.codigoOT || '').includes(q) ||
      normalize(t.title).includes(q) ||
      normalize(t.maquina).includes(q) ||
      normalize(t.detalle || '').includes(q) ||
      normalize(t.planta).includes(q)
    );
  }, [ordenesCompletadasTec, tasks, portalSearchQuery]);

  // Completadas de TODOS los técnicos (últimos 30 días) para el Planificador y Total Tareas: cada columna muestra las
  // mismas Completadas que el técnico ve en Mis Tareas
  const [ordenesCompletadasTodas, setOrdenesCompletadasTodas] = useState<any[]>([]);
  const recargaCompletadasTodas = ordenesPlanAbiertas.length;
  useEffect(() => {
    if (activeTab !== 'planificador' && activeTab !== 'total_tareas') return;
    let vivo = true;
    const desde = new Date(); desde.setDate(desde.getDate() - 30);
    supabase.from('mantenimiento_ordenes')
      .select('id, id_plan_preventivo, codigo, titulo, estado, planta, id_tecnico, fecha_programada, fecha_apertura, fecha_cierre, comentarios_ejecucion, fotos_despues, tiempo_ejecucion_min, duracion_estimada_min')
      .eq('estado', 'Completado').not('id_plan_preventivo', 'is', null).not('id_tecnico', 'is', null).ilike('codigo', 'PREV-%')
      .gte('fecha_cierre', desde.toISOString().slice(0, 10))
      .order('fecha_cierre', { ascending: false }).limit(3000)
      .then(({ data, error }) => {
        if (!vivo) return;
        if (error) { console.warn('No se pudieron leer las órdenes completadas:', error); return; }
        setOrdenesCompletadasTodas(data || []);
      });
    return () => { vivo = false; };
  }, [activeTab, recargaCompletadasTodas]);
  const preventivosCompletadosTodos = useMemo(() => {
    const porId = new Map(tasks.map(t => [t.id, t]));
    const lista: MaintenanceTask[] = [];
    ordenesCompletadasTodas.forEach(o => {
      const t = porId.get(o.id_plan_preventivo);
      if (!t) return;
      const sep = separarNotaSistema(o);
      lista.push({
        ...t, ordenId: o.id, codigoOT: o.codigo || null, idtecs: o.id_tecnico || t.idtecs, status: 'Completado',
        observations: sep.obs, notaSistema: sep.nota,
        fechaApertura: o.fecha_apertura || o.fecha_programada || null, fechaCierre: o.fecha_cierre || null,
        fechaCompromiso: o.fecha_cierre || o.fecha_programada || null,
        fotos: Array.isArray(o.fotos_despues) ? o.fotos_despues : [], tiempoEjecucionMin: o.tiempo_ejecucion_min ?? null,
        planta: o.planta || t.planta, errors: t.errors.filter(e => e !== 'frecuencia_insuficiente'),
      });
    });
    return lista;
  }, [ordenesCompletadasTodas, tasks]);

  const filteredPortalTechTasks = useMemo(() => {
    if (!portalSearchQuery.trim()) return portalTechTasks;
    const q = normalize(portalSearchQuery);
    return portalTechTasks.filter(t => 
      normalize(t.code || t.csvId || '').includes(q) ||
      normalize(t.codigoOT || '').includes(q) ||
      normalize(t.title).includes(q) ||
      normalize(t.maquina).includes(q) ||
      normalize(t.detalle || '').includes(q) ||
      normalize(t.planta).includes(q)
    );
  }, [portalTechTasks, portalSearchQuery]);

  // Helper: Parse date string in local timezone without UTC offset shift
  const parseLocalDateWithoutTimezoneShift = (dateStr: string | null | undefined): Date | null => {
    if (!dateStr) return null;
    const cleanStr = String(dateStr).trim();
    
    // Match YYYY-MM-DD
    const ymdMatch = cleanStr.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (ymdMatch) {
      const year = parseInt(ymdMatch[1], 10);
      const month = parseInt(ymdMatch[2], 10) - 1;
      const day = parseInt(ymdMatch[3], 10);
      return new Date(year, month, day, 0, 0, 0, 0);
    }

    // Match DD-MM-YYYY or DD/MM/YYYY
    const dmyMatch = cleanStr.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (dmyMatch) {
      const day = parseInt(dmyMatch[1], 10);
      const month = parseInt(dmyMatch[2], 10) - 1;
      const year = parseInt(dmyMatch[3], 10);
      return new Date(year, month, day, 0, 0, 0, 0);
    }

    const d = new Date(cleanStr);
    if (isNaN(d.getTime())) return null;
    d.setHours(0, 0, 0, 0);
    return d;
  };

  // Helper: Categorize portal task with rawTimestamp
  const categorizePortalTask = (task: MaintenanceTask): { category: 'atrasadas' | 'hoy' | 'proximas'; dateLabel: string; dateStatus: 'overdue' | 'today' | 'upcoming'; rawTimestamp: number } => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const fechaTarjeta = task.fechaCompromiso || task.fechaApertura;
    if (fechaTarjeta) {
      const taskDate = parseLocalDateWithoutTimezoneShift(fechaTarjeta);
      if (taskDate) {
        const diffDays = Math.round((taskDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        
        const dayNum = taskDate.getDate();
        const monthStr = taskDate.toLocaleDateString('es-ES', { month: 'short' });
        const formattedDate = `${dayNum} ${monthStr}`;

        if (diffDays < 0) {
          return { category: 'atrasadas', dateLabel: formattedDate, dateStatus: 'overdue', rawTimestamp: taskDate.getTime() };
        }
        if (diffDays === 0) {
          return { category: 'hoy', dateLabel: 'Hoy', dateStatus: 'today', rawTimestamp: taskDate.getTime() };
        }
        return { category: 'proximas', dateLabel: formattedDate, dateStatus: 'upcoming', rawTimestamp: taskDate.getTime() };
      }
    }

    const ref = task.refFrecuencia || 0;
    const freq = task.frecuencia || 1;

    if (ref > freq) {
      const daysOverdue = ref - freq;
      const overdueDate = new Date(today);
      overdueDate.setDate(today.getDate() - daysOverdue);
      const dayNum = overdueDate.getDate();
      const monthStr = overdueDate.toLocaleDateString('es-ES', { month: 'short' });
      return {
        category: 'atrasadas',
        dateLabel: `${dayNum} ${monthStr}`,
        dateStatus: 'overdue',
        rawTimestamp: overdueDate.getTime()
      };
    }

    if (ref >= freq || freq <= 1) {
      return {
        category: 'hoy',
        dateLabel: 'Hoy',
        dateStatus: 'today',
        rawTimestamp: today.getTime()
      };
    }

    const daysRemaining = Math.max(1, freq - ref);
    const futureDate = new Date(today);
    futureDate.setDate(today.getDate() + daysRemaining);
    const dayNum = futureDate.getDate();
    const monthStr = futureDate.toLocaleDateString('es-ES', { month: 'short' });
    return {
      category: daysRemaining <= 3 ? 'hoy' : 'proximas',
      dateLabel: daysRemaining === 1 ? 'Mañana (+1d)' : `En +${daysRemaining}d (${dayNum} ${monthStr})`,
      dateStatus: daysRemaining <= 3 ? 'today' : 'upcoming',
      rawTimestamp: futureDate.getTime()
    };
  };

  const categorizePortalCorrectivo = (corr: CorrectiveRecord): { category: 'atrasadas' | 'hoy' | 'proximas'; dateLabel: string; dateStatus: 'overdue' | 'today' | 'upcoming'; rawTimestamp: number } => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const refDateStr = corr.fecha_limite || corr.fecha_reporte;
    if (refDateStr) {
      const corrDate = parseLocalDateWithoutTimezoneShift(refDateStr);
      if (corrDate) {
        const diffDays = Math.round((corrDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        
        const dayNum = corrDate.getDate();
        const monthStr = corrDate.toLocaleDateString('es-ES', { month: 'short' });
        const formattedDate = `${dayNum} ${monthStr}`;

        if (diffDays < 0) {
          return { category: 'atrasadas', dateLabel: formattedDate, dateStatus: 'overdue', rawTimestamp: corrDate.getTime() };
        }
        if (diffDays === 0) {
          return { category: 'hoy', dateLabel: 'Hoy', dateStatus: 'today', rawTimestamp: corrDate.getTime() };
        }
        return { category: 'proximas', dateLabel: formattedDate, dateStatus: 'upcoming', rawTimestamp: corrDate.getTime() };
      }
    }

    return { category: 'hoy', dateLabel: 'Hoy', dateStatus: 'today', rawTimestamp: today.getTime() };
  };

  // Prioridad manual en Mis Tareas (09/12/2026): el técnico ordena las tarjetas de una columna arrastrándolas.
  // Se guarda en mantenimiento_ordenes.orden_prioridad (igual en todos los equipos). Clave: o:<id> preventivo, c:<codigo> correctivo
  const [prioridadMT, setPrioridadMT] = useState<Record<string, number>>({});
  const cargarPrioridadMT = async () => {
    const { data, error } = await supabase.from('mantenimiento_ordenes').select('id, codigo, orden_prioridad')
      .not('orden_prioridad', 'is', null)
      .not('estado', 'in', '("Completado","Resuelta","No ejecutada","Cancelada")');
    if (error) return; // columna aún no creada: se ordena por fecha como antes
    const m: Record<string, number> = {};
    (data || []).forEach((o: any) => { m[`o:${o.id}`] = o.orden_prioridad; if (o.codigo) m[`c:${o.codigo}`] = o.orden_prioridad; });
    setPrioridadMT(m);
  };
  useEffect(() => { if (currentPortalTech) void cargarPrioridadMT(); }, [currentPortalTech?.id]);
  // También al montar: el Planificador usa el mismo orden manual aunque no se esté viendo "como el técnico"
  useEffect(() => { void cargarPrioridadMT(); }, []);
  const clavePrioridadMT = (it: { type: string; data: any }): string | null => {
    if (it.type === 'preventivo') return it.data?.ordenId ? `o:${it.data.ordenId}` : null;
    return it.data?.codigo ? `c:${it.data.codigo}` : null;
  };
  // Reordenar a mano en el Planificador: recibe la lista ya ordenada de una columna/día y la renumera 1..n (igual que Mis Tareas)
  const reordenarPlanner = async (listaOrdenada: { tipo: 'preventivo' | 'correctivo'; item: any }[]) => {
    const nuevo = { ...prioridadMT };
    const updates: PromiseLike<any>[] = [];
    listaOrdenada.forEach((it, i) => {
      const n = i + 1;
      if (it.tipo === 'preventivo') {
        if (!it.item?.ordenId) return;
        nuevo[`o:${it.item.ordenId}`] = n;
        if (it.item?.codigoOT) nuevo[`c:${it.item.codigoOT}`] = n;
        updates.push(supabase.from('mantenimiento_ordenes').update({ orden_prioridad: n }).eq('id', it.item.ordenId));
      } else {
        if (!it.item?.codigo) return;
        nuevo[`c:${it.item.codigo}`] = n;
        updates.push(supabase.from('mantenimiento_ordenes').update({ orden_prioridad: n }).eq('codigo', it.item.codigo));
      }
    });
    setPrioridadMT(nuevo);
    const res = await Promise.all(updates);
    const err = res.find(r => r.error)?.error;
    if (err) {
      alert(/orden_prioridad/i.test(err.message)
        ? 'Falta crear la columna de prioridad en la base: ejecute el SQL mant_orden_prioridad.sql.'
        : `No se guardó el nuevo orden: ${err.message}`);
      void cargarPrioridadMT();
    }
  };

  // Planner Board Columns Categorization: Atrasadas, Hoy, Próximas, Completadas
  const plannerColumns = useMemo(() => {
    type EnrichedPortalItem = {
      id: string;
      type: 'preventivo' | 'correctivo';
      data: MaintenanceTask | CorrectiveRecord;
      category: 'atrasadas' | 'hoy' | 'proximas' | 'completadas';
      cleanCode: string;
      title: string;
      maquina: string;
      planta: string;
      durationHours: number;
      dateLabel: string;
      dateStatus: 'overdue' | 'today' | 'upcoming';
      rawTimestamp: number;
      status: string;
      prioridad?: 'Alta' | 'Media' | 'Baja';
    };

    const atrasadas: EnrichedPortalItem[] = [];
    const hoy: EnrichedPortalItem[] = [];
    const proximas: EnrichedPortalItem[] = [];
    const completadas: EnrichedPortalItem[] = [];

    if (!currentPortalTech) {
      return { atrasadas, hoy, proximas, completadas };
    }

    // Process Correctivos
    filteredPortalTechCorrectivos.forEach((c, cIdx) => {
      const { category, dateLabel, dateStatus, rawTimestamp } = categorizePortalCorrectivo(c);
      const codeStr = c.codigo || `CORR-${c.id}`;
      const cleanCode = codeStr.replace(/^\[+|\]+$/g, '').trim();

      const isCompleted = c.estado === 'Resuelta';
      const cierreCorr = isCompleted ? parseLocalDateWithoutTimezoneShift(c.fecha_cierre || c.fecha_limite || c.fecha_reporte) : null;
      // Completadas: últimos 30 días (igual que las preventivas y que la columna del técnico en el Planificador)
      if (isCompleted) { const d30 = new Date(); d30.setHours(0, 0, 0, 0); d30.setDate(d30.getDate() - 30); if (cierreCorr && cierreCorr < d30) return; }
      const item: EnrichedPortalItem = {
        id: `corr_${c.codigo || c.id}_${cIdx}`,
        type: 'correctivo',
        data: c,
        category: isCompleted ? 'completadas' : category,
        cleanCode,
        title: c.sintoma,
        maquina: c.maquina,
        planta: c.planta,
        durationHours: c.duracion_estimada_min ? Math.round((c.duracion_estimada_min / 60) * 10) / 10 : 0.5,
        dateLabel,
        dateStatus,
        rawTimestamp: cierreCorr ? cierreCorr.getTime() : rawTimestamp,
        status: c.estado || 'Abierta',
        prioridad: c.prioridad,
      };

      if (isCompleted) {
        completadas.push(item);
      } else if (category === 'atrasadas') {
        atrasadas.push(item);
      } else if (category === 'hoy') {
        hoy.push(item);
      } else {
        proximas.push(item);
      }
    });

    // Process Preventivos PMP
    filteredPortalTechTasks.forEach((t, tIdx) => {
      const { category, dateLabel, dateStatus, rawTimestamp } = categorizePortalTask(t);
      const codeStr = t.code || t.csvId || `MP-${t.id}`;
      const cleanCode = codeStr.replace(/^\[+|\]+$/g, '').trim();
      const cleanDuration = Math.round((t.durationHours || 0.5) * 10) / 10;

      const isCompleted = t.status === 'Completado';
      const item: EnrichedPortalItem = {
        id: `task_${t.code || t.csvId || t.id}_${tIdx}`,
        type: 'preventivo',
        data: t,
        category: isCompleted ? 'completadas' : (t.status === 'Incompleto' ? 'atrasadas' : category),
        cleanCode,
        title: t.title,
        maquina: t.maquina,
        planta: t.planta,
        durationHours: cleanDuration,
        dateLabel,
        dateStatus,
        rawTimestamp,
        status: t.status || 'Pendiente',
      };

      if (isCompleted) {
        completadas.push(item);
      } else if (t.status === 'Incompleto' || category === 'atrasadas') {
        atrasadas.push(item);
      } else if (category === 'hoy') {
        hoy.push(item);
      } else {
        proximas.push(item);
      }
    });

    // Órdenes PREV completadas (fecha de cierre)
    const yaEstan = new Set(completadas.map(i => (i.data as MaintenanceTask).ordenId).filter(Boolean));
    portalTechCompletadas.forEach((t, tIdx) => {
      if (yaEstan.has(t.ordenId)) return;
      const cierre = parseLocalDateWithoutTimezoneShift(t.fechaCierre) || new Date();
      completadas.push({
        id: `done_${t.ordenId || t.codigoOT || tIdx}`,
        type: 'preventivo',
        data: t,
        category: 'completadas',
        cleanCode: (t.codigoOT || t.code || t.csvId || `MP-${t.id}`).replace(/^\[+|\]+$/g, '').trim(),
        title: t.title,
        maquina: t.maquina,
        planta: t.planta,
        durationHours: t.tiempoEjecucionMin ? Math.round((t.tiempoEjecucionMin / 60) * 10) / 10 : Math.round((t.durationHours || 0.5) * 10) / 10,
        dateLabel: `${cierre.getDate()} ${cierre.toLocaleDateString('es-ES', { month: 'short' })}`,
        dateStatus: 'today',
        rawTimestamp: cierre.getTime(),
        status: 'Completado',
      });
    });

    // Orden (de más a menos urgente): 1) prioridad que puso el técnico arrastrando; 2) correctivos primero;
    // 3) fecha (lo más atrasado/próximo arriba); 4) menor frecuencia primero (un D01 antes que un S04).
    const prio = (it: EnrichedPortalItem) => { const k = clavePrioridadMT(it); return k && prioridadMT[k] != null ? prioridadMT[k] : Number.MAX_SAFE_INTEGER; };
    const dia = (ts: number) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
    const tipoCorr = (it: EnrichedPortalItem) => (it.type === 'correctivo' ? 0 : 1);
    const frecIt = (it: EnrichedPortalItem) => it.type === 'preventivo' ? (Number((it.data as MaintenanceTask).frecuencia) || 9999) : 0;
    const porPrioridad = (a: EnrichedPortalItem, b: EnrichedPortalItem) =>
      prio(a) - prio(b) || tipoCorr(a) - tipoCorr(b) || a.rawTimestamp - b.rawTimestamp || frecIt(a) - frecIt(b);
    return {
      atrasadas: atrasadas.sort(porPrioridad),
      hoy: hoy.sort(porPrioridad),
      proximas: proximas.sort((a, b) => dia(a.rawTimestamp) - dia(b.rawTimestamp) || porPrioridad(a, b)),
      completadas: completadas.sort((a, b) => b.rawTimestamp - a.rawTimestamp),
    };
  }, [currentPortalTech, filteredPortalTechCorrectivos, filteredPortalTechTasks, portalTechCompletadas, prioridadMT]);

  // Individual Planner Metrics & Analytics for the active technician
  const plannerStats = useMemo(() => {
    const total = portalTechTasks.length + portalTechCorrectivos.length;
    const compTasks = portalTechTasks.filter(t => t.status === 'Completado').length;
    const compCorrs = portalTechCorrectivos.filter(c => c.estado === 'Resuelta').length;
    const completadasCount = compTasks + compCorrs;

    const prevAtrasadas = plannerColumns.atrasadas.filter(i => i.type === 'preventivo').length;
    const prevHoy = plannerColumns.hoy.filter(i => i.type === 'preventivo').length;
    const prevProximas = plannerColumns.proximas.filter(i => i.type === 'preventivo').length;

    const corrAtrasadas = plannerColumns.atrasadas.filter(i => i.type === 'correctivo').length;
    const corrHoy = plannerColumns.hoy.filter(i => i.type === 'correctivo').length;
    const corrProximas = plannerColumns.proximas.filter(i => i.type === 'correctivo').length;

    const todayHoras = Number(plannerColumns.hoy.reduce((acc, i) => acc + (i.durationHours || 0), 0).toFixed(1));
    const capacityBase = currentPortalTech?.capacity || 7.2;
    const todayPctCarga = Math.round((todayHoras / capacityBase) * 100);

    let todaySemaforoClass = 'bg-[#59a96a] text-white';
    // Semáforo de carga: verde hasta 100 %, amarillo hasta 105 %, rojo por encima de 105 %
    if (todayPctCarga > 105) {
      todaySemaforoClass = 'bg-[#d14747] text-white';
    } else if (todayPctCarga > 100) {
      todaySemaforoClass = 'bg-[#deb841] text-white';
    }

    return {
      total,
      completadasCount,
      atrasadasCount: plannerColumns.atrasadas.length,
      hoyCount: plannerColumns.hoy.length,
      proximasCount: plannerColumns.proximas.length,
      pctCumplimiento: total > 0 ? Math.round((completadasCount / total) * 100) : 0,
      totalHorasEst: Number(portalTechTasks.reduce((acc, t) => acc + (t.durationHours || 0), 0).toFixed(1)),
      horasCompletadas: Number(portalTechTasks.filter(t => t.status === 'Completado').reduce((acc, t) => acc + (t.durationHours || 0), 0).toFixed(1)),
      // Abiertas (igual que el Planificador): las cerradas se ven en Completadas
      totalPreventivos: portalTechTasks.filter(t => t.status !== 'Completado').length,
      totalCorrectivos: portalTechCorrectivos.filter(c => c.estado !== 'Resuelta').length,
      preventivosCompletados: compTasks,
      correctivosResueltos: compCorrs,
      prevAtrasadas,
      prevHoy,
      prevProximas,
      corrAtrasadas,
      corrHoy,
      corrProximas,
      todayHoras,
      capacityBase,
      todayPctCarga,
      todaySemaforoClass,
    };
  }, [portalTechTasks, portalTechCorrectivos, plannerColumns, currentPortalTech]);

  // Mis Tareas (28/11/2026): mismas tarjetas que el Planificador sin "Reasignar": fecha con calendario, arrastrar a otro
  // día con clic sostenido, horas y % de carga por sección y Próximas separadas por día con su carga
  type ItemMisTareas = (typeof plannerColumns)['hoy'][number];
  const [arrastreMT, setArrastreMT] = useState<ItemMisTareas | null>(null);
  const [limiteMT, setLimiteMT] = useState<Record<string, number>>({ atrasadas: 40, hoy: 40, completadas: 40 });
  const verMasMT = (col: 'atrasadas' | 'hoy' | 'completadas', total: number) => total > (limiteMT[col] || 40) ? (
    <button type="button" onClick={() => setLimiteMT(l => ({ ...l, [col]: (l[col] || 40) + 40 }))}
      className="w-full py-1.5 rounded-xl border border-dashed border-slate-300 bg-white/70 hover:bg-white text-[11px] font-bold text-[#324354] cursor-pointer">
      Ver {Math.min(40, total - (limiteMT[col] || 40))} más · se muestran {limiteMT[col] || 40} de {total}
    </button>
  ) : null;
  const [diaSobreMT, setDiaSobreMT] = useState<string | null>(null);
  const isoDiaMT = (v: number | Date) => { const d = new Date(v); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const hoyIsoMT = isoDiaMT(new Date());
  const moverFechaMT = async (item: ItemMisTareas | null, fecha: string) => {
    setArrastreMT(null); setDiaSobreMT(null);
    if (!item || !fecha || fecha === isoDiaMT(item.rawTimestamp)) return;
    await cambiarFechaCierrePlanificador(item.type, item.data, fecha);
  };
  // Lista a la que pertenece una tarjeta para priorizar: Atrasadas, Hoy, o un día de Próximas
  const listaMT = (it: ItemMisTareas) => it.category === 'proximas' ? `p:${isoDiaMT(it.rawTimestamp)}` : it.category;
  const [sobreTarjetaMT, setSobreTarjetaMT] = useState<string | null>(null);
  // Soltar una tarjeta sobre otra de la MISMA lista: queda justo antes de ella; la lista se renumera 1..n en la base
  const reordenarMT = async (arrastrada: ItemMisTareas, destino: ItemMisTareas) => {
    setArrastreMT(null); setDiaSobreMT(null); setSobreTarjetaMT(null);
    if (arrastrada.id === destino.id) return;
    const todas = destino.category === 'atrasadas' ? plannerColumns.atrasadas : destino.category === 'hoy' ? plannerColumns.hoy : plannerColumns.proximas;
    const lista = todas.filter(i => listaMT(i) === listaMT(destino) && i.id !== arrastrada.id);
    lista.splice(lista.findIndex(i => i.id === destino.id), 0, arrastrada);
    const cambios: { tipo: string; data: any; n: number }[] = [];
    const nuevo = { ...prioridadMT };
    lista.forEach((it, i) => { const k = clavePrioridadMT(it); if (!k) return; nuevo[k] = i + 1; cambios.push({ tipo: it.type, data: it.data, n: i + 1 }); });
    setPrioridadMT(nuevo);
    const res = await Promise.all(cambios.map(c => c.tipo === 'preventivo'
      ? supabase.from('mantenimiento_ordenes').update({ orden_prioridad: c.n }).eq('id', c.data.ordenId)
      : supabase.from('mantenimiento_ordenes').update({ orden_prioridad: c.n }).eq('codigo', c.data.codigo)));
    const err = res.find(r => r.error)?.error;
    if (err) {
      alert(/orden_prioridad/i.test(err.message)
        ? 'Falta crear la columna de prioridad en la base: ejecute el SQL mant_orden_prioridad.sql.'
        : `No se guardó el nuevo orden: ${err.message}`);
      void cargarPrioridadMT();
    }
  };
  const zonaDiaMT = (iso: string) => ({
    onDragOver: (e: React.DragEvent) => { if (!arrastreMT) return; e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'move'; if (diaSobreMT !== iso) setDiaSobreMT(iso); },
    onDrop: (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); void moverFechaMT(arrastreMT, iso); },
  });
  const gruposPorDiaMT = (items: ItemMisTareas[], recientesPrimero = false) => items.reduce<{ iso: string; fecha: Date; items: ItemMisTareas[]; horas: number }[]>((gs, it) => {
    const d = new Date(it.rawTimestamp); d.setHours(0, 0, 0, 0);
    const iso = isoDiaMT(d);
    let g = gs.find(x => x.iso === iso);
    if (!g) { g = { iso, fecha: d, items: [], horas: 0 }; gs.push(g); }
    g.items.push(it); g.horas += it.durationHours || 0;
    return gs;
  }, []).sort((a, b) => recientesPrimero ? b.fecha.getTime() - a.fecha.getTime() : a.fecha.getTime() - b.fecha.getTime());
  const colorCargaMT = (pct: number) => pct > 100 ? 'text-rose-700' : pct >= 85 ? 'text-amber-700' : 'text-[#324354]';
  const cargaSeccionMT = (items: ItemMisTareas[], dias: number) => {
    const horas = items.reduce((t, it) => t + (it.durationHours || 0), 0);
    const cap = plannerStats.capacityBase * Math.max(1, dias);
    const pct = Math.round((horas / cap) * 100);
    return (
      <span className={`text-[9.5px] font-black whitespace-nowrap px-1.5 rounded-md bg-white/70 ${colorCargaMT(pct)}`}
        title={`${horas.toFixed(1)} h de mantenimiento: ${pct}% de ${cap.toFixed(1)} h (${Math.max(1, dias)} día(s))`}>
        {horas.toFixed(1)}h · {pct}%
      </span>
    );
  };
  const estadoBadgeMT = (status: string) => (
    <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold border transition-all ${
      status === 'Resuelta' || status === 'Completado' ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
      : status === 'En Proceso' ? 'bg-amber-50 text-amber-800 border-amber-300'
      : status === 'No ejecutada' || status === 'Cancelada' ? 'bg-slate-100 text-slate-500 border-slate-300 line-through'
      : 'bg-[#F6F3EE] text-[#324354] border-[#e2ded5]'}`}>
      {status === 'Resuelta' || status === 'Completado' ? '🟢 ' : status === 'En Proceso' ? '🟡 ' : status === 'No ejecutada' || status === 'Cancelada' ? '⚪ ' : '🔴 '}{status}
    </span>
  );
  const tarjetaMT = (item: ItemMisTareas, bordeHover: string) => {
    const codigoOT = item.type === 'preventivo' ? (item.data as MaintenanceTask).codigoOT : null;
    const estiloFecha = { overdue: 'bg-rose-50 text-rose-700 border-rose-200 font-black', today: 'bg-emerald-50 text-emerald-800 border-emerald-200 font-bold', upcoming: 'bg-sky-50 text-sky-800 border-sky-200 font-medium' }[item.dateStatus];
    const iso = isoDiaMT(item.rawTimestamp);
    return (
      <div
        key={item.id}
        draggable
        onDragStart={e => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', item.id); setTimeout(() => setArrastreMT(item), 0); }}
        onDragEnd={() => { setArrastreMT(null); setDiaSobreMT(null); setSobreTarjetaMT(null); }}
        // Sobre otra tarjeta de la misma lista = priorizar; de otra lista sigue al día (cambia la fecha)
        onDragOver={e => {
          if (!arrastreMT || item.category === 'completadas' || listaMT(arrastreMT) !== listaMT(item)) return;
          e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'move';
          if (sobreTarjetaMT !== item.id) setSobreTarjetaMT(item.id);
        }}
        onDragLeave={() => { if (sobreTarjetaMT === item.id) setSobreTarjetaMT(null); }}
        onDrop={e => {
          if (!arrastreMT || item.category === 'completadas' || listaMT(arrastreMT) !== listaMT(item)) return;
          e.preventDefault(); e.stopPropagation(); void reordenarMT(arrastreMT, item);
        }}
        onClick={() => {
          if (item.type === 'correctivo') handleOpenCorrectivoDetail(item.data as CorrectiveRecord);
          else handleOpenPreventivoExecution(item.data as MaintenanceTask);
        }}
        className={`bg-white rounded-xl p-2.5 border border-[#e2ded5] shadow-2xs hover:shadow-md ${bordeHover} transition-all flex flex-col gap-1.5 group relative cursor-grab active:cursor-grabbing select-none ${arrastreMT?.id === item.id ? 'opacity-40' : ''} ${sobreTarjetaMT === item.id && arrastreMT?.id !== item.id ? 'border-t-4 border-t-[#324354] -mt-0.5' : ''}`}
        title="Clic para abrir el detalle · arrastre sobre otra tarjeta de la misma columna para priorizarla, o a otro día para cambiar la fecha"
      >
        {/* Arriba: orden PREV, código del plan, fecha (clic = calendario) y duración */}
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1 min-w-0">
            {codigoOT && (
              <span className="px-1.5 py-0.5 rounded text-[8.5px] font-bold font-mono border tracking-tight leading-tight truncate max-w-[80px] bg-sky-50 text-sky-800 border-sky-200 shrink-0" title={`Orden de trabajo ${codigoOT}`}>{codigoOT}</span>
            )}
            <span className={`px-1.5 py-0.5 rounded text-[8.5px] font-medium font-mono border tracking-tight leading-tight truncate max-w-[95px] ${item.type === 'correctivo' ? 'bg-rose-50/60 text-rose-700/80 border-rose-200/60' : 'bg-slate-100 text-slate-500 border-slate-200/80'}`} title={item.cleanCode}>
              [{item.cleanCode}]
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button type="button"
              onClick={e => { e.stopPropagation(); const el = e.currentTarget.querySelector('input'); if (!el) return; try { el.showPicker(); } catch { el.focus(); el.click(); } }}
              className={`relative px-1.5 py-0.2 rounded text-[8.5px] border flex items-center gap-0.5 leading-tight cursor-pointer hover:ring-2 hover:ring-[#324354]/20 ${estiloFecha}`}
              title={`Fecha de cierre: ${item.dateLabel} · clic para cambiarla`}>
              <Calendar className="w-2.5 h-2.5 opacity-80" />
              <span>{item.dateLabel}</span>
              <input type="date" defaultValue={iso} min={hoyIsoMT} tabIndex={-1} aria-hidden="true"
                onClick={e => e.stopPropagation()}
                onChange={e => { const v = e.target.value; if (v && v !== iso) void moverFechaMT(item, v); }}
                className="absolute inset-0 w-full h-full opacity-0 pointer-events-none" />
            </button>
            <span className="text-[8.5px] font-bold text-gray-500 shrink-0">⏱️ {item.durationHours}h</span>
          </div>
        </div>
        <div>
          <h4 className="font-bold text-[10.5px] text-[#324354] leading-tight line-clamp-2 group-hover:text-blue-900 transition-colors">{item.title}</h4>
        </div>
        <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-gray-100 mt-0.5">
          <div className="flex items-center gap-1 text-[9px] text-gray-500 font-medium min-w-0 flex-1 truncate">
            <span className="shrink-0">🏭</span>
            <span className="font-bold text-[#324354] font-mono shrink-0">{obtenerCodigoPlanta(item.planta, plantasNomenclatura)}</span>
            {item.maquina && (<><span className="text-gray-300">•</span><span className="truncate text-gray-500">{item.maquina}</span></>)}
          </div>
          <div className="shrink-0 flex items-center gap-1">
            {estadoBadgeMT(item.status)}
            <Eye className="w-3 h-3 text-gray-400 group-hover:text-[#324354] transition-colors" />
          </div>
        </div>
      </div>
    );
  };

  // Repuestos (antes Mantenimiento → Almacén): filtro de planta desde la gráfica de Indicadores
  const [plantaRepuestos, setPlantaRepuestos] = useState<string | null>(null);
  // Órdenes de Trabajo en celular: los filtros (fechas, origen, estado, técnico) se despliegan con un botón
  const [filtrosOtAbiertos, setFiltrosOtAbiertos] = useState(false);
  const [busquedaRepuestos, setBusquedaRepuestos] = useState<string>('');

  // Novedades: círculo con las novedades (altas y medias) del último resumen diario que el usuario aún no ha visto
  const [novedadesPendientes, setNovedadesPendientes] = useState(0);
  const ultimoResumenRef = useRef<string | null>(null);
  useEffect(() => {
    supabase.from('mant_resumen_diario').select('fecha, datos').order('fecha', { ascending: false }).limit(1).maybeSingle()
      .then(({ data, error }) => {
        if (error || !data) return;
        ultimoResumenRef.current = data.fecha;
        let visto = '';
        try { visto = localStorage.getItem('mant_novedades_vistas') || ''; } catch { /* sin almacenamiento */ }
        const n = ((data.datos as any)?.novedades || []).filter((x: any) => x.nivel !== 'info').length;
        setNovedadesPendientes(visto >= data.fecha || activeTab === 'novedades' ? 0 : n);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (activeTab !== 'novedades') return;
    setNovedadesPendientes(0);
    try { if (ultimoResumenRef.current) localStorage.setItem('mant_novedades_vistas', ultimoResumenRef.current); } catch { /* sin almacenamiento */ }
  }, [activeTab]);

  // SubHeader Navigation Items matching FIRPLAK Pattern
  const subNavItems: { id: TabType; label: string; icon: React.ReactNode }[] = ([
    { id: 'planificador', label: 'Planificador', icon: <Layers size={14} /> },
    { id: 'novedades', label: 'Novedades', icon: <BellRing size={14} /> },
    { id: 'tecnico', label: 'Mis Tareas', icon: <User size={14} /> },
    { id: 'preventivo', label: 'Preventivo', icon: <FileSpreadsheet size={14} /> },
    { id: 'historial', label: 'Órdenes', icon: <History size={14} /> },
    { id: 'indicadores', label: 'Indicadores', icon: <BarChart3 size={14} /> },
    { id: 'maquinas', label: 'Máquinas', icon: <Cpu size={14} /> },
    { id: 'repuestos', label: 'Repuestos', icon: <IconoRodamiento size={14} /> },
    { id: 'pedidos', label: 'Pedidos', icon: <ShoppingCart size={14} /> },
    { id: 'configuracion', label: 'Configuración', icon: <Settings size={14} /> },
  ] as { id: TabType; label: string; icon: React.ReactNode }[]).filter(i => !pestanasPermitidas || pestanasPermitidas.includes(i.id));

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F3EE] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="w-8 h-8 text-[#324354] animate-spin" />
          <span className="text-[#324354] font-bold text-sm">Cargando Gestor de Mantenimiento...</span>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen bg-[#F6F3EE] text-[#000000] font-sans flex flex-col selection:bg-[#324354] selection:text-white ${
      // Mis Tareas en PC (md+): la página mide exactamente la pantalla; solo se desplaza cada columna (12/12/2026)
      (activeTab === 'tecnico' && currentPortalTech) || activeTab === 'planificador' ? 'pb-16 md:pb-0 md:h-dvh md:overflow-hidden' : 'pb-16'}`}>
      {/* Background Orbs */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute -top-[10%] -left-[10%] w-[40%] h-[40%] rounded-full bg-slate-200/40 blur-[100px]"></div>
        <div className="absolute top-[20%] -right-[10%] w-[35%] h-[35%] rounded-full bg-slate-100/50 blur-[100px]"></div>
        <div className="absolute bottom-[-10%] left-[20%] w-[50%] h-[50%] rounded-full bg-[#324354]/5 blur-[120px]"></div>
      </div>

      {/* Main Top Header */}
      <Header
        title="Gestor de Mantenimiento"
        subtitle="Planificación y Asignación de Técnicos"
        userEmail={userEmail}
        showLogout={true}
        onLogout={async () => {
          await supabase.auth.signOut();
          router.push('/login');
        }}
      />

      {/* Nivel 2: pestañas del Gestor. "Planificador" despliega u oculta con su flecha el nivel 3 (barra del planificador) */}
      <div className="fixed top-12 left-0 right-0 z-40 h-10 bg-white border-b border-[#e2ded5] px-2 font-sans flex items-center shadow-xs">
        <div className="max-w-[1700px] mx-auto w-full min-w-0">
          {/* Carrusel: centradas si caben; si no, se desplazan con flechas a los lados (§2.3) */}
          <CarruselPestanas gap="gap-1">
          {subNavItems.map((item) => {
            const isActive = activeTab === item.id;
            const esPlanificador = item.id === 'planificador';
            const esMisTareas = item.id === 'tecnico';
            return (
              <button
                key={item.id}
                title={esPlanificador && isActive ? (isSubHeaderOpen ? 'Ocultar la barra del planificador' : 'Mostrar la barra del planificador')
                  : esMisTareas && isActive ? 'Ocultar / mostrar la barra de Mis Tareas' : item.label}
                onClick={(e) => {
                  if (esPlanificador && isActive) {
                    setIsSubHeaderOpen(v => !v);
                    return;
                  }
                  if (esMisTareas && isActive) {
                    const barra = document.getElementById('barra-mis-tareas');
                    if (barra) { barra.hidden = !barra.hidden; e.currentTarget.dataset.cerrada = String(barra.hidden); }
                    return;
                  }
                  if (esPlanificador) setIsSubHeaderOpen(true);
                  if (esMisTareas) e.currentTarget.dataset.cerrada = 'false';
                  setActiveTab(item.id);
                  if (item.id === 'historial') {
                    if (historyRows.length === 0) {
                      fetchHistoryRecords();
                    }
                  }
                  if (item.id === 'correctivo') {
                    if (correctiveRecords.length === 0) {
                      fetchCorrectivoRecords();
                    }
                  }
                }}
                className={`group flex items-center gap-1 h-7 px-2 rounded-lg font-bold transition-all text-[11px] 2xl:text-xs cursor-pointer whitespace-nowrap flex-shrink-0 ${
                  isActive
                    ? 'bg-[#324354] text-white shadow-md'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {item.id === 'novedades' && novedadesPendientes > 0 && (
                  <span className="ml-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#d14747] text-white text-[9.5px] font-black flex items-center justify-center shadow-sm animate-pulse"
                    title={`${novedadesPendientes} novedad(es) nuevas en el resumen de mantenimiento`}>{novedadesPendientes > 99 ? '99+' : novedadesPendientes}</span>
                )}
                {esPlanificador && (isActive && isSubHeaderOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />)}
                {esMisTareas && (isActive
                  ? <><ChevronUp size={14} className="group-data-[cerrada=true]:hidden" /><ChevronDown size={14} className="hidden group-data-[cerrada=true]:block" /></>
                  : <ChevronDown size={14} />)}
              </button>
            );
          })}
          </CarruselPestanas>
        </div>
      </div>

      {/* Main Content Area: el Header ya deja su espacio (48); aquí se suman el nivel 2 (40) y, en el planificador, el nivel 3 (40) */}
      <main className={`relative z-10 max-w-[1700px] w-full mx-auto px-2 sm:px-4 lg:px-6 flex-1 flex flex-col gap-1.5 transition-all duration-300 ${
        activeTab === 'planificador' && isSubHeaderOpen ? 'pt-[88px]' : 'pt-[48px]'
      } ${(activeTab === 'tecnico' && currentPortalTech) || activeTab === 'planificador' ? 'md:min-h-0 md:pb-3' : ''}`}>

        {/* ========================================================================= */}
        {/* VIEW 1: PLANIFICADOR (ADMIN PLANNER DASHBOARD) */}
        {/* ========================================================================= */}
        {activeTab === 'planificador' && puedeEditarPlanificador && (
          <div className="flex flex-col gap-2 animate-in fade-in duration-300 md:flex-1 md:min-h-0">
            <PlannerTecnicosColumnas
              technicians={technicians}
              tasks={tareasConOrdenes.planificador}
              correctiveRecords={correctiveRecords}
              preventivosCompletados={preventivosCompletadosTodos}
              onRepartirPendientes={puedeEditarPlanificador ? repartirPendientes : undefined}
              isSubHeaderOpen={isSubHeaderOpen}
              onUpdateTaskTech={(task, newTechId) => handleReasignarTarea(task as unknown as MaintenanceTask, newTechId)}
              onUpdateCorrectivoTech={(corrId, newTechName, newTechId) => handleAssignTechToCorrectivo(corrId, newTechName, newTechId)}
              onRefreshData={() => fetchData(true)}
              syncing={syncing}
              onOpenPortalForTech={(techId) => {
                setActiveTechId(techId);
                setVerComoId(techId);
                sessionStorage.setItem('techflow_active_tech_id', techId.toString());
                setActiveTab('tecnico');
              }}
              onOpenNewCorrectivo={handleOpenNewCorrectivo}
              onOpenNewTpm={handleOpenNewTpm}
              onSaveTask={handleSavePreventivoFromPlanner}
              onSaveCorrectivo={handleSaveCorrectivoFromPlanner}
              onCambiarFechaCierre={cambiarFechaCierrePlanificador}
              onOpenCorrectivoDetail={(corr) => handleOpenCorrectivoDetail(corr as unknown as CorrectiveRecord)}
              onOpenPreventivoDetail={(task) => handleOpenPreventivoExecution(task as unknown as MaintenanceTask)}
              ordenManual={prioridadMT}
              onReordenarManual={puedeEditarPlanificador ? reordenarPlanner : undefined}
            />
          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 1b: TOTAL TAREAS = el mismo Planificador en modo solo consulta (para los técnicos) */}
        {/* ========================================================================= */}
        {activeTab === 'novedades' && <ResumenDiarioMantenimiento />}

        {/* Planificador en modo solo vista (permiso "Planificador (solo vista)" y técnicos) */}
        {activeTab === 'planificador' && !puedeEditarPlanificador && (
          <div className="flex flex-col gap-2 animate-in fade-in duration-300 md:flex-1 md:min-h-0">
            <PlannerTecnicosColumnas
              technicians={technicians}
              tasks={tareasConOrdenes.planificador}
              correctiveRecords={correctiveRecords}
              preventivosCompletados={preventivosCompletadosTodos}
              onRepartirPendientes={puedeEditarPlanificador ? repartirPendientes : undefined}
              isSubHeaderOpen={isSubHeaderOpen}
              soloLectura
              onUpdateTaskTech={() => {}}
              onUpdateCorrectivoTech={() => {}}
              syncing={syncing}
              onOpenCorrectivoDetail={(corr) => { handleOpenCorrectivoDetail(corr as unknown as CorrectiveRecord); setDetalleSoloLectura(true); }}
              onOpenPreventivoDetail={(task) => { handleOpenPreventivoExecution(task as unknown as MaintenanceTask); setDetalleSoloLectura(true); }}
              ordenManual={prioridadMT}
            />
          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 2: PORTAL DE TÉCNICOS */}
        {/* ========================================================================= */}
        {activeTab === 'tecnico' && (
          <div className={`flex flex-col gap-3 w-full ${!currentPortalTech ? 'max-w-4xl mx-auto' : 'w-full md:flex-1 md:min-h-0'} animate-in fade-in duration-300`}>
            
            {!currentPortalTech ? (
              /* Usuario que no es técnico (jefe, planificador): elige de quién ver el tablero.
                 Los técnicos entran directo a su tablero por su usuario (techDelUsuario). */
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#e2ded5] shadow-[0_4px_25px_rgba(50,67,84,0.06)] text-center flex flex-col items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-[#324354]/10 text-[#324354] flex items-center justify-center">
                  <User className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-[#324354]">Mis Tareas</h2>
                  <p className="text-sm text-gray-500 mt-1">
                    {technicians.length ? <>Tu usuario ({userEmail}) no corresponde a ningún técnico. Elige el técnico cuyo tablero quieres ver.</> : 'Cargando técnicos…'}
                  </p>
                </div>

                <div className="pt-3 border-t border-gray-100 w-full">
                  <div className="text-xs text-gray-400 font-semibold mb-3">Técnicos:</div>
                  <div className="flex flex-wrap gap-2 justify-center">
                    {technicians.filter(t => t.id !== 9999).map(t => (
                      <button
                        key={t.id}
                        onClick={() => {
                          setActiveTechId(t.id);
                          sessionStorage.setItem('techflow_active_tech_id', t.id.toString());
                        }}
                        className="px-3 py-1.5 bg-[#F6F3EE] hover:bg-[#324354] hover:text-white text-xs font-semibold text-[#324354] rounded-xl transition-all border border-gray-200 cursor-pointer"
                      >
                        {t.name}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              /* Step 2: Tech Task Execution List - Compact Fused Banner & 4-Column Board */
              <div className="flex flex-col gap-2.5 animate-in fade-in duration-300 md:flex-1 md:min-h-0">
                
                {/* 1. Integrated Compact Tech Profile, Search & Action Banner (se oculta con la flecha de la pestaña) */}
                <div id="barra-mis-tareas"><div className="bg-[#324354] text-white rounded-2xl px-2 sm:px-3.5 py-1.5 sm:py-2 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-1.5 sm:gap-2.5 shadow-md border border-slate-700/40">
                  
                  {/* Left: Tech Info (Avatar, Name, Turno, ID, Cédula) */}
                  <div className={`items-center gap-2 sm:gap-2.5 min-w-0 lg:max-w-[38%] ${verComoTech ? 'flex' : 'hidden sm:flex'}`}>
                    <div className="w-8 h-8 rounded-xl bg-white/10 hidden sm:flex items-center justify-center text-white shrink-0">
                      <User className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      {/* Vista como el técnico: aviso pequeño encima del nombre (no ocupa ancho ni se monta sobre el buscador) */}
                      {verComoTech && (
                        <p className="text-[9px] font-black uppercase tracking-wider text-amber-300 leading-none mb-0.5 flex items-center gap-1" title="Está viendo Mis Tareas como la ve este técnico">
                          <Eye className="w-2.5 h-2.5" /> Vista como el técnico
                        </p>
                      )}
                      <h2 className="text-sm sm:text-base font-bold truncate leading-tight">{currentPortalTech.name}</h2>
                      <p className="hidden sm:block text-[10px] sm:text-[11px] text-slate-300 truncate leading-tight" title={`Turno: ${getTurnoLabel(currentPortalTech.turno)} · ID: ${currentPortalTech.id}${currentPortalTech.documento ? ` · Cédula: ${currentPortalTech.documento}` : ''}`}>
                        Turno: <strong>{getTurnoLabel(currentPortalTech.turno)}</strong> · ID: {currentPortalTech.id} {currentPortalTech.documento ? `· Cédula: ${currentPortalTech.documento}` : ''}
                      </p>
                    </div>
                    {/* Celular: totales en el mismo renglón del nombre */}
                    <span className="hidden shrink-0 items-center gap-1.5 bg-white/10 px-2 py-0.5 rounded-lg border border-white/10 text-[11px] font-bold">
                      <span className="text-sky-200">🔧 {plannerStats.totalPreventivos}</span>
                      <span className="text-white/20">|</span>
                      <span className="text-rose-300">🚨 {plannerStats.totalCorrectivos}</span>
                    </span>
                  </div>

                  {/* Right: Integrated Search Input + Crear Correctivo + Stats Pill + Exit Button */}
                  <div className="flex items-center gap-1.5 sm:gap-2 flex-1 justify-end flex-nowrap min-w-0">
                    
                    {/* Realtime Search Input (Amplio) */}
                    <div className="relative flex-1 min-w-0 sm:min-w-[240px]">
                      <Search className="w-3.5 h-3.5 text-slate-300 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={portalSearchQuery}
                        onChange={(e) => setPortalSearchQuery(e.target.value)}
                        placeholder="Buscar máquina, código, detalle, planta…"
                        className="w-full pl-8 pr-7 py-1.5 sm:py-1 bg-white/10 hover:bg-white/15 focus:bg-white text-xs text-white focus:text-[#324354] placeholder-slate-300 focus:placeholder-gray-400 rounded-xl border border-white/20 focus:border-[#324354] focus:outline-none transition-all shadow-inner"
                      />
                      {portalSearchQuery && (
                        <button
                          onClick={() => setPortalSearchQuery('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-300 hover:text-white p-0.5 cursor-pointer"
                          title="Limpiar búsqueda"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Botones: + Correctivo & + TPM */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      {/* + Correctivo */}
                      <button
                        onClick={() => {
                          setNewCorrectivoForm({
                            maquina: '',
                            planta: currentPortalTech?.plantas?.[0] || currentPortalTech?.planta || 'Mármol Sintético',
                            sintoma: '',
                            prioridad: 'Alta',
                            tecnico_asignado: currentPortalTech?.name || '',
                            fecha_limite: '',
                            accion_tomada: '',
                            fotos: []
                          });
                          setShowCorrectivoModal(true);
                        }}
                        className="flex items-center gap-1 px-2.5 py-1 bg-rose-600 hover:bg-rose-500 active:scale-95 text-white rounded-xl text-xs font-bold shadow-2xs hover:shadow-xs transition-all cursor-pointer whitespace-nowrap shrink-0 border border-rose-700"
                        title="Reportar nuevo mantenimiento correctivo"
                      >
                        <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                        <span className="hidden sm:inline">Correctivo</span>
                      </button>

                      {/* + TPM */}
                      <button
                        onClick={() => {
                          const defaultName = currentPortalTech?.name || 'Técnico FIRPLAK';
                          setTpmFormData({
                            tipo_tarjeta: 'roja',
                            maquina: '',
                            planta: currentPortalTech?.plantas?.[0] || currentPortalTech?.planta || 'Mármol Sintético',
                            detectada_por: defaultName,
                            descripcion_que: '',
                            prioridad: 'Alta',
                            accion_inmediata: '',
                            fotos: []
                          });
                          setTpmValidationMsg(null);
                          setShowCreateTpmModal(true);
                        }}
                        className="flex items-center gap-1 px-2.5 py-1 bg-[#25323f] hover:bg-[#1a2530] active:scale-95 text-white rounded-xl text-xs font-bold shadow-2xs hover:shadow-xs transition-all cursor-pointer whitespace-nowrap shrink-0 border border-white/20"
                        title="Crear nueva tarjeta TPM / Mantenimiento Autónomo"
                      >
                        <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                        <span className="hidden sm:inline">TPM</span>
                      </button>
                    </div>

                    {/* Totales Preventivos y Correctivos */}
                    <div className="hidden sm:flex items-center gap-2 bg-white/10 px-3 py-1 rounded-xl shrink-0 border border-white/10 text-xs shadow-inner">
                      {/* Preventivos */}
                      <span className="font-bold text-sky-200 whitespace-nowrap">
                        🔧 {plannerStats.totalPreventivos} Prev.
                      </span>

                      <span className="text-white/20">|</span>

                      {/* Correctivos */}
                      <span className="font-bold text-rose-300 whitespace-nowrap">
                        🚨 {plannerStats.totalCorrectivos} Corr.
                      </span>
                    </div>

                    {/* Volver a la lista (solo quien no es técnico: el técnico ve siempre su propio tablero) */}
                    {verComoTech ? <button
                      onClick={() => { setVerComoId(null); setActiveTab('planificador'); }}
                      className="flex items-center gap-1 px-2.5 py-1 bg-amber-400 hover:bg-amber-300 text-[#324354] rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0"
                      title="Salir de la vista como técnico y volver al Planificador"
                    >
                      <LogOut className="w-3.5 h-3.5" /> Salir
                    </button> : !techDelUsuario && <button
                      onClick={() => {
                        setActiveTechId(null);
                        sessionStorage.removeItem('techflow_active_tech_id');
                      }}
                      className="p-1.5 bg-white/10 hover:bg-white/20 text-white rounded-xl transition-all cursor-pointer shrink-0"
                      title="Ver otro técnico"
                    >
                      <LogOut className="w-4 h-4" />
                    </button>}

                  </div>

                </div></div>

                {/* 2. 4-Column Board View: Atrasadas, Hoy, Próximas, Completadas (1 columna por pantalla en celular con scroll lateral, 4 columnas en PC) */}
                <div
                  className="flex md:grid md:grid-cols-4 gap-2.5 items-start md:items-stretch w-full min-w-0 overflow-x-auto md:overflow-hidden scrollbar-none pb-2 md:pb-0 snap-x snap-mandatory md:snap-none md:flex-1 md:min-h-0">
                  
                  {/* COLUMNA 1: ATRASADAS */}
                  <div className="w-full sm:w-[340px] md:w-full shrink-0 min-w-0 snap-start snap-always flex flex-col h-[max(380px,calc(100dvh-186px))] md:h-full md:min-h-0 bg-slate-100/90 rounded-2xl border border-rose-200 shadow-2xs overflow-hidden">
                    <div className="px-3 py-2 bg-rose-100/90 border-b border-rose-200 flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="w-2 h-2 rounded-full bg-rose-600 animate-pulse shrink-0"></span>
                        <h3 className="font-bold text-xs text-rose-950 shrink-0">Atrasadas</h3>
                        {cargaSeccionMT(plannerColumns.atrasadas, 1)}
                      </div>
                      <span className="px-1.5 py-0.2 bg-rose-600 text-white text-[10px] font-black rounded-full shadow-2xs shrink-0">
                        {plannerColumns.atrasadas.length}
                      </span>
                    </div>
                    <div className="p-2 flex flex-col gap-2 overflow-y-auto flex-1 min-h-0 scrollbar-thin">
                      {plannerColumns.atrasadas.length === 0 ? (
                        <div className="py-12 px-2 text-center flex flex-col items-center justify-center gap-1 text-gray-400">
                          <CheckCircle2 className="w-6 h-6 text-emerald-500 opacity-60" />
                          <p className="text-[11px] font-bold text-gray-600">¡Al día!</p>
                          <p className="text-[9.5px] text-gray-400">Sin tareas atrasadas.</p>
                        </div>
                      ) : <>{plannerColumns.atrasadas.slice(0, limiteMT.atrasadas).map(item => tarjetaMT(item, 'hover:border-rose-300'))}{verMasMT('atrasadas', plannerColumns.atrasadas.length)}</>}
                    </div>
                  </div>

                  {/* COLUMNA 2: HOY (soltar una tarjeta aquí la deja para hoy) */}
                  <div {...zonaDiaMT(hoyIsoMT)}
                    className={`w-full sm:w-[340px] md:w-full shrink-0 min-w-0 snap-start snap-always flex flex-col h-[max(380px,calc(100dvh-186px))] md:h-full md:min-h-0 bg-slate-100/90 rounded-2xl border border-[#324354]/20 shadow-2xs overflow-hidden transition-all ${arrastreMT && diaSobreMT === hoyIsoMT ? 'ring-4 ring-emerald-400/60' : ''}`}>
                    <div className="px-3 py-2 bg-[#324354]/10 border-b border-[#324354]/20 flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="w-2 h-2 rounded-full bg-[#324354] shrink-0"></span>
                        <h3 className="font-bold text-xs text-[#324354] shrink-0">Hoy</h3>
                        <div className="flex items-center gap-1 ml-1 truncate">
                          <span className="text-[9.5px] font-bold text-gray-600 hidden xl:inline">Carga del Día:</span>
                          <span className={`px-1.5 py-0.2 rounded text-[9px] font-black shadow-2xs ${plannerStats.todaySemaforoClass}`}>
                            {plannerStats.todayPctCarga}% ({plannerStats.todayHoras}h / {plannerStats.capacityBase}h)
                          </span>
                        </div>
                      </div>
                      <span className="px-1.5 py-0.2 bg-[#324354] text-white text-[10px] font-black rounded-full shadow-2xs shrink-0">
                        {plannerColumns.hoy.length}
                      </span>
                    </div>
                    <div className="p-2 flex flex-col gap-2 overflow-y-auto flex-1 min-h-0 scrollbar-thin">
                      {plannerColumns.hoy.length === 0 ? (
                        <div className="py-12 px-2 text-center flex flex-col items-center justify-center gap-1 text-gray-400">
                          <p className="text-[11px] font-bold text-gray-500">{arrastreMT ? 'Suelte aquí para dejarla para hoy' : 'Sin tareas para hoy'}</p>
                        </div>
                      ) : <>{plannerColumns.hoy.slice(0, limiteMT.hoy).map(item => tarjetaMT(item, 'hover:border-[#324354]/40'))}{verMasMT('hoy', plannerColumns.hoy.length)}</>}
                    </div>
                  </div>

                  {/* COLUMNA 3: PRÓXIMAS (separadas por día con su carga) */}
                  <div className="w-full sm:w-[340px] md:w-full shrink-0 min-w-0 snap-start snap-always flex flex-col h-[max(380px,calc(100dvh-186px))] md:h-full md:min-h-0 bg-slate-100/90 rounded-2xl border border-sky-200 shadow-2xs overflow-hidden">
                    <div className="px-3 py-2 bg-sky-100/90 border-b border-sky-200 flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="w-2 h-2 rounded-full bg-sky-600 shrink-0"></span>
                        <h3 className="font-bold text-xs text-sky-950 shrink-0">Próximas</h3>
                        {cargaSeccionMT(plannerColumns.proximas, gruposPorDiaMT(plannerColumns.proximas).length)}
                      </div>
                      <span className="px-1.5 py-0.2 bg-sky-600 text-white text-[10px] font-black rounded-full shadow-2xs shrink-0">
                        {plannerColumns.proximas.length}
                      </span>
                    </div>
                    {/* Mientras se arrastra: días a los que se puede llevar la tarjeta */}
                    {arrastreMT && (
                      <div className="px-2 pt-2 pb-1 bg-white/80 border-b border-sky-200 shrink-0">
                        <p className="text-[9px] font-black uppercase tracking-wide text-[#324354] mb-1">Soltar en un día</p>
                        <div className="grid grid-cols-7 gap-1">
                          {Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + i + 1); return d; }).map(d => {
                            const iso = isoDiaMT(d);
                            const horas = [...plannerColumns.hoy, ...plannerColumns.proximas].filter(x => isoDiaMT(x.rawTimestamp) === iso).reduce((t, x) => t + (x.durationHours || 0), 0);
                            const pct = Math.round((horas / plannerStats.capacityBase) * 100);
                            const sobre = diaSobreMT === iso;
                            return (
                              <div key={iso} {...zonaDiaMT(iso)} onDragLeave={() => { if (diaSobreMT === iso) setDiaSobreMT(null); }}
                                title={`${d.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })}: ${horas.toFixed(1)} h (${pct}%)`}
                                className={`rounded-lg border text-center py-1 leading-tight transition-all ${sobre ? 'bg-[#324354] text-white border-[#324354] scale-105' : 'bg-[#F6F3EE] text-[#324354] border-[#e2ded5]'}`}>
                                <div className="text-[8.5px] font-black uppercase">{d.toLocaleDateString('es-CO', { weekday: 'short' }).replace('.', '')}</div>
                                <div className="text-[10px] font-black">{d.getDate()}</div>
                                <div className={`text-[8px] font-bold ${sobre ? 'text-white/80' : pct > 100 ? 'text-rose-700' : pct >= 85 ? 'text-amber-700' : 'text-emerald-700'}`}>{pct}%</div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    <div className="p-2 flex flex-col gap-2 overflow-y-auto flex-1 min-h-0 scrollbar-thin">
                      {plannerColumns.proximas.length === 0 ? (
                        <div className="py-12 px-2 text-center flex flex-col items-center justify-center gap-1 text-gray-400">
                          <p className="text-[11px] font-bold text-gray-500">Sin tareas próximas</p>
                        </div>
                      ) : gruposPorDiaMT(plannerColumns.proximas).map(g => {
                        const pct = Math.round((g.horas / plannerStats.capacityBase) * 100);
                        const barra = pct > 100 ? 'bg-rose-500' : pct >= 85 ? 'bg-amber-500' : 'bg-emerald-500';
                        const texto = pct > 100 ? 'text-rose-700' : pct >= 85 ? 'text-amber-700' : 'text-emerald-700';
                        return (
                          <div key={g.iso} {...zonaDiaMT(g.iso)}
                            className={`flex flex-col gap-2 rounded-lg transition-all ${arrastreMT && diaSobreMT === g.iso ? 'ring-2 ring-[#324354] bg-[#324354]/5' : ''}`}>
                            {/* Separador del día con su carga */}
                            <div className="flex items-center gap-1.5 pt-1" title={`Carga del ${g.fecha.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })}: ${g.horas.toFixed(1)} h de ${plannerStats.capacityBase} h`}>
                              <span className="text-[9.5px] font-black uppercase tracking-wide text-[#324354] whitespace-nowrap">
                                {g.fecha.toLocaleDateString('es-CO', { weekday: 'short' }).replace('.', '')} {g.fecha.getDate()} {g.fecha.toLocaleDateString('es-CO', { month: 'short' }).replace('.', '')}
                              </span>
                              <div className="flex-1 h-1.5 rounded-full bg-slate-200 overflow-hidden min-w-[30px]">
                                <div className={`h-full ${barra}`} style={{ width: `${Math.min(100, pct)}%` }} />
                              </div>
                              <span className={`text-[9.5px] font-black whitespace-nowrap ${texto}`}>{pct}% ({g.horas.toFixed(1)}h)</span>
                            </div>
                            {g.items.map(item => tarjetaMT(item, 'hover:border-sky-300'))}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* COLUMNA 4: COMPLETADAS */}
                  <div className="w-full sm:w-[340px] md:w-full shrink-0 min-w-0 snap-start snap-always flex flex-col h-[max(380px,calc(100dvh-186px))] md:h-full md:min-h-0 bg-slate-100/90 rounded-2xl border border-emerald-200 shadow-2xs overflow-hidden">
                    <div className="px-3 py-2 bg-emerald-100/90 border-b border-emerald-200 flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
                        <h3 className="font-bold text-xs text-emerald-950">Completadas</h3>
                      </div>
                      <span className="px-1.5 py-0.2 bg-emerald-600 text-white text-[10px] font-black rounded-full shadow-2xs">
                        {plannerColumns.completadas.length}
                      </span>
                    </div>
                    <div className="p-2 flex flex-col gap-2 overflow-y-auto flex-1 min-h-0 scrollbar-thin">
                      {plannerColumns.completadas.length === 0 ? (
                        <div className="py-12 px-2 text-center flex flex-col items-center justify-center gap-1 text-gray-400">
                          <p className="text-[11px] font-bold text-gray-500">Aún no hay completadas</p>
                        </div>
                      ) : gruposPorDiaMT(plannerColumns.completadas.slice(0, limiteMT.completadas), true).map(g => (
                        <div key={g.iso} className="flex flex-col gap-2">
                          {/* Separador del día (fecha de cierre) con las horas ejecutadas */}
                          <div className="flex items-center gap-1.5 pt-1" title={`Completadas el ${g.fecha.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })}: ${g.items.length} orden(es) · ${g.horas.toFixed(1)} h`}>
                            <span className="text-[9.5px] font-black uppercase tracking-wide text-emerald-900 whitespace-nowrap">
                              {g.iso === hoyIsoMT ? 'Hoy' : `${g.fecha.toLocaleDateString('es-CO', { weekday: 'short' }).replace('.', '')} ${g.fecha.getDate()} ${g.fecha.toLocaleDateString('es-CO', { month: 'short' }).replace('.', '')}`}
                            </span>
                            <div className="flex-1 h-px bg-emerald-200 min-w-[30px]" />
                            <span className="text-[9.5px] font-black whitespace-nowrap text-emerald-700">{g.items.length} · {g.horas.toFixed(1)}h</span>
                          </div>
                          {g.items.map(item => (
                          <div
                            key={item.id}
                            onClick={() => {
                              if (item.type === 'correctivo') {
                                handleOpenCorrectivoDetail(item.data as CorrectiveRecord);
                              } else {
                                handleOpenPreventivoExecution(item.data as MaintenanceTask);
                              }
                            }}
                            className="bg-white/90 rounded-xl p-2.5 border border-emerald-200/80 shadow-2xs hover:shadow-md hover:border-emerald-400 flex flex-col gap-1.5 group relative cursor-pointer select-none opacity-90 hover:opacity-100 transition-all"
                            title="Haz clic para abrir el detalle y revisar o reabrir la orden"
                          >
                            {/* Top Line: Tag Badge, Date/Deadline & Duration */}
                            <div className="flex items-center justify-between gap-1">
                              <span
                                className="px-1.5 py-0.5 rounded text-[8.5px] font-medium font-mono border tracking-tight leading-tight truncate max-w-[95px] bg-emerald-50 text-emerald-700 border-emerald-200"
                                title={item.cleanCode}
                              >
                                [{item.cleanCode}]
                              </span>

                              <div className="flex items-center gap-1 shrink-0">
                                <span className="px-1.5 py-0.2 rounded text-[8.5px] border flex items-center gap-0.5 leading-tight bg-emerald-100 text-emerald-900 border-emerald-300 font-bold">
                                  ✅ Listo
                                </span>

                                <span className="text-[8.5px] font-bold text-gray-500 shrink-0">
                                  ⏱️ {item.durationHours}h
                                </span>
                              </div>
                            </div>

                            {/* Title / Description */}
                            <div>
                              <h4 className="font-bold text-[10.5px] text-gray-500 line-through leading-tight line-clamp-2">
                                {item.title}
                              </h4>
                            </div>

                            {/* Footer Line: Machine & Plant + Status Badge */}
                            <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-gray-100 mt-0.5">
                              <div className="flex items-center gap-1 text-[9px] text-gray-500 font-medium min-w-0 flex-1 truncate">
                                <span className="shrink-0">🏭</span>
                                <span className="font-semibold text-gray-700 shrink-0">{item.planta || 'FIRPLAK'}</span>
                                {item.maquina && (
                                  <>
                                    <span className="text-gray-300">•</span>
                                    <span className="truncate text-gray-500">{item.maquina}</span>
                                  </>
                                )}
                              </div>

                              <div className="shrink-0 flex items-center gap-1">
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold border transition-all bg-emerald-50 text-emerald-800 border-emerald-300">
                                  🟢 {item.status}
                                </span>
                                <Eye className="w-3 h-3 text-gray-400 group-hover:text-[#324354] transition-colors" />
                              </div>
                            </div>
                          </div>
                          ))}
                        </div>
                      ))}
                      {verMasMT('completadas', plannerColumns.completadas.length)}
                    </div>
                  </div>

                </div>
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 3: PREVENTIVO (PMP) - BASE MAESTRA DE PROGRAMACIÓN FIJA */}
        {/* ========================================================================= */}
        {activeTab === 'preventivo' && (
          <div className="flex flex-col gap-3 animate-in fade-in duration-300">
            {/* Barra compacta (03/12/2026): buscador, contador y acciones en una fila; los filtros están en el encabezado de la tabla */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[220px] max-w-[560px]">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input type="text" value={preventivoSearch} onChange={(e) => { setPreventivoSearch(e.target.value); }} onKeyDown={(e) => { if (e.key === 'Escape') { setPreventivoSearch(''); } }}
                  placeholder="Buscar por título, código, máquina, detalle..."
                  className="w-full h-9 pl-9 pr-9 bg-white rounded-xl border border-[#e2ded5] text-xs text-[#324354] shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#324354]/20" />
                {preventivoSearch && (
                  <button type="button" onClick={() => { setPreventivoSearch(''); }} title="Borrar búsqueda" className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 flex items-center justify-center cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <span className="text-xs text-slate-500 whitespace-nowrap"><strong className="text-[#324354]">{filteredPreventivoTasks.length}</strong> de {tasks.length} estándares</span>
              {(fcPrev.activos > 0) && (
                <button type="button" onClick={() => { fcPrev.limpiar(); }} className="text-xs text-[#7B8E90] hover:text-[#324354] font-semibold underline cursor-pointer whitespace-nowrap">
                  Quitar filtros ({fcPrev.activos})
                </button>
              )}
              <div className="ml-auto flex items-center gap-2">
                <button onClick={handleDownloadPreventivoExcel} className="h-9 flex items-center gap-1.5 px-3.5 bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-600 font-bold rounded-xl text-xs transition-all shadow-2xs cursor-pointer">
                  <Download className="w-3.5 h-3.5" /> <span>Excel</span>
                </button>
                <button onClick={() => setShowTaskModal(true)} className="h-9 flex items-center gap-1.5 px-3.5 bg-[#324354] hover:bg-[#25323f] text-white font-bold rounded-xl text-xs transition-all shadow-2xs cursor-pointer whitespace-nowrap">
                  <Plus className="w-3.5 h-3.5" /> <span>Nuevo Mantenimiento</span>
                </button>
              </div>
            </div>

            {/* Preventivo Master Table with Full Columns & Column Sorting */}
            <div className="bg-white rounded-3xl border border-[#e2ded5] shadow-xs overflow-hidden">
              {/* Celular: una tarjeta por mantenimiento (como Órdenes) */}
              <div className="md:hidden divide-y divide-gray-100">
                {filteredPreventivoTasks.length === 0 ? (
                  <p className="py-10 text-center text-gray-400 text-sm">No se encontraron mantenimientos con los filtros seleccionados.</p>
                ) : filteredPreventivoTasks.map((task, idx) => (
                  <button key={`m_${task.id || idx}`} type="button" onClick={() => setViewingTask(task)} className="w-full text-left px-3 py-2.5 active:bg-slate-100">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-1.5 py-0.5 bg-amber-50 border border-amber-200 text-amber-900 rounded font-mono text-[10px] font-bold">{task.code || `PMP-${String(task.id).padStart(4, '0')}`}</span>
                      <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold font-mono bg-[#F6F3EE] text-[#324354] border border-[#e2ded5]">{obtenerCodigoPlanta(task.planta, plantasNomenclatura)}</span>
                      <span className="px-1.5 py-0.5 bg-slate-100 font-bold text-[#324354] border border-slate-200 rounded text-[10px]">{task.tipoIntervencion || 'Gen'}</span>
                      <span className={`ml-auto px-2 py-0.5 rounded-full text-[10px] font-bold border ${task.activo !== false ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-gray-100 text-gray-500 border-gray-300'}`}>{task.activo !== false ? 'Activo' : 'Inactivo'}</span>
                    </div>
                    <p className="text-[13px] font-bold text-[#324354] leading-snug mt-1">{task.title}</p>
                    <p className="text-[11px] text-slate-500 leading-snug">{task.codigoMaquina ? `${task.codigoMaquina} · ` : ''}{task.maquina}</p>
                    <p className="text-[11px] mt-0.5 text-slate-600">Cada <strong className="text-[#324354]">{task.frecuencia} días</strong> · {task.durationMinutes} min · contador {task.refFrecuencia}d · {plantasDePreventivo(task)}</p>
                  </button>
                ))}
              </div>
              <div className="hidden md:block w-full overflow-auto max-h-[700px]">
                <table className="w-full min-w-[1100px] table-fixed text-left text-[11px] border-collapse">
                  <colgroup>
                    <col className="w-[2.5%]" />
                    <col className="w-[6.5%]" />
                    <col className="w-[9.5%]" />
                    <col className="w-[19%]" />
                    <col className="w-[4%]" />
                    <col className="w-[17%]" />
                    <col className="w-[4.5%]" />
                    <col className="w-[5%]" />
                    <col className="w-[7.5%]" />
                    <col className="w-[4.5%]" />
                    <col className="w-[4.5%]" />
                    <col className="w-[9%]" />
                    <col className="w-[5%]" />
                  </colgroup>
                  <thead className="bg-[#324354] text-white sticky top-0 z-20 shadow-xs">
                    <tr>
                      <th className="py-2 px-1 font-bold text-center">{cabPrev('id', '#', 'center')}</th>
                      <th className="py-2 px-1 font-bold">{cabPrev('code', 'Código')}</th>
                      <th className="py-2 px-1 font-bold">{cabPrev('nomenclatura', 'Nomencl.')}</th>
                      <th className="py-2 px-1.5 font-bold">{cabPrev('title', 'Título del mantenimiento')}</th>
                      <th className="py-2 px-1 font-bold text-center">{cabPrev('planta', 'Planta', 'center')}</th>
                      <th className="py-2 px-1.5 font-bold max-w-[300px]">{cabPrev('maquina', 'Máquinas / Equipos')}</th>
                      <th className="py-2 px-1 font-bold text-center whitespace-nowrap">{cabPrev('frecuencia', 'Frec.', 'center')}</th>
                      <th className="py-2 px-1 font-bold text-center whitespace-nowrap">{cabPrev('refFrecuencia', 'Cont.', 'center')}</th>
                      <th className="py-2 px-1 font-bold text-center whitespace-nowrap" title="Fecha de la próxima orden de trabajo (aquí se ve el escalonado; el Contador no lo refleja)"><span className="text-[8.5px] uppercase tracking-tight">Próxima</span></th>
                      <th className="py-2 px-1 font-bold text-center">{cabPrev('durationMinutes', 'Dur.', 'center')}</th>
                      <th className="py-2 px-1 font-bold text-center">{cabPrev('tipoIntervencion', 'Turno', 'center')}</th>
                      <th className="py-2 px-1 font-bold">{cabPrev('plantas', 'Planta / Especialidad')}</th>
                      <th className="py-2 px-1 font-bold text-center">{cabPrev('activo', 'Estado', 'center')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {filteredPreventivoTasks.length === 0 ? (
                      <tr>
                        <td colSpan={13} className="py-12 text-center text-gray-400">
                          No se encontraron mantenimientos en la base de datos con los filtros seleccionados.
                        </td>
                      </tr>
                    ) : (
                      filteredPreventivoTasks.map((task, idx) => {
                        return (
                          <tr 
                            key={task.id || idx} 
                            onClick={() => setViewingTask(task)}
                            className="hover:bg-slate-100/90 active:bg-slate-200/50 cursor-pointer transition-colors group"
                            title="Haz clic para ver la ficha técnica, editar o eliminar"
                          >
                            {/* # ID */}
                            <td className="py-2 px-1 text-center font-bold text-gray-400 overflow-hidden">
                              <span className="font-mono text-[10px] text-slate-500 group-hover:text-[#324354] font-semibold">#{task.id}</span>
                            </td>

                            {/* Código Único (PMP-XXXX) */}
                            <td className="py-2 px-1.5 font-bold text-[#324354] overflow-hidden">
                              <span className="px-1.5 py-0.5 bg-amber-50 border border-amber-200 text-amber-900 rounded font-mono text-[10px] group-hover:bg-amber-100 transition-colors block truncate" title={task.code}>
                                {task.code || `PMP-${String(task.id).padStart(4, '0')}`}
                              </span>
                            </td>

                            {/* Nomenclatura Estándar ([S...]) */}
                            <td className="py-2 px-1.5 font-bold text-[#324354] overflow-hidden">
                              <span className="px-1.5 py-0.5 bg-slate-100 border border-slate-200 text-slate-800 rounded font-mono text-[10px] group-hover:bg-white group-hover:border-slate-300 transition-colors block truncate" title={task.nomenclatura}>
                                {computeNomenclatura(task.planta, task.tipoIntervencion, task.durationMinutes, task.nomenclatura || task.code, task.frecuencia, task.ejecutor)}
                              </span>
                            </td>

                            {/* Título */}
                            <td className="py-2 px-1.5 text-[#324354] font-bold text-[10px] overflow-hidden">
                              <span className="line-clamp-3 leading-snug block break-words whitespace-normal" title={task.title}>{task.title}</span>
                            </td>

                            {/* Planta */}
                            <td className="py-2 px-1 text-center overflow-hidden">
                              <span className="px-1.5 py-0.5 bg-[#F6F3EE] rounded border border-[#e2ded5] text-[10px] font-bold text-[#324354] inline-block">
                                {obtenerCodigoPlanta(task.planta, plantasNomenclatura)}
                              </span>
                            </td>

                            {/* Máquina / Equipo — un activo por renglón (código + nombre) */}
                            <td className="py-2 px-1.5 text-gray-800 font-medium max-w-[300px]">
                              {(() => {
                                const nombres = (task.maquina || '').split('|').map(s => s.trim()).filter(Boolean);
                                const codigos = (task.codigoMaquina || '').split('|').map(s => s.trim()).filter(Boolean);
                                const filas = (nombres.length ? nombres : ['']).map((n, i) => ({ nombre: n, codigo: codigos[i] || (nombres.length === 1 ? codigos.join(' ') : '') }));
                                return (
                                  <div className="flex flex-col gap-1" title={task.maquina}>
                                    {filas.map((f, i) => (
                                      <div key={i} className="flex items-start gap-1">
                                        {f.codigo && (
                                          <span className="px-1 py-0.5 bg-[#324354]/10 text-[#324354] border border-[#324354]/20 rounded text-[8px] font-mono font-bold shrink-0 mt-0.5">
                                            {f.codigo}
                                          </span>
                                        )}
                                        <span className="font-semibold text-gray-700 text-[9px] leading-snug break-words whitespace-normal min-w-0">
                                          {f.nombre}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                );
                              })()}
                            </td>

                            {/* Frecuencia Base */}
                            <td className="py-2 px-0.5 text-center font-bold text-[#324354] overflow-hidden">
                              <span className="px-1.5 py-0.5 bg-blue-50 text-blue-800 border border-blue-100 rounded font-bold text-[10px] inline-block">
                                {task.frecuencia}d
                              </span>
                            </td>

                            {/* Ref. Frecuencia */}
                            <td className="py-2 px-0.5 text-center font-bold text-slate-700 overflow-hidden">
                              <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold inline-block ${
                                task.refFrecuencia >= task.frecuencia 
                                  ? 'bg-amber-50 text-amber-800 border-amber-200' 
                                  : 'bg-gray-50 text-gray-600 border-gray-200'
                              }`}>
                                {task.refFrecuencia}d
                              </span>
                            </td>

                            {/* Próxima orden (fecha de la próxima OT; aquí se ve el escalonado) */}
                            <td className="py-2 px-0.5 text-center overflow-hidden">
                              {(() => {
                                const po = proximaOrdenPorPlan.get(task.id);
                                if (!po) return <span className="text-gray-300 text-[10px]">—</span>;
                                const [, mo, d] = po.fecha.split('-');
                                const dia = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'][new Date(po.fecha + 'T12:00:00Z').getUTCDay()];
                                return (
                                  <span
                                    className={`px-1.5 py-0.5 rounded border text-[10px] font-bold inline-block whitespace-nowrap ${po.atrasada ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-emerald-50 text-emerald-800 border-emerald-200'}`}
                                    title={po.atrasada ? `Orden atrasada (${po.fecha})` : `Próxima orden: ${po.fecha}`}
                                  >
                                    {dia} {d}/{mo}
                                  </span>
                                );
                              })()}
                            </td>

                            {/* Duración Estándar */}
                            <td className="py-2 px-0.5 text-center font-bold text-[#324354] text-[11px] overflow-hidden">
                              <span>{task.durationMinutes}m</span>
                            </td>

                            {/* Turno */}
                            <td className="py-2 px-0.5 text-center overflow-hidden">
                              <span className="px-1.5 py-0.5 bg-slate-100 font-bold text-[#324354] border border-slate-200 rounded text-[10px] inline-block">
                                {task.tipoIntervencion || 'Gen'}
                              </span>
                            </td>

                            {/* Planta / Especialidad Habilitada */}
                            <td className="py-2 px-1 overflow-hidden">
                              {(() => {
                                const taskPlantas = task.plantas && task.plantas.length > 0 
                                  ? task.plantas 
                                  : parseTechPlantas(task.planta || task.especialidad, plantasNomenclatura);
                                const activePlantasCount = plantasNomenclatura.filter(p => p.activo !== false).length;
                                const isAll = activePlantasCount > 0 && taskPlantas.length >= activePlantasCount;

                                if (taskPlantas.length === 0) {
                                  return <span className="text-gray-400 italic text-[10px]">Sin asignar</span>;
                                }

                                if (isAll) {
                                  return (
                                    <span className="px-1.5 py-0.5 bg-sky-50 border border-sky-200 text-sky-800 text-[10px] font-bold rounded inline-flex items-center gap-1" title="Habilitado para todas las plantas">
                                      <span>🌐</span>
                                      <span>Todas</span>
                                    </span>
                                  );
                                }

                                return (
                                  <div className="flex flex-col items-start gap-0.5">
                                    {taskPlantas.map(cod => {
                                      const nom = plantasNomenclatura.find(pn => pn.codigo === cod);
                                      return (
                                        <span
                                          key={cod}
                                          className="px-1.5 py-0.5 bg-sky-50 border border-sky-200 text-sky-900 text-[9.5px] font-bold rounded"
                                          title={`${cod} - ${nom?.nombre_oficial || cod}`}
                                        >
                                          {cod}
                                        </span>
                                      );
                                    })}
                                  </div>
                                );
                              })()}
                            </td>

                            {/* Estado (Activo) */}
                            <td className="py-2 px-0.5 text-center overflow-hidden">
                              <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold border inline-block ${
                                task.activo !== false 
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                                  : 'bg-gray-100 text-gray-500 border-gray-300'
                              }`}>
                                {task.activo !== false ? 'Activo' : 'Inactivo'}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 4: CORRECTIVO (TARJETAS DE ANOMALÍAS & FALLAS) */}
        {/* ========================================================================= */}
        {activeTab === 'correctivo' && (
          <div className="flex flex-col gap-6 animate-in fade-in duration-300">
            
            {/* Filter Bar for Correctivo */}
            <div className="bg-white rounded-3xl p-5 border border-[#e2ded5] shadow-xs flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h3 className="font-bold text-[#324354] text-sm sm:text-base flex items-center gap-2">
                  <Filter className="w-4 h-4 text-[#7B8E90]" />
                  <span>Filtros de Mantenimiento Correctivo ({filteredCorrectivos.length} registrados)</span>
                </h3>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setShowCorrectivoModal(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-[#324354] text-white font-bold rounded-xl text-xs hover:bg-[#324354]/90 transition-all shadow-xs cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Reportar Correctivo</span>
                  </button>
                  <button
                    onClick={handleDownloadCorrectivoExcel}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 text-white font-bold rounded-xl text-xs hover:bg-emerald-800 transition-all shadow-xs cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Exportar Excel</span>
                  </button>
                </div>
              </div>

              <div className="w-full">
                <div className="relative w-full">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    value={correctivoSearch}
                    onChange={(e) => setCorrectivoSearch(e.target.value)}
                    placeholder="Buscar por equipo, síntoma, código..."
                    className="w-full pl-9 pr-3 py-2 bg-[#F6F3EE] rounded-xl border border-[#e2ded5] text-xs focus:outline-none focus:border-[#324354]"
                  />
                </div>
              </div>
            </div>

            {/* Correctivo Table - Fully Responsive & Multi-Line Text Wrapping */}
            <div className="bg-white rounded-3xl border border-[#e2ded5] shadow-xs overflow-hidden w-full">
              <div className="w-full overflow-x-auto scrollbar-none">
                <table className="w-full text-left text-xs border-collapse min-w-full md:min-w-[960px] table-auto">
                  <thead className="bg-[#324354] text-white sticky top-0 z-20 shadow-xs">
                    <tr>
                      <th className="py-3 px-2 font-bold text-center w-[54px] min-w-[54px]">Foto</th>
                      <th className="py-3 px-2 font-bold text-center w-[110px] min-w-[100px]">Código</th>
                      <th className="py-3 px-3 font-bold w-[180px] min-w-[150px]">Máquinas / Equipos</th>
                      <th className="py-3 px-2 font-bold text-center w-[75px] min-w-[65px]">Planta</th>
                      <th className="py-3 px-2 font-bold text-center w-[85px] min-w-[75px]">Origen</th>
                      <th className="py-3 px-3 font-bold min-w-[220px] max-w-[320px]">Síntoma / Falla</th>
                      <th className="py-3 px-2 font-bold text-center w-[75px] min-w-[70px]">Prioridad</th>
                      <th className="py-3 px-2 font-bold text-center w-[110px] min-w-[100px]">Plazo</th>
                      <th className="py-3 px-3 font-bold min-w-[170px] max-w-[240px]">Técnico Asignado</th>
                      <th className="py-3 px-2 font-bold text-center w-[110px] min-w-[100px]">Estado</th>
                      <th className="py-3 px-3 font-bold min-w-[150px] max-w-[240px]">Acción Correctiva</th>
                      <th className="py-3 px-2 font-bold text-center w-[70px] min-w-[60px]">Detalle</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {filteredCorrectivos.length === 0 ? (
                      <tr>
                        <td colSpan={12} className="py-12 text-center text-gray-400">
                          No hay registros de correctivos con los filtros actuales.
                        </td>
                      </tr>
                    ) : (
                      filteredCorrectivos.map((item, idx) => {
                        const isTpm = item.origen === 'Tarjeta TPM' || item.codigo.startsWith('TPM-');

                        return (
                          <tr 
                            key={`${item.codigo || 'corr'}_${item.id}_${idx}`} 
                            onClick={() => handleOpenCorrectivoDetail(item)}
                            className="hover:bg-blue-50/50 transition-colors cursor-pointer group"
                            title="Haz clic para ver o editar el detalle del correctivo"
                          >
                            {/* Evidencia Foto */}
                            <td className="py-2.5 px-2 text-center" onClick={(e) => e.stopPropagation()}>
                              {item.fotos && item.fotos.length > 0 ? (
                                <div className="relative inline-block group">
                                  <img
                                    src={item.fotos[0]}
                                    alt={item.codigo}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setPreviewImage(item.fotos![0]);
                                    }}
                                    className="w-10 h-10 object-cover rounded-xl border-2 border-[#324354] shadow-xs cursor-pointer hover:scale-105 hover:shadow-md transition-all"
                                    title="Clic para ampliar foto principal"
                                  />
                                  {item.fotos.length > 1 && (
                                    <span 
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setPreviewImage(item.fotos![1]);
                                      }}
                                      className="absolute -bottom-1 -right-1 bg-[#324354] text-white text-[9px] font-bold px-1 py-0.2 rounded-full cursor-pointer shadow-xs border border-white"
                                      title="Ver segunda foto"
                                    >
                                      +1
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <div className="w-9 h-9 mx-auto rounded-xl bg-gray-100 flex items-center justify-center text-gray-400">
                                  <Camera className="w-4 h-4" />
                                </div>
                              )}
                            </td>

                            {/* Código */}
                            <td className="py-2.5 px-2 font-bold text-[#324354] text-center">
                              <span className={`px-2 py-1 rounded-lg font-mono text-[10.5px] border block whitespace-normal break-words leading-tight shadow-2xs ${
                                isTpm 
                                  ? 'bg-purple-50 text-purple-800 border-purple-200' 
                                  : 'bg-rose-50 text-rose-800 border-rose-200'
                              }`} title={item.codigo}>
                                {item.codigo}
                              </span>
                            </td>

                            {/* Máquinas / Equipos */}
                            <td className="py-2.5 px-3 font-bold text-[#324354]">
                              <div className="whitespace-normal break-words leading-snug text-[11.5px]" title={item.maquina}>
                                {item.maquina}
                              </div>
                            </td>

                            {/* Planta */}
                            <td className="py-2.5 px-2 text-center whitespace-nowrap">
                              <span className="px-2 py-1 bg-[#F6F3EE] rounded-lg border border-[#e2ded5] text-[10.5px] font-bold text-[#324354] inline-block shadow-2xs">
                                {obtenerCodigoPlanta(item.planta, plantasNomenclatura)}
                              </span>
                            </td>
                            
                            {/* Origen / Categoría Badge */}
                            <td className="py-2.5 px-2 text-center whitespace-nowrap">
                              {isTpm ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[9.5px] font-bold bg-purple-50 text-purple-700 border border-purple-200 shadow-2xs">
                                  <span className="w-1.5 h-1.5 rounded-full bg-purple-500 animate-pulse"></span>
                                  TPM
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[9.5px] font-bold bg-amber-50 text-amber-800 border border-amber-200 shadow-2xs">
                                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                                  Directo
                                </span>
                              )}
                            </td>

                            {/* Síntoma / Falla */}
                            <td className="py-2.5 px-3 text-[#324354]">
                              <div className="whitespace-normal break-words font-medium leading-snug text-[11px]" title={item.sintoma}>
                                {item.sintoma}
                              </div>
                              <div className="text-[9.5px] text-gray-400 mt-1 font-medium flex items-center gap-1">
                                <span>📅</span>
                                <span>{formatFechaDDMMAAAA(item.fecha_reporte)}</span>
                              </div>
                            </td>

                            {/* Prioridad */}
                            <td className="py-2.5 px-2 text-center font-bold whitespace-nowrap">
                              <span className={`px-2 py-0.5 rounded text-[10px] inline-block shadow-2xs ${
                                item.prioridad === 'Alta' ? 'bg-rose-100 text-rose-800 border border-rose-200' :
                                item.prioridad === 'Media' ? 'bg-amber-100 text-amber-800 border border-amber-200' : 'bg-blue-100 text-blue-800 border border-blue-200'
                              }`}>
                                {item.prioridad}
                              </span>
                            </td>

                            {/* Plazo / Fecha de Cierre */}
                            <td className="py-2.5 px-2 text-center whitespace-nowrap">
                              {item.fecha_limite ? (
                                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10.5px] font-semibold bg-[#F6F3EE] text-[#324354] border border-[#e2ded5] shadow-2xs">
                                  <Calendar className="w-3 h-3 text-[#7B8E90] shrink-0" />
                                  <span>{formatFechaDDMMAAAA(item.fecha_limite)}</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] text-gray-400 italic bg-gray-50 border border-gray-200 shadow-2xs">
                                  <Clock className="w-3 h-3 text-gray-400 shrink-0" />
                                  Sin plazo
                                </span>
                              )}
                            </td>

                            {/* Técnico Asignado (Multi-Line Badge) */}
                            <td className="py-2.5 px-3 font-semibold text-[#324354]">
                              {item.tecnico_asignado && item.tecnico_asignado !== 'Sin asignar' && item.tecnico_asignado !== 'Por asignar' ? (
                                <div className="flex items-start gap-1.5 p-1.5 rounded-xl text-[10.5px] font-bold bg-blue-50 text-[#324354] border border-blue-200 shadow-2xs leading-tight" title={item.tecnico_asignado}>
                                  <User className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                                  <span className="whitespace-normal break-words font-semibold">{item.tecnico_asignado}</span>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10px] font-semibold bg-amber-50 text-amber-900 border border-amber-200 italic shadow-2xs">
                                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                  <span>Sin asignar</span>
                                </div>
                              )}
                            </td>

                            {/* Estado (Badge) */}
                            <td className="py-2.5 px-2 text-center font-bold whitespace-nowrap">
                              <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-bold border shadow-2xs ${
                                item.estado === 'Resuelta' ? 'bg-emerald-50 text-emerald-800 border-emerald-300' :
                                item.estado === 'En Proceso' ? 'bg-amber-50 text-amber-800 border-amber-300' : 'bg-rose-50 text-rose-800 border-rose-300'
                              }`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${
                                  item.estado === 'Resuelta' ? 'bg-emerald-500' :
                                  item.estado === 'En Proceso' ? 'bg-amber-500 animate-pulse' : 'bg-rose-500 animate-pulse'
                                }`}></span>
                                {item.estado}
                              </span>
                            </td>

                            {/* Acción Correctiva */}
                            <td className="py-2.5 px-3 text-gray-700">
                              {item.accion_tomada ? (
                                <div className="bg-slate-50 p-2 rounded-xl border border-gray-200 text-[10.5px] whitespace-normal break-words leading-snug max-h-24 overflow-y-auto" title={item.accion_tomada}>
                                  {item.accion_tomada}
                                </div>
                              ) : (
                                <span className="text-gray-400 italic text-[10.5px]">Sin registrar</span>
                              )}
                            </td>

                            {/* Botón Ver Detalle */}
                            <td className="py-2.5 px-2 text-center">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenCorrectivoDetail(item);
                                }}
                                className="px-2.5 py-1.5 bg-[#324354] text-white hover:bg-[#324354]/90 rounded-xl text-[10.5px] font-bold transition-all shadow-2xs flex items-center gap-1 mx-auto cursor-pointer hover:scale-105"
                                title="Abrir ficha y gestionar correctivo"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Ver</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}


        {/* ========================================================================= */}
        {/* VIEW 5: HISTORIAL DE EJECUCIONES */}
        {/* ========================================================================= */}
        {activeTab === 'historial' && (
          <div className="flex flex-col gap-3 animate-in fade-in duration-300">
            
            {/* Barra compacta (03/12/2026): buscador, contador, resumen Ayer/Hoy y acciones en una fila; filtros en el encabezado */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[220px] max-w-[560px]">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input type="text" value={historySearch} onChange={(e) => { setHistorySearch(e.target.value); setHistoryPage(1); }} onKeyDown={(e) => { if (e.key === 'Escape') { setHistorySearch(''); setHistoryPage(1); } }}
                  placeholder="Buscar OT, máquina, técnico, síntoma..."
                  className="w-full h-9 pl-9 pr-9 bg-white rounded-xl border border-[#e2ded5] text-xs text-[#324354] shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#324354]/20" />
                {historySearch && (
                  <button type="button" onClick={() => { setHistorySearch(''); setHistoryPage(1); }} title="Borrar búsqueda" className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 flex items-center justify-center cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <span className="text-xs text-slate-500 whitespace-nowrap"><strong className="text-[#324354]">{filteredHistoryRows.length}</strong> órdenes</span>
              {(fcHist.activos > 0) && (
                <button type="button" onClick={() => { fcHist.limpiar(); setHistorySortField('apertura'); setHistorySortAsc(false); setHistoryPage(1); }} className="text-xs text-[#7B8E90] hover:text-[#324354] font-semibold underline cursor-pointer whitespace-nowrap">
                  Quitar filtros ({fcHist.activos})
                </button>
              )}
              {/* Resumen dinámico de órdenes generadas (Ayer / Hoy) */}
                  <div className="hidden xl:flex items-center gap-2 px-2.5 py-1 bg-[#F6F3EE] border border-[#e2ded5] rounded-2xl text-xs text-[#324354] shadow-2xs whitespace-nowrap">
                    <div className="flex items-center gap-0.5 bg-white p-0.5 rounded-xl border border-[#e2ded5] text-[11px] font-semibold text-[#7B8E90]">
                      <button
                        type="button"
                        onClick={() => setHistorySummaryFilter('ayer')}
                        className={`px-2 py-0.5 rounded-lg transition-all cursor-pointer ${
                          historySummaryFilter === 'ayer'
                            ? 'bg-[#324354] text-white font-bold shadow-2xs'
                            : 'hover:text-[#324354]'
                        }`}
                        title="Ver órdenes creadas el día anterior (Ayer)"
                      >
                        Ayer
                      </button>
                      <button
                        type="button"
                        onClick={() => setHistorySummaryFilter('hoy')}
                        className={`px-2 py-0.5 rounded-lg transition-all cursor-pointer ${
                          historySummaryFilter === 'hoy'
                            ? 'bg-[#324354] text-white font-bold shadow-2xs'
                            : 'hover:text-[#324354]'
                        }`}
                        title="Ver órdenes creadas hoy (Último ciclo)"
                      >
                        Hoy
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#324354] flex-wrap min-[1200px]:flex-nowrap">
                      <span>
                        <strong className="text-emerald-700 font-bold">Preventivas:</strong>{' '}
                        {activeHistorySummary.preventivas}
                      </span>
                      <span className="text-[#d8d3c8]">•</span>
                      <span>
                        <strong className="text-rose-600 font-bold">Correctivas:</strong>{' '}
                        {activeHistorySummary.correctivas}
                      </span>
                      <span className="text-[#d8d3c8]">•</span>
                      <span>
                        <strong className="text-purple-700 font-bold">TPM:</strong>{' '}
                        {activeHistorySummary.tpm}
                      </span>
                      <span className="text-[#d8d3c8]">•</span>
                      <span className="px-2 py-0.5 bg-[#324354] text-white font-bold rounded-lg text-[11px] shadow-2xs">
                        Total: {activeHistorySummary.total}
                      </span>
                    </div>
                  </div>
              <div className="ml-auto flex items-center gap-1.5 flex-wrap sm:flex-nowrap">
                  {/* + Correctivo Button */}
                  <button
                    type="button"
                    onClick={handleOpenNewCorrectivo}
                    className="flex items-center gap-1 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 active:scale-95 text-white rounded-xl text-xs font-bold shadow-2xs hover:shadow-xs transition-all cursor-pointer whitespace-nowrap border border-rose-700"
                    title="Reportar y generar nueva orden de mantenimiento correctivo"
                  >
                    <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span className="hidden sm:inline">Correctivo</span><span className="sm:hidden">Corr.</span>
                  </button>

                  {/* + TPM Button */}
                  <button
                    type="button"
                    onClick={handleOpenNewTpm}
                    className="flex items-center gap-1 px-3 py-1.5 bg-[#324354] hover:bg-[#25323f] active:scale-95 text-white rounded-xl text-xs font-bold shadow-2xs hover:shadow-xs transition-all cursor-pointer whitespace-nowrap border border-[#25323f]"
                    title="Crear nueva tarjeta TPM / Mantenimiento Autónomo"
                  >
                    <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>TPM</span>
                  </button>

                  {/* Exportar Excel */}
                  <button
                    onClick={handleDownloadHistorialExcel}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 text-white font-bold rounded-xl text-xs hover:bg-emerald-800 transition-all shadow-xs cursor-pointer whitespace-nowrap"
                    title="Exportar a Excel"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Excel</span>
                  </button>

                  {/* Refrescar / Actualizar Datos */}
                  <button
                    type="button"
                    onClick={() => fetchHistoryRecords(true)}
                    disabled={historyLoading}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-[#F6F3EE] hover:bg-[#eae6df] text-[#324354] font-bold rounded-xl text-xs border border-[#e2ded5] transition-all shadow-2xs cursor-pointer disabled:opacity-50"
                    title="Recargar registros frescos de Supabase"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${historyLoading ? 'animate-spin' : ''}`} />
                    <span className="hidden sm:inline">Actualizar</span>
                  </button>
              </div>
            </div>

            {/* Historial Table with 100% full width, Column Sorting and In-Header Search Filters */}
            <div className="bg-white rounded-3xl border border-[#e2ded5] shadow-xs overflow-hidden w-full">
              {/* Celular: una tarjeta por orden (la tabla de 11 columnas no cabe) */}
              <div className="md:hidden divide-y divide-gray-100">
                {paginatedHistoryRows.length === 0 ? (
                  <p className="py-10 text-center text-gray-400 text-sm">{historyLoading ? 'Cargando registros...' : 'No se encontraron órdenes con los filtros aplicados.'}</p>
                ) : paginatedHistoryRows.map((row: any, idx: number) => {
                  const estado = row._estadoDisplay || row['ESTADO'] || 'Pendiente';
                  const color = row._isTpm ? 'bg-purple-50 text-purple-800 border-purple-200' : row._isCorrectivo ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-sky-50 text-sky-800 border-sky-200';
                  return (
                    <button key={`m_${row.id || 'noid'}_${row.codigo || ''}_${idx}`} type="button" onClick={() => handleOpenHistoryRowDetail(row)}
                      className="w-full text-left px-3 py-2.5 flex gap-2.5 active:bg-amber-50/70">
                      {row._photoUrl
                        ? <img src={row._photoUrl} alt="" className="w-11 h-11 rounded-full object-cover border border-[#e2ded5] shrink-0" />
                        : <div className="w-11 h-11 rounded-full bg-[#F6F3EE] border border-[#e2ded5] flex items-center justify-center shrink-0"><Camera className="w-4 h-4 text-[#7B8E90]" /></div>}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-bold border ${color}`}>{row._codeDisplay}</span>
                          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold font-mono bg-[#F6F3EE] text-[#324354] border border-[#e2ded5]">{row._plantaCode || obtenerCodigoPlanta(row.planta || row['Planta'], plantasNomenclatura)}</span>
                          <span title={row._sinEjecutar ? row.motivo_no_ejecucion || undefined : undefined} className={`ml-auto px-2 py-0.5 rounded-full text-[10px] font-bold ${row._sinEjecutar ? 'bg-slate-200 text-slate-600' : row._isComplete ? 'bg-emerald-100 text-emerald-800' : row._isIncomplete ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'}`}>{estado}</span>
                        </div>
                        <p className="text-[13px] font-bold text-[#324354] leading-snug mt-1">{row._cleanDesc || cleanDescriptionText(row['Título'] || row.sintoma || row.titulo)}</p>
                        <p className="text-[11px] text-slate-500 leading-snug">{row._resolvedMachine?.name || 'General'}</p>
                        <p className="text-[11px] mt-0.5 flex flex-wrap gap-x-2">
                          <span className={row._isUnassignedTech ? 'text-rose-700 font-bold' : 'text-[#324354] font-semibold'}>{row._isUnassignedTech ? 'Sin asignar' : row._techName}</span>
                          <span className="text-slate-400">Abre {row._fechaAperturaDDMM || formatFechaDDMMAAAA(row['FECHA DE APERTURA'] || row.fecha_apertura)}</span>
                          {(row._fechaCierreDDMM || row.fecha_cierre) && <span className="text-slate-400">Cierra {row._fechaCierreDDMM || formatFechaDDMMAAAA(row['FECHA DE CIERRE'] || row.fecha_cierre)}</span>}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="hidden md:block w-full max-h-[680px] overflow-auto">
                {/* Ancho mínimo: en pantallas intermedias se desplaza de lado en vez de aplastar los títulos */}
                <table className="w-full min-w-[1180px] text-left text-xs border-collapse table-fixed">
                  <thead className="bg-[#324354] text-white sticky top-0 z-20 shadow-xs">
                    <tr>
                      <th className="py-3 px-2 font-bold text-center w-[5%] select-none text-[10px] uppercase tracking-wider">Foto</th>
                      <th className="py-3 px-2 font-bold text-center w-[11%]">{cabExcel(fcHist, 'codigo', 'Orden de trabajo', ordenHist, onOrdenHist, 'center')}</th>
                      <th className="py-3 px-2 font-bold text-center w-[9%]">{cabExcel(fcHist, 'tipo', 'Origen', ordenHist, onOrdenHist, 'center')}</th>
                      <th className="py-3 px-2 font-bold px-3 w-[18%]">{cabExcel(fcHist, 'titulo', 'Descripción', ordenHist, onOrdenHist)}</th>
                      <th className="py-3 px-2 font-bold text-center w-[10%]">{cabExcel(fcHist, 'planta', 'Planta', ordenHist, onOrdenHist, 'center')}</th>
                      <th className="py-3 px-2 font-bold px-3 w-[14%]">{cabExcel(fcHist, 'maquina', 'Máquinas / Equipos', ordenHist, onOrdenHist)}</th>
                      <th className="py-3 px-2 font-bold px-3 w-[13%]">{cabExcel(fcHist, 'tecnico', 'Técnico', ordenHist, onOrdenHist)}</th>
                      <th className="py-3 px-2 font-bold text-center w-[8%]">{cabExcel(fcHist, 'estado', 'Estado', ordenHist, onOrdenHist, 'center')}</th>
                      <th className="py-3 px-2 font-bold w-[8%]">{cabExcel(fcHist, 'apertura', 'Apertura', ordenHist, onOrdenHist)}</th>
                      <th className="py-3 px-2 font-bold w-[8%]">{cabExcel(fcHist, 'plazo', 'Plazo', ordenHist, onOrdenHist)}</th>
                      <th className="py-3 px-2 font-bold w-[8%]">{cabExcel(fcHist, 'cierre', 'Cierre', ordenHist, onOrdenHist)}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {paginatedHistoryRows.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="py-12 text-center text-gray-400">
                          {historyLoading ? 'Cargando registros...' : 'No se encontraron órdenes de trabajo con los filtros aplicados.'}
                        </td>
                      </tr>
                    ) : (
                      paginatedHistoryRows.map((row: any, idx: number) => {
                        const estado = row._estadoDisplay || row['ESTADO'] || 'Pendiente';
                        const isComplete = row._isComplete;
                        const isIncomplete = row._isIncomplete;
                        
                        const isTpm = row._isTpm;
                        const isCorrectivo = row._isCorrectivo;
                        const codigoDisplay = row._codeDisplay;
                        const category = row._category;
                        const photoUrl = row._photoUrl;
                        const techName = row._techName;
                        const isUnassignedTech = row._isUnassignedTech;
                        const rawPlazo = row._rawPlazo;

                        return (
                          <tr 
                            key={`hist_${row.id || 'noid'}_${row.codigo || ''}_${idx}`} 
                            onClick={() => handleOpenHistoryRowDetail(row)}
                            className="hover:bg-amber-50/70 transition-colors cursor-pointer group"
                            title="Haz clic para ver la información completa o modificar esta orden de trabajo"
                          >
                            {/* Mini Foto Thumbnail */}
                            <td className="py-2.5 px-2 text-center">
                              {photoUrl ? (
                                <img
                                  src={photoUrl}
                                  alt="Foto OT"
                                  className="w-8 h-8 rounded-full object-cover border border-[#e2ded5] shadow-2xs mx-auto"
                                />
                              ) : (
                                <div className="w-8 h-8 rounded-full bg-[#F6F3EE] flex items-center justify-center text-[#7B8E90] border border-[#e2ded5] mx-auto text-[10px]" title="Sin foto">
                                  <Camera className="w-4 h-4 text-[#7B8E90]" />
                                </div>
                              )}
                            </td>

                            {/* Número OT Badge */}
                            <td className="py-3 px-2 text-center font-bold">
                              <span className={`px-2 py-1 rounded-lg font-mono text-[10.5px] border inline-block whitespace-nowrap shadow-2xs ${
                                isTpm ? 'bg-purple-50 text-purple-800 border-purple-200' :
                                isCorrectivo ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-sky-50 text-sky-800 border-sky-200'
                              }`} title={codigoDisplay}>
                                {codigoDisplay}
                              </span>
                            </td>

                            {/* Origen Badge */}
                            <td className="py-3 px-2 text-center whitespace-nowrap">
                              {isTpm ? (
                                <span className="px-2.5 py-1 rounded-full text-[9.5px] font-bold inline-flex items-center gap-1 bg-purple-50 text-purple-700 border border-purple-200 shadow-2xs">
                                  <span className="w-1.5 h-1.5 rounded-full bg-purple-500 animate-pulse"></span>
                                  TPM
                                </span>
                              ) : isCorrectivo ? (
                                <span className="px-2.5 py-1 rounded-full text-[9.5px] font-bold inline-flex items-center gap-1 bg-amber-50 text-amber-800 border border-amber-200 shadow-2xs">
                                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                                  Correctivo
                                </span>
                              ) : (
                                <span className="px-2.5 py-1 rounded-full text-[9.5px] font-bold inline-flex items-center gap-1 bg-sky-50 text-sky-800 border border-sky-200 shadow-2xs">
                                  <span className="w-1.5 h-1.5 rounded-full bg-sky-500"></span>
                                  Preventivo
                                </span>
                              )}
                            </td>

                            {/* Descripción sin corchetes [...] */}
                            <td className="py-3 px-3 font-bold text-[#324354] break-words">
                              {row._cleanDesc || cleanDescriptionText(row['Título'] || row.sintoma || row.titulo)}
                            </td>

                            {/* Planta */}
                            <td className="py-3 px-2 text-center whitespace-nowrap">
                              <span className="px-2 py-0.5 rounded-md text-[10.5px] font-bold font-mono bg-[#F6F3EE] text-[#324354] border border-[#e2ded5] inline-block">
                                {row._plantaCode || obtenerCodigoPlanta(row.planta || row['Planta'], plantasNomenclatura)}
                              </span>
                            </td>

                            {/* Máquinas / Equipos */}
                            <td className="py-3 px-3">
                              {(() => {
                                const code = row._resolvedMachine?.code;
                                const name = row._resolvedMachine?.name || 'General';
                                return (
                                  <div className="flex flex-col gap-0.5 max-w-[220px]">
                                    {code && (
                                      <span className="w-fit px-1.5 py-0.5 bg-[#324354]/10 text-[#324354] border border-[#324354]/20 rounded text-[9.5px] font-mono font-bold leading-none">
                                        {code}
                                      </span>
                                    )}
                                    <span className="font-semibold text-xs text-[#324354] leading-snug break-words">
                                      {name}
                                    </span>
                                  </div>
                                );
                              })()}
                            </td>

                            {/* Técnico Responsable (Alert Red Badge if Unassigned / Interactive Quick Assign) */}
                            <td className="py-3 px-3">
                              <div 
                                onClick={(e) => e.stopPropagation()}
                                className="relative flex items-center gap-1.5"
                              >
                                <select
                                  value={isUnassignedTech ? 'Sin asignar' : techName}
                                  onChange={(e) => {
                                    const selectedName = e.target.value;
                                    const matched = activeTechniciansList.find(t => t.name === selectedName);
                                    handleAssignTechToHistoryRecord(row, selectedName, matched ? matched.id : null);
                                  }}
                                  className={`w-full py-1.5 px-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#324354]/20 ${
                                    isUnassignedTech 
                                      ? 'bg-rose-50 text-rose-700 border-rose-300 hover:bg-rose-100 shadow-2xs' 
                                      : 'bg-[#F6F3EE] text-[#324354] border-[#e2ded5] hover:border-[#324354] shadow-2xs'
                                  }`}
                                  title="Haz clic para asignar o cambiar el técnico responsable"
                                >
                                  <option value="Sin asignar">⚠️ Sin asignar</option>
                                  {activeTechniciansList.map(t => (
                                    <option key={t.id} value={t.name}>
                                      👤 {t.name}
                                    </option>
                                  ))}
                                </select>
                                {saveFeedback[`hist_tech_${row.codigo || row['CODIGO'] || row.id}`] && (
                                  <span className="shrink-0 px-1.5 py-0.5 bg-emerald-500 text-white rounded-full text-[9px] font-bold animate-bounce shadow-xs whitespace-nowrap">
                                    ✓ Asignado
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* Estado */}
                            <td className="py-3 px-2 text-center">
                              <span title={row._sinEjecutar ? [row.motivo_no_ejecucion, row.reemplazada_por ? `Reemplazada por ${row.reemplazada_por}` : '', row.cerrado_sin_ejecutar_por ? `Cerró: ${row.cerrado_sin_ejecutar_por}` : ''].filter(Boolean).join(' · ') : undefined}
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold inline-block ${
                                row._sinEjecutar ? 'bg-slate-200 text-slate-600' :
                                isComplete ? 'bg-emerald-100 text-emerald-800' :
                                isIncomplete ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
                              }`}>
                                {row._sinEjecutar ? '⚪ ' : isComplete ? '✅ ' : isIncomplete ? '⚠️ ' : '⏳ '}{estado}
                              </span>
                              {row._sinEjecutar && row.motivo_no_ejecucion && (
                                <span className="block mt-0.5 text-[9px] font-semibold text-slate-500 leading-tight max-w-[140px] mx-auto truncate" title={row.motivo_no_ejecucion}>
                                  {row.reemplazada_por ? `→ ${row.reemplazada_por}` : row.motivo_no_ejecucion}
                                </span>
                              )}
                            </td>

                            {/* Fecha Apertura */}
                            <td className="py-3 px-2 text-gray-700 font-semibold text-[11px] whitespace-nowrap">
                              {row._fechaAperturaDDMM || formatFechaDDMMAAAA(row['FECHA DE APERTURA'] || row.fecha_apertura)}
                            </td>

                            {/* Plazo */}
                            <td className="py-3 px-2 text-gray-700 font-semibold text-[11px] whitespace-nowrap">
                              {row._fechaPlazoDDMM || (rawPlazo ? formatFechaDDMMAAAA(rawPlazo) : '—')}
                            </td>

                            {/* Fecha Cierre */}
                            <td className="py-3 px-2 text-gray-700 font-semibold text-[11px] whitespace-nowrap">
                              {row._fechaCierreDDMM || formatFechaDDMMAAAA(row['FECHA DE CIERRE'] || row.fecha_cierre)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination & Summary Controls */}
              {filteredHistoryRows.length > 0 && (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-3.5 bg-slate-50 border-t border-[#e2ded5] text-xs">
                  {/* Left: Summary */}
                  <div className="flex items-center gap-2 text-slate-600 font-medium">
                    <span>
                      Mostrando{' '}
                      <strong className="text-[#324354] font-bold">
                        {historyPageSize <= 0
                          ? `1 - ${filteredHistoryRows.length}`
                          : `${(historyPage - 1) * historyPageSize + 1} - ${Math.min(historyPage * historyPageSize, filteredHistoryRows.length)}`}
                      </strong>{' '}
                      de{' '}
                      <strong className="text-[#324354] font-bold">{filteredHistoryRows.length}</strong>{' '}
                      órdenes
                    </span>
                    {filteredHistoryRows.length !== historyRows.length && (
                      <span className="text-[11px] text-slate-400">
                        (filtradas de {historyRows.length} totales)
                      </span>
                    )}
                  </div>

                  {/* Center: Pagination buttons */}
                  {historyPageSize > 0 && totalHistoryPages > 1 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setHistoryPage(p => Math.max(1, p - 1))}
                        disabled={historyPage <= 1}
                        className="px-2.5 py-1.5 rounded-lg border border-[#e2ded5] bg-white text-[#324354] font-bold text-xs hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center gap-1 cursor-pointer"
                        title="Página anterior"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Anterior</span>
                      </button>

                      {/* Number buttons with smart truncation */}
                      {Array.from({ length: totalHistoryPages }, (_, i) => i + 1)
                        .filter(p => {
                          if (totalHistoryPages <= 7) return true;
                          if (p === 1 || p === totalHistoryPages) return true;
                          if (Math.abs(p - historyPage) <= 1) return true;
                          return false;
                        })
                        .reduce<(number | string)[]>((acc, p, idx, arr) => {
                          if (idx > 0 && typeof arr[idx - 1] === 'number' && (p as number) - (arr[idx - 1] as number) > 1) {
                            acc.push('...');
                          }
                          acc.push(p);
                          return acc;
                        }, [])
                        .map((pageItem, idx) => {
                          if (typeof pageItem === 'string') {
                            return (
                              <span key={`ellipsis-${idx}`} className="px-1 text-slate-400 font-bold select-none">
                                ...
                              </span>
                            );
                          }
                          const isCurrent = pageItem === historyPage;
                          return (
                            <button
                              key={`page-${pageItem}`}
                              type="button"
                              onClick={() => setHistoryPage(pageItem)}
                              className={`w-7 h-7 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                isCurrent
                                  ? 'bg-[#324354] text-white shadow-xs'
                                  : 'bg-white border border-[#e2ded5] text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {pageItem}
                            </button>
                          );
                        })}

                      <button
                        type="button"
                        onClick={() => setHistoryPage(p => Math.min(totalHistoryPages, p + 1))}
                        disabled={historyPage >= totalHistoryPages}
                        className="px-2.5 py-1.5 rounded-lg border border-[#e2ded5] bg-white text-[#324354] font-bold text-xs hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center gap-1 cursor-pointer"
                        title="Página siguiente"
                      >
                        <span className="hidden sm:inline">Siguiente</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Right: Page Size Selector */}
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500 font-medium whitespace-nowrap">Mostrar:</span>
                    <select
                      value={historyPageSize}
                      onChange={(e) => {
                        setHistoryPageSize(Number(e.target.value));
                        setHistoryPage(1);
                      }}
                      className="px-2.5 py-1 bg-white border border-[#e2ded5] rounded-lg text-xs font-bold text-[#324354] focus:outline-none cursor-pointer"
                    >
                      <option value={25}>25 por página</option>
                      <option value={30}>30 por página</option>
                      <option value={50}>50 por página</option>
                      <option value={100}>100 por página</option>
                      <option value={-1}>Todas ({filteredHistoryRows.length})</option>
                    </select>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 7: CONFIGURACIÓN */}
        {/* ========================================================================= */}
        {/* Configuración: primero los turnos de la semana (actual y próxima), después la cuadrilla y lo demás */}
        {activeTab === 'configuracion' && (
          <div className="w-full mb-4 animate-in fade-in duration-300 flex flex-col gap-4">
            {/* Una sola lista de técnicos: agregar (del listado de empleados) o eliminar aplica a todas las secciones */}
            <TecnicosMantenimientoPanel technicians={tecnicosOrdenOriginal} empleados={empleadosList} onCambio={() => { fetchData(); }} />
            <TurnosSemanales technicians={tecnicosOrdenOriginal} userEmail={userEmail} onTechsUpdated={fetchData} onDistribucion={setPctProduccionHoy} onPrevista={setPrevistaSemana} semana={semanaConfig} onSemana={setSemanaConfig} />
          </div>
        )}

        {activeTab === 'configuracion' && (
          <div className="max-w-[1600px] mx-auto w-full flex flex-col gap-7 animate-in fade-in duration-300">
            
            {/* ========================================================================= */}
            {/* SECCIÓN 1: PLANIFICACIÓN DE CUADRILLA, HORARIOS Y TURNOS (FUSIÓN TOTAL)   */}
            {/* ========================================================================= */}
            <MatrizHorariosTurnos technicians={tecnicosOrdenOriginal} onTechsUpdated={fetchData} pctProduccion={pctProduccionHoy} prevista={previstaSemana} semana={semanaConfig} onSemana={setSemanaConfig} />

            {/* Especialidades de cada técnico (varias), aparte de la cuadrilla */}
            <EspecialidadesTecnicos technicians={technicians} plantas={plantasNomenclatura} onTechsUpdated={fetchData} />

            {/* ========================================================================= */}
            {/* SECCIÓN 2: TIPO DE INTERVENCIÓN */}
            {/* ========================================================================= */}
            <div className="bg-white rounded-3xl p-6 sm:p-7 border border-[#e2ded5] shadow-xs flex flex-col gap-5">
              <div className="border-b border-[#e2ded5] pb-4">
                <h3 className="text-lg font-bold text-[#324354] flex items-center gap-2">
                  <span className="w-7 h-7 rounded-xl bg-[#324354] text-white flex items-center justify-center text-xs font-black">2</span>
                  <Wrench className="w-5 h-5 text-[#7B8E90]" />
                  <span>Tipo de Intervención</span>
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">Estándar y condiciones operativas requeridas en planta para la ejecución del mantenimiento.</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {/* Card 1: No Producción (NP) */}
                <div className="p-4 bg-[#F6F3EE] rounded-2xl border border-rose-200/80 hover:border-rose-300 transition-all flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-1 bg-rose-100 text-rose-800 font-mono font-black text-xs rounded-lg border border-rose-200">
                      NP
                    </span>
                    <span className="text-[11px] font-bold text-rose-700 bg-white px-2 py-0.5 rounded-full border border-rose-200">
                      Paro Requerido
                    </span>
                  </div>
                  <h4 className="font-bold text-sm text-[#324354]">No Producción / Paro de Planta</h4>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    Mantenimientos que exigen que la máquina o línea productiva esté completamente detenida por seguridad técnica o acceso mecánico profundo.
                  </p>
                  <div className="text-[11px] text-gray-500 font-medium pt-1 border-t border-gray-200/60 mt-auto">
                    💡 Ej: Calibración interna, cambio de rodamientos de eje principal, revisión de reductores.
                  </div>
                </div>

                {/* Card 2: En Producción (PR) */}
                <div className="p-4 bg-[#F6F3EE] rounded-2xl border border-emerald-200/80 hover:border-emerald-300 transition-all flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 font-mono font-black text-xs rounded-lg border border-emerald-200">
                      PR
                    </span>
                    <span className="text-[11px] font-bold text-emerald-700 bg-white px-2 py-0.5 rounded-full border border-emerald-200">
                      En Operación
                    </span>
                  </div>
                  <h4 className="font-bold text-sm text-[#324354]">En Producción (Línea Activa)</h4>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    Tareas preventivas, sensoriales y de inspección rutinaria que se pueden ejecutar con la máquina en marcha sin afectar el flujo de fabricación.
                  </p>
                  <div className="text-[11px] text-gray-500 font-medium pt-1 border-t border-gray-200/60 mt-auto">
                    💡 Ej: Inspección de manómetros, termografía, lubricación externa de guías, verificación de fugas.
                  </div>
                </div>

                {/* Card 3: Producción y Paro (PRNP) */}
                <div className="p-4 bg-[#F6F3EE] rounded-2xl border border-amber-200/80 hover:border-amber-300 transition-all flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-1 bg-amber-100 text-amber-800 font-mono font-black text-xs rounded-lg border border-amber-200">
                      PRNP
                    </span>
                    <span className="text-[11px] font-bold text-amber-700 bg-white px-2 py-0.5 rounded-full border border-amber-200">
                      Condición Flexible
                    </span>
                  </div>
                  <h4 className="font-bold text-sm text-[#324354]">Producción y Paro (Mixto)</h4>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    Procedimientos versátiles donde la fase de alistamiento se realiza en marcha y el ajuste fino en una detención corta o programada.
                  </p>
                  <div className="text-[11px] text-gray-500 font-medium pt-1 border-t border-gray-200/60 mt-auto">
                    💡 Ej: Cambio de filtros con bypass, inspección previa y ajuste en cambio de turno.
                  </div>
                </div>
              </div>
            </div>

            {/* ========================================================================= */}
            {/* SECCIÓN 3: PARÁMETROS DEL SISTEMA */}
            {/* ========================================================================= */}
            <div className="bg-white rounded-3xl p-6 sm:p-7 border border-[#e2ded5] shadow-xs flex flex-col gap-5">
              <div className="flex items-center justify-between border-b border-[#e2ded5] pb-4">
                <div>
                  <h3 className="text-lg font-bold text-[#324354] flex items-center gap-2">
                    <span className="w-7 h-7 rounded-xl bg-[#324354] text-white flex items-center justify-center text-xs font-black">3</span>
                    <SlidersHorizontal className="w-5 h-5 text-[#7B8E90]" />
                    <span>Parámetros del Sistema</span>
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">Control de jornada base, algoritmos de ocupación de cuadrilla y persistencia en Supabase.</p>
                </div>
                {systemSavedFeedback && (
                  <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200 flex items-center gap-1 animate-in fade-in">
                    <Check className="w-3.5 h-3.5" /> ¡Parámetros Guardados!
                  </span>
                )}
              </div>

              <form onSubmit={handleSaveSystemSettings} className="flex flex-col gap-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  {/* Jornada Base */}
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">
                      Jornada Diaria Estándar Base (Horas)
                    </label>
                    <div className="flex items-center gap-2">
                      <InputNumero
                        type="number"
                        step="0.1"
                        min="4"
                        max="12"
                        value={systemSettings.baseCapacity}
                        onChange={(e) => setSystemSettings(prev => ({ ...prev, baseCapacity: parseFloat(e.target.value) || 7.2 }))}
                        className="w-full px-3 py-2 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-semibold text-[#324354] focus:outline-none focus:border-[#324354]"
                        required
                      />
                      <span className="text-xs font-bold text-gray-500 whitespace-nowrap">h / día</span>
                    </div>
                    <p className="text-[11px] text-gray-400 mt-1">Horas laborales estándar estipuladas por turno en planta.</p>
                  </div>

                  {/* Margen de Sobrecarga */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-bold text-gray-700">
                        Margen de Sobrecarga / Buffer Extra (%)
                      </label>
                      <span className="text-xs font-extrabold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                        +{systemSettings.defaultOverloadMargin}% ({(systemSettings.baseCapacity * (1 + systemSettings.defaultOverloadMargin / 100)).toFixed(2)}h efectivas)
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min="0"
                        max="40"
                        step="5"
                        value={systemSettings.defaultOverloadMargin}
                        onChange={(e) => setSystemSettings(prev => ({ ...prev, defaultOverloadMargin: parseInt(e.target.value) || 0 }))}
                        className="w-full accent-[#324354] cursor-pointer"
                      />
                      <InputNumero
                        type="number"
                        min="0"
                        max="50"
                        value={systemSettings.defaultOverloadMargin}
                        onChange={(e) => setSystemSettings(prev => ({ ...prev, defaultOverloadMargin: parseInt(e.target.value) || 0 }))}
                        className="w-16 px-2 py-1 bg-[#F6F3EE] rounded-lg border border-gray-300 text-xs font-bold text-center text-[#324354]"
                      />
                    </div>
                    <p className="text-[11px] text-gray-500 mt-1">
                      ⚡ Permite programar tareas adicionales sobre el límite para absorber imprevistos.
                    </p>
                  </div>

                  {/* Alerta Semáforo */}
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">
                      Alerta de Capacidad en Semáforo (% de ocupación)
                    </label>
                    <div className="flex items-center gap-2">
                      <InputNumero
                        type="number"
                        min="50"
                        max="100"
                        step="5"
                        value={systemSettings.warningThresholdPercent}
                        onChange={(e) => setSystemSettings(prev => ({ ...prev, warningThresholdPercent: parseInt(e.target.value) || 80 }))}
                        className="w-full px-3 py-2 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-semibold text-[#324354] focus:outline-none focus:border-[#324354]"
                        required
                      />
                      <span className="text-xs font-bold text-gray-500">%</span>
                    </div>
                    <p className="text-[11px] text-gray-400 mt-1">
                      Cambia el indicador a amarillo al alcanzar {systemSettings.warningThresholdPercent}% ({((systemSettings.baseCapacity * (1 + systemSettings.defaultOverloadMargin / 100)) * (systemSettings.warningThresholdPercent / 100)).toFixed(1)}h).
                    </p>
                  </div>

                  {/* Compatibilidad de Turnos */}
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1">
                      Compatibilidad de Turnos
                    </label>
                    <select
                      value={systemSettings.turnoMode}
                      onChange={(e) => setSystemSettings(prev => ({ ...prev, turnoMode: e.target.value as any }))}
                      className="w-full px-3 py-2 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-semibold text-[#324354] focus:outline-none"
                    >
                      <option value="strict">Estricto (PR con PR, NP con NP)</option>
                      <option value="flexible">Flexible (Permite PRNP y flexibilidad operativa)</option>
                    </select>
                    <p className="text-[11px] text-gray-400 mt-1">Modo estricto vs flexible para validación en el planificador.</p>
                  </div>
                </div>

                <div className="flex items-center justify-start pt-2">
                  <button
                    type="submit"
                    className="w-full sm:w-auto px-6 py-2.5 bg-[#324354] text-white font-bold rounded-xl text-xs sm:text-sm hover:bg-[#324354]/90 transition-all flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                  >
                    <Settings className="w-4 h-4" />
                    <span>Guardar Parámetros del Sistema</span>
                  </button>
                </div>
              </form>
            </div>

            {/* ========================================================================= */}
            {/* SECCIÓN 4: PERIODICIDAD, TIEMPOS Y FORMACIÓN DE FLUJOS */}
            {/* ========================================================================= */}
            <div className="bg-white rounded-3xl p-6 sm:p-7 border border-[#e2ded5] shadow-xs flex flex-col gap-6">
              <div className="border-b border-[#e2ded5] pb-4">
                <h3 className="text-lg font-bold text-[#324354] flex items-center gap-2">
                  <span className="w-7 h-7 rounded-xl bg-[#324354] text-white flex items-center justify-center text-xs font-black">4</span>
                  <Clock className="w-5 h-5 text-[#7B8E90]" />
                  <span>Periodicidad, Tiempos y Formación de Flujos</span>
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">Estructura estandarizada de nomenclatura para la codificación y lectura unificada de rutinas.</p>
              </div>

              {/* Formato Maestra Banner: [D01MSNPT30] */}
              <div className="p-5 sm:p-6 bg-gradient-to-r from-[#324354] via-[#2c3d4f] to-[#1e293b] rounded-2xl text-white flex flex-col gap-3 shadow-md">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-xs font-bold uppercase tracking-widest text-[#deb841]">
                    Estructura Maestra de Nomenclatura
                  </span>
                  <span className="text-[11px] text-gray-300 font-mono">
                    [ Periodicidad + Ejecutor + Planta + Tipo Intervención + Tiempo ]
                  </span>
                </div>

                <div className="flex items-center justify-center py-2">
                  <div className="bg-white/10 backdrop-blur-md px-6 py-3 rounded-2xl border border-white/20 font-mono font-black text-2xl sm:text-3xl tracking-widest text-center">
                    <span className="text-amber-300">S01</span>
                    <span className="text-violet-300">OP</span>
                    <span className="text-sky-300">MS</span>
                    <span className="text-rose-300">PR</span>
                    <span className="text-emerald-300">T30</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs pt-2 border-t border-white/15">
                  <div>
                    <span className="font-bold text-amber-300 block font-mono">S01</span>
                    <span className="text-gray-300 text-[11px]">Periodicidad (Semanal)</span>
                  </div>
                  <div>
                    <span className="font-bold text-violet-300 block font-mono">OP</span>
                    <span className="text-gray-300 text-[11px]">Ejecutor (Producción)</span>
                  </div>
                  <div>
                    <span className="font-bold text-sky-300 block font-mono">MS</span>
                    <span className="text-gray-300 text-[11px]">Planta (Mármol Sint.)</span>
                  </div>
                  <div>
                    <span className="font-bold text-rose-300 block font-mono">PR</span>
                    <span className="text-gray-300 text-[11px]">Intervención (Producción)</span>
                  </div>
                  <div>
                    <span className="font-bold text-emerald-300 block font-mono">T30</span>
                    <span className="text-gray-300 text-[11px]">Tiempo (30 Minutos)</span>
                  </div>
                </div>
              </div>

              {/* Grid 5 Columnas / Tablas de Consulta Rápida */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5 gap-4">
                
                {/* 1. Periodicidad */}
                <div className="p-4 bg-[#F6F3EE] rounded-2xl border border-gray-200/80 flex flex-col gap-2.5">
                  <h4 className="font-bold text-xs uppercase tracking-wider text-[#324354] flex items-center gap-1.5 border-b border-gray-200 pb-2">
                    <Calendar className="w-3.5 h-3.5 text-[#7B8E90]" />
                    <span>Periodicidad</span>
                  </h4>
                  <div className="flex flex-col gap-1.5 text-xs">
                    <p className="text-[11px] text-gray-500 italic">Días ÷ 7 = semanas; 52 semanas = 1 año.</p>
                    <div className="flex justify-between py-0.5"><strong className="font-mono text-[#324354]">D01 – D06:</strong> <span className="text-gray-600">Cada 1 a 6 días</span></div>
                    <div className="text-[10px] text-gray-500 text-right -mt-1">D07 no existe → es S01</div>
                    <div className="flex justify-between py-0.5"><strong className="font-mono text-[#324354]">S01:</strong> <span className="text-gray-600">Semanal (7 días)</span></div>
                    <div className="flex justify-between py-0.5"><strong className="font-mono text-[#324354]">S02:</strong> <span className="text-gray-600">Cada 2 semanas (14 días)</span></div>
                    <div className="flex justify-between py-0.5"><strong className="font-mono text-[#324354]">S04:</strong> <span className="text-gray-600">Mensual (≈30 días)</span></div>
                    <div className="flex justify-between py-0.5"><strong className="font-mono text-[#324354]">S13:</strong> <span className="text-gray-600">Trimestral (≈90 días)</span></div>
                    <div className="flex justify-between py-0.5"><strong className="font-mono text-[#324354]">S26:</strong> <span className="text-gray-600">Semestral (≈180 días)</span></div>
                    <div className="flex justify-between py-0.5"><strong className="font-mono text-[#324354]">S01 – S51:</strong> <span className="text-gray-600">Cada 1 a 51 semanas</span></div>
                    <div className="text-[10px] text-gray-500 text-right -mt-1">S52 no existe → es A01</div>
                    <div className="flex justify-between py-0.5"><strong className="font-mono text-[#324354]">A01:</strong> <span className="text-gray-600">Anual (360 días o más)</span></div>
                    <div className="flex justify-between py-0.5"><strong className="font-mono text-[#324354]">A02:</strong> <span className="text-gray-600">Cada 2 años</span></div>
                  </div>
                </div>

                {/* 2. Tipo de Intervención */}
                <div className="p-4 bg-[#F6F3EE] rounded-2xl border border-gray-200/80 flex flex-col gap-2.5">
                  <h4 className="font-bold text-xs uppercase tracking-wider text-[#324354] flex items-center gap-1.5 border-b border-gray-200 pb-2">
                    <Wrench className="w-3.5 h-3.5 text-[#7B8E90]" />
                    <span>Tipo Intervención</span>
                  </h4>
                  <div className="flex flex-col gap-2 text-xs">
                    <div className="p-2 bg-white rounded-xl border border-gray-200">
                      <strong className="font-mono text-rose-700 block">NP</strong>
                      <span className="text-gray-600 text-[11px]">No Producción (Paro de Planta requerido)</span>
                    </div>
                    <div className="p-2 bg-white rounded-xl border border-gray-200">
                      <strong className="font-mono text-emerald-700 block">PR</strong>
                      <span className="text-gray-600 text-[11px]">En Producción (Línea activa)</span>
                    </div>
                    <div className="p-2 bg-white rounded-xl border border-gray-200">
                      <strong className="font-mono text-amber-700 block">PRNP</strong>
                      <span className="text-gray-600 text-[11px]">Producción y Paro (Flexible)</span>
                    </div>
                  </div>
                </div>

                {/* 3. Planta */}
                <div className="p-4 bg-[#F6F3EE] rounded-2xl border border-gray-200/80 flex flex-col gap-2.5">
                  <h4 className="font-bold text-xs uppercase tracking-wider text-[#324354] flex items-center gap-1.5 border-b border-gray-200 pb-2">
                    <Building2 className="w-3.5 h-3.5 text-[#7B8E90]" />
                    <span>Planta / Sección</span>
                  </h4>
                  <div className="flex flex-col gap-1.5 text-xs max-h-[260px] overflow-y-auto pr-1">
                    {plantasNomenclatura.filter(p => p.activo !== false).map(p => (
                      <div key={p.codigo} className="flex items-center justify-between py-0.5 border-b border-gray-200/40 last:border-0">
                        <strong className="font-mono text-sky-800 text-[11px]">{p.codigo}:</strong>
                        <span className="text-gray-700 text-[11px] text-right truncate ml-1">{p.nombre_oficial}</span>
                      </div>
                    ))}
                    <div className="flex items-center justify-between py-0.5 border-b border-gray-200/40">
                      <strong className="font-mono text-sky-800 text-[11px]">EX:</strong>
                      <span className="text-gray-700 text-[11px] text-right">Proveedor Externo</span>
                    </div>
                    <div className="flex items-center justify-between py-0.5 border-b border-gray-200/40">
                      <strong className="font-mono text-sky-800 text-[11px]">MOL:</strong>
                      <span className="text-gray-700 text-[11px] text-right">Moldes</span>
                    </div>
                    <div className="flex items-center justify-between py-0.5">
                      <strong className="font-mono text-sky-800 text-[11px]">CEDI:</strong>
                      <span className="text-gray-700 text-[11px] text-right">Logística</span>
                    </div>
                  </div>
                </div>

                {/* 5. Ejecutor (va en el código justo después de la periodicidad) */}
                <div className="p-4 bg-[#F6F3EE] rounded-2xl border border-gray-200/80 flex flex-col gap-2.5">
                  <h4 className="font-bold text-xs uppercase tracking-wider text-[#324354] flex items-center gap-1.5 border-b border-gray-200 pb-2">
                    <Users className="w-3.5 h-3.5 text-[#7B8E90]" />
                    <span>Ejecutor</span>
                  </h4>
                  <p className="text-[11px] text-gray-500 italic">
                    Quién realiza el mantenimiento (va después de la periodicidad):
                  </p>
                  <div className="flex flex-col gap-2 text-xs">
                    {EJECUTORES.map(e => (
                      <div key={e.codigo} className="p-2.5 bg-white rounded-xl border border-gray-200/80">
                        <strong className="font-mono text-violet-800">{e.codigo}</strong>
                        <span className="block text-gray-700 font-semibold">{e.nombre}</span>
                        <span className="block text-[11px] text-gray-500">{e.detalle}</span>
                      </div>
                    ))}
                    <p className="text-[11px] text-gray-500">Ej.: <span className="font-mono font-bold text-[#324354]">S01MTMSPRT30</span> · <span className="font-mono font-bold text-[#324354]">S01OPMSPRT30</span></p>
                  </div>
                </div>

                {/* 4. Tiempo */}
                <div className="p-4 bg-[#F6F3EE] rounded-2xl border border-gray-200/80 flex flex-col gap-2.5">
                  <h4 className="font-bold text-xs uppercase tracking-wider text-[#324354] flex items-center gap-1.5 border-b border-gray-200 pb-2">
                    <Clock className="w-3.5 h-3.5 text-[#7B8E90]" />
                    <span>Tiempo Estándar</span>
                  </h4>
                  <p className="text-[11px] text-gray-500 italic">
                    Tiempo de ejecución en minutos del mantenimiento:
                  </p>
                  <div className="flex flex-col gap-1.5 text-xs">
                    <div className="flex justify-between py-0.5"><strong className="font-mono text-emerald-800">T15:</strong> <span className="text-gray-600">15 minutos (0.25h)</span></div>
                    <div className="flex justify-between py-0.5"><strong className="font-mono text-emerald-800">T30:</strong> <span className="text-gray-600">30 minutos (0.5h)</span></div>
                    <div className="flex justify-between py-0.5"><strong className="font-mono text-emerald-800">T60:</strong> <span className="text-gray-600">1 hora (60 min)</span></div>
                    <div className="flex justify-between py-0.5"><strong className="font-mono text-emerald-800">T120:</strong> <span className="text-gray-600">2 horas (120 min)</span></div>
                    <div className="flex justify-between py-0.5"><strong className="font-mono text-emerald-800">T240:</strong> <span className="text-gray-600">4 horas (240 min)</span></div>
                    <div className="flex justify-between py-0.5"><strong className="font-mono text-emerald-800">T420:</strong> <span className="text-gray-600">7 horas (Jornada)</span></div>
                  </div>
                </div>

              </div>
            </div>

          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 8: INDICADORES */}
        {/* ========================================================================= */}
        {activeTab === 'indicadores' && (
          <div className="flex flex-col gap-6 animate-in fade-in duration-300">
            
            {/* Tablero dinámico como Sistema de Producción (02/12/2026); las tarjetas viejas de hoy quedan ocultas */}
            <IndicadoresMantenimiento />

            {/* Repuestos bajo el mínimo por planta (antes en Almacén): clic en una barra abre Repuestos filtrado */}
            <LowStockChart selectedPlant={plantaRepuestos} onPlantClick={p => { setPlantaRepuestos(p); if (p) setActiveTab('repuestos'); }} />

            {/* Top KPI Cards (reemplazadas por el tablero de arriba) */}
            <div className="hidden">
              <div className="bg-white rounded-2xl p-5 border border-[#e2ded5] shadow-xs flex flex-col gap-2">
                <div className="text-xs font-bold text-gray-500 uppercase">Tasa Cumplimiento Hoy</div>
                <div className="text-3xl font-bold text-[#324354]">
                  {activeTasks.length > 0
                    ? `${Math.round((activeTasks.filter(t => t.status === 'Completado').length / activeTasks.length) * 100)}%`
                    : '0%'}
                </div>
                <div className="text-xs text-gray-400">
                  {activeTasks.filter(t => t.status === 'Completado').length} de {activeTasks.length} tareas completadas
                </div>
              </div>

              <div className="bg-white rounded-2xl p-5 border border-[#e2ded5] shadow-xs flex flex-col gap-2">
                <div className="text-xs font-bold text-gray-500 uppercase">Horas Programadas Hoy</div>
                <div className="text-3xl font-bold text-emerald-600">
                  {activeTasks.reduce((sum, t) => sum + t.durationHours, 0).toFixed(1)}h
                </div>
                <div className="text-xs text-gray-400">
                  En {technicians.filter(t => t.id !== 9999).length} técnicos activos
                </div>
              </div>

              <div className="bg-white rounded-2xl p-5 border border-[#e2ded5] shadow-xs flex flex-col gap-2">
                <div className="text-xs font-bold text-gray-500 uppercase">Técnicos Sobrecargados</div>
                <div className="text-3xl font-bold text-rose-600">
                  {technicians.filter(tech => {
                    if (tech.id === 9999) return false;
                    const hours = tasks.filter(t => t.idtecs === tech.id && t.isDue).reduce((sum, t) => sum + t.durationHours, 0);
                    return hours > getTechEffectiveCapacity(tech);
                  }).length}
                </div>
                <div className="text-xs text-gray-400">Exceden la capacidad programable</div>
              </div>

              <div className="bg-white rounded-2xl p-5 border border-[#e2ded5] shadow-xs flex flex-col gap-2">
                <div className="text-xs font-bold text-gray-500 uppercase">Mantenimientos Vencidos</div>
                <div className="text-3xl font-bold text-amber-600">
                  {tasks.filter(t => t.refFrecuencia >= t.frecuencia).length}
                </div>
                <div className="text-xs text-gray-400">Ref. Frecuencia &gt;= Frecuencia</div>
              </div>
            </div>

            {/* Load Balance Per Tech: tablero viejo, oculto (03/12/2026) — se veía mientras cargaba el tablero nuevo y luego saltaba */}
            <div className="hidden">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h3 className="font-bold text-lg text-[#324354] flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-[#7B8E90]" />
                  <span>Ocupación y Balance de Horas por Técnico</span>
                </h3>
                <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-100">
                  Capacidad Base: {systemSettings.baseCapacity}h + Buffer de Sobrecarga
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {technicians.filter(t => t.id !== 9999).map(tech => {
                  const hours = tasks.filter(t => t.idtecs === tech.id && t.isDue).reduce((sum, t) => sum + t.durationHours, 0);
                  const effCap = getTechEffectiveCapacity(tech);
                  const margin = tech.overloadMarginPercent !== undefined ? tech.overloadMarginPercent : systemSettings.defaultOverloadMargin;
                  const warnLimit = effCap * (systemSettings.warningThresholdPercent / 100);
                  const percentage = Math.min((hours / effCap) * 100, 100);
                  const taskCount = tasks.filter(t => t.idtecs === tech.id && t.isDue).length;
                  const isOver = hours > effCap;

                  let barColor = 'bg-[#59a96a]';
                  if (hours > warnLimit && hours <= effCap) barColor = 'bg-[#deb841]';
                  if (hours > effCap) barColor = 'bg-[#d14747]';

                  return (
                    <div key={tech.id} className="p-4 bg-[#F6F3EE] rounded-2xl border border-gray-200 flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="font-bold text-sm text-[#324354]">{tech.name}</div>
                          <div className="text-xs text-gray-500">
                            Turno: {getTurnoLabel(tech.turno)} · {taskCount} tareas
                            {margin > 0 && <span className="text-emerald-700 ml-1.5 font-medium">(+{margin}% buffer)</span>}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className={`font-bold text-sm ${isOver ? 'text-rose-600' : 'text-[#324354]'}`}>
                            {hours.toFixed(1)}h / {effCap.toFixed(1)}h
                          </div>
                          <div className="text-[10px] text-gray-400">{Math.round((hours / effCap) * 100)}% ocupado</div>
                        </div>
                      </div>

                      <div className="w-full bg-gray-200 h-2.5 rounded-full overflow-hidden">
                        <div className={`h-full rounded-full transition-all duration-500 ${barColor}`} style={{ width: `${percentage}%` }}></div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Distribution by Plant: tablero viejo, oculto (03/12/2026) */}
            <div className="hidden">
              <div className="bg-white rounded-3xl p-6 border border-[#e2ded5] shadow-xs flex flex-col gap-4">
                <h3 className="font-bold text-base text-[#324354] flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-[#7B8E90]" />
                  <span>Distribución de Tareas por Planta</span>
                </h3>
                <div className="flex flex-col gap-2.5">
                  {plantOptions.filter(p => p !== 'Todas').map(planta => {
                    const plantTasks = tasks.filter(t => t.planta === planta);
                    const percent = Math.round((plantTasks.length / tasks.length) * 100) || 0;
                    return (
                      <div key={planta} className="flex flex-col gap-1">
                        <div className="flex justify-between text-xs font-semibold text-[#324354]">
                          <span>{planta}</span>
                          <span>{plantTasks.length} tareas ({percent}%)</span>
                        </div>
                        <div className="w-full bg-gray-100 h-2 rounded-full overflow-hidden">
                          <div className="bg-[#324354] h-full rounded-full" style={{ width: `${percent}%` }}></div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="bg-white rounded-3xl p-6 border border-[#e2ded5] shadow-xs flex flex-col gap-4">
                <h3 className="font-bold text-base text-[#324354] flex items-center gap-2">
                  <Clock className="w-5 h-5 text-[#7B8E90]" />
                  <span>Distribución por Frecuencia de Mantenimiento</span>
                </h3>
                <div className="flex flex-col gap-2.5">
                  {frecuenciaOptions.filter(f => f !== 'Todas').map(freq => {
                    const freqNum = parseInt(freq.replace('d', ''));
                    const freqTasks = tasks.filter(t => t.frecuencia === freqNum);
                    const percent = Math.round((freqTasks.length / tasks.length) * 100) || 0;
                    return (
                      <div key={freq} className="flex flex-col gap-1">
                        <div className="flex justify-between text-xs font-semibold text-[#324354]">
                          <span>Cada {freq}</span>
                          <span>{freqTasks.length} tareas ({percent}%)</span>
                        </div>
                        <div className="w-full bg-gray-100 h-2 rounded-full overflow-hidden">
                          <div className="bg-emerald-600 h-full rounded-full" style={{ width: `${percent}%` }}></div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 9: MÁQUINAS Y EQUIPOS (TAB NATIVO INTEGRADO) */}
        {/* ========================================================================= */}
        {activeTab === 'pedidos' && (
          <div className="pt-4 animate-in fade-in duration-300">
            <div className="bg-white rounded-2xl border border-[#e2ded5] shadow-sm p-8 sm:p-12 flex flex-col items-center text-center gap-3 max-w-2xl mx-auto">
              <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600"><Construction size={32} /></div>
              <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-md bg-amber-100 text-amber-800 border border-amber-200">En construcción</span>
              <h2 className="text-xl font-black text-[#324354]">Pedidos de repuestos</h2>
              <p className="text-sm text-slate-500 max-w-md">Aquí se gestionarán las solicitudes y pedidos de repuestos de mantenimiento a partir de lo que está por pedir en el inventario.</p>
            </div>
          </div>
        )}

        {activeTab === 'repuestos' && (
          <div className="flex flex-col gap-3 pt-2 animate-in fade-in duration-300">
            <UnifiedInventoryTable externalPlantFilter={plantaRepuestos} onClearPlantFilter={() => setPlantaRepuestos(null)}
              maquinasCatalogo={maquinasCatalogo} puedeAsignarMaquinas={puedeAsignarMaquinasRep} busquedaInicial={busquedaRepuestos} />
          </div>
        )}

        {activeTab === 'maquinas' && (
          <div className="flex flex-col gap-3 animate-in fade-in duration-300">
            
            {/* Barra compacta (03/12/2026): buscador, contador y acciones en una fila; filtros en el encabezado (Estado = Activo por defecto) */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[220px] max-w-[560px]">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input type="text" value={maquinasSearch} onChange={(e) => { setMaquinasSearch(e.target.value); setMaquinasPage(1); }} onKeyDown={(e) => { if (e.key === 'Escape') { setMaquinasSearch(''); setMaquinasPage(1); } }}
                  placeholder="Buscar por código, nombre, marca, modelo o proceso..."
                  className="w-full h-9 pl-9 pr-9 bg-white rounded-xl border border-[#e2ded5] text-xs text-[#324354] shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#324354]/20" />
                {maquinasSearch && (
                  <button type="button" onClick={() => { setMaquinasSearch(''); setMaquinasPage(1); }} title="Borrar búsqueda" className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 flex items-center justify-center cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <span className="text-xs text-slate-500 whitespace-nowrap"><strong className="text-[#324354]">{filteredMaquinasList.length}</strong> de {maquinasCatalogo.length} máquinas y equipos</span>
              {(fcMaq.activos > 0) && (
                <button type="button" onClick={() => { fcMaq.limpiar(); setMaquinasPage(1); }} className="text-xs text-[#7B8E90] hover:text-[#324354] font-semibold underline cursor-pointer whitespace-nowrap">
                  Quitar filtros ({fcMaq.activos})
                </button>
              )}
              <div className="ml-auto flex items-center gap-2">
                <button type="button" onClick={handleDownloadMaquinasExcel} title="Descargar en Excel las máquinas filtradas con toda la información de su ficha"
                  className="h-9 px-3.5 bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-600 font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shrink-0 shadow-2xs">
                  <Download className="w-3.5 h-3.5" /> <span>Excel</span>
                </button>
                {puedeEditarMaquinas && <button type="button" onClick={handleOpenCreateMachine}
                  className="h-9 px-3.5 bg-[#324354] hover:bg-[#25323f] text-white font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shrink-0 shadow-2xs">
                  <Plus className="w-3.5 h-3.5" /> <span>Nueva Máquina</span>
                </button>}
              </div>
            </div>

            {/* Machines Table */}
            <div className="bg-white rounded-3xl border border-[#e2ded5] shadow-xs overflow-hidden">
              {/* Celular: una tarjeta por máquina (como Órdenes) */}
              <div className="md:hidden divide-y divide-gray-100">
                {paginatedMaquinasList.length === 0 ? (
                  <p className="py-10 text-center text-gray-400 text-sm">No se encontraron máquinas ni equipos con los filtros seleccionados.</p>
                ) : paginatedMaquinasList.map((m, idx) => {
                  const est = estadoMaquina(m);
                  const nPmp = machinePmpCountsMap.get(m.id) || 0;
                  const fe = fechaEquipo(m);
                  return (
                    <button key={`mm_${m.id || idx}`} type="button" onClick={() => setSelectedMachineModal(m)} className="w-full text-left px-3 py-2.5 flex gap-2.5 active:bg-[#F6F3EE]">
                      {m.fotos
                        ? <img src={m.fotos.split(',')[0].trim()} alt="" className="w-12 h-12 rounded-full object-cover border border-[#e2ded5] shrink-0" onError={(e) => { (e.currentTarget as HTMLImageElement).style.visibility = 'hidden'; }} />
                        : <div className="w-12 h-12 rounded-full bg-[#F6F3EE] border border-[#e2ded5] flex items-center justify-center shrink-0"><Cpu className="w-5 h-5 text-[#7B8E90]" /></div>}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-1.5 py-0.5 bg-slate-100 font-mono font-bold text-slate-800 rounded text-[10px] border border-slate-200">{m.codigo_equipo || '-'}</span>
                          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold font-mono bg-[#F6F3EE] text-[#324354] border border-[#e2ded5]">{obtenerCodigoPlanta(m.planta, plantasNomenclatura) || '—'}</span>
                          {m.criticidad && <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${m.criticidad === 'A' ? 'bg-rose-50 text-rose-700 border-rose-200' : m.criticidad === 'B' ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'}`}>{m.criticidad}</span>}
                          <span className={`ml-auto px-2 py-0.5 rounded-full text-[10px] font-bold ${est === 'Activo' ? 'bg-emerald-100 text-emerald-800' : est === 'Inactivo' ? 'bg-amber-100 text-amber-800' : 'bg-gray-200 text-gray-600'}`}>{est}</span>
                        </div>
                        <p className="text-[13px] font-bold text-[#324354] leading-snug mt-1">{m.nombre_equipo}</p>
                        {m.nombre_alterno && <p className="text-[11px] text-slate-500 leading-snug">Alt: {m.nombre_alterno}</p>}
                        <p className="text-[11px] mt-0.5 text-slate-600 flex flex-wrap gap-x-2">
                          {(m.marca || m.modelo) && <span>{[m.marca, m.modelo].filter(Boolean).join(' · ')}</span>}
                          {fe && <span className="text-slate-400">{fe.origen} {fe.fecha}</span>}
                          {nPmp > 0 && <span className="text-sky-700 font-semibold">{nPmp} rutina(s) PMP</span>}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-[#324354] text-white">
                    <tr>
                      <th className="py-3 px-4 w-28">{cabExcel(fcMaq, 'codigo_equipo', 'Código', ordenMaq, onOrdenMaq)}</th>
                      <th className="py-3 px-4">{cabExcel(fcMaq, 'nombre_equipo', 'Máquinas y equipos', ordenMaq, onOrdenMaq)}</th>
                      <th className="py-3 px-4">{cabExcel(fcMaq, 'marca', 'Marca / Modelo', ordenMaq, onOrdenMaq)}</th>
                      <th className="py-3 px-4">{cabExcel(fcMaq, 'planta', 'Planta / Proceso', ordenMaq, onOrdenMaq)}</th>
                      <th className="py-3 px-4 text-center w-32" title="Fecha de compra; si no tiene, la de instalación (el filtro agrupa por año)">{cabExcel(fcMaq, 'fecha_equipo', 'Fecha compra', ordenMaq, onOrdenMaq, 'center')}</th>
                      <th className="py-3 px-4 text-center w-28">{cabExcel(fcMaq, 'criticidad', 'Criticidad', ordenMaq, onOrdenMaq, 'center')}</th>
                      <th className="py-3 px-4 text-center w-28">{cabExcel(fcMaq, 'estado', 'Estado', ordenMaq, onOrdenMaq, 'center')}</th>
                      <th className="py-3 px-4 text-center w-28">{cabExcel(fcMaq, 'pmp', 'Rutinas PMP', ordenMaq, onOrdenMaq, 'center')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e2ded5] text-xs sm:text-sm">
                    {paginatedMaquinasList.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-12 text-center text-gray-400">
                          <Cpu className="w-10 h-10 mx-auto mb-2 opacity-30" />
                          <p className="font-semibold">No se encontraron máquinas ni equipos con los filtros seleccionados.</p>
                        </td>
                      </tr>
                    ) : (
                      paginatedMaquinasList.map((m, idx) => {
                        const linkedPmpCount = machinePmpCountsMap.get(m.id) || 0;
                        return (
                          <tr 
                            key={`maq_${m.id || 'noid'}_${m.codigo_equipo || ''}_${idx}`}
                            onClick={() => setSelectedMachineModal(m)}
                            className="hover:bg-[#F6F3EE]/60 transition-colors cursor-pointer group"
                          >
                            {/* Código y Activo Fijo */}
                            <td className="py-3 px-4">
                              <div className="flex flex-col gap-1 items-start">
                                <span className="px-2 py-1 bg-slate-100 font-mono font-bold text-slate-800 rounded-md text-xs border border-slate-200 inline-block" title="Código de Equipo">
                                  {m.codigo_equipo || '-'}
                                </span>
                                {m.activo_fijo && (
                                  <span className="text-[10px] font-mono font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded shadow-2xs" title="Activo Fijo SAP (Contabilidad)">
                                    AF: {m.activo_fijo}
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* Nombre y Foto */}
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-3">
                                {m.fotos ? (
                                  <img 
                                    src={m.fotos.split(',')[0].trim()} 
                                    alt={m.nombre_equipo}
                                    onError={(e) => {
                                      (e.currentTarget as HTMLImageElement).style.display = 'none';
                                    }}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setZoomMachineImage(m.fotos.split(',')[0].trim());
                                    }}
                                    className="w-9 h-9 rounded-lg object-cover border border-gray-200 shrink-0 hover:scale-110 transition-transform cursor-zoom-in"
                                  />
                                ) : (
                                  <div className="w-9 h-9 rounded-lg bg-gray-100 border border-gray-200 flex items-center justify-center shrink-0 text-gray-400">
                                    <Cpu className="w-4 h-4" />
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <div className="font-bold text-[#324354] group-hover:text-blue-900 transition-colors truncate">
                                    {m.nombre_equipo}
                                  </div>
                                  {m.nombre_alterno && (
                                    <div className="text-[11px] text-gray-400 truncate">
                                      Alt: {m.nombre_alterno}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>

                            {/* Marca / Modelo */}
                            <td className="py-3 px-4 text-gray-600">
                              <div className="font-medium text-[#324354]">{m.marca || '-'}</div>
                              {m.modelo && <div className="text-[11px] text-gray-400">{m.modelo}</div>}
                            </td>

                            {/* Planta / Proceso */}
                            <td className="py-3 px-4">
                              <span className="px-2 py-0.5 bg-gray-100 text-gray-800 rounded-md text-xs font-bold font-mono border border-gray-200">
                                {obtenerCodigoPlanta(m.planta, plantasNomenclatura)}
                              </span>
                              {m.proceso && (
                                <div className="text-[11px] text-gray-400 mt-0.5">{m.proceso}</div>
                              )}
                            </td>

                            {/* Fecha de compra (o de instalación si no tiene compra) */}
                            <td className="py-3 px-4 text-center">
                              {(() => {
                                const f = fechaEquipo(m);
                                if (!f) return <span className="text-gray-300 font-bold text-xs">-</span>;
                                return (
                                  <div className="flex flex-col items-center">
                                    <span className="font-semibold text-[#324354] whitespace-nowrap">{f.fecha}</span>
                                    <span className="text-[10px] text-gray-400">{f.origen}</span>
                                  </div>
                                );
                              })()}
                            </td>

                            {/* Criticidad */}
                            <td className="py-3 px-4 text-center">
                              {renderMachineCriticidad(m.criticidad)}
                            </td>

                            {/* Estado */}
                            <td className="py-3 px-4 text-center">
                              {renderMachineEstado(m.estado)}
                            </td>

                            {/* Rutinas PMP */}
                            <td className="py-3 px-4 text-center">
                              {linkedPmpCount > 0 ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-800 border border-blue-200">
                                  <Wrench className="w-3 h-3" />
                                  <span>{linkedPmpCount}</span>
                                </span>
                              ) : (
                                <span className="text-gray-300 font-bold text-xs">-</span>
                              )}
                            </td>

                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination Bar */}
              {filteredMaquinasList.length > 0 && (
                <div className="px-6 py-4 bg-[#F6F3EE] border-t border-[#e2ded5] flex items-center justify-between flex-wrap gap-3 text-xs">
                  <div className="text-gray-600 font-medium">
                    Mostrando del <strong className="text-[#324354]">{(maquinasPage - 1) * maquinasPageSize + 1}</strong> al{' '}
                    <strong className="text-[#324354]">{Math.min(maquinasPage * maquinasPageSize, filteredMaquinasList.length)}</strong> de{' '}
                    <strong className="text-[#324354]">{filteredMaquinasList.length}</strong> equipos
                  </div>
                  
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMaquinasPage(prev => Math.max(prev - 1, 1))}
                      disabled={maquinasPage === 1}
                      className="px-3 py-1.5 bg-white hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed text-[#324354] font-bold rounded-xl border border-gray-200 transition-all flex items-center gap-1 cursor-pointer shadow-2xs"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Anterior</span>
                    </button>

                    <span className="px-3 py-1 bg-[#324354] text-white font-bold rounded-xl">
                      Página {maquinasPage} de {totalMaquinasPages}
                    </span>

                    <button
                      type="button"
                      onClick={() => setMaquinasPage(prev => Math.min(prev + 1, totalMaquinasPages))}
                      disabled={maquinasPage >= totalMaquinasPages}
                      className="px-3 py-1.5 bg-white hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed text-[#324354] font-bold rounded-xl border border-gray-200 transition-all flex items-center gap-1 cursor-pointer shadow-2xs"
                    >
                      <span>Siguiente</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>

          </div>
        )}

        {/* VIEW 9 END */}

      </main>

      {/* Modal: Add Technician */}
      {showTechModal && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 pt-24 pb-8 bg-black/60 backdrop-blur-sm overflow-y-auto animate-in fade-in">
          <div 
            className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-[#e2ded5] max-h-[85vh] overflow-y-auto my-auto"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-xl font-bold text-[#324354] mb-4">Añadir Nuevo Técnico</h3>
            <form onSubmit={handleAddTechSubmit} className="flex flex-col gap-4">
              {/* Nombre Completo con Catálogo de Empleados */}
              <div className="relative">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-gray-600 uppercase flex items-center gap-1.5">
                    <span>Nombre Completo</span>
                    <span className="text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded font-semibold border border-emerald-200">
                      BD Empleados
                    </span>
                  </label>
                  {newTechForm.name && (
                    <button
                      type="button"
                      onClick={() => setNewTechForm(prev => ({ ...prev, name: '', documento: '' }))}
                      className="text-[11px] text-gray-400 hover:text-gray-600 font-bold cursor-pointer"
                    >
                      Limpiar
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    type="text"
                    value={newTechForm.name}
                    onChange={(e) => {
                      setNewTechForm(prev => ({ ...prev, name: e.target.value }));
                      setShowAddEmpDropdown(true);
                    }}
                    onFocus={() => setShowAddEmpDropdown(true)}
                    placeholder="Buscar o seleccionar empleado por nombre o cédula..."
                    required
                    className="w-full pl-3 pr-9 py-2 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-semibold text-[#324354] focus:outline-none focus:border-[#324354]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAddEmpDropdown(prev => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1 cursor-pointer"
                    title="Desplegar lista de empleados"
                  >
                    <ChevronDown className={`w-4 h-4 transition-transform ${showAddEmpDropdown ? 'rotate-180' : ''}`} />
                  </button>
                </div>

                {/* Dropdown flotante con empleados */}
                {showAddEmpDropdown && (
                  <>
                    <div 
                      className="fixed inset-0 z-[10010]" 
                      onClick={() => setShowAddEmpDropdown(false)} 
                    />
                    <div className="absolute z-[10020] left-0 right-0 mt-1 bg-white rounded-2xl shadow-2xl border border-[#e2ded5] max-h-56 overflow-y-auto p-1.5 flex flex-col gap-1 animate-in fade-in">
                      <div className="px-2 py-1 text-[10px] font-bold text-gray-400 uppercase tracking-wider border-b border-gray-100 flex items-center justify-between">
                        <span>Catálogo de Empleados ({(() => {
                          const q = normalize(newTechForm.name.trim());
                          if (!q) return empleadosList.length;
                          return empleadosList.filter(e => normalize(e.nombreCompleto || '').includes(q) || (e.id || '').toString().includes(q) || normalize(e.cargo || '').includes(q)).length;
                        })()})</span>
                        <span className="text-[9px] text-emerald-600 lowercase font-normal">autocompleta cédula al elegir</span>
                      </div>
                      {(() => {
                        const q = normalize(newTechForm.name.trim());
                        const filtered = !q
                          ? empleadosList
                          : empleadosList.filter(e => 
                              normalize(e.nombreCompleto || '').includes(q) || 
                              (e.id || '').toString().includes(q) || 
                              normalize(e.cargo || '').includes(q) ||
                              normalize(e.planta || '').includes(q)
                            );
                        
                        if (filtered.length === 0) {
                          return (
                            <div className="p-3 text-center text-xs text-gray-500 italic">
                              No se encontraron coincidencias. Puedes escribir el nombre manualmente.
                            </div>
                          );
                        }

                        return filtered.slice(0, 40).map(emp => {
                          const cleanName = emp.nombreCompleto.replace(/\s+/g, ' ').trim();
                          const docStr = emp.id.toString().trim();
                          const isSelected = newTechForm.name.trim().toLowerCase() === cleanName.toLowerCase();
                          return (
                            <button
                              key={emp.id}
                              type="button"
                              onClick={() => {
                                setNewTechForm(prev => ({
                                  ...prev,
                                  name: cleanName,
                                  documento: docStr
                                }));
                                setShowAddEmpDropdown(false);
                              }}
                              className={`w-full text-left p-2 rounded-xl transition-all flex flex-col gap-0.5 cursor-pointer ${
                                isSelected ? 'bg-[#324354] text-white' : 'hover:bg-[#F6F3EE] text-gray-800'
                              }`}
                            >
                              <div className="flex items-center justify-between text-xs font-bold">
                                <span className="truncate">{cleanName}</span>
                                <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded font-bold shrink-0 ml-1 ${
                                  isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                                }`}>
                                  CC: {docStr}
                                </span>
                              </div>
                              {(emp.cargo || emp.planta) && (
                                <div className={`text-[10px] truncate flex items-center gap-1.5 ${
                                  isSelected ? 'text-white/80' : 'text-gray-500'
                                }`}>
                                  {emp.cargo && <span>{emp.cargo}</span>}
                                  {emp.cargo && emp.planta && <span>•</span>}
                                  {emp.planta && <span>{emp.planta}</span>}
                                </div>
                              )}
                            </button>
                          );
                        });
                      })()}
                    </div>
                  </>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-gray-600 uppercase block mb-1">ID Técnico</label>
                  <InputNumero
                    type="number"
                    value={newTechForm.id}
                    onChange={(e) => setNewTechForm(prev => ({ ...prev, id: e.target.value }))}
                    placeholder="Ej. 17"
                    className="w-full px-3 py-2 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Cédula / CC</label>
                  <input
                    type="text"
                    value={newTechForm.documento}
                    onChange={(e) => setNewTechForm(prev => ({ ...prev, documento: e.target.value }))}
                    placeholder="Ej. 1010232658"
                    className="w-full px-3 py-2 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Turno</label>
                <select
                  value={newTechForm.turno}
                  onChange={(e) => setNewTechForm(prev => ({ ...prev, turno: e.target.value }))}
                  className="w-full px-3 py-2 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-semibold text-[#324354]"
                >
                  <option value="PR">Producción (PR)</option>
                  <option value="NP">Paro de Planta (NP)</option>
                  <option value="PRNP">Producción y Paro (PRNP)</option>
                  <option value="INACTIVO">Inactivo</option>
                  <option value="General">General</option>
                </select>
              </div>

                <div>
                  <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Ejecutor</label>
                  <select
                    value={newTechForm.ejecutor}
                    onChange={(e) => setNewTechForm(prev => ({ ...prev, ejecutor: e.target.value as Ejecutor }))}
                    className="w-full px-3 py-2 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-semibold text-[#324354] focus:outline-none"
                    title="MT: lo hacen los técnicos de mantenimiento · OP: lo hace producción"
                  >
                    {EJECUTORES.map(e => <option key={e.codigo} value={e.codigo}>{e.nombre} ({e.codigo})</option>)}
                  </select>
                </div>

              {/* Multiple selection for Plantas / Especialidades */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-gray-600 uppercase">
                    Planta / Especialidad <span className="text-[10px] text-gray-400 font-normal normal-case">(Múltiple selección)</span>
                  </label>
                  <div className="flex items-center gap-2 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setNewTechForm(prev => ({
                        ...prev,
                        plantas: plantasNomenclatura.filter(p => p.activo !== false).map(p => p.codigo)
                      }))}
                      className="text-[#324354] hover:underline cursor-pointer"
                    >
                      Todas
                    </button>
                    <span className="text-gray-300">·</span>
                    <button
                      type="button"
                      onClick={() => setNewTechForm(prev => ({ ...prev, plantas: [] }))}
                      className="text-gray-400 hover:text-gray-600 cursor-pointer"
                    >
                      Limpiar
                    </button>
                  </div>
                </div>

                <div className="p-2.5 bg-[#F6F3EE] rounded-2xl border border-gray-300 max-h-40 overflow-y-auto flex flex-wrap gap-1.5">
                  {plantasNomenclatura.filter(p => p.activo !== false).map(p => {
                    const isSelected = (newTechForm.plantas || []).includes(p.codigo);
                    return (
                      <button
                        key={p.codigo}
                        type="button"
                        onClick={() => {
                          setNewTechForm(prev => {
                            const curr = prev.plantas || [];
                            const next = isSelected ? curr.filter(c => c !== p.codigo) : [...curr, p.codigo];
                            return { ...prev, plantas: next };
                          });
                        }}
                        className={`px-2.5 py-1 rounded-xl text-xs font-semibold transition-all border flex items-center gap-1.5 cursor-pointer select-none ${
                          isSelected
                            ? 'bg-[#324354] text-white border-[#324354] shadow-xs'
                            : 'bg-white text-gray-700 border-gray-200 hover:border-gray-400 hover:bg-slate-50'
                        }`}
                      >
                        <span className={`w-3.5 h-3.5 rounded flex items-center justify-center text-[10px] font-bold ${
                          isSelected ? 'bg-white/20 text-white' : 'border border-gray-300 text-transparent'
                        }`}>
                          ✓
                        </span>
                        <span><strong className="font-bold">{p.codigo}</strong> - {p.nombre_oficial}</span>
                      </button>
                    );
                  })}
                </div>
                {(() => {
                  const activeCount = plantasNomenclatura.filter(p => p.activo !== false).length;
                  const isAll = activeCount > 0 && (newTechForm.plantas?.length || 0) >= activeCount;
                  return (
                    <div className="flex items-center justify-between text-[11px] text-gray-500 mt-1 px-1">
                      <span>{isAll ? 'Todas las plantas seleccionadas' : `${newTechForm.plantas?.length || 0} plantas seleccionadas`}</span>
                      {newTechForm.plantas && newTechForm.plantas.length > 0 && (
                        <span className="font-semibold text-[#324354] truncate max-w-[200px]">
                          {isAll ? 'Todas' : newTechForm.plantas.join(', ')}
                        </span>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Capacidad Base (Horas)</label>
                  <InputNumero
                    type="number"
                    step="0.1"
                    min="1"
                    max="12"
                    value={newTechForm.capacity}
                    onChange={(e) => setNewTechForm(prev => ({ ...prev, capacity: e.target.value }))}
                    className="w-full px-3 py-2 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm focus:outline-none font-semibold"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Margen Sobrecarga (%)</label>
                  <InputNumero
                    type="number"
                    min="0"
                    max="50"
                    value={newTechForm.overloadMarginPercent}
                    onChange={(e) => setNewTechForm(prev => ({ ...prev, overloadMarginPercent: e.target.value }))}
                    className="w-full px-3 py-2 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm focus:outline-none font-semibold text-emerald-700"
                  />
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowTechModal(false)}
                  className="flex-1 py-2.5 bg-gray-100 text-gray-700 font-bold rounded-xl text-xs sm:text-sm hover:bg-gray-200 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-[#324354] text-white font-bold rounded-xl text-xs sm:text-sm hover:bg-[#324354]/90 cursor-pointer"
                >
                  Añadir Técnico
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Technician Parameters */}
      {showEditTechModal && editingTech && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 pt-24 pb-8 bg-black/60 backdrop-blur-sm overflow-y-auto animate-in fade-in">
          <div 
            className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-[#e2ded5] max-h-[85vh] overflow-y-auto my-auto"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#e2ded5] pb-3 mb-4">
              <div>
                <h3 className="text-lg font-bold text-[#324354] flex items-center gap-2">
                  <Pencil className="w-5 h-5 text-[#7B8E90]" />
                  <span>Modificar Técnico</span>
                </h3>
                <p className="text-xs text-gray-500">Ajusta los datos, turno y límites de sobrecarga del técnico.</p>
              </div>
              <span className="text-xs px-2 py-1 bg-slate-100 rounded-lg font-bold text-gray-600">ID: {editingTech.id}</span>
            </div>

            <form onSubmit={handleSaveTechEdit} className="flex flex-col gap-4">
              {/* Nombre Completo con Catálogo de Empleados */}
              <div className="relative">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-gray-600 uppercase flex items-center gap-1.5">
                    <span>Nombre Completo</span>
                    <span className="text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded font-semibold border border-emerald-200">
                      BD Empleados
                    </span>
                  </label>
                  {editingTech.name && (
                    <button
                      type="button"
                      onClick={() => setEditingTech(prev => prev ? ({ ...prev, name: '', documento: '' }) : null)}
                      className="text-[11px] text-gray-400 hover:text-gray-600 font-bold cursor-pointer"
                    >
                      Limpiar
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    type="text"
                    value={editingTech.name}
                    onChange={(e) => {
                      setEditingTech(prev => prev ? ({ ...prev, name: e.target.value }) : null);
                      setShowEditEmpDropdown(true);
                    }}
                    onFocus={() => setShowEditEmpDropdown(true)}
                    placeholder="Buscar o seleccionar empleado por nombre o cédula..."
                    required
                    className="w-full pl-3 pr-9 py-2 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-semibold text-[#324354] focus:outline-none focus:border-[#324354]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowEditEmpDropdown(prev => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1 cursor-pointer"
                    title="Desplegar lista de empleados"
                  >
                    <ChevronDown className={`w-4 h-4 transition-transform ${showEditEmpDropdown ? 'rotate-180' : ''}`} />
                  </button>
                </div>

                {/* Dropdown flotante con empleados */}
                {showEditEmpDropdown && (
                  <>
                    <div 
                      className="fixed inset-0 z-[10010]" 
                      onClick={() => setShowEditEmpDropdown(false)} 
                    />
                    <div className="absolute z-[10020] left-0 right-0 mt-1 bg-white rounded-2xl shadow-2xl border border-[#e2ded5] max-h-56 overflow-y-auto p-1.5 flex flex-col gap-1 animate-in fade-in">
                      <div className="px-2 py-1 text-[10px] font-bold text-gray-400 uppercase tracking-wider border-b border-gray-100 flex items-center justify-between">
                        <span>Catálogo de Empleados ({(() => {
                          const q = normalize(editingTech.name.trim());
                          if (!q) return empleadosList.length;
                          return empleadosList.filter(e => normalize(e.nombreCompleto || '').includes(q) || (e.id || '').toString().includes(q) || normalize(e.cargo || '').includes(q)).length;
                        })()})</span>
                        <span className="text-[9px] text-emerald-600 lowercase font-normal">autocompleta cédula al elegir</span>
                      </div>
                      {(() => {
                        const q = normalize(editingTech.name.trim());
                        const filtered = !q
                          ? empleadosList
                          : empleadosList.filter(e => 
                              normalize(e.nombreCompleto || '').includes(q) || 
                              (e.id || '').toString().includes(q) || 
                              normalize(e.cargo || '').includes(q) ||
                              normalize(e.planta || '').includes(q)
                            );
                        
                        if (filtered.length === 0) {
                          return (
                            <div className="p-3 text-center text-xs text-gray-500 italic">
                              No se encontraron coincidencias. Puedes escribir el nombre manualmente.
                            </div>
                          );
                        }

                        return filtered.slice(0, 40).map(emp => {
                          const cleanName = emp.nombreCompleto.replace(/\s+/g, ' ').trim();
                          const docStr = emp.id.toString().trim();
                          const isSelected = editingTech.name.trim().toLowerCase() === cleanName.toLowerCase();
                          return (
                            <button
                              key={emp.id}
                              type="button"
                              onClick={() => {
                                setEditingTech(prev => prev ? ({
                                  ...prev,
                                  name: cleanName,
                                  documento: docStr
                                }) : null);
                                setShowEditEmpDropdown(false);
                              }}
                              className={`w-full text-left p-2 rounded-xl transition-all flex flex-col gap-0.5 cursor-pointer ${
                                isSelected ? 'bg-[#324354] text-white' : 'hover:bg-[#F6F3EE] text-gray-800'
                              }`}
                            >
                              <div className="flex items-center justify-between text-xs font-bold">
                                <span className="truncate">{cleanName}</span>
                                <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded font-bold shrink-0 ml-1 ${
                                  isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                                }`}>
                                  CC: {docStr}
                                </span>
                              </div>
                              {(emp.cargo || emp.planta) && (
                                <div className={`text-[10px] truncate flex items-center gap-1.5 ${
                                  isSelected ? 'text-white/80' : 'text-gray-500'
                                }`}>
                                  {emp.cargo && <span>{emp.cargo}</span>}
                                  {emp.cargo && emp.planta && <span>•</span>}
                                  {emp.planta && <span>{emp.planta}</span>}
                                </div>
                              )}
                            </button>
                          );
                        });
                      })()}
                    </div>
                  </>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">

                <div>
                  <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Ejecutor</label>
                  <select
                    value={normalizarEjecutor(editingTech.ejecutor)}
                    onChange={(e) => setEditingTech(prev => prev ? { ...prev, ejecutor: e.target.value as Ejecutor } : null)}
                    className="w-full px-3 py-2 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-semibold text-[#324354] focus:outline-none"
                    title="MT: lo hacen los técnicos de mantenimiento · OP: lo hace producción"
                  >
                    {EJECUTORES.map(e => <option key={e.codigo} value={e.codigo}>{e.nombre} ({e.codigo})</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Turno</label>
                  <select
                    value={editingTech.turno}
                    onChange={(e) => setEditingTech(prev => prev ? { ...prev, turno: e.target.value } : null)}
                    className="w-full px-3 py-2 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-semibold text-[#324354] focus:outline-none"
                  >
                    <option value="PR">Producción (PR)</option>
                    <option value="NP">Paro de Planta (NP)</option>
                    <option value="PRNP">Producción y Paro (PRNP)</option>
                    <option value="INACTIVO">Inactivo</option>
                    <option value="General">General</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Cédula / CC</label>
                  <input
                    type="text"
                    value={editingTech.documento || ''}
                    onChange={(e) => setEditingTech(prev => prev ? { ...prev, documento: e.target.value } : null)}
                    placeholder="Opcional"
                    className="w-full px-3 py-2 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm focus:outline-none"
                  />
                </div>
              </div>

              {/* Multiple selection for Plantas / Especialidades */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-gray-600 uppercase">
                    Planta / Especialidad <span className="text-[10px] text-gray-400 font-normal normal-case">(Múltiple selección)</span>
                  </label>
                  <div className="flex items-center gap-2 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setEditingTech(prev => {
                        if (!prev) return null;
                        const allCodes = plantasNomenclatura.filter(p => p.activo !== false).map(p => p.codigo);
                        return { ...prev, plantas: allCodes, planta: allCodes.join(', ') };
                      })}
                      className="text-[#324354] hover:underline cursor-pointer"
                    >
                      Todas
                    </button>
                    <span className="text-gray-300">·</span>
                    <button
                      type="button"
                      onClick={() => setEditingTech(prev => prev ? ({ ...prev, plantas: [], planta: '' }) : null)}
                      className="text-gray-400 hover:text-gray-600 cursor-pointer"
                    >
                      Limpiar
                    </button>
                  </div>
                </div>

                <div className="p-2.5 bg-[#F6F3EE] rounded-2xl border border-gray-300 max-h-40 overflow-y-auto flex flex-wrap gap-1.5">
                  {plantasNomenclatura.filter(p => p.activo !== false).map(p => {
                    const currentSelected = editingTech.plantas || parseTechPlantas(editingTech.planta || editingTech.especialidad, plantasNomenclatura);
                    const isSelected = currentSelected.includes(p.codigo);
                    return (
                      <button
                        key={p.codigo}
                        type="button"
                        onClick={() => {
                          setEditingTech(prev => {
                            if (!prev) return null;
                            const curr = prev.plantas || parseTechPlantas(prev.planta || prev.especialidad, plantasNomenclatura);
                            const next = isSelected ? curr.filter(c => c !== p.codigo) : [...curr, p.codigo];
                            return { ...prev, plantas: next, planta: next.join(', ') };
                          });
                        }}
                        className={`px-2.5 py-1 rounded-xl text-xs font-semibold transition-all border flex items-center gap-1.5 cursor-pointer select-none ${
                          isSelected
                            ? 'bg-[#324354] text-white border-[#324354] shadow-xs'
                            : 'bg-white text-gray-700 border-gray-200 hover:border-gray-400 hover:bg-slate-50'
                        }`}
                      >
                        <span className={`w-3.5 h-3.5 rounded flex items-center justify-center text-[10px] font-bold ${
                          isSelected ? 'bg-white/20 text-white' : 'border border-gray-300 text-transparent'
                        }`}>
                          ✓
                        </span>
                        <span><strong className="font-bold">{p.codigo}</strong> - {p.nombre_oficial}</span>
                      </button>
                    );
                  })}
                </div>
                {(() => {
                  const currentSelected = editingTech.plantas || parseTechPlantas(editingTech.planta, plantasNomenclatura);
                  const activeCount = plantasNomenclatura.filter(p => p.activo !== false).length;
                  const isAll = activeCount > 0 && currentSelected.length >= activeCount;
                  return (
                    <div className="flex items-center justify-between text-[11px] text-gray-500 mt-1 px-1">
                      <span>{isAll ? 'Todas las plantas seleccionadas' : `${currentSelected.length} plantas seleccionadas`}</span>
                      {currentSelected.length > 0 && (
                        <span className="font-semibold text-[#324354] truncate max-w-[200px]">
                          {isAll ? 'Todas' : currentSelected.join(', ')}
                        </span>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Capacidad Base (Horas)</label>
                  <InputNumero
                    type="number"
                    step="0.1"
                    min="1"
                    max="12"
                    value={editingTech.capacity}
                    onChange={(e) => setEditingTech(prev => prev ? { ...prev, capacity: parseFloat(e.target.value) || 7.2 } : null)}
                    required
                    className="w-full px-3 py-2 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-bold text-[#324354] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Margen Extra (%)</label>
                  <InputNumero
                    type="number"
                    min="0"
                    max="50"
                    step="1"
                    value={editingTech.overloadMarginPercent !== undefined ? editingTech.overloadMarginPercent : systemSettings.defaultOverloadMargin}
                    onChange={(e) => setEditingTech(prev => prev ? { ...prev, overloadMarginPercent: parseInt(e.target.value) || 0 } : null)}
                    className="w-full px-3 py-2 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-bold text-emerald-700 focus:outline-none"
                  />
                </div>
              </div>

              {/* Real-time calculated effective capacity box */}
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl flex flex-col gap-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-emerald-900 font-semibold">Capacidad Total Programable:</span>
                  <strong className="text-emerald-800 text-sm">
                    {(editingTech.capacity * (1 + (editingTech.overloadMarginPercent !== undefined ? editingTech.overloadMarginPercent : systemSettings.defaultOverloadMargin) / 100)).toFixed(2)} horas/día
                  </strong>
                </div>
                <p className="text-[10px] text-emerald-700">
                  {editingTech.capacity}h base + {(editingTech.overloadMarginPercent !== undefined ? editingTech.overloadMarginPercent : systemSettings.defaultOverloadMargin)}% sobrecarga adicional para asegurar jornada continua.
                </p>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => { setShowEditTechModal(false); setEditingTech(null); }}
                  className="flex-1 py-2.5 bg-gray-100 text-gray-700 font-bold rounded-xl text-xs sm:text-sm hover:bg-gray-200 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-[#324354] text-white font-bold rounded-xl text-xs sm:text-sm hover:bg-[#324354]/90 cursor-pointer"
                >
                  Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create Maintenance Task */}
      {showTaskModal && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 pt-24 pb-8 bg-black/60 backdrop-blur-sm overflow-y-auto animate-in fade-in">
          <div 
            className="bg-white rounded-3xl p-6 sm:p-8 max-w-3xl w-full shadow-2xl border border-[#e2ded5] max-h-[90vh] overflow-y-auto my-auto"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#e2ded5] pb-3 mb-4">
              <div>
                <h3 className="text-xl font-bold text-[#324354] flex items-center gap-2">
                  <Plus className="w-5 h-5 text-[#7B8E90]" />
                  <span>Nuevo Mantenimiento Base (PMP)</span>
                </h3>
                <p className="text-xs text-gray-500">Registra un nuevo estándar preventivo fijo en el catálogo maestro.</p>
              </div>
            </div>

            {/* Banner de Nomenclatura Estándar y Código PMP */}
            {(() => {
              const { nextId, nextCode } = getNextPmpConsecutives();
              return (
                <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-2xl flex items-center justify-between gap-2 mb-2">
                  <div className="flex flex-col">
                    <span className="text-[10px] uppercase tracking-wider text-amber-800 font-bold">Consecutivo Asignado</span>
                    <span className="text-xs font-mono font-bold text-amber-900 flex items-center gap-1.5 mt-0.5">
                      <span className="px-1.5 py-0.5 bg-white border border-amber-300 rounded text-slate-700">#{nextId}</span>
                      <span className="px-1.5 py-0.5 bg-amber-100 border border-amber-300 rounded text-amber-900">{nextCode}</span>
                    </span>
                  </div>
                  <div className="flex flex-col text-right">
                    <span className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Nomenclatura Estándar</span>
                    <span className="text-xs font-mono font-bold text-slate-800 px-2 py-0.5 bg-white border border-slate-300 rounded mt-0.5">
                      {computeNomenclatura(newTaskForm.planta, newTaskForm.intervencion, newTaskForm.durationMinutes, null, newTaskForm.frecuencia, newTaskForm.ejecutor)}
                    </span>
                  </div>
                </div>
              );
            })()}

            <form onSubmit={handleAddTaskSubmit} className="flex flex-col gap-3.5">
              <div>
                <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Título del Mantenimiento</label>
                <input
                  type="text"
                  value={newTaskForm.title}
                  onChange={(e) => setNewTaskForm(prev => ({ ...prev, title: e.target.value }))}
                  placeholder="Ej. Ajuste y Calibración de Válvulas"
                  required
                  className="w-full px-3 py-2 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm focus:outline-none focus:border-[#324354]"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Detalle / Procedimiento Técnico</label>
                <textarea
                  value={newTaskForm.detalle}
                  onChange={(e) => setNewTaskForm(prev => ({ ...prev, detalle: e.target.value }))}
                  placeholder="Descripción detallada de la rutina de mantenimiento..."
                  rows={7}
                  className="w-full p-3.5 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm leading-relaxed focus:outline-none focus:border-[#324354] min-h-[180px] resize-y"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Máquinas y Equipos <span className="text-[10px] text-gray-400 font-normal normal-case">(uno o varios: la ejecución queda en la hoja de vida de cada uno)</span></label>
                <MaquinasMultiples
                  value={newTaskForm.maquina}
                  catalogo={maquinasCatalogo}
                  onChange={(valor, reconocidas) => {
                    // Las plantas salen de los equipos reconocidos (sin repetir)
                    const plantasM = [...new Set(reconocidas.map(m => obtenerCodigoPlanta(m.planta || 'MS', plantasNomenclatura)))];
                    setNewTaskForm(prev => ({
                      ...prev,
                      maquina: valor,
                      ...(plantasM.length ? { planta: plantasM.join(', '), plantas: plantasM } : {})
                    }));
                  }}
                />
              </div>

              {/* Multiple selection for Planta / Especialidad (Nuevo Mantenimiento) */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-gray-600 uppercase">
                    Planta / Especialidad <span className="text-[10px] text-gray-400 font-normal normal-case">(Múltiple selección)</span>
                  </label>
                  <div className="flex items-center gap-2 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setNewTaskForm(prev => {
                        const allCodes = plantasNomenclatura.filter(p => p.activo !== false).map(p => p.codigo);
                        return { ...prev, plantas: allCodes, planta: allCodes.join(', ') };
                      })}
                      className="text-[#324354] hover:underline cursor-pointer"
                    >
                      Todas
                    </button>
                    <span className="text-gray-300">·</span>
                    <button
                      type="button"
                      onClick={() => setNewTaskForm(prev => ({ ...prev, plantas: [], planta: '' }))}
                      className="text-gray-400 hover:text-gray-600 cursor-pointer"
                    >
                      Limpiar
                    </button>
                  </div>
                </div>

                <div className="p-2.5 bg-[#F6F3EE] rounded-2xl border border-gray-300 max-h-36 overflow-y-auto flex flex-wrap gap-1.5">
                  {plantasNomenclatura.filter(p => p.activo !== false).map(p => {
                    const currentSelected = newTaskForm.plantas || [];
                    const isSelected = currentSelected.includes(p.codigo);
                    return (
                      <button
                        key={p.codigo}
                        type="button"
                        onClick={() => {
                          setNewTaskForm(prev => {
                            const curr = prev.plantas || [];
                            const next = isSelected ? curr.filter(c => c !== p.codigo) : [...curr, p.codigo];
                            return { ...prev, plantas: next, planta: next.join(', ') };
                          });
                        }}
                        className={`px-2.5 py-1 rounded-xl text-xs font-semibold transition-all border flex items-center gap-1.5 cursor-pointer select-none ${
                          isSelected
                            ? 'bg-[#324354] text-white border-[#324354] shadow-xs'
                            : 'bg-white text-gray-700 border-gray-200 hover:border-gray-400 hover:bg-slate-50'
                        }`}
                      >
                        <span className={`w-3.5 h-3.5 rounded flex items-center justify-center text-[10px] font-bold ${
                          isSelected ? 'bg-white/20 text-white' : 'border border-gray-300 text-transparent'
                        }`}>
                          ✓
                        </span>
                        <span><strong className="font-bold">{p.codigo}</strong> - {p.nombre_oficial}</span>
                      </button>
                    );
                  })}
                </div>
                {(() => {
                  const currentSelected = newTaskForm.plantas || [];
                  const activeCount = plantasNomenclatura.filter(p => p.activo !== false).length;
                  const isAll = activeCount > 0 && currentSelected.length >= activeCount;
                  return (
                    <div className="flex items-center justify-between text-[11px] text-gray-500 mt-1 px-1">
                      <span>{isAll ? 'Todas las plantas seleccionadas' : `${currentSelected.length} plantas seleccionadas`}</span>
                      {currentSelected.length > 0 && (
                        <span className="font-semibold text-[#324354] truncate max-w-[200px]">
                          {isAll ? 'Todas' : currentSelected.join(', ')}
                        </span>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Duración Estándar (Minutos)</label>
                  <InputNumero
                    type="number"
                    value={newTaskForm.durationMinutes}
                    onChange={(e) => setNewTaskForm(prev => ({ ...prev, durationMinutes: parseFloat(e.target.value) || 0 }))}
                    min="10"
                    step="5"
                    required
                    className="w-full px-3 py-2 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Turno Requerido</label>
                  <select
                    value={newTaskForm.intervencion}
                    onChange={(e) => setNewTaskForm(prev => ({ ...prev, intervencion: e.target.value }))}
                    className="w-full px-3 py-2 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-semibold text-[#324354]"
                  >
                    <option value="PR">Producción (PR)</option>
                    <option value="NP">Paro de Planta (NP)</option>
                    <option value="PRNP">Producción y Paro (PRNP)</option>
                  </select>
                </div>
              </div>

                <div>
                  <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Ejecutor</label>
                  <select
                    value={newTaskForm.ejecutor}
                    onChange={(e) => setNewTaskForm(prev => ({ ...prev, ejecutor: e.target.value as Ejecutor }))}
                    className="w-full px-3 py-2 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-semibold text-[#324354] focus:outline-none"
                    title="MT: lo hacen los técnicos de mantenimiento · OP: lo hace producción"
                  >
                    {EJECUTORES.map(e => <option key={e.codigo} value={e.codigo}>{e.nombre} ({e.codigo})</option>)}
                  </select>
                </div>

              <div>
                <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Frecuencia Estándar (Días)</label>
                <InputNumero
                  type="number"
                  value={newTaskForm.frecuencia}
                  onChange={(e) => setNewTaskForm(prev => ({ ...prev, frecuencia: parseFloat(e.target.value) || 0, refFrecuencia: parseFloat(e.target.value) || 0 }))}
                  min="1"
                  required
                  placeholder="Ej. 30"
                  className="w-full px-3 py-2 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-semibold"
                />
              </div>

              <div className="flex gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setShowTaskModal(false)}
                  className="flex-1 py-2.5 bg-gray-100 text-gray-700 font-bold rounded-xl text-xs sm:text-sm hover:bg-gray-200 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-[#324354] text-white font-bold rounded-xl text-xs sm:text-sm hover:bg-[#324354]/90 cursor-pointer"
                >
                  Guardar en Catálogo Base
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Maintenance Task (Preventivo Base) */}
      {showEditTaskModal && editingTask && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 pt-24 pb-8 bg-black/60 backdrop-blur-sm overflow-y-auto animate-in fade-in">
          <div 
            className="bg-white rounded-3xl p-6 sm:p-8 max-w-3xl w-full shadow-2xl border border-[#e2ded5] max-h-[90vh] overflow-y-auto my-auto"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#e2ded5] pb-3 mb-4">
              <div>
                <h3 className="text-lg font-bold text-[#324354] flex items-center gap-2">
                  <Pencil className="w-5 h-5 text-[#7B8E90]" />
                  <span>Modificar Mantenimiento Base</span>
                </h3>
                <p className="text-xs text-gray-500">Actualiza la ficha técnica y plantas/especialidades del estándar preventivo.</p>
              </div>
              <span className="text-xs px-2.5 py-1 bg-slate-100 font-mono font-bold text-gray-700 rounded-lg">
                #{editingTask.csvId || editingTask.code}
              </span>
            </div>

            <form onSubmit={handleSaveTaskEdit} className="flex flex-col gap-3.5">
              <div>
                <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Título del Mantenimiento</label>
                <input
                  type="text"
                  value={editingTask.title}
                  onChange={(e) => setEditingTask(prev => prev ? { ...prev, title: e.target.value } : null)}
                  required
                  className="w-full px-3 py-2 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-semibold text-[#324354] focus:outline-none focus:border-[#324354]"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Detalle / Procedimiento Técnico</label>
                <textarea
                  value={editingTask.detalle || ''}
                  onChange={(e) => setEditingTask(prev => prev ? { ...prev, detalle: e.target.value } : null)}
                  placeholder="Detalle o instrucciones del mantenimiento..."
                  rows={7}
                  className="w-full p-3.5 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm leading-relaxed focus:outline-none focus:border-[#324354] min-h-[180px] resize-y"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Máquinas y Equipos <span className="text-[10px] text-gray-400 font-normal normal-case">(uno o varios: la ejecución queda en la hoja de vida de cada uno)</span></label>
                <MaquinasMultiples
                  value={editingTask.maquina || ''}
                  catalogo={maquinasCatalogo}
                  onChange={(valor, reconocidas) => {
                    const plantasM = [...new Set(reconocidas.map(m => obtenerCodigoPlanta(m.planta || 'MS', plantasNomenclatura)))];
                    setEditingTask(prev => {
                      if (!prev) return null;
                      const currPlantas = prev.plantas && prev.plantas.length > 0 ? prev.plantas : plantasM;
                      return {
                        ...prev,
                        maquina: valor,
                        // Códigos de todos los equipos (la hoja de vida los busca por código); el id, el del primero
                        codigoMaquina: reconocidas.map(m => m.codigo_equipo).filter(Boolean).join(' | ') || null,
                        idMaquina: (reconocidas[0]?.id as number) || null,
                        planta: currPlantas.join(', '),
                        plantas: currPlantas
                      };
                    });
                  }}
                />
              </div>

              {/* Multiple selection for Planta / Especialidad (Modificar Mantenimiento) */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-gray-600 uppercase">
                    Planta / Especialidad <span className="text-[10px] text-gray-400 font-normal normal-case">(Múltiple selección)</span>
                  </label>
                  <div className="flex items-center gap-2 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setEditingTask(prev => {
                        if (!prev) return null;
                        const allCodes = plantasNomenclatura.filter(p => p.activo !== false).map(p => p.codigo);
                        return { ...prev, plantas: allCodes, planta: allCodes.join(', ') };
                      })}
                      className="text-[#324354] hover:underline cursor-pointer"
                    >
                      Todas
                    </button>
                    <span className="text-gray-300">·</span>
                    <button
                      type="button"
                      onClick={() => setEditingTask(prev => prev ? ({ ...prev, plantas: [], planta: '' }) : null)}
                      className="text-gray-400 hover:text-gray-600 cursor-pointer"
                    >
                      Limpiar
                    </button>
                  </div>
                </div>

                <div className="p-2.5 bg-[#F6F3EE] rounded-2xl border border-gray-300 max-h-40 overflow-y-auto flex flex-wrap gap-1.5">
                  {plantasNomenclatura.filter(p => p.activo !== false).map(p => {
                    const currentSelected = editingTask.plantas || parseTechPlantas(editingTask.planta, plantasNomenclatura);
                    const isSelected = currentSelected.includes(p.codigo);
                    return (
                      <button
                        key={p.codigo}
                        type="button"
                        onClick={() => {
                          setEditingTask(prev => {
                            if (!prev) return null;
                            const curr = prev.plantas || parseTechPlantas(prev.planta, plantasNomenclatura);
                            const next = isSelected ? curr.filter(c => c !== p.codigo) : [...curr, p.codigo];
                            return { ...prev, plantas: next, planta: next.join(', ') };
                          });
                        }}
                        className={`px-2.5 py-1 rounded-xl text-xs font-semibold transition-all border flex items-center gap-1.5 cursor-pointer select-none ${
                          isSelected
                            ? 'bg-[#324354] text-white border-[#324354] shadow-xs'
                            : 'bg-white text-gray-700 border-gray-200 hover:border-gray-400 hover:bg-slate-50'
                        }`}
                      >
                        <span className={`w-3.5 h-3.5 rounded flex items-center justify-center text-[10px] font-bold ${
                          isSelected ? 'bg-white/20 text-white' : 'border border-gray-300 text-transparent'
                        }`}>
                          ✓
                        </span>
                        <span><strong className="font-bold">{p.codigo}</strong> - {p.nombre_oficial}</span>
                      </button>
                    );
                  })}
                </div>
                {(() => {
                  const currentSelected = editingTask.plantas || parseTechPlantas(editingTask.planta, plantasNomenclatura);
                  const activeCount = plantasNomenclatura.filter(p => p.activo !== false).length;
                  const isAll = activeCount > 0 && currentSelected.length >= activeCount;
                  return (
                    <div className="flex items-center justify-between text-[11px] text-gray-500 mt-1 px-1">
                      <span>{isAll ? 'Todas las plantas seleccionadas' : `${currentSelected.length} plantas seleccionadas`}</span>
                      {currentSelected.length > 0 && (
                        <span className="font-semibold text-[#324354] truncate max-w-[200px]">
                          {isAll ? 'Todas' : currentSelected.join(', ')}
                        </span>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Duración (Minutos)</label>
                  <InputNumero
                    type="number"
                    step="5"
                    min="5"
                    value={editingTask.durationMinutes}
                    onChange={(e) => setEditingTask(prev => prev ? { ...prev, durationMinutes: parseFloat(e.target.value) || 0 } : null)}
                    required
                    className="w-full px-3 py-2 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Turno Requerido</label>
                  <select
                    value={editingTask.tipoIntervencion || 'PR'}
                    onChange={(e) => setEditingTask(prev => prev ? { ...prev, tipoIntervencion: e.target.value } : null)}
                    className="w-full px-3 py-2 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-semibold text-[#324354]"
                  >
                    <option value="PR">Producción (PR)</option>
                    <option value="NP">Paro de Planta (NP)</option>
                    <option value="PRNP">Producción y Paro (PRNP)</option>
                    <option value="General">General</option>
                  </select>
                </div>
              </div>


                <div>
                  <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Ejecutor</label>
                  <select
                    value={normalizarEjecutor(editingTask.ejecutor)}
                    onChange={(e) => setEditingTask(prev => prev ? { ...prev, ejecutor: e.target.value as Ejecutor } : null)}
                    className="w-full px-3 py-2 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-semibold text-[#324354] focus:outline-none"
                    title="MT: lo hacen los técnicos de mantenimiento · OP: lo hace producción"
                  >
                    {EJECUTORES.map(e => <option key={e.codigo} value={e.codigo}>{e.nombre} ({e.codigo})</option>)}
                  </select>
                </div>

              {/* Estado del plan: Inactivo = no se vuelven a generar órdenes de este mantenimiento */}
              <div>
                <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Estado del Plan</label>
                <select
                  value={editingTask.activo === false ? 'inactivo' : 'activo'}
                  onChange={(e) => setEditingTask(prev => prev ? { ...prev, activo: e.target.value === 'activo' } : null)}
                  className={`w-full px-3 py-2 rounded-xl border text-sm font-bold ${editingTask.activo === false ? 'bg-slate-100 border-slate-300 text-slate-600' : 'bg-emerald-50 border-emerald-300 text-emerald-800'}`}
                >
                  <option value="activo">● Activo</option>
                  <option value="inactivo">○ Inactivo</option>
                </select>
                {editingTask.activo === false && (
                  <p className="text-[11px] text-slate-500 mt-1">Inactivo: no se generan más órdenes de este mantenimiento. Las órdenes ya creadas se conservan.</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Frecuencia Base (Días)</label>
                  <InputNumero
                    type="number"
                    step="1"
                    min="1"
                    value={editingTask.frecuencia}
                    onChange={(e) => {
                      const newFrec = Math.max(1, parseFloat(e.target.value) || 1);
                      setEditingTask(prev => prev ? { 
                        ...prev, 
                        frecuencia: newFrec,
                        refFrecuencia: Math.min(prev.refFrecuencia ?? newFrec, newFrec)
                      } : null);
                    }}
                    required
                    className="w-full px-3 py-2 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-600 uppercase mb-1 flex items-center justify-between">
                    <span>Contador (Días Acum.)</span>
                    <span className="text-[10px] text-gray-400 font-normal">Máx: {editingTask.frecuencia}d</span>
                  </label>
                  <InputNumero
                    type="number"
                    step="1"
                    min="0"
                    max={editingTask.frecuencia}
                    value={editingTask.refFrecuencia}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value) || 0;
                      setEditingTask(prev => prev ? { 
                        ...prev, 
                        refFrecuencia: Math.min(Math.max(0, val), prev.frecuencia) 
                      } : null);
                    }}
                    required
                    className="w-full px-3 py-2 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-semibold text-amber-900"
                  />
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => { setShowEditTaskModal(false); setEditingTask(null); }}
                  className="flex-1 py-2.5 bg-gray-100 text-gray-700 font-bold rounded-xl text-xs sm:text-sm hover:bg-gray-200 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-[#324354] text-white font-bold rounded-xl text-xs sm:text-sm hover:bg-[#324354]/90 cursor-pointer"
                >
                  Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Reporte de Tarjeta de Anomalía (TPM) - Mismo diseño que /mantenimiento/tarjetas-falla */}
      {showCreateTpmModal && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm overflow-y-auto animate-in fade-in">
          <div 
            className="bg-white rounded-3xl p-5 sm:p-7 max-w-2xl w-full shadow-2xl border border-[#e2ded5] max-h-[92vh] overflow-y-auto my-auto relative"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Modal */}
            <div className="flex items-center justify-between pb-4 border-b border-[#e2ded5] mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-purple-100 text-purple-800 flex items-center justify-center font-bold shrink-0">
                  <ShieldAlert className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-[#324354] leading-tight">
                    REPORTE DE TARJETA DE ANOMALÍA (TPM)
                  </h3>
                  <p className="text-xs text-gray-500">
                    Se vinculará automáticamente a Mantenimiento Correctivo (Sin Asignar).
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  if (isTpmListening && tpmRecognitionRef.current) {
                    tpmRecognitionRef.current.stop();
                    setIsTpmListening(false);
                  }
                  setShowCreateTpmModal(false);
                }}
                className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateTpmSubmit} noValidate className="flex flex-col gap-4">
              
              {/* Tipo de Tarjeta / Clasificación TPM */}
              <div>
                <label className="text-xs font-bold text-gray-600 uppercase block mb-1.5">
                  TIPO DE TARJETA / CLASIFICACIÓN TPM <span className="text-rose-600">*</span>
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {/* Roja */}
                  <button
                    type="button"
                    onClick={() => setTpmFormData(prev => ({ ...prev, tipo_tarjeta: 'roja' }))}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-0.5 ${
                      tpmFormData.tipo_tarjeta === 'roja' 
                        ? 'bg-rose-50 border-rose-400 text-rose-900 ring-2 ring-rose-400 font-bold' 
                        : 'bg-[#F6F3EE] border-gray-200 text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <span className="text-xs flex items-center gap-1 font-bold text-rose-700">
                      🔴 Tarjeta Roja
                    </span>
                    <span className="text-[10px] text-gray-500 font-normal">Mantenimiento Técnico</span>
                  </button>

                  {/* Azul */}
                  <button
                    type="button"
                    onClick={() => setTpmFormData(prev => ({ ...prev, tipo_tarjeta: 'azul' }))}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-0.5 ${
                      tpmFormData.tipo_tarjeta === 'azul' 
                        ? 'bg-blue-50 border-blue-400 text-blue-900 ring-2 ring-blue-400 font-bold' 
                        : 'bg-[#F6F3EE] border-gray-200 text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <span className="text-xs flex items-center gap-1 font-bold text-blue-700">
                      🔵 Tarjeta Azul
                    </span>
                    <span className="text-[10px] text-gray-500 font-normal">Mantenimiento Autónomo</span>
                  </button>

                  {/* Amarilla */}
                  <button
                    type="button"
                    onClick={() => setTpmFormData(prev => ({ ...prev, tipo_tarjeta: 'amarilla' }))}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-0.5 ${
                      tpmFormData.tipo_tarjeta === 'amarilla' 
                        ? 'bg-amber-50 border-amber-400 text-amber-900 ring-2 ring-amber-400 font-bold' 
                        : 'bg-[#F6F3EE] border-gray-200 text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <span className="text-xs flex items-center gap-1 font-bold text-amber-700">
                      🟡 Tarjeta Amarilla
                    </span>
                    <span className="text-[10px] text-gray-500 font-normal">Seguridad, 5S y Fugas</span>
                  </button>

                  {/* Verde */}
                  <button
                    type="button"
                    onClick={() => setTpmFormData(prev => ({ ...prev, tipo_tarjeta: 'verde' }))}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-0.5 ${
                      tpmFormData.tipo_tarjeta === 'verde' 
                        ? 'bg-emerald-50 border-emerald-400 text-emerald-900 ring-2 ring-emerald-400 font-bold' 
                        : 'bg-[#F6F3EE] border-gray-200 text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <span className="text-xs flex items-center gap-1 font-bold text-emerald-700">
                      🟢 Tarjeta Verde
                    </span>
                    <span className="text-[10px] text-gray-500 font-normal">Mejora Kaizen / Ideas</span>
                  </button>
                </div>
              </div>

              {/* Máquinas y Equipos Autocomplete */}
              <div>
                <label className="text-xs font-bold text-gray-600 uppercase block mb-1">
                  MÁQUINAS Y EQUIPOS <span className="text-rose-600">*</span>
                </label>
                <MachineSearchAutocomplete
                  id="tpm-modal-maquina"
                  value={tpmFormData.maquina}
                  maquinasCatalogo={maquinasCatalogo}
                  onChange={(selectedMaquina, matchedPlanta) => {
                    if (tpmValidationMsg) setTpmValidationMsg(null);
                    setTpmFormData(prev => ({
                      ...prev,
                      maquina: selectedMaquina,
                      planta: matchedPlanta || prev.planta
                    }));
                  }}
                  placeholder="Buscar o escribir máquina / equipo (ej. Enchapadora, Kaeser, Laser...)"
                  required
                />
              </div>

              {/* Planta */}
              <div>
                <label className="text-xs font-bold text-gray-600 uppercase block mb-1">
                  PLANTA <span className="text-rose-600">*</span>
                </label>
                <select
                  value={tpmFormData.planta}
                  onChange={(e) => setTpmFormData(prev => ({ ...prev, planta: e.target.value }))}
                  className="w-full px-3.5 py-2.5 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-semibold text-[#324354] focus:outline-none focus:ring-2 focus:ring-[#324354]"
                >
                  {plantasNomenclatura.length > 0 ? (
                    plantasNomenclatura.map(p => (
                      <option key={p.codigo} value={p.nombre_oficial}>
                        {p.codigo} - {p.nombre_oficial}
                      </option>
                    ))
                  ) : (
                    <>
                      <option value="Mármol Sintético">MS - Mármol Sintético</option>
                      <option value="Muebles">MB - Muebles</option>
                      <option value="Bañeras">BA - Bañeras</option>
                      <option value="Ensamble">EN - Ensamble</option>
                    </>
                  )}
                </select>
              </div>

              {/* Persona que Reporta */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-gray-600 uppercase">
                    PERSONA QUE REPORTA (EMPLEADO) <span className="text-rose-600">*</span>
                  </label>
                </div>
                <input
                  list="empleados-options-tpm-modal"
                  type="text"
                  value={tpmFormData.detectada_por}
                  onChange={(e) => setTpmFormData(prev => ({ ...prev, detectada_por: e.target.value }))}
                  placeholder="Escribe o selecciona el nombre del operario / empleado..."
                  required
                  className="w-full px-3.5 py-2.5 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#324354]"
                />
                <datalist id="empleados-options-tpm-modal">
                  {empleadosList.map(emp => (
                    <option key={emp.id} value={emp.nombreCompleto}>
                      {emp.cargo ? `Cargo: ${emp.cargo}` : ''} {emp.planta ? `· Planta: ${emp.planta}` : ''}
                    </option>
                  ))}
                </datalist>
                <p className="text-[10px] text-gray-400 mt-1">
                  Por defecto tu usuario de sesión, pero puedes editarlo o seleccionar a otro empleado para reportar a su nombre.
                </p>
              </div>

              {/* Descripción de la Avería / Síntoma con Dictado por Voz */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-gray-600 uppercase">
                    DESCRIPCIÓN DE LA AVERÍA / SÍNTOMA <span className="text-rose-600">*</span>
                  </label>
                  
                  {isTpmListening ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (tpmRecognitionRef.current) tpmRecognitionRef.current.stop();
                        setIsTpmListening(false);
                      }}
                      className="flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-md transition-all cursor-pointer animate-pulse active:scale-95"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>Parar Micrófono</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleToggleTpmVoice}
                      className="flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-all cursor-pointer active:scale-95"
                    >
                      <Mic className="w-3.5 h-3.5 text-rose-600" />
                      <span>Dictar por Voz</span>
                    </button>
                  )}
                </div>
                <textarea
                  value={tpmFormData.descripcion_que}
                  onChange={(e) => {
                    if (tpmValidationMsg) setTpmValidationMsg(null);
                    setTpmFormData(prev => ({ ...prev, descripcion_que: e.target.value }));
                  }}
                  placeholder="Describe la anomalía detectada, o presiona 'Dictar por Voz' para hablar..."
                  required
                  rows={3}
                  className={`w-full p-3 bg-[#F6F3EE] rounded-xl border text-sm focus:outline-none transition-all ${
                    isTpmListening 
                      ? 'border-rose-500 ring-2 ring-rose-300' 
                      : tpmValidationMsg 
                        ? 'border-rose-500 ring-2 ring-rose-200 bg-rose-50/30' 
                        : 'border-gray-300 focus:ring-2 focus:ring-[#324354]'
                  }`}
                />
                
                {isTpmListening && (
                  <div className="flex items-center justify-between p-2.5 mt-2 bg-rose-50 border border-rose-300 rounded-xl shadow-2xs animate-in fade-in">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-ping shrink-0"></span>
                      <span className="text-xs text-rose-800 font-bold">
                        🎙️ Micrófono activado · Hable ahora
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Nivel de Prioridad */}
              <div>
                <label className="text-xs font-bold text-gray-600 uppercase block mb-1">
                  NIVEL DE PRIORIDAD <span className="text-rose-600">*</span>
                </label>
                <select
                  value={tpmFormData.prioridad}
                  onChange={(e) => setTpmFormData(prev => ({ ...prev, prioridad: e.target.value as any }))}
                  className="w-full px-3.5 py-2.5 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-semibold text-[#324354] focus:outline-none focus:ring-2 focus:ring-[#324354]"
                >
                  <option value="Alta">🚨 Alta (Crítica)</option>
                  <option value="Media">⚠️ Media</option>
                  <option value="Baja">ℹ️ Baja</option>
                </select>
              </div>

              {/* Destino en Gestor */}
              <div>
                <label className="text-xs font-bold text-gray-600 uppercase block mb-1">DESTINO EN GESTOR</label>
                <div className="w-full px-3.5 py-2.5 bg-gray-100 rounded-xl border border-gray-200 text-xs font-bold text-gray-600 flex items-center justify-between">
                  <span>Mantenimiento Correctivo</span>
                  <span className="px-2 py-0.5 bg-amber-100 text-amber-800 rounded font-semibold text-[11px]">Sin Asignar</span>
                </div>
              </div>

              {/* Sección Fotos de Evidencia */}
              <div className="p-4 bg-[#F6F3EE] rounded-2xl border border-gray-200 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-gray-700 uppercase tracking-wide flex items-center gap-1.5">
                    <Camera className="w-4 h-4 text-[#7B8E90]" />
                    <span>Fotos de Evidencia (Máximo 4)</span>
                  </label>
                  <span className="text-[11px] text-gray-500 font-bold bg-white px-2 py-0.5 rounded-md border border-gray-200">
                    {tpmFormData.fotos?.length || 0}/4 adjuntadas
                  </span>
                </div>

                {(tpmFormData.fotos?.length || 0) < 4 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setShowTpmLiveCamera(true)}
                      className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-[#324354] hover:bg-[#253341] text-white font-bold rounded-xl text-xs sm:text-sm shadow-xs cursor-pointer transition-all active:scale-95"
                    >
                      <Camera className="w-4 h-4 text-amber-300 shrink-0" />
                      <span>Tomar Foto</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => tpmFileInputRef.current?.click()}
                      className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-white hover:bg-slate-100 text-[#324354] font-bold rounded-xl text-xs sm:text-sm border border-gray-300 shadow-xs cursor-pointer transition-all active:scale-95"
                    >
                      <ImageIcon className="w-4 h-4 text-[#7B8E90] shrink-0" />
                      <span>Adjuntar Archivo</span>
                    </button>
                  </div>
                ) : (
                  <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-800 flex items-center gap-2 justify-center">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Límite de 4 fotos alcanzado (4/4).</span>
                  </div>
                )}

                <input
                  ref={tpmFileInputRef}
                  type="file"
                  accept="image/*,.png,.jpg,.jpeg,.webp"
                  multiple
                  onChange={handleTpmFileAttach}
                  style={{ display: 'none' }}
                />

                {/* Miniaturas de fotos */}
                {tpmFormData.fotos && tpmFormData.fotos.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-gray-200">
                    {tpmFormData.fotos.map((foto, index) => (
                      <div key={index} className="relative bg-white p-1.5 rounded-xl border border-gray-200 flex flex-col gap-1.5 shadow-2xs">
                        <div className="relative w-full h-24 rounded-lg overflow-hidden border border-gray-200">
                          <img src={foto} alt={`Evidencia ${index + 1}`} className="w-full h-full object-cover" />
                          <span className="absolute bottom-0 left-0 right-0 bg-[#324354]/90 text-[8.5px] text-white text-center font-bold py-0.5">
                            {index === 0 ? 'Foto 1 (Principal)' : `Foto ${index + 1}`}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setTpmFormData(prev => ({
                                ...prev,
                                fotos: prev.fotos.filter((_, i) => i !== index)
                              }));
                            }}
                            className="absolute top-1 right-1 p-1 bg-rose-600 hover:bg-rose-700 text-white rounded-full transition-all cursor-pointer shadow-2xs"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setAnnotatingTpmImage({ src: foto, index })}
                          className="flex items-center justify-center gap-1 py-1 px-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold rounded-lg text-[11px] border border-rose-200 cursor-pointer transition-colors"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Señalar en Rojo</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Validation Banner */}
              {tpmValidationMsg && (
                <div className="p-3 bg-rose-50 border border-rose-300 text-rose-800 text-xs font-bold rounded-xl flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{tpmValidationMsg}</span>
                  </div>
                  <button type="button" onClick={() => setTpmValidationMsg(null)} className="text-rose-600 hover:text-rose-900 p-1">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Modal Actions */}
              <div className="grid grid-cols-2 gap-3 pt-3 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => {
                    if (isTpmListening && tpmRecognitionRef.current) {
                      tpmRecognitionRef.current.stop();
                      setIsTpmListening(false);
                    }
                    setShowCreateTpmModal(false);
                  }}
                  className="py-3 px-4 bg-gray-200 hover:bg-gray-300 text-gray-800 font-bold rounded-xl text-xs sm:text-sm cursor-pointer transition-all active:scale-95"
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  disabled={submittingTpm}
                  className="py-3 px-4 bg-[#324354] hover:bg-[#25323f] text-white font-bold rounded-xl text-xs sm:text-sm shadow-md cursor-pointer transition-all active:scale-95 flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {submittingTpm ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-amber-300" />
                      <span>Creando Tarjeta...</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4 text-amber-300" />
                      <span>+ Crear Tarjeta de Anomalía</span>
                    </>
                  )}
                </button>
              </div>

            </form>

            {/* Sub-modals inside TPM Modal: Live Camera Modal & Photo Annotation Editor */}
            {showTpmLiveCamera && (
              <LiveCameraModal
                isOpen={showTpmLiveCamera}
                onCapture={(dataUrl) => {
                  setTpmFormData(prev => ({
                    ...prev,
                    fotos: [...(prev.fotos || []), dataUrl].slice(0, 4)
                  }));
                  setShowTpmLiveCamera(false);
                }}
                onClose={() => setShowTpmLiveCamera(false)}
              />
            )}

            {annotatingTpmImage && (
              <PhotoAnnotationEditor
                imageSrc={annotatingTpmImage.src}
                onSave={(annotatedUrl) => {
                  if (annotatingTpmImage) {
                    setTpmFormData(prev => {
                      const newFotos = [...(prev.fotos || [])];
                      if (typeof annotatingTpmImage.index === 'number') {
                        newFotos[annotatingTpmImage.index] = annotatedUrl;
                      }
                      return { ...prev, fotos: newFotos };
                    });
                  }
                  setAnnotatingTpmImage(null);
                }}
                onCancel={() => setAnnotatingTpmImage(null)}
              />
            )}

          </div>
        </div>
      )}

      {/* Modal: Report Corrective Maintenance */}
      {showCorrectivoModal && (
        // Reportar correctivo (28/11/2026): mismo formato que el Detalle de Mantenimiento Correctivo (ancho completo,
        // máquina y falla a la izquierda, "Gestión y Planificación de Cierre" a la derecha)
        <div className="fixed inset-0 z-[10000] flex items-stretch justify-center p-2 sm:p-3 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div
            className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-6 w-full max-w-[1800px] h-full shadow-2xl border border-[#e2ded5] overflow-y-auto relative"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <form onSubmit={handleAddCorrectivoSubmit} className="flex flex-col gap-4 sm:gap-5 lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-x-6 lg:gap-y-5 lg:content-start">

              {/* Encabezado (igual al detalle) */}
              <div className="flex items-start justify-between border-b border-[#e2ded5] pb-4 lg:col-span-2">
                <div className="flex flex-col gap-1.5 pr-4">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2.5 py-1 font-mono font-bold rounded-lg text-xs border bg-rose-50 text-rose-800 border-rose-200">#NUEVO</span>
                    <span className="px-2.5 py-1 bg-[#F6F3EE] rounded-lg border border-[#e2ded5] text-xs font-semibold text-gray-700 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-[#7B8E90]" />
                      <span className="font-bold text-[#324354]">{obtenerCodigoPlanta(newCorrectivoForm.planta, plantasNomenclatura)}</span>
                      <span className="text-gray-400">·</span>
                      <span>{plantasNomenclatura.find(p => p.codigo === obtenerCodigoPlanta(newCorrectivoForm.planta, plantasNomenclatura))?.nombre_oficial || newCorrectivoForm.planta}</span>
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                      newCorrectivoForm.prioridad === 'Alta' ? 'bg-rose-100 text-rose-700 border border-rose-200' :
                      newCorrectivoForm.prioridad === 'Media' ? 'bg-amber-100 text-amber-800 border border-amber-200' :
                      'bg-blue-100 text-blue-700 border border-blue-200'
                    }`}>
                      Prioridad {newCorrectivoForm.prioridad}
                    </span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-black text-[#324354] leading-snug mt-1 flex items-center gap-2">
                    <Wrench className="w-5 h-5 text-[#324354]" />
                    <span>Reportar Mantenimiento Correctivo</span>
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCorrectivoModal(false)}
                  className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-full transition-colors cursor-pointer shrink-0"
                  title="Cerrar ventana"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Izquierda: máquina, planta, síntoma y fotos del reporte */}
              <div className="bg-[#F6F3EE] p-4 sm:p-5 rounded-2xl border border-[#e2ded5] flex flex-col gap-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <Cpu className="w-4 h-4 text-[#324354]" />
                    <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Máquina / Equipo <span className="text-rose-600">*</span></span>
                  </div>
                  <div className="text-[11px] text-gray-500 font-medium">
                    Reporta: <span className="font-bold text-gray-700">{new Date().toLocaleDateString('es-CO')}</span>
                  </div>
                </div>
                <MachineSearchAutocomplete
                  id="correctivo-modal-maquina"
                  value={newCorrectivoForm.maquina}
                  maquinasCatalogo={maquinasCatalogo}
                  onChange={(selectedMaquina, matchedPlanta) => {
                    setNewCorrectivoForm(prev => ({
                      ...prev,
                      maquina: selectedMaquina,
                      planta: matchedPlanta ? obtenerCodigoPlanta(matchedPlanta, plantasNomenclatura) : prev.planta
                    }));
                  }}
                  placeholder="Buscar o seleccionar equipo por nombre, código o proceso..."
                  className="!bg-white !border-gray-200 shadow-2xs"
                  required
                />

                <div>
                  <span className="text-xs font-bold text-[#324354] uppercase tracking-wider block mb-1">
                    Planta <span className="text-rose-600">*</span>
                  </span>
                  <select
                    value={obtenerCodigoPlanta(newCorrectivoForm.planta, plantasNomenclatura)}
                    onChange={(e) => setNewCorrectivoForm(prev => ({ ...prev, planta: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-white rounded-xl border border-gray-200 text-xs sm:text-sm font-semibold text-[#324354] focus:outline-none focus:border-[#324354] shadow-2xs cursor-pointer"
                  >
                    {plantasNomenclatura.filter(p => p.activo !== false).map(p => (
                      <option key={p.codigo} value={p.codigo}>
                        {p.codigo} - {p.nombre_oficial}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <span className="text-xs font-bold text-[#324354] uppercase tracking-wider block mb-1">
                    Síntoma / Falla Detectada <span className="text-rose-600">*</span>
                  </span>
                  <p className="text-[11px] font-semibold text-amber-700 mb-1.5">
                    Detalle lo más que pueda: entre más información, más fácil y rápida es la reparación.
                  </p>
                  <TextareaDiferida
                    value={newCorrectivoForm.sintoma}
                    onValueChange={(v) => setNewCorrectivoForm(prev => ({ ...prev, sintoma: v }))}
                    dictado
                    placeholder={"Describa la falla con el mayor detalle posible: qué pasa, desde cuándo, en qué parte del equipo, ruidos, fugas, olores, alarmas o códigos de error…\n\nAgregue también recomendaciones para ejecutar el correctivo o posibles soluciones (repuestos, herramientas, precauciones, cómo se resolvió antes)."}
                    required
                    rows={5}
                    className="w-full p-3.5 bg-white rounded-xl border border-gray-200 shadow-2xs text-xs sm:text-sm text-gray-800 leading-relaxed font-medium focus:outline-none focus:border-[#324354]"
                  />
                </div>

                {/* Evidencia fotográfica del reporte (máximo 4) */}
                <div className="pt-1 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-gray-600 uppercase flex items-center gap-1.5 whitespace-nowrap min-w-0" title="Máximo 4 fotos">
                      <Camera className="w-3.5 h-3.5 text-[#7B8E90] shrink-0" /> Evidencia Fotográfica<span className="hidden sm:inline">&nbsp;(máximo 4)</span>
                    </span>
                    <span className="text-[11px] text-gray-500 font-bold bg-white px-2 py-0.5 rounded-md border border-gray-200">
                      {newCorrectivoForm.fotos?.length || 0}/4
                    </span>
                  </div>
                  {(newCorrectivoForm.fotos?.length || 0) < 4 ? (
                    <div className="flex gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setShowCorrectivoLiveCamera(true)}
                        className="flex items-center gap-1.5 px-3.5 py-2 bg-[#324354] hover:bg-[#253341] text-white font-bold rounded-xl text-xs shadow-xs cursor-pointer transition-all active:scale-95"
                      >
                        <Camera className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                        <span>Tomar Foto</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => correctivoFileInputRef.current?.click()}
                        className="flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-100 text-[#324354] font-bold rounded-xl text-xs border border-gray-300 shadow-xs cursor-pointer transition-all active:scale-95"
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-[#7B8E90] shrink-0" />
                        <span>Adjuntar Archivo</span>
                      </button>
                    </div>
                  ) : (
                    <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-800 flex items-center gap-2 justify-center">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Límite de 4 fotos alcanzado (4/4).</span>
                    </div>
                  )}
                  <input
                    ref={correctivoFileInputRef}
                    type="file"
                    accept="image/*,.png,.jpg,.jpeg,.webp"
                    multiple
                    onChange={(e) => {
                      const files = e.target.files;
                      if (files && files.length === 1 && (newCorrectivoForm.fotos?.length || 0) < 4) {
                        const reader = new FileReader();
                        reader.onload = () => { if (typeof reader.result === 'string') setAnnotatingCorrectivoImage({ src: reader.result }); };
                        reader.readAsDataURL(files[0]);
                        e.target.value = '';
                        return;
                      }
                      void handlePhotoSelect(e);
                    }}
                    style={{ display: 'none' }}
                  />
                  {newCorrectivoForm.fotos && newCorrectivoForm.fotos.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {newCorrectivoForm.fotos.map((foto, index) => (
                        <div key={index} className="relative bg-white p-1.5 rounded-xl border border-gray-200 flex flex-col gap-1.5 shadow-2xs">
                          <div className="relative w-full h-24 rounded-lg overflow-hidden border border-gray-200">
                            <img src={foto} alt={`Evidencia ${index + 1}`} className="w-full h-full object-cover" />
                            <span className="absolute bottom-0 left-0 right-0 bg-[#324354]/90 text-[8.5px] text-white text-center font-bold py-0.5">
                              {index === 0 ? 'Foto 1 (Principal)' : `Foto ${index + 1}`}
                            </span>
                            <button
                              type="button"
                              onClick={() => pedirBorrarFoto(foto, () => {
                                setNewCorrectivoForm(prev => ({
                                  ...prev,
                                  fotos: prev.fotos.filter((_, i) => i !== index)
                                }));
                              })}
                              className="absolute top-1 right-1 p-1 bg-rose-600 hover:bg-rose-700 text-white rounded-full transition-all cursor-pointer shadow-2xs"
                              title="Eliminar foto"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => setAnnotatingCorrectivoImage({ src: foto, index })}
                            className="flex items-center justify-center gap-1 py-1 px-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold rounded-lg text-[11px] border border-rose-200 cursor-pointer transition-colors"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Señalar en Rojo</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Derecha: Gestión y Planificación de Cierre (mismos campos y orden que el detalle) */}
              <div className="flex flex-col gap-4 min-w-0 border-t border-[#e2ded5] pt-4 lg:border-t-0 lg:pt-0">
                <h4 className="text-xs font-black text-[#324354] uppercase tracking-wider flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-[#7B8E90]" />
                  <span>Gestión y Planificación de Cierre</span>
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Técnico Responsable */}
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1.5 flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-[#324354]" />
                      <span>Técnico Responsable</span>
                    </label>
                    <select
                      value={newCorrectivoForm.tecnico_asignado}
                      onChange={(e) => setNewCorrectivoForm(prev => ({ ...prev, tecnico_asignado: e.target.value }))}
                      className="w-full px-3 py-2.5 bg-[#F6F3EE] rounded-xl border border-[#e2ded5] text-xs sm:text-sm font-semibold text-[#324354] focus:outline-none focus:border-[#324354] transition-all cursor-pointer"
                    >
                      <option value="">⚠️ Sin asignar</option>
                      {technicians.filter(t => t.id !== 9999 && t.name).map(t => (
                        <option key={t.id} value={t.name}>👤 {t.name} ({getTurnoLabel(t.turno)})</option>
                      ))}
                    </select>
                  </div>

                  {/* Estado (un correctivo nuevo siempre nace Abierto) */}
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1.5 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#324354]" />
                      <span>Estado del Mantenimiento</span>
                    </label>
                    <div className="w-full px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-bold bg-rose-50 text-rose-800 border-rose-300 flex items-center justify-between" title="Todo correctivo nuevo queda Abierto">
                      <span>🔴 Abierta</span>
                      <Lock className="w-3.5 h-3.5 text-rose-300" />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Plazo / Fecha de Cierre */}
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1.5 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#324354]" />
                      <span>Plazo / Fecha de Cierre</span>
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="date"
                        value={newCorrectivoForm.fecha_limite}
                        onChange={(e) => setNewCorrectivoForm(prev => ({ ...prev, fecha_limite: e.target.value }))}
                        className="flex-1 min-w-0 px-3 py-2 bg-[#F6F3EE] rounded-xl border border-[#e2ded5] text-xs sm:text-sm font-semibold text-[#324354] focus:outline-none focus:border-[#324354]"
                      />
                      {newCorrectivoForm.fecha_limite && (
                        <button
                          type="button"
                          onClick={() => setNewCorrectivoForm(prev => ({ ...prev, fecha_limite: '' }))}
                          className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-xl text-xs font-semibold cursor-pointer"
                        >
                          Limpiar
                        </button>
                      )}
                    </div>
                    <div className="flex gap-1.5 mt-1.5">
                      {[['Hoy', 0], ['+3 días', 3], ['+7 días', 7]].map(([etq, dias]) => (
                        <button
                          key={etq as string}
                          type="button"
                          onClick={() => {
                            const d = new Date(); d.setDate(d.getDate() + (dias as number));
                            const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                            setNewCorrectivoForm(prev => ({ ...prev, fecha_limite: iso }));
                          }}
                          className="text-[10px] bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-0.5 rounded-md font-semibold cursor-pointer"
                        >
                          {etq}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Nivel de Prioridad */}
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1.5 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-[#324354]" />
                      <span>Nivel de Prioridad / Criticidad <span className="text-rose-600">*</span></span>
                    </label>
                    <select
                      value={newCorrectivoForm.prioridad}
                      onChange={(e) => setNewCorrectivoForm(prev => ({ ...prev, prioridad: e.target.value as any }))}
                      className={`w-full px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-bold focus:outline-none cursor-pointer ${
                        newCorrectivoForm.prioridad === 'Alta' ? 'bg-rose-50 text-rose-700 border-rose-300' :
                        newCorrectivoForm.prioridad === 'Media' ? 'bg-amber-50 text-amber-800 border-amber-300' :
                        'bg-blue-50 text-blue-700 border-blue-300'
                      }`}
                    >
                      <option value="Alta">🚨 Alta (Crítica)</option>
                      <option value="Media">⚠️ Media</option>
                      <option value="Baja">ℹ️ Baja</option>
                    </select>
                  </div>
                </div>

                {/* Tiempos: estimado (obligatorio, 30 min por defecto) y real (se pide al cerrar) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <TiempoEjecucionInput
                    etiqueta="Tiempo estimado de ejecución (min)"
                    mensajeFalta="Ponga el tiempo estimado en minutos."
                    value={nuevoCorrMin}
                    onChange={v => { setNuevoCorrMin(v); if (Number(v) > 0) setFaltaTiempoNuevoCorr(false); }}
                    falta={faltaTiempoNuevoCorr}
                  />
                  <div title="El tiempo real se escribe al cerrar la orden (estado Resuelta)">
                    <span className="text-xs font-bold text-gray-700 block mb-1.5">Tiempo real de ejecución</span>
                    <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 border border-slate-200 text-xs sm:text-sm font-bold text-[#324354]">
                      <Clock className="w-3.5 h-3.5 text-gray-400" /> Se pide al cerrar la orden
                    </span>
                  </div>
                </div>

                {/* Acción Correctiva (mismo campo que en el detalle) */}
                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1.5 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-[#324354]" />
                    <span>Acción Correctiva Realizada / Diagnóstico Técnico <span className="font-medium text-gray-400">(opcional)</span></span>
                  </label>
                  <TextareaDiferida
                    rows={2}
                    value={newCorrectivoForm.accion_tomada}
                    onValueChange={(v) => setNewCorrectivoForm(prev => ({ ...prev, accion_tomada: v }))}
                    placeholder="Acciones tomadas o a realizar para reparar la falla (opcional)..."
                    className="w-full px-3.5 py-3 bg-[#F6F3EE] rounded-xl border border-[#e2ded5] text-xs sm:text-sm text-gray-800 focus:outline-none focus:border-[#324354]"
                  />
                </div>

                {/* Botones */}
                <div className="flex gap-3 pt-3 border-t border-gray-200">
                  <button
                    type="button"
                    onClick={() => setShowCorrectivoModal(false)}
                    className="flex-1 py-3 bg-gray-100 text-gray-700 font-bold rounded-xl text-xs sm:text-sm hover:bg-gray-200 cursor-pointer transition-all"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={uploadingPhotos}
                    className="flex-1 py-3 bg-[#324354] text-white font-bold rounded-xl text-xs sm:text-sm hover:bg-[#324354]/90 cursor-pointer transition-all shadow-xs disabled:opacity-50"
                  >
                    Reportar Correctivo
                  </button>
                </div>
              </div>
            </form>

            {/* Sub-modals inside Correctivo Modal: Live Camera Modal & Photo Annotation Editor */}
            {showCorrectivoLiveCamera && (
              <LiveCameraModal
                isOpen={showCorrectivoLiveCamera}
                onCapture={(dataUrl) => {
                  // Directo al editor; al guardar se agrega a las fotos
                  setShowCorrectivoLiveCamera(false);
                  setAnnotatingCorrectivoImage({ src: dataUrl });
                }}
                onClose={() => setShowCorrectivoLiveCamera(false)}
              />
            )}

            {annotatingCorrectivoImage && (
              <PhotoAnnotationEditor
                imageSrc={annotatingCorrectivoImage.src}
                onSave={(annotatedUrl) => {
                  if (annotatingCorrectivoImage) {
                    setNewCorrectivoForm(prev => {
                      const newFotos = [...(prev.fotos || [])];
                      if (typeof annotatingCorrectivoImage.index === 'number') {
                        newFotos[annotatingCorrectivoImage.index] = annotatedUrl;
                      } else if (newFotos.length < 4) {
                        newFotos.push(annotatedUrl); // foto nueva (recién tomada o cargada)
                      }
                      return { ...prev, fotos: newFotos };
                    });
                  }
                  setAnnotatingCorrectivoImage(null);
                }}
                onCancel={() => setAnnotatingCorrectivoImage(null)}
              />
            )}
          </div>
        </div>
      )}

      {/* Modal: View & Edit Correctivo Details (Detalle / Ficha de Mantenimiento Correctivo) */}
      {viewingCorrectivo && editingCorrectivoForm && (
        <div
          className="fixed inset-0 z-[10001] flex items-stretch justify-center p-2 sm:p-3 bg-black/60 backdrop-blur-sm animate-in fade-in"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !savingCorrectivoModal) {
              setViewingCorrectivo(null);
              setEditingCorrectivoForm(null);
            }
          }}
        >
          <div
            className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-6 w-full max-w-[1800px] h-full shadow-2xl border border-[#e2ded5] overflow-y-auto flex flex-col gap-4 sm:gap-5 relative lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-x-6 lg:gap-y-5 lg:content-start"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between border-b border-[#e2ded5] pb-4 lg:col-span-2">
              <div className="flex flex-col gap-1.5 pr-4">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`px-2.5 py-1 font-mono font-bold rounded-lg text-xs border ${
                    viewingCorrectivo.origen === 'Tarjeta TPM' || viewingCorrectivo.codigo.startsWith('TPM-')
                      ? 'bg-purple-50 text-purple-800 border-purple-200'
                      : 'bg-rose-50 text-rose-800 border-rose-200'
                  }`}>
                    #{viewingCorrectivo.codigo}
                  </span>
                  <span className="px-2.5 py-1 bg-[#F6F3EE] rounded-lg border border-[#e2ded5] text-xs font-semibold text-gray-700 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#7B8E90]" />
                    <span className="font-bold text-[#324354]">{obtenerCodigoPlanta(viewingCorrectivo.planta)}</span>
                    <span className="text-gray-400">·</span>
                    <span>{viewingCorrectivo.planta}</span>
                  </span>
                  <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                    editingCorrectivoForm.prioridad === 'Alta' ? 'bg-rose-100 text-rose-700 border border-rose-200' :
                    editingCorrectivoForm.prioridad === 'Media' ? 'bg-amber-100 text-amber-800 border border-amber-200' :
                    'bg-blue-100 text-blue-700 border border-blue-200'
                  }`}>
                    Prioridad {editingCorrectivoForm.prioridad}
                  </span>
                </div>
                <h3 className="text-lg sm:text-xl font-black text-[#324354] leading-snug mt-1 flex items-center gap-2">
                  <Wrench className="w-5 h-5 text-[#324354]" />
                  <span>
                    {(viewingCorrectivo.origen === 'Tarjeta TPM' || viewingCorrectivo.codigo.startsWith('TPM-'))
                      ? 'Detalle de Tarjeta TPM'
                      : 'Detalle de Mantenimiento Correctivo'}
                  </span>
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setViewingCorrectivo(null);
                  setEditingCorrectivoForm(null);
                }}
                className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-full transition-colors cursor-pointer shrink-0"
                title="Cerrar ventana"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Information Card (Machine + Problem) */}
            <div className="bg-[#F6F3EE] p-4 sm:p-5 rounded-2xl border border-[#e2ded5] flex flex-col gap-3 lg:self-start">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-[#324354]" />
                  <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Máquina / Equipo:</span>
                  <span className="font-bold text-[#324354] text-sm">{viewingCorrectivo.maquina}</span>
                </div>
                <div className="text-[11px] text-gray-500 font-medium">
                  Reportado: <span className="font-bold text-gray-700">{viewingCorrectivo.fecha_reporte}</span>
                </div>
              </div>

              {/* Quién reportó (09/12/2026) */}
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-[#324354]" />
                <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Reportado por:</span>
                <span className={`text-sm ${viewingCorrectivo.reportado_por ? 'font-bold text-[#324354]' : 'italic text-gray-400'}`}>
                  {viewingCorrectivo.reportado_por || 'No registrado'}
                </span>
              </div>

              <div>
                <span className="text-xs font-bold text-[#324354] uppercase tracking-wider block mb-1">
                  Síntoma / Falla Detectada:
                </span>
                <div className="text-xs sm:text-sm text-gray-800 bg-white p-3.5 rounded-xl border border-gray-200 shadow-2xs leading-relaxed font-medium">
                  {viewingCorrectivo.sintoma}
                </div>
              </div>

              {/* Photos if any */}
              {viewingCorrectivo.fotos && viewingCorrectivo.fotos.length > 0 && (
                <div className="pt-1">
                  <span className="text-xs font-bold text-gray-600 uppercase block mb-1.5">Evidencia Fotográfica:</span>
                  <div className="flex items-center gap-3 flex-wrap">
                    {viewingCorrectivo.fotos.map((foto, idx) => (
                      <div key={idx} className="relative group cursor-pointer" onClick={() => setPreviewImage(foto)}>
                        <img
                          src={foto}
                          alt={`Evidencia ${idx + 1}`}
                          className="w-20 h-20 object-cover rounded-xl border-2 border-[#324354] shadow-xs hover:scale-105 transition-all"
                        />
                        <span className="absolute bottom-1 right-1 bg-[#324354]/90 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-md">
                          Foto {idx + 1}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Editable Form Section */}
            <form onSubmit={handleSaveCorrectivoModal} className="flex flex-col gap-4 min-w-0">
              <fieldset disabled={detalleSoloLectura} className="contents">
              <div className="border-t border-[#e2ded5] pt-4 lg:border-t-0 lg:pt-0">
                <h4 className="text-xs font-black text-[#324354] uppercase tracking-wider mb-3 flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-[#7B8E90]" />
                  <span>Gestión y Planificación de Cierre</span>
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Técnico Asignado */}
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1.5 flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-[#324354]" />
                      <span>Técnico Responsable</span>
                    </label>
                    <select
                      value={editingCorrectivoForm.tecnico_asignado}
                      onChange={(e) => setEditingCorrectivoForm(prev => prev ? ({ ...prev, tecnico_asignado: e.target.value }) : null)}
                      className="w-full px-3 py-2.5 bg-[#F6F3EE] rounded-xl border border-[#e2ded5] text-xs sm:text-sm font-semibold text-[#324354] focus:outline-none focus:border-[#324354] transition-all cursor-pointer"
                    >
                      <option value="Sin asignar">⚠️ Sin asignar</option>
                      {technicians
                        .filter(t => t.id !== 9999 && t.name)
                        .map(t => (
                          <option key={t.id} value={t.name}>
                            👤 {t.name} ({getTurnoLabel(t.turno)})
                          </option>
                        ))}
                    </select>
                  </div>

                  {/* Estado */}
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1.5 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#324354]" />
                      <span>Estado del Mantenimiento</span>
                    </label>
                    <select
                      value={editingCorrectivoForm.estado}
                      onChange={(e) => {
                        const v = e.target.value;
                        // No ejecutada / Cancelada: ventana de cierre sin ejecutar (motivo obligatorio); el estado no cambia aquí
                        if (v === 'No ejecutada' || v === 'Cancelada') { setCerrarCorrSinEjecutar(v); return; }
                        setEditingCorrectivoForm(prev => prev ? ({ ...prev, estado: v as any }) : null);
                      }}
                      className={`w-full px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-bold focus:outline-none transition-all cursor-pointer ${
                        editingCorrectivoForm.estado === 'Resuelta' ? 'bg-emerald-50 text-emerald-800 border-emerald-300' :
                        editingCorrectivoForm.estado === 'En Proceso' ? 'bg-amber-50 text-amber-800 border-amber-300' :
                        'bg-rose-50 text-rose-800 border-rose-300'
                      }`}
                    >
                      <option value="Abierta">🔴 Abierta</option>
                      <option value="En Proceso">🟡 En Proceso</option>
                      <option value="Resuelta">🟢 Resuelta (Cerrada)</option>
                      {/* Cerrar sin ejecutar (07/12/2026): solo Planificador (editar) */}
                      {puedeEditarPlanificador && viewingCorrectivo.codigo && viewingCorrectivo.estado !== 'Resuelta' && (
                        <>
                          <option value="No ejecutada">⚪ No ejecutada (cerrar sin hacer · cuenta como incumplida)</option>
                          <option value="Cancelada">🚫 Cancelada (no debía existir · sale de indicadores)</option>
                        </>
                      )}
                    </select>
                    {cerrarCorrSinEjecutar && viewingCorrectivo.codigo && (
                      <CerrarSinEjecutarModal
                        tipoInicial={cerrarCorrSinEjecutar}
                        correctivo
                        orden={{ id: null, codigo: viewingCorrectivo.codigo, titulo: viewingCorrectivo.sintoma || viewingCorrectivo.maquina || 'Correctivo' }}
                        tarjeta={{ maquina: viewingCorrectivo.maquina, planta: obtenerCodigoPlanta(viewingCorrectivo.planta, plantasNomenclatura) || viewingCorrectivo.planta, prioridad: viewingCorrectivo.prioridad, tecnico: viewingCorrectivo.tecnico_asignado, reportado_por: viewingCorrectivo.reportado_por, fecha_reporte: viewingCorrectivo.fecha_reporte }}
                        userEmail={userEmail}
                        onCerrar={() => setCerrarCorrSinEjecutar(false)}
                        onHecho={() => {
                          setCerrarCorrSinEjecutar(false);
                          setViewingCorrectivo(null);
                          setEditingCorrectivoForm(null);
                          void fetchCorrectivoRecords();
                          void fetchHistoryRecords(true);
                        }}
                      />
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3">
                  {/* Plazo / Fecha Límite de Cierre */}
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1.5 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#324354]" />
                      <span>Plazo / Fecha de Cierre</span>
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="date"
                        value={editingCorrectivoForm.fecha_limite}
                        onChange={(e) => setEditingCorrectivoForm(prev => prev ? ({ ...prev, fecha_limite: e.target.value }) : null)}
                        className="flex-1 px-3 py-2 bg-[#F6F3EE] rounded-xl border border-[#e2ded5] text-xs sm:text-sm font-semibold text-[#324354] focus:outline-none focus:border-[#324354]"
                      />
                      {editingCorrectivoForm.fecha_limite && (
                        <button
                          type="button"
                          onClick={() => setEditingCorrectivoForm(prev => prev ? ({ ...prev, fecha_limite: '' }) : null)}
                          className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-xl text-xs font-semibold cursor-pointer"
                          title="Quitar fecha (dejar Sin Asignar)"
                        >
                          Limpiar
                        </button>
                      )}
                    </div>
                    <div className="flex gap-1.5 mt-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const today = new Date().toISOString().split('T')[0];
                          setEditingCorrectivoForm(prev => prev ? ({ ...prev, fecha_limite: today }) : null);
                        }}
                        className="text-[10px] bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-0.5 rounded-md font-semibold cursor-pointer"
                      >
                        Hoy
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const d = new Date();
                          d.setDate(d.getDate() + 3);
                          setEditingCorrectivoForm(prev => prev ? ({ ...prev, fecha_limite: d.toISOString().split('T')[0] }) : null);
                        }}
                        className="text-[10px] bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-0.5 rounded-md font-semibold cursor-pointer"
                      >
                        +3 días
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const d = new Date();
                          d.setDate(d.getDate() + 7);
                          setEditingCorrectivoForm(prev => prev ? ({ ...prev, fecha_limite: d.toISOString().split('T')[0] }) : null);
                        }}
                        className="text-[10px] bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-0.5 rounded-md font-semibold cursor-pointer"
                      >
                        +7 días
                      </button>
                    </div>
                  </div>

                  {/* Prioridad / Criticidad (Solo Lectura - No editable) */}
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1.5 flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-[#324354]" />
                        <span>Nivel de Prioridad / Criticidad</span>
                      </span>
                      <span className="text-[10px] text-gray-400 font-normal">Fijada en reporte</span>
                    </label>
                    <div className={`w-full px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-between select-none ${
                      editingCorrectivoForm.prioridad === 'Alta' ? 'bg-rose-50 text-rose-800 border-rose-200' :
                      editingCorrectivoForm.prioridad === 'Media' ? 'bg-amber-50 text-amber-800 border-amber-200' :
                      'bg-blue-50 text-blue-800 border-blue-200'
                    }`}>
                      <span className="flex items-center gap-1.5">
                        <span>{editingCorrectivoForm.prioridad === 'Alta' ? '🚨 Alta (Crítica)' : editingCorrectivoForm.prioridad === 'Media' ? '⚠️ Media' : 'ℹ️ Baja'}</span>
                      </span>
                      <span title="La criticidad no puede ser modificada">
                        <Lock className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                      </span>
                    </div>
                  </div>
                </div>

                {/* Tiempos: el estimado solo se cambia desde el Planificador (en las demás pestañas se ve); el real solo
                    aparece, y es obligatorio, al cerrar la orden (estado Resuelta) */}
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {activeTab === 'planificador' ? (
                    <TiempoEjecucionInput
                      etiqueta="Tiempo estimado de ejecución (min)"
                      mensajeFalta="Escriba los minutos estimados del trabajo."
                      value={editingCorrectivoForm.estimado_min || ''}
                      onChange={v => setEditingCorrectivoForm(prev => prev ? ({ ...prev, estimado_min: v }) : null)}
                      falta={faltaTiempo}
                    />
                  ) : (
                    <div title="El tiempo estimado solo se cambia desde el Planificador">
                      <span className="text-xs font-bold text-gray-700 block mb-1.5">Tiempo estimado de ejecución</span>
                      <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 border border-slate-200 text-xs sm:text-sm font-bold text-[#324354]">
                        <Lock className="w-3.5 h-3.5 text-gray-400" />
                        {editingCorrectivoForm.estimado_min ? `${editingCorrectivoForm.estimado_min} min (${(Number(editingCorrectivoForm.estimado_min) / 60).toLocaleString('es-CO', { maximumFractionDigits: 2 })} h)` : 'Sin definir'}
                      </span>
                    </div>
                  )}
                  {editingCorrectivoForm.estado === 'Resuelta' ? (
                    <TiempoEjecucionInput
                      etiqueta="Tiempo real de ejecución (min)"
                      value={editingCorrectivoForm.tiempo_min}
                      onChange={v => setEditingCorrectivoForm(prev => prev ? ({ ...prev, tiempo_min: v }) : null)}
                      falta={faltaTiempo || !editingCorrectivoForm.tiempo_min}
                    />
                  ) : (
                    <div title="El tiempo real se escribe al cerrar la orden (estado Resuelta)">
                      <span className="text-xs font-bold text-gray-700 block mb-1.5">Tiempo real de ejecución</span>
                      <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 border border-slate-200 text-xs sm:text-sm font-bold text-[#324354]">
                        <Clock className="w-3.5 h-3.5 text-gray-400" />
                        {editingCorrectivoForm.tiempo_min ? `${editingCorrectivoForm.tiempo_min} min (${(Number(editingCorrectivoForm.tiempo_min) / 60).toLocaleString('es-CO', { maximumFractionDigits: 2 })} h)` : 'Se pide al cerrar la orden'}
                      </span>
                    </div>
                  )}
                </div>

                {/* Acción Correctiva / Observaciones */}
                <div className="mt-3">
                  <label className="text-xs font-bold text-gray-700 block mb-1.5 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-[#324354]" />
                    <span>Acción Correctiva Realizada / Diagnóstico Técnico</span>
                  </label>
                  <TextareaDiferida
                    rows={2}
                    value={editingCorrectivoForm.accion_tomada}
                    onValueChange={(v) => setEditingCorrectivoForm(prev => prev ? ({ ...prev, accion_tomada: v }) : null)}
                    placeholder="Describe los repuestos usados, reparaciones efectuadas, causas raíz identificadas o pruebas realizadas..."
                    className="w-full p-3 bg-[#F6F3EE] rounded-xl border border-[#e2ded5] text-xs sm:text-sm text-[#324354] focus:outline-none focus:border-[#324354] resize-y"
                  />
                </div>

                {/* Evidencia Fotográfica de la Solución / Cierre por el Técnico */}
                <div className="mt-3 bg-[#F6F3EE] px-3 py-2.5 rounded-2xl border border-[#e2ded5] flex flex-col gap-2">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div title="Toma foto o adjunta imagen y usa el lápiz rojo para señalar/rayar la solución aplicada.">
                      <span className="text-xs font-black text-[#324354] uppercase tracking-wider flex items-center gap-1.5">
                        <Camera className="w-3.5 h-3.5 text-[#324354]" />
                        <span>Evidencia de la Solución (Fotos del Técnico)</span>
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {/* Hidden inputs for camera and upload */}
                      <input
                        ref={solutionCameraInputRef}
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        onChange={handleSolutionFileForAnnotation}
                      />
                      <input
                        ref={solutionFileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleSolutionFileForAnnotation}
                      />

                      <button
                        type="button"
                        disabled={(editingCorrectivoForm.fotos_solucion || []).length >= 3}
                        onClick={() => setCamaraFotoDetalle('solucion')}
                        className="flex items-center gap-1 px-3 py-1.5 bg-[#324354] text-white rounded-xl text-xs font-bold hover:bg-[#324354]/90 transition-all cursor-pointer shadow-xs disabled:opacity-40"
                        title="Tomar foto con la cámara y abrir editor para rayar"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>Tomar Foto</span>
                      </button>

                      <button
                        type="button"
                        disabled={(editingCorrectivoForm.fotos_solucion || []).length >= 3}
                        onClick={() => solutionFileInputRef.current?.click()}
                        className="flex items-center gap-1 px-3 py-1.5 bg-white text-[#324354] border border-[#e2ded5] rounded-xl text-xs font-bold hover:bg-gray-50 transition-all cursor-pointer shadow-xs disabled:opacity-40"
                        title="Subir archivo o foto desde tu dispositivo"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Subir Imagen</span>
                      </button>
                    </div>
                  </div>

                  {/* Photos List Preview with Rayar/Marcar Editor Button */}
                  {editingCorrectivoForm.fotos_solucion && editingCorrectivoForm.fotos_solucion.length > 0 ? (
                    <div className="flex items-center gap-3 flex-wrap">
                      {editingCorrectivoForm.fotos_solucion.map((foto, idx) => (
                        <div key={idx} className="relative group bg-white p-1 rounded-xl border-2 border-emerald-500/40 shadow-xs flex flex-col items-center w-[88px]">
                          <img
                            src={foto}
                            alt={`Solución ${idx + 1}`}
                            onClick={() => setPreviewImage(foto)}
                            className="w-20 h-20 object-cover rounded-lg cursor-pointer hover:opacity-90 transition-opacity"
                            title="Clic para ver en grande"
                          />
                          <div className="absolute top-1.5 right-1.5 flex items-center gap-0.5">
                            {/* Button to open red annotation editor */}
                            <button
                              type="button"
                              onClick={() => setAnnotatingSolutionImage({ src: foto, index: idx })}
                              className="p-1 bg-red-600 hover:bg-red-700 text-white rounded-md shadow-md transition-transform hover:scale-110 cursor-pointer"
                              title="Rayar / Marcar con lápiz rojo"
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                            {/* Button to delete photo */}
                            <button
                              type="button"
                              onClick={() => pedirBorrarFoto(foto, () => {
                                setEditingCorrectivoForm(prev => prev ? ({
                                  ...prev,
                                  fotos_solucion: prev.fotos_solucion.filter((_, i) => i !== idx)
                                }) : null);
                              })}
                              className="p-1 bg-black/70 hover:bg-black text-white rounded-md shadow-md transition-transform hover:scale-110 cursor-pointer"
                              title="Eliminar foto"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                          <span className="text-[9.5px] font-bold text-emerald-800 mt-1">
                            ✓ Solución #{idx + 1}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="px-3 py-1.5 bg-white/70 rounded-xl border border-dashed border-gray-300 text-center text-[11px] text-gray-400 font-medium">
                      Sin fotos de la solución aún.
                    </div>
                  )}
                </div>
              </div>

              {/* Feedback Message */}
              {correctivoModalFeedback && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-bold flex items-center gap-2 animate-in fade-in">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{correctivoModalFeedback}</span>
                </div>
              )}

              </fieldset>

              {/* Actions Footer */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#e2ded5]">
                {detalleSoloLectura && (
                  <span className="mr-auto flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-slate-500">
                    <Eye className="w-4 h-4" /> Solo consulta (Planificador solo vista)
                  </span>
                )}
                <button
                  type="button"
                  disabled={savingCorrectivoModal}
                  onClick={() => {
                    setViewingCorrectivo(null);
                    setEditingCorrectivoForm(null);
                  }}
                  className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl text-xs sm:text-sm cursor-pointer transition-all disabled:opacity-50"
                >
                  {detalleSoloLectura ? 'Cerrar' : 'Cancelar'}
                </button>
                {!detalleSoloLectura && <button
                  type="submit"
                  disabled={savingCorrectivoModal}
                  className="flex items-center gap-2 px-6 py-2.5 bg-[#324354] hover:bg-[#324354]/90 text-white font-bold rounded-xl text-xs sm:text-sm cursor-pointer transition-all shadow-md disabled:opacity-50"
                >
                  {savingCorrectivoModal ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Guardando...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Guardar Cambios</span>
                    </>
                  )}
                </button>}
              </div>
            </form>
          </div>
        </div>
      )}

      {modalBorrarFoto}
      {/* Cámara del dispositivo para las fotos del detalle (la foto pasa al editor para señalar en rojo) */}
      {camaraFotoDetalle && (
        <LiveCameraModal
          isOpen={!!camaraFotoDetalle}
          onCapture={(dataUrl) => {
            if (camaraFotoDetalle === 'solucion') setAnnotatingSolutionImage({ src: dataUrl });
            else setAnnotatingPreventivoImage({ src: dataUrl });
            setCamaraFotoDetalle(null);
          }}
          onClose={() => setCamaraFotoDetalle(null)}
        />
      )}

      {/* Photo Annotation Editor Modal for Solution Photos */}
      {annotatingSolutionImage && (
        <PhotoAnnotationEditor
          imageSrc={annotatingSolutionImage.src}
          onSave={handleSaveAnnotatedSolutionPhoto}
          onCancel={() => setAnnotatingSolutionImage(null)}
        />
      )}

      {/* Photo Annotation Editor Modal for Preventivo Execution Photos */}
      {annotatingPreventivoImage && (
        <PhotoAnnotationEditor
          imageSrc={annotatingPreventivoImage.src}
          onSave={handleSaveAnnotatedPreventivoPhoto}
          onCancel={() => setAnnotatingPreventivoImage(null)}
        />
      )}

      {/* Modal: Ejecución y Cierre de Mantenimiento Preventivo (PMP) */}
      {executingPreventivo && executingPreventivoForm && (
        <div
          className="fixed inset-0 z-[10001] flex items-stretch justify-center p-2 sm:p-3 bg-black/60 backdrop-blur-sm animate-in fade-in"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !savingPreventivoModal) {
              setExecutingPreventivo(null);
              setExecutingPreventivoForm(null);
            }
          }}
        >
          <div
            className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-6 w-full max-w-[1800px] h-full shadow-2xl border border-[#e2ded5] overflow-y-auto flex flex-col gap-4 sm:gap-5 relative lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-x-6 lg:gap-y-5 lg:content-start"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between border-b border-[#e2ded5] pb-4 lg:col-span-2">
              <div className="flex flex-col gap-1 pr-4">
                <div className="flex items-center gap-2 flex-wrap">
                  {/* Primero el código único de la orden (PREV-xxxx); después el del plan (PMP) */}
                  {executingPreventivo.codigoOT && executingPreventivo.codigoOT !== executingPreventivo.code && (
                    <span className="px-2.5 py-1 bg-sky-50 font-mono font-black text-sky-800 rounded-lg text-xs border border-sky-200" title="Orden de trabajo (código único)">
                      #{executingPreventivo.codigoOT}
                    </span>
                  )}
                  <span className="px-2.5 py-1 bg-slate-100 font-mono font-bold text-slate-600 rounded-lg text-xs border border-slate-200" title="Plan preventivo">
                    {executingPreventivo.code || executingPreventivo.csvId}
                  </span>
                  <span className="px-2.5 py-1 bg-[#F6F3EE] rounded-lg border border-[#e2ded5] text-xs font-semibold text-gray-700 flex items-center gap-1.5">
                    <span className="font-bold text-[#324354]">{obtenerCodigoPlanta(executingPreventivo.planta)}</span>
                    <span className="text-gray-400">·</span>
                    <span>{executingPreventivo.planta}</span>
                  </span>
                  <span className="px-2.5 py-1 bg-sky-50 border border-sky-200 text-sky-800 rounded-lg text-xs font-bold flex items-center gap-1">
                    <Wrench className="w-3.5 h-3.5" />
                    <span>Mantenimiento Preventivo</span>
                  </span>
                  {/* Nomenclatura del plan (la misma del catálogo Preventivo PMP) */}
                  <span className="px-2.5 py-1 bg-white font-mono font-bold text-[#324354] rounded-lg text-xs border border-[#324354]/30" title="Nomenclatura: Periodicidad + Ejecutor + Planta + Intervención + Tiempo">
                    {computeNomenclatura(executingPreventivo.planta, executingPreventivo.tipoIntervencion, executingPreventivo.durationMinutes, executingPreventivo.nomenclatura || executingPreventivo.code, executingPreventivo.frecuencia, executingPreventivo.ejecutor)}
                  </span>
                </div>
                <h3 className="text-lg sm:text-xl font-black text-[#324354] leading-snug mt-1">
                  {executingPreventivo.title}
                </h3>
                {executingPreventivo.maquina && (
                  <p className="text-xs text-gray-500 font-semibold flex items-center gap-1 mt-0.5">
                    <span>🏭 Equipo:</span>
                    <span className="text-[#324354]">{executingPreventivo.maquina}</span>
                    {executingPreventivo.durationMinutes && (
                      <span className="text-gray-400">· ⏱️ {executingPreventivo.durationMinutes} min ({executingPreventivo.durationHours.toFixed(1)}h)</span>
                    )}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
              {(() => {
                // Orden más nueva abierta del mismo plan (la acumulada que la reemplaza)
                const nueva = executingPreventivo.ordenId
                  ? ordenesPlanAbiertas.filter(o => o.id_plan_preventivo === executingPreventivo.id && o.id > (executingPreventivo.ordenId as number)).sort((a, b) => b.id - a.id)[0]
                  : null;
                return (
                  <>
                    {nueva && (
                      <span className="hidden sm:inline px-2 py-1 rounded-lg bg-amber-50 border border-amber-300 text-amber-800 text-[11px] font-bold" title="Este plan ya tiene una orden más nueva abierta">
                        Hay una orden más nueva: {nueva.codigo}
                      </span>
                    )}
                    {/* Cerrar sin ejecutar: se abre desde la lista "Estado del Mantenimiento" (No ejecutada / Cancelada) */}
                    {cerrarSinEjecutar && executingPreventivo.ordenId && (
                      <CerrarSinEjecutarModal
                        tipoInicial={cerrarSinEjecutar}
                        orden={{ id: executingPreventivo.ordenId as number, codigo: executingPreventivo.codigoOT || null, titulo: executingPreventivo.title }}
                        ordenMasNueva={nueva?.codigo || null}
                        userEmail={userEmail}
                        onCerrar={() => setCerrarSinEjecutar(false)}
                        onHecho={() => {
                          setCerrarSinEjecutar(false);
                          setExecutingPreventivo(null);
                          setExecutingPreventivoForm(null);
                          // Recarga completa: las órdenes viejas sin plan (p. ej. PREV-297) vienen en las tareas del plan
                          // y solo cargarOrdenesPlanAbiertas las dejaba en pantalla como Pendiente
                          void fetchData();
                        }}
                      />
                    )}
                  </>
                );
              })()}
              <button
                type="button"
                onClick={() => {
                  setExecutingPreventivo(null);
                  setExecutingPreventivoForm(null);
                }}
                className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-full transition-colors cursor-pointer shrink-0"
                title="Cerrar ventana"
              >
                <X className="w-5 h-5" />
              </button>
              </div>
            </div>

            {/* Technical Instructions */}
            <div className="bg-[#F6F3EE] p-4 sm:p-5 rounded-2xl border border-[#e2ded5] flex flex-col gap-2">
              <h4 className="text-xs font-bold text-[#324354] uppercase tracking-wider flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-[#7B8E90]" />
                <span>Procedimiento Técnico e Instrucciones de Mantenimiento</span>
              </h4>
              <div className="text-xs sm:text-sm text-gray-800 bg-white p-3.5 rounded-xl border border-gray-200/80 leading-relaxed font-normal shadow-2xs whitespace-pre-wrap">
                {executingPreventivo.detalle || 'Realizar inspección preventiva, limpieza, lubricación y comprobación de parámetros operativos de acuerdo con el estándar de la máquina.'}
              </div>
            </div>

            {/* Execution Form */}
            <form onSubmit={handleSavePreventivoExecution} className="flex flex-col gap-4 min-w-0">
              <fieldset disabled={detalleSoloLectura} className="contents">
              <div className="border-t border-[#e2ded5] pt-4 lg:border-t-0 lg:pt-0">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-black text-[#324354] uppercase tracking-wider flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Reporte de Ejecución y Cierre</span>
                  </h4>
                  {/* Técnico asignado: se puede asignar/reasignar desde el detalle (solo con permiso de Planificador) */}
                  {(() => {
                    const idAct = executingPreventivo.idtecs && executingPreventivo.idtecs !== 9999 ? executingPreventivo.idtecs : null;
                    const cerrada = ['Completado', 'No ejecutada', 'Cancelada'].includes(String(executingPreventivo.status));
                    const editable = puedeEditarPlanificador && !detalleSoloLectura && !cerrada;
                    return (
                      <label className={`h-8 flex items-center gap-1.5 rounded-lg border px-2 text-[11px] font-bold ${idAct ? 'bg-white border-[#e2ded5] text-[#324354]' : 'bg-amber-50 border-amber-300 text-amber-800'}`}
                        title={editable ? 'Asignar o reasignar el técnico de esta orden' : 'Técnico asignado'}>
                        <User className="w-3.5 h-3.5 shrink-0" />
                        <span className="text-[10px] uppercase text-slate-500">Técnico</span>
                        <select value={idAct ? String(idAct) : '9999'} disabled={!editable}
                          onChange={async (e) => {
                            const nuevo = Number(e.target.value);
                            const tarea = executingPreventivo;
                            await handleReasignarTarea(tarea, nuevo);
                            setExecutingPreventivo(prev => prev ? { ...prev, idtecs: nuevo } : prev);
                          }}
                          className="bg-transparent outline-none cursor-pointer max-w-[220px] truncate disabled:cursor-default">
                          <option value="9999">Sin asignar (Pendientes por Asignar)</option>
                          {technicians.filter(t => t.id !== 9999 && t.activo !== false).map(t => (
                            <option key={t.id} value={String(t.id)}>{t.name} ({t.turno || 'Gen'})</option>
                          ))}
                        </select>
                      </label>
                    );
                  })()}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Estado */}
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1.5 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#324354]" />
                      <span>Estado del Mantenimiento</span>
                    </label>
                    <select
                      value={executingPreventivoForm.status}
                      onChange={(e) => {
                        const newSt = e.target.value as any;
                        // No ejecutada / Cancelada: abre la ventana de cierre sin ejecutar (motivo obligatorio); el estado no cambia aquí
                        if (newSt === 'No ejecutada' || newSt === 'Cancelada') { setCerrarSinEjecutar(newSt); return; }
                        setExecutingPreventivoForm(prev => prev ? ({
                          ...prev,
                          status: newSt,
                          fechaCierre: prev.fechaCierre || getLocalDatetimeString().slice(0, 16)
                        }) : null);
                      }}
                      className={`w-full px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-bold focus:outline-none transition-all cursor-pointer ${
                        executingPreventivoForm.status === 'Completado' ? 'bg-emerald-50 text-emerald-800 border-emerald-300' :
                        executingPreventivoForm.status === 'Incompleto' ? 'bg-amber-50 text-amber-800 border-amber-300' :
                        'bg-slate-100 text-slate-800 border-slate-300'
                      }`}
                    >
                      <option value="Pendiente">⏳ Pendiente</option>
                      <option value="Incompleto">⚠️ Incompleto / En Espera</option>
                      <option value="Completado">✅ Completado (Cerrar)</option>
                      {/* Cerrar sin ejecutar (07/12/2026): solo Planificador (editar) y con orden PREV */}
                      {puedeEditarPlanificador && executingPreventivo.ordenId && executingPreventivo.status !== 'Completado' && (
                        <>
                          <option value="No ejecutada">⚪ No ejecutada (cerrar sin hacer · cuenta como incumplida)</option>
                          <option value="Cancelada">🚫 Cancelada (no debía existir · sale de indicadores)</option>
                        </>
                      )}
                    </select>
                  </div>

                  {/* Quick Close Button */}
                  <div className="flex flex-col justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setExecutingPreventivoForm(prev => prev ? ({
                          ...prev,
                          status: 'Completado',
                          fechaCierre: getLocalDatetimeString().slice(0, 16)
                        }) : null);
                      }}
                      className={`px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs border ${
                        executingPreventivoForm.status === 'Completado'
                          ? 'bg-emerald-700 text-white border-emerald-800'
                          : 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                      }`}
                    >
                      <Check className="w-4 h-4" />
                      <span>{executingPreventivoForm.status === 'Completado' ? '✓ Listo para Cerrar' : 'Marcar como Completado'}</span>
                    </button>
                  </div>
                </div>

                {/* Timestamps */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3">
                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1.5 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#324354]" />
                      <span>Fecha / Hora de Apertura</span>
                    </label>
                    <input
                      type="datetime-local"
                      value={executingPreventivoForm.fechaApertura}
                      onChange={(e) => setExecutingPreventivoForm(prev => prev ? ({ ...prev, fechaApertura: e.target.value }) : null)}
                      className="w-full px-3 py-2 bg-[#F6F3EE] rounded-xl border border-[#e2ded5] text-xs sm:text-sm font-semibold text-[#324354] focus:outline-none focus:border-[#324354]"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-gray-700 block mb-1.5 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{executingPreventivoForm.status === 'Completado' ? 'Fecha / Hora de Cierre (real)' : 'Fecha prevista de cierre'}</span>
                    </label>
                    {executingPreventivoForm.status === 'Completado' ? (
                      // Fecha real de cierre: automática (el momento de guardar), no se puede escoger
                      <div className="w-full px-3 py-2 bg-slate-100 rounded-xl border border-slate-200 text-xs sm:text-sm font-semibold text-[#324354] flex items-center gap-1.5"
                        title="La fecha real de cierre es la del momento en que se guarda; no se puede escoger">
                        <Lock className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                        {executingPreventivo.status === 'Completado' && executingPreventivo.fechaCierre
                          ? new Date(executingPreventivo.fechaCierre.replace(' ', 'T')).toLocaleString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit' })
                          : <span>Ahora, al guardar <span className="text-gray-400 font-medium">({new Date().toLocaleString('es-CO', { day: '2-digit', month: '2-digit', hour: 'numeric', minute: '2-digit' })})</span></span>}
                      </div>
                    ) : (
                    <input
                      type="datetime-local"
                      value={executingPreventivoForm.fechaCierre}
                      min={executingPreventivoForm.cierreMin}
                      title="Fecha prevista de cierre (programación). La fecha real de cierre se pone sola al completar."
                      onChange={(e) => {
                        const v = e.target.value;
                        // No se deja poner hacia atrás: si es anterior al mínimo, queda el mínimo
                        setExecutingPreventivoForm(prev => prev ? ({ ...prev, fechaCierre: v && prev.cierreMin && v < prev.cierreMin ? prev.cierreMin : (v || prev.cierreMin || '') }) : null);
                      }}
                      className="w-full px-3 py-2 bg-[#F6F3EE] rounded-xl border border-[#e2ded5] text-xs sm:text-sm font-semibold text-[#324354] focus:outline-none focus:border-[#324354]"
                    />
                    )}
                  </div>
                </div>

                {/* Tiempos: estimado (viene del plan PMP, solo lectura) y real (obligatorio al marcar Completado) */}
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div title="El tiempo estimado viene del plan PMP">
                    <span className="text-xs font-bold text-gray-700 block mb-1.5">Tiempo estimado de ejecución (PMP)</span>
                    <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 border border-slate-200 text-xs sm:text-sm font-bold text-[#324354]">
                      <Lock className="w-3.5 h-3.5 text-gray-400" />
                      {executingPreventivo.durationMinutes ? `${executingPreventivo.durationMinutes} min (${(executingPreventivo.durationMinutes / 60).toLocaleString('es-CO', { maximumFractionDigits: 2 })} h)` : 'Sin definir en el PMP'}
                    </span>
                  </div>
                  <TiempoEjecucionInput
                    etiqueta="Tiempo real de ejecución (min)"
                    value={executingPreventivoForm.tiempoMin || ''}
                    onChange={v => setExecutingPreventivoForm(prev => prev ? ({ ...prev, tiempoMin: v }) : null)}
                    falta={faltaTiempo || executingPreventivoForm.status === 'Completado'}
                  />
                </div>

                {/* Observaciones de Ejecución */}
                <div className="mt-3">
                  <label className="text-xs font-bold text-gray-700 block mb-1.5 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-[#324354]" />
                    <span>Observaciones de Ejecución / Diagnóstico Técnico</span>
                  </label>
                  {executingPreventivo.notaSistema && (
                    <div className="mb-2 flex items-start gap-1.5 px-2.5 py-1.5 rounded-lg bg-gray-100 border border-gray-200 text-[11px] sm:text-xs text-gray-500" title="Nota del sistema: no se puede editar">
                      <Lock className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                      <span className="whitespace-pre-wrap">{executingPreventivo.notaSistema}</span>
                    </div>
                  )}
                  <TextareaDiferida
                    rows={3}
                    value={executingPreventivoForm.observations}
                    onValueChange={(v) => setExecutingPreventivoForm(prev => prev ? ({ ...prev, observations: v }) : null)}
                    placeholder="Detalla las actividades realizadas, ajustes, lubricantes o repuestos aplicados..."
                    className="w-full p-3 bg-[#F6F3EE] rounded-xl border border-[#e2ded5] text-xs sm:text-sm text-[#324354] focus:outline-none focus:border-[#324354] resize-y"
                  />
                </div>

                {/* Evidencia Fotográfica / Adjunto de Ejecución */}
                <div className="mt-4">
                  <label className="text-xs font-bold text-gray-700 block mb-1.5 flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5 text-[#324354]" />
                    <span>Fotos o Evidencias de Ejecución (Máximo 3)</span>
                  </label>

                  <input
                    type="file"
                    ref={preventivoCameraInputRef}
                    accept="image/*"
                    capture="environment"
                    onChange={handlePreventivoPhotoSelect}
                    className="hidden"
                  />
                  <input
                    type="file"
                    ref={preventivoFileInputRef}
                    accept="image/*,application/pdf"
                    onChange={handlePreventivoPhotoSelect}
                    className="hidden"
                  />

                  <div className="flex items-center gap-2 mb-3 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setCamaraFotoDetalle('preventivo')}
                      className="px-3 py-1.5 bg-[#324354] text-white font-bold rounded-xl text-xs hover:bg-[#324354]/90 transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                    >
                      <Camera className="w-3.5 h-3.5 text-amber-400" />
                      <span>Tomar Foto</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => preventivoFileInputRef.current?.click()}
                      className="px-3 py-1.5 bg-slate-100 text-[#324354] font-bold rounded-xl text-xs hover:bg-slate-200 border border-slate-300 transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                    >
                      <ImageIcon className="w-3.5 h-3.5 text-[#7B8E90]" />
                      <span>Adjuntar Archivo / Foto</span>
                    </button>
                  </div>

                  {executingPreventivoForm.fotos && executingPreventivoForm.fotos.length > 0 && (
                    <div className="flex items-center gap-3 flex-wrap bg-[#F6F3EE] p-3 rounded-xl border border-[#e2ded5]">
                      {executingPreventivoForm.fotos.map((foto, idx) => (
                        <div key={idx} className="relative group/thumb rounded-xl overflow-hidden border-2 border-[#324354] w-16 h-16 shadow-2xs bg-white">
                          <img src={foto} alt={`Foto ejecución ${idx + 1}`} className="w-full h-full object-cover" />
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/thumb:opacity-100 transition-opacity flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => setAnnotatingPreventivoImage({ src: foto, index: idx })}
                              className="p-1 bg-amber-500 text-white rounded-full hover:bg-amber-600 transition-colors shadow-2xs cursor-pointer"
                              title="Señalar en rojo (Editar con anotador)"
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => pedirBorrarFoto(foto, () => {
                                setExecutingPreventivoForm(prev => prev ? ({
                                  ...prev,
                                  fotos: (prev.fotos || []).filter((_, i) => i !== idx)
                                }) : null);
                              })}
                              className="p-1 bg-rose-600 text-white rounded-full hover:bg-rose-700 transition-colors shadow-2xs cursor-pointer"
                              title="Eliminar foto"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Feedback Message */}
              {preventivoModalFeedback && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-bold flex items-center gap-2 animate-in fade-in">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{preventivoModalFeedback}</span>
                </div>
              )}

              </fieldset>

              {/* Actions Footer */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#e2ded5]">
                {detalleSoloLectura && (
                  <span className="mr-auto flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-slate-500">
                    <Eye className="w-4 h-4" /> Solo consulta (Planificador solo vista)
                  </span>
                )}
                <button
                  type="button"
                  disabled={savingPreventivoModal}
                  onClick={() => {
                    setExecutingPreventivo(null);
                    setExecutingPreventivoForm(null);
                  }}
                  className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl text-xs sm:text-sm cursor-pointer transition-all disabled:opacity-50"
                >
                  {detalleSoloLectura ? 'Cerrar' : 'Cancelar'}
                </button>
                {!detalleSoloLectura && <button
                  type="submit"
                  disabled={savingPreventivoModal}
                  className="flex items-center gap-2 px-6 py-2.5 bg-[#324354] hover:bg-[#324354]/90 text-white font-bold rounded-xl text-xs sm:text-sm cursor-pointer transition-all shadow-md disabled:opacity-50"
                >
                  {savingPreventivoModal ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Guardando...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Guardar y Cerrar</span>
                    </>
                  )}
                </button>}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Global Datalist for Searchable Machines Catalog */}
      <datalist id="maquinas-catalogo-options">
        {maquinasCatalogo.map(m => (
          <option 
            key={m.id} 
            value={`${m.codigo_equipo ? `[${m.codigo_equipo}] ` : ''}${m.nombre_equipo}`}
          >
            {m.planta ? `Planta: ${obtenerCodigoPlanta(m.planta)}` : ''} {m.marca ? `· ${m.marca}` : ''}
          </option>
        ))}
      </datalist>

      {/* Modal: View Maintenance Task Details (Ficha Técnica Completa) */}
      {viewingTask && (
        <div 
          className="fixed inset-0 z-[10000] flex items-stretch justify-center p-2 sm:p-3 bg-black/60 backdrop-blur-sm animate-in fade-in"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setViewingTask(null);
          }}
        >
          {/* Casi a pantalla completa (margen pequeño); en pantallas anchas, 2 columnas con scroll propio */}
          <div
            className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-5 w-full max-w-[1800px] h-full shadow-2xl border border-[#e2ded5] flex flex-col gap-3 sm:gap-4 relative overflow-y-auto lg:overflow-hidden"
            onMouseDown={(e) => e.stopPropagation()}
            onMouseUp={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header with Title, Code, Nomenclature & Active Status Toggle */}
            <div className="flex items-start justify-between border-b border-[#e2ded5] pb-3 shrink-0">
              <div className="flex flex-col gap-1 pr-2 sm:pr-4 min-w-0">
                <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap [&>*]:text-[11px] sm:[&>*]:text-xs">
                  <span className="px-2.5 py-1 bg-amber-50 font-mono font-bold text-amber-900 rounded-lg text-xs border border-amber-200" title="Código Único PMP">
                    {viewingTask.code || `PMP-${String(viewingTask.id).padStart(4, '0')}`}
                  </span>
                  <span className="px-2.5 py-1 bg-slate-100 font-mono font-bold text-slate-800 rounded-lg text-xs border border-slate-200" title="Nomenclatura Estándar">
                    {computeNomenclatura(viewingTask.planta, viewingTask.tipoIntervencion, viewingTask.durationMinutes, viewingTask.nomenclatura || viewingTask.code, viewingTask.frecuencia, viewingTask.ejecutor)}
                  </span>
                  <span className="px-2.5 py-1 bg-[#F6F3EE] rounded-lg border border-[#e2ded5] text-xs font-semibold text-gray-700 flex items-center gap-1.5">
                    <span className="font-bold text-[#324354]">{obtenerCodigoPlanta(viewingTask.planta)}</span>
                    <span className="text-gray-400">·</span>
                    <span>{viewingTask.planta}</span>
                  </span>

                  {/* Estado Activo / Inactivo Switch button */}
                  <button
                    type="button"
                    onClick={() => handleToggleTaskActive(viewingTask.id)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs ${
                      viewingTask.activo !== false
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 hover:bg-emerald-200'
                        : 'bg-gray-200 text-gray-700 border border-gray-300 hover:bg-gray-300'
                    }`}
                    title="Haz clic para cambiar estado Activo / Inactivo"
                  >
                    <span className={`w-2 h-2 rounded-full ${viewingTask.activo !== false ? 'bg-emerald-500' : 'bg-gray-500'}`} />
                    <span>{viewingTask.activo !== false ? 'Activo' : 'Inactivo'}</span>
                  </button>

                  {viewingTask.adelantada && (
                    <span className="px-2.5 py-1 bg-amber-50 border border-amber-200 text-amber-800 rounded-lg text-xs font-bold">
                      ⚡ Mantenimiento Adelantado
                    </span>
                  )}
                </div>
                <h3 className="text-base sm:text-xl font-black text-[#324354] leading-snug mt-1 break-words">
                  {viewingTask.title}
                </h3>
              </div>
              <button 
                type="button"
                onClick={() => setViewingTask(null)}
                className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-full transition-colors cursor-pointer shrink-0"
                title="Cerrar ventana"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body Content */}
            <div className="flex flex-col gap-4 lg:flex-1 lg:min-h-0 lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:overflow-hidden">
              {/* Technical Instructions Box (columna izquierda en pantallas anchas) */}
              <div className="bg-[#F6F3EE] p-4 sm:p-5 rounded-2xl border border-[#e2ded5] flex flex-col gap-2.5 lg:min-h-0 lg:overflow-y-auto">
                <h4 className="text-xs font-bold text-[#324354] uppercase tracking-wider flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-[#7B8E90]" />
                  <span>Procedimiento Técnico e Instrucciones de Mantenimiento</span>
                </h4>
                {viewingTask.detalle ? (
                  <div className="text-xs sm:text-sm text-gray-800 whitespace-pre-wrap leading-relaxed font-normal bg-white p-4 rounded-xl border border-gray-200/80 shadow-2xs">
                    {viewingTask.detalle}
                  </div>
                ) : (
                  <div className="text-xs text-gray-400 italic bg-white p-4 rounded-xl border border-gray-200/80">
                    Sin observaciones o instrucciones adicionales registradas en la base de datos.
                  </div>
                )}
              </div>

              {/* Columna derecha: parámetros, plantas y órdenes */}
              <div className="flex flex-col gap-4 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
              {/* Parameters Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 2xl:grid-cols-4 gap-3 text-xs">
                <div className="p-3 bg-white border border-gray-200 rounded-2xl flex flex-col gap-1">
                  <span className="text-gray-400 font-bold block text-[10px] uppercase">Máquinas y Equipos</span>
                  <div className="flex flex-wrap items-center gap-1.5 leading-snug">
                    {viewingTask.codigoMaquina && (
                      <span className="px-1.5 py-0.5 bg-[#324354]/10 text-[#324354] border border-[#324354]/20 rounded text-[10px] font-mono font-bold shrink-0">
                        {viewingTask.codigoMaquina}
                      </span>
                    )}
                    <strong className="text-[#324354] text-xs font-bold break-words leading-tight" title={viewingTask.maquina}>
                      {viewingTask.maquina}
                    </strong>
                  </div>
                </div>

                <div className="p-3 bg-white border border-gray-200 rounded-2xl flex flex-col justify-between">
                  <div>
                    <span className="text-gray-400 font-bold block text-[10px] uppercase mb-0.5">Frecuencia Base</span>
                    <strong className="text-blue-800 text-xs sm:text-sm font-bold block">
                      {viewingTask.frecuencia} días
                    </strong>
                  </div>
                  <span className="text-[10px] text-gray-400 mt-1">Periodicidad programada</span>
                </div>

                <div className="p-3 bg-white border border-gray-200 rounded-2xl flex flex-col justify-between">
                  <div>
                    <span className="text-gray-400 font-bold block text-[10px] uppercase mb-0.5">Contador (Días)</span>
                    <strong className={`text-xs sm:text-sm font-bold block ${
                      viewingTask.refFrecuencia >= viewingTask.frecuencia ? 'text-amber-700' : 'text-slate-700'
                    }`}>
                      {viewingTask.refFrecuencia} días
                    </strong>
                  </div>
                  <span className={`text-[10px] font-bold mt-1 ${
                    viewingTask.refFrecuencia >= viewingTask.frecuencia 
                      ? 'text-amber-800' 
                      : 'text-gray-400'
                  }`}>
                    {viewingTask.refFrecuencia >= viewingTask.frecuencia ? '✓ Exigible por ciclo' : 'En acumulación'}
                  </span>
                </div>

                <div className="p-3 bg-white border border-gray-200 rounded-2xl flex flex-col justify-between">
                  <div>
                    <span className="text-gray-400 font-bold block text-[10px] uppercase mb-0.5">Duración Estándar</span>
                    <strong className="text-[#324354] text-xs sm:text-sm font-bold block">
                      {viewingTask.durationMinutes}m ({viewingTask.durationHours.toFixed(1)}h)
                    </strong>
                  </div>
                  <span className="text-[10px] text-gray-400 mt-1">Tiempo de ejecución</span>
                </div>
              </div>

              {/* Planta / Especialidad y Técnicos Compatibles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 bg-white border border-gray-200 rounded-2xl flex flex-col gap-1.5">
                  <span className="text-gray-400 font-bold text-[10px] uppercase">Planta / Especialidad Asignada</span>
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                    {(() => {
                      const taskPlantas = viewingTask.plantas && viewingTask.plantas.length > 0 
                        ? viewingTask.plantas 
                        : parseTechPlantas(viewingTask.planta || viewingTask.especialidad, plantasNomenclatura);
                      const activeCount = plantasNomenclatura.filter(p => p.activo !== false).length;
                      const isAll = activeCount > 0 && taskPlantas.length >= activeCount;

                      if (isAll) {
                        return (
                          <span className="px-2.5 py-1 bg-[#324354] text-white text-xs font-bold rounded-lg inline-flex items-center gap-1.5">
                            <span>🌐</span>
                            <span>Todas las Plantas / Especialidades</span>
                          </span>
                        );
                      }

                      if (taskPlantas.length === 0) {
                        return <span className="text-gray-400 italic text-xs">Sin plantas asignadas</span>;
                      }

                      return taskPlantas.map(cod => {
                        const nom = plantasNomenclatura.find(pn => pn.codigo === cod);
                        return (
                          <span key={cod} className="px-2 py-1 bg-sky-50 border border-sky-200 text-sky-900 text-xs font-semibold rounded-lg flex items-center gap-1">
                            <strong className="font-bold text-[#324354]">{cod}</strong>
                            <span className="text-gray-600">· {nom?.nombre_oficial || cod}</span>
                          </span>
                        );
                      });
                    })()}
                  </div>
                </div>

                <div className="p-3.5 bg-white border border-gray-200 rounded-2xl flex flex-col justify-between">
                  <span className="text-gray-400 font-bold text-[10px] uppercase">Modalidad / Turno de Intervención</span>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="px-2.5 py-1 bg-slate-100 border border-slate-300 text-[#324354] font-bold text-xs rounded-lg font-mono">
                      {viewingTask.tipoIntervencion || 'NP'}
                    </span>
                    <span className="font-semibold text-xs text-[#324354]">
                      {getTurnoLabel(viewingTask.tipoIntervencion)}
                    </span>
                  </div>
                  <span className="text-[10px] text-gray-500 mt-1">
                    {(() => {
                      const t = (viewingTask.tipoIntervencion || '').toUpperCase();
                      if (t === 'NP') return 'Ejecución en Paro de Planta (No Producción - NP)';
                      if (t === 'PR') return 'Ejecución en horario habitual de Producción (PR)';
                      if (t === 'PRNP') return 'Aplica tanto en Producción como en Paro de Planta (PRNP)';
                      return 'Turno General';
                    })()}
                  </span>
                </div>
              </div>

              {/* Órdenes de Trabajo Generadas para este Plan */}
              {viewingTask && (() => {
                const orders = getOrdersForPmp(viewingTask);

                return (
                  <div className="p-4 bg-white border border-gray-200 rounded-2xl flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-[#324354] uppercase tracking-wider flex items-center gap-1.5">
                        <FileText className="w-4 h-4 text-[#7B8E90]" />
                        <span>Órdenes de Trabajo Creadas de este Plan</span>
                      </h4>
                      <span className="px-2.5 py-0.5 bg-blue-50 text-blue-800 border border-blue-200 rounded-full text-xs font-bold">
                        {orders.length} Orden(es)
                      </span>
                    </div>

                    {orders.length === 0 ? (
                      <div className="p-3 bg-[#F6F3EE] rounded-xl text-center text-xs text-gray-500">
                        Aún no se han generado órdenes de trabajo ejecutadas para este plan preventivo.
                      </div>
                    ) : (
                      <div className="divide-y divide-gray-100 border border-gray-200 rounded-2xl overflow-hidden max-h-72 lg:max-h-none overflow-y-auto">
                        {orders.map((ord, idx) => {
                          const category = ord.category || getHistoryRecordCategory(ord);
                          const codigoDisplay = ord.codigoDisplay || getHistoryRecordCode(ord, idx);
                          const estado = ord.estadoDisplay || ord['ESTADO'] || ord.estado || 'Pendiente';
                          const isComplete = estado.toLowerCase().includes('completad') || estado.toLowerCase().includes('resuelt') || estado.toLowerCase().includes('cerrad');
                          const isAtrasada = estado.toLowerCase().includes('atrasad');
                          const isIncomplete = estado.toLowerCase().includes('incomplet');
                          const fechaCreada = ord.fechaCreada || ord['FECHA DE APERTURA'] || ord.fecha_apertura || (ord.created_at ? ord.created_at.slice(0, 10) : 'Sin fecha');
                          const tecnicoNombre = ord.tecnicoNombre || ord['TECNICO'] || ord.tecnico_asignado || 'Sin asignar';

                          return (
                            <div
                              key={ord.id || idx}
                              onClick={() => {
                                handleOpenHistoryRowDetail({ ...ord, codigoDisplay, category, 'TECNICO': tecnicoNombre, 'ESTADO': estado });
                              }}
                              className="p-3 bg-white hover:bg-amber-50/50 transition-colors flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-3 cursor-pointer group"
                              title="Haz clic para ver la orden completa"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="px-2 py-1 bg-sky-50 text-sky-800 border border-sky-200 font-mono font-bold rounded text-[11px] shrink-0">
                                  {codigoDisplay}
                                </span>
                                <div className="flex flex-col gap-0.5 min-w-0">
                                  <span className="font-bold text-xs text-[#324354] group-hover:text-blue-900 truncate">
                                    {ord['Título'] || ord.titulo || viewingTask.title}
                                  </span>
                                  <div className="text-[11px] text-gray-500 flex items-center gap-2 flex-wrap">
                                    <span>📅 Creada: <strong>{formatFechaDDMMAAAA(fechaCreada) || fechaCreada}</strong></span>
                                    <span>👤 Técnico: <strong>{tecnicoNombre}</strong></span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center justify-between sm:justify-start gap-2 shrink-0">
                                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${
                                  isComplete ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                                  isAtrasada ? 'bg-rose-50 text-rose-700 border-rose-200' :
                                  isIncomplete ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-amber-50 text-amber-700 border-amber-200'
                                }`}>
                                  {isComplete ? '✅ Completado' : isAtrasada ? '🚨 Atrasada' : isIncomplete ? '⚠️ Incompleto' : '⏳ Pendiente'}
                                </span>
                                <button
                                  type="button"
                                  className="px-2 py-1 bg-gray-100 group-hover:bg-[#324354] group-hover:text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
                                >
                                  Ver Detalle
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Feedback Toast / Alert when Force Task is triggered */}
              {forceTaskFeedback && (
                <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-2xl text-xs font-bold flex items-center justify-between gap-2 shadow-xs animate-in fade-in">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    <span>{forceTaskFeedback}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setViewingTask(null);
                      setActiveTab('planificador');
                    }}
                    className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-[11px] font-bold cursor-pointer transition-all shrink-0"
                  >
                    Ir al Planificador →
                  </button>
                </div>
              )}
              </div>
            </div>

            {/* Modal Actions - Fixed at Bottom */}
            <div className="shrink-0 pt-3 border-t border-[#e2ded5] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sticky bottom-0 bg-white -mb-4 pb-4 sm:-mb-5 sm:pb-5 lg:static lg:m-0 lg:pb-0 z-10">
              <div className="grid grid-cols-2 sm:flex items-center gap-2 [&>button]:justify-center">
                <button
                  type="button"
                  disabled={forcingTaskId === viewingTask.id}
                  onClick={() => handleForceTask(viewingTask)}
                  className="flex items-center gap-1.5 px-3 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs cursor-pointer transition-all shadow-xs disabled:opacity-50 shrink-0"
                  title="Genera y activa la orden de trabajo de este mantenimiento inmediatamente en el planificador semanal"
                >
                  {forcingTaskId === viewingTask.id ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Forzando...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5 text-amber-200" />
                      <span>Forzar Mantenimiento</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setDeletingTaskConfirm(viewingTask)}
                  className="flex items-center gap-1.5 px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold rounded-xl text-xs cursor-pointer transition-all shrink-0"
                  title="Eliminar este mantenimiento preventivo de la base de datos"
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                  <span>Eliminar</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:flex items-center gap-2 [&>button]:justify-center">
                <button
                  type="button"
                  onClick={() => setViewingTask(null)}
                  className="px-3.5 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl text-xs cursor-pointer transition-all shrink-0"
                >
                  Cerrar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const taskToEdit = viewingTask;
                    setViewingTask(null);
                    handleOpenEditTask(taskToEdit);
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-[#324354] hover:bg-[#324354]/90 text-white font-bold rounded-xl text-xs cursor-pointer transition-all shadow-xs shrink-0"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Editar Estándar</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirmación de Eliminación de Mantenimiento Base */}
      {deletingTaskConfirm && (
        <div className="fixed inset-0 z-[10001] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-md w-full shadow-2xl border border-red-200 flex flex-col gap-4 my-auto">
            <div className="flex items-center gap-3 text-red-600">
              <div className="p-3 bg-red-100 rounded-2xl shrink-0">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h4 className="font-bold text-base text-gray-900">¿Eliminar Mantenimiento?</h4>
                <p className="text-xs text-gray-500">Confirmación requerida</p>
              </div>
            </div>
            <p className="text-xs text-gray-700 bg-gray-50 p-3.5 rounded-xl border border-gray-200 leading-relaxed">
              ¿Estás seguro de que deseas eliminar permanentemente el estándar preventivo{' '}
              <strong className="text-red-700 font-mono font-bold">[{deletingTaskConfirm.code}] {deletingTaskConfirm.title}</strong>? Esta acción lo borrará de Supabase y no se podrá deshacer.
            </p>
            <div className="flex items-center gap-2 justify-end pt-1">
              <button
                type="button"
                onClick={() => setDeletingTaskConfirm(null)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl text-xs cursor-pointer transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  const taskId = deletingTaskConfirm.id;
                  setDeletingTaskConfirm(null);
                  setViewingTask(null);
                  await handleDeleteTask(taskId);
                }}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-xs cursor-pointer transition-colors shadow-xs"
              >
                Sí, Eliminar Mantenimiento
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Detalle Completo de Historial OT */}
      {viewingHistoryRecord && (
        <div 
          className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-4 pt-16 sm:pt-20 pb-6 bg-black/60 backdrop-blur-sm animate-in fade-in"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setViewingHistoryRecord(null);
          }}
        >
          <div 
            className="bg-white rounded-3xl p-5 sm:p-6 max-w-2xl w-full shadow-2xl border border-[#e2ded5] max-h-[90vh] flex flex-col gap-4 relative my-auto overflow-hidden"
            onMouseDown={(e) => e.stopPropagation()}
            onMouseUp={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header with Title, Code & Badges */}
            <div className="flex items-start justify-between border-b border-[#e2ded5] pb-3 shrink-0">
              <div className="flex flex-col gap-1 pr-4">
                <div className="flex items-center gap-2 flex-wrap">
                  {/* Código Badge */}
                  <span className="px-2.5 py-1 bg-amber-50 font-mono font-bold text-amber-900 rounded-lg text-xs border border-amber-200">
                    {viewingHistoryRecord.codigo || viewingHistoryRecord['CODIGO'] || 'REGISTRO OT'}
                  </span>
                  
                  {/* Origen Badge */}
                  <span className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                    (viewingHistoryRecord.tipo || viewingHistoryRecord.TIPO || viewingHistoryRecord.origen || '').toUpperCase().includes('TPM') 
                      ? 'bg-purple-50 text-purple-800 border-purple-200' 
                      : (viewingHistoryRecord.tipo || viewingHistoryRecord.TIPO || viewingHistoryRecord.origen || '').toUpperCase().includes('CORRECTIV')
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-sky-50 text-sky-800 border-sky-200'
                  }`}>
                    {viewingHistoryRecord.tipo || viewingHistoryRecord.TIPO || viewingHistoryRecord.origen || 'Mantenimiento'}
                  </span>

                  {/* Estado Badge */}
                  <span className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                    (viewingHistoryRecord.ESTADO || viewingHistoryRecord.estado || '').toLowerCase().includes('completad') || (viewingHistoryRecord.ESTADO || viewingHistoryRecord.estado || '').toLowerCase().includes('resuelt') || (viewingHistoryRecord.ESTADO || viewingHistoryRecord.estado || '').toLowerCase().includes('cerrad')
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : (viewingHistoryRecord.ESTADO || viewingHistoryRecord.estado || '').toLowerCase().includes('incomplet')
                      ? 'bg-rose-50 text-rose-800 border-rose-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}>
                    {(viewingHistoryRecord.ESTADO || viewingHistoryRecord.estado || '').toLowerCase().includes('completad') || (viewingHistoryRecord.ESTADO || viewingHistoryRecord.estado || '').toLowerCase().includes('resuelt') || (viewingHistoryRecord.ESTADO || viewingHistoryRecord.estado || '').toLowerCase().includes('cerrad') ? '✅ Completado' : (viewingHistoryRecord.ESTADO || viewingHistoryRecord.estado || '').toLowerCase().includes('incomplet') ? '⚠️ Incompleto' : '⏳ Pendiente'}
                  </span>
                </div>
                <h3 className="text-lg sm:text-xl font-black text-[#324354] leading-snug mt-1">
                  {viewingHistoryRecord['Título'] || viewingHistoryRecord.titulo || viewingHistoryRecord.descripcion_que || 'Detalle de Orden de Trabajo'}
                </h3>
              </div>
              <button 
                type="button"
                onClick={() => setViewingHistoryRecord(null)}
                className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-full transition-colors cursor-pointer shrink-0"
                title="Cerrar ventana"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Content */}
            <div className="flex-1 overflow-y-auto pr-1 flex flex-col gap-4">
              {/* Technical Observations / Comments */}
              <div className="bg-[#F6F3EE] p-4 rounded-2xl border border-[#e2ded5] flex flex-col gap-2">
                <h4 className="text-xs font-bold text-[#324354] uppercase tracking-wider flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-[#7B8E90]" />
                  <span>Observaciones y Comentarios de Ejecución</span>
                </h4>
                {viewingHistoryRecord['COMENTARIO DE EJECUCION'] || viewingHistoryRecord.accion_realizada || viewingHistoryRecord.comentarios_ejecucion || viewingHistoryRecord.accion_inmediata || viewingHistoryRecord.accion_tomada ? (
                  <div className="text-xs sm:text-sm text-gray-800 whitespace-pre-wrap leading-relaxed font-normal bg-white p-3.5 rounded-xl border border-gray-200/80 shadow-2xs">
                    {viewingHistoryRecord['COMENTARIO DE EJECUCION'] || viewingHistoryRecord.accion_realizada || viewingHistoryRecord.comentarios_ejecucion || viewingHistoryRecord.accion_inmediata || viewingHistoryRecord.accion_tomada}
                  </div>
                ) : (
                  <div className="text-xs text-gray-400 italic bg-white p-3.5 rounded-xl border border-gray-200/80">
                    Sin observaciones o comentarios de ejecución registrados.
                  </div>
                )}
              </div>

              {/* Grid 1: Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {/* Técnico Responsable */}
                <div className="p-3 bg-white border border-gray-200 rounded-2xl flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400 font-bold block text-[10px] uppercase">Técnico Responsable</span>
                    {saveFeedback[`hist_tech_${viewingHistoryRecord.codigo || viewingHistoryRecord['CODIGO'] || viewingHistoryRecord.id}`] && (
                      <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-0.5 animate-pulse">
                        ✓ Asignado con éxito
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-full bg-[#324354] text-white flex items-center justify-center font-bold text-xs shrink-0">
                      👤
                    </div>
                    <select
                      value={
                        (() => {
                          const tName = viewingHistoryRecord['TECNICO'] || viewingHistoryRecord.tecnico_asignado || viewingHistoryRecord.tecnico_nombre || 'Sin asignar';
                          const isUn = !tName || tName.toLowerCase().includes('sin asignar') || tName.toLowerCase().includes('por asignar');
                          return isUn ? 'Sin asignar' : tName;
                        })()
                      }
                      onChange={(e) => {
                        const selectedName = e.target.value;
                        const matched = technicians.find(t => t.name === selectedName);
                        handleAssignTechToHistoryRecord(viewingHistoryRecord, selectedName, matched ? matched.id : null);
                      }}
                      className="w-full px-2.5 py-1.5 bg-[#F6F3EE] rounded-xl border border-[#e2ded5] text-xs font-bold text-[#324354] focus:outline-none focus:border-[#324354] transition-all cursor-pointer"
                    >
                      <option value="Sin asignar">⚠️ Sin asignar</option>
                      {technicians
                        .filter(t => t.id !== 9999 && t.name)
                        .map(t => (
                          <option key={t.id} value={t.name}>
                            👤 {t.name} ({getTurnoLabel(t.turno)})
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                {/* Máquinas y Equipos */}
                <div className="p-3 bg-white border border-gray-200 rounded-2xl flex flex-col gap-1">
                  <span className="text-gray-400 font-bold block text-[10px] uppercase">Máquina / Equipo</span>
                  {(() => {
                    const { code, name } = resolveHistoryRowMachine(viewingHistoryRecord, maquinasCatalogo);
                    return (
                      <div className="flex flex-wrap items-center gap-1.5 leading-snug">
                        {code && (
                          <span className="px-1.5 py-0.5 bg-[#324354]/10 text-[#324354] border border-[#324354]/20 rounded text-[10px] font-mono font-bold shrink-0">
                            {code}
                          </span>
                        )}
                        <strong className="text-[#324354] text-xs font-bold break-words leading-tight">
                          {name}
                        </strong>
                      </div>
                    );
                  })()}
                </div>

                {/* Planta */}
                <div className="p-3 bg-white border border-gray-200 rounded-2xl flex flex-col justify-between">
                  <div>
                    <span className="text-gray-400 font-bold block text-[10px] uppercase mb-0.5">Planta / Especialidad</span>
                    <strong className="text-[#324354] text-xs font-bold block">
                      {viewingHistoryRecord.planta || viewingHistoryRecord.planta_nombre || viewingHistoryRecord.especialidad || 'Todas las Plantas'}
                    </strong>
                  </div>
                  <span className="text-[10px] text-gray-400 mt-1">Ubicación operativa</span>
                </div>

                {/* Prioridad / Turno */}
                <div className="p-3 bg-white border border-gray-200 rounded-2xl flex flex-col justify-between">
                  <div>
                    <span className="text-gray-400 font-bold block text-[10px] uppercase mb-0.5">Prioridad / Turno</span>
                    <strong className="text-[#324354] text-xs font-bold block">
                      {viewingHistoryRecord.prioridad ? `Prioridad ${viewingHistoryRecord.prioridad}` : viewingHistoryRecord.turno ? `Turno ${viewingHistoryRecord.turno}` : 'Estándar'}
                    </strong>
                  </div>
                  <span className="text-[10px] text-gray-400 mt-1">Clasificación operativa</span>
                </div>

                {/* Fecha Apertura */}
                <div className="p-3 bg-white border border-gray-200 rounded-2xl flex flex-col justify-between">
                  <div>
                    <span className="text-gray-400 font-bold block text-[10px] uppercase mb-0.5">Fecha Apertura</span>
                    <strong className="text-slate-800 text-xs font-bold block">
                      {formatFechaDDMMAAAA(viewingHistoryRecord['FECHA DE APERTURA'] || viewingHistoryRecord.fecha_apertura || viewingHistoryRecord.created_at)}
                    </strong>
                  </div>
                  <span className="text-[10px] text-gray-400 mt-1">Creación / Registro</span>
                </div>

                {/* Fecha Cierre */}
                <div className="p-3 bg-white border border-gray-200 rounded-2xl flex flex-col justify-between">
                  <div>
                    <span className="text-gray-400 font-bold block text-[10px] uppercase mb-0.5">Fecha Cierre</span>
                    <strong className="text-emerald-800 text-xs font-bold block">
                      {formatFechaDDMMAAAA(viewingHistoryRecord['FECHA DE CIERRE'] || viewingHistoryRecord.fecha_cierre) || 'En Proceso / Pendiente'}
                    </strong>
                  </div>
                  <span className="text-[10px] text-gray-400 mt-1">Finalización de orden</span>
                </div>
              </div>

              {/* Evidencias Fotográficas */}
              {((viewingHistoryRecord.fotos && viewingHistoryRecord.fotos.length > 0) || (viewingHistoryRecord.fotos_solucion && viewingHistoryRecord.fotos_solucion.length > 0)) && (
                <div className="p-4 bg-white border border-gray-200 rounded-2xl flex flex-col gap-2">
                  <span className="text-gray-400 font-bold text-[10px] uppercase">Evidencias Fotográficas</span>
                  <div className="grid grid-cols-3 gap-2">
                    {[...(viewingHistoryRecord.fotos || []), ...(viewingHistoryRecord.fotos_solucion || [])].map((imgUrl, i) => (
                      <a key={i} href={imgUrl} target="_blank" rel="noopener noreferrer" className="aspect-square rounded-xl overflow-hidden border border-gray-200 hover:opacity-90">
                        <img src={imgUrl} alt={`Evidencia ${i + 1}`} className="w-full h-full object-cover" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Actions - Fixed at Bottom */}
            <div className="shrink-0 pt-3 border-t border-[#e2ded5] flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  const targetRecord = viewingHistoryRecord;
                  setViewingHistoryRecord(null);
                  handleOpenHistoryRowDetail(targetRecord);
                }}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl text-xs cursor-pointer transition-all shadow-xs flex items-center gap-1.5"
                title="Abrir formulario completo para modificar o gestionar esta orden"
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>Editar / Gestionar Orden</span>
              </button>
              <button
                type="button"
                onClick={() => setViewingHistoryRecord(null)}
                className="px-5 py-2 bg-[#324354] hover:bg-[#324354]/90 text-white font-bold rounded-xl text-xs cursor-pointer transition-all shadow-xs"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Ficha Técnica de Máquinas y Equipos (consulta y edición en la misma ventana) */}
      {selectedMachineModal && (
        <div
          className="fixed inset-0 z-[9998] flex items-stretch justify-center p-2 sm:p-3 bg-black/60 backdrop-blur-sm animate-in fade-in"
          onMouseDown={(e) => {
            // En modo edición el clic en el fondo no cierra, para no perder cambios
            if (e.target === e.currentTarget && !editandoFicha) {
              setSelectedMachineModal(null);
            }
          }}
        >
          <div
            className={`bg-white rounded-2xl sm:rounded-3xl max-w-[1800px] w-full h-full shadow-2xl border flex flex-col overflow-hidden relative animate-in zoom-in-95 duration-200 ${
              editandoFicha ? 'border-2 border-amber-500 ring-4 ring-amber-100' : 'border-[#e2ded5]'
            }`}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Hidden File Inputs for Machine Photos & Camera (modo edición) */}
            {editandoFicha && (
              <>
                <input type="file" ref={machineFileInputRef} accept="image/*,.pdf,.doc,.docx" multiple onChange={handleMachinePhotoUpload} className="hidden" />
                <input type="file" ref={machineCameraInputRef} accept="image/*" capture="environment" onChange={handleMachinePhotoUpload} className="hidden" />
              </>
            )}

            {/* Fixed Header */}
            <div className="px-6 py-4 sm:px-8 sm:py-5 border-b border-[#e2ded5] bg-white shrink-0 flex items-start justify-between gap-4">
              <div className="flex flex-col gap-1.5 min-w-0 pr-2 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  {editandoFicha && (
                    <span className="px-2.5 py-1 text-xs font-black uppercase text-amber-800 bg-amber-100 border border-amber-300 rounded-md">
                      Modo edición
                    </span>
                  )}
                  {selectedMachineModal.codigo_equipo && (
                    <span className="px-2.5 py-1 bg-slate-100 font-mono font-bold text-slate-800 rounded-lg text-xs border border-slate-200">
                      {selectedMachineModal.codigo_equipo}
                    </span>
                  )}
                  {selectedMachineModal.activo_fijo && (
                    <span className="px-2 py-0.5 bg-gray-100 font-mono text-gray-600 rounded-md text-[11px]">
                      AF: {selectedMachineModal.activo_fijo}
                    </span>
                  )}
                  <span className="px-2.5 py-1 bg-[#F6F3EE] rounded-lg border border-[#e2ded5] text-xs font-semibold text-gray-700">
                    {selectedMachineModal.planta || 'Sin planta'}
                  </span>
                  {selectedMachineModal.proceso && (
                    <span className="text-xs text-gray-500">
                      · {selectedMachineModal.proceso}
                    </span>
                  )}
                </div>
                {editandoFicha ? (
                  <div className="flex flex-col gap-1.5">
                    <input
                      type="text"
                      value={machineFormData.nombre_equipo}
                      onChange={setCampoFicha('nombre_equipo')}
                      placeholder="Nombre oficial del equipo / máquina *"
                      className="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg text-lg sm:text-xl font-black text-[#324354] focus:outline-none focus:ring-2 focus:ring-amber-200"
                    />
                    <input
                      type="text"
                      value={machineFormData.nombre_alterno}
                      onChange={setCampoFicha('nombre_alterno')}
                      placeholder="Nombre alterno / alias"
                      className="w-full px-3 py-1.5 bg-white border border-amber-300 rounded-lg text-xs italic text-gray-600 focus:outline-none focus:ring-2 focus:ring-amber-200"
                    />
                  </div>
                ) : (
                  <>
                    <h3 className="text-xl sm:text-2xl font-black text-[#324354] leading-tight break-words">
                      {selectedMachineModal.nombre_equipo}
                    </h3>
                    {selectedMachineModal.nombre_alterno && (
                      <p className="text-xs text-gray-500 italic break-words">
                        Nombre Alterno: {selectedMachineModal.nombre_alterno}
                      </p>
                    )}
                  </>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {!editandoFicha && (
                  <button
                    type="button"
                    onClick={() => descargarHojaDeVidaEquipo({
                      maquina: selectedMachineModal,
                      codigoPlanta: obtenerCodigoPlanta(selectedMachineModal.planta, plantasNomenclatura),
                      rutinasPmp: getPmpForMachine(selectedMachineModal),
                      intervenciones: getInterventionsForMachine(selectedMachineModal)
                    })}
                    title="Descargar en PDF la hoja de vida: datos del equipo, rutinas PMP, mantenimiento autónomo, puestas a punto e historial"
                    className="px-3.5 py-2 bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-600 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Hoja de vida PDF</span>
                  </button>
                )}
                <button
                  onClick={() => setSelectedMachineModal(null)}
                  className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-full transition-colors cursor-pointer"
                  title={editandoFicha ? 'Cerrar sin guardar' : 'Cerrar ventana'}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="px-6 py-6 sm:px-8 sm:py-6 overflow-y-auto flex-1 flex flex-col gap-6">
              {/* Photo + General Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Photo Box */}
                <div className={`md:col-span-1 rounded-2xl border p-3 flex flex-col items-center justify-center min-h-[160px] gap-2 ${editandoFicha ? 'bg-amber-50/40 border-amber-200' : 'bg-[#F6F3EE] border-gray-200'}`}>
                  {editandoFicha ? (
                    // Fotos y adjuntos editables: hasta 5, la primera es la principal
                    <div className="w-full flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-gray-500 uppercase">Fotos y adjuntos</span>
                        <span className="text-[10px] font-bold text-gray-500">{currentMachinePhotos.length}/5</span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {currentMachinePhotos.map((photoUrl, idx) => {
                          const esDoc = /\.(pdf|docx?)($|\?)/i.test(photoUrl);
                          return (
                            <div key={idx} className={`relative group h-16 rounded-lg overflow-hidden border-2 bg-white flex items-center justify-center ${idx === 0 ? 'border-[#324354]' : 'border-gray-200'}`}>
                              {esDoc ? <File className="w-5 h-5 text-[#7B8E90]" /> : <img src={photoUrl} alt={`Adjunto ${idx + 1}`} className="w-full h-full object-cover" />}
                              {idx === 0 && (
                                <span className="absolute top-0.5 left-0.5 bg-[#324354] text-white text-[8px] font-black px-1 rounded flex items-center gap-0.5">
                                  <Star className="w-2 h-2 fill-amber-300 text-amber-300" />
                                </span>
                              )}
                              <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1">
                                <button type="button" onClick={() => setZoomMachineImage(photoUrl)} className="p-1 bg-white/90 rounded text-gray-800" title="Ver / Ampliar"><Eye className="w-3 h-3" /></button>
                                {idx > 0 && (
                                  <button type="button" onClick={() => handleSetPrimaryMachinePhoto(idx)} className="p-1 bg-amber-500 rounded text-slate-950" title="Definir como foto principal"><Star className="w-3 h-3" /></button>
                                )}
                                <button type="button" onClick={() => handleRemoveMachinePhoto(idx)} className="p-1 bg-rose-600 rounded text-white" title="Eliminar adjunto"><Trash2 className="w-3 h-3" /></button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => machineFileInputRef.current?.click()}
                          disabled={uploadingMachinePhoto || currentMachinePhotos.length >= 5}
                          className="flex-1 px-2 py-1.5 bg-[#324354] hover:bg-[#324354]/90 text-white rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {uploadingMachinePhoto ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                          <span>Adjuntar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowMachineLiveCamera(true)}
                          disabled={uploadingMachinePhoto || currentMachinePhotos.length >= 5}
                          className="flex-1 px-2 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <Camera className="w-3 h-3" />
                          <span>Tomar foto</span>
                        </button>
                      </div>
                    </div>
                  ) : (() => {
                    const photos = getMachinePhotosList(selectedMachineModal.fotos);
                    if (photos.length === 0) {
                      return (
                        <div className="text-center text-gray-400 py-6">
                          <Cpu className="w-12 h-12 mx-auto mb-1 opacity-30" />
                          <span className="text-xs">Sin fotografía registrada</span>
                        </div>
                      );
                    }
                    return (
                      <div className="w-full flex flex-col items-center gap-2">
                        <div className="relative group cursor-zoom-in w-full flex items-center justify-center">
                          <img
                            src={photos[0]}
                            alt={selectedMachineModal.nombre_equipo}
                            onClick={() => setZoomMachineImage(photos[0])}
                            className="max-h-48 w-full object-contain rounded-xl shadow-xs group-hover:scale-105 transition-transform"
                          />
                          <div className="absolute bottom-2 right-2 bg-black/60 text-white text-[10px] px-2 py-0.5 rounded backdrop-blur-xs">
                            Clic para ampliar
                          </div>
                        </div>

                        {/* Additional Thumbnails Strip if > 1 photo/file */}
                        {photos.length > 1 && (
                          <div className="flex items-center gap-1.5 overflow-x-auto w-full pt-1 pb-0.5 justify-center">
                            {photos.map((pUrl, pIdx) => {
                              const isPdf = pUrl.toLowerCase().includes('.pdf');
                              const isDoc = pUrl.toLowerCase().includes('.doc');
                              return (
                                <button
                                  key={pIdx}
                                  type="button"
                                  onClick={() => setZoomMachineImage(pUrl)}
                                  className="w-10 h-10 rounded-lg overflow-hidden border border-gray-300 hover:border-[#324354] shrink-0 bg-white flex items-center justify-center shadow-2xs transition-all hover:scale-105 cursor-pointer"
                                  title={`Ver adjunto ${pIdx + 1}`}
                                >
                                  {isPdf || isDoc ? (
                                    <File className="w-4 h-4 text-[#7B8E90]" />
                                  ) : (
                                    <img src={pUrl} alt={`Foto ${pIdx + 1}`} className="w-full h-full object-cover" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>

                {/* General Info */}
                <div className="md:col-span-2 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs content-start">
                  {editandoFicha && fichaTexto('Código de equipo', 'codigo_equipo')}
                  {editandoFicha && fichaTexto('Activo fijo (SAP)', 'activo_fijo')}
                  {editandoFicha && fichaCaja('Planta', null, (
                    <select value={normalizarPlanta(machineFormData.planta, plantasNomenclatura)} onChange={setCampoFicha('planta')} className={fichaInputCls}>
                      {plantasNomenclatura.filter(p => p.activo !== false).map(p => (
                        <option key={p.codigo} value={p.nombre_oficial}>{p.codigo} - {p.nombre_oficial}</option>
                      ))}
                    </select>
                  ))}
                  {editandoFicha && fichaTexto('Proceso / Sección', 'proceso')}
                  {fichaTexto('Marca', 'marca', { vacio: 'N/A' })}
                  {fichaTexto('Modelo', 'modelo', { vacio: 'N/A' })}
                  {fichaTexto('Tipo', 'tipo', { vacio: 'N/A' })}
                  {fichaCaja('Criticidad', <div className="mt-0.5">{renderMachineCriticidad(selectedMachineModal.criticidad)}</div>, (
                    <select value={machineFormData.criticidad} onChange={setCampoFicha('criticidad')} className={fichaInputCls}>
                      <option value="">Sin clasificar</option>
                      <option value="A">A · Alta (Crítico)</option>
                      <option value="B">B · Media (Moderado)</option>
                      <option value="C">C · Baja (Bajo impacto)</option>
                    </select>
                  ))}
                  {fichaCaja('Estado', <div className="mt-0.5">{renderMachineEstado(selectedMachineModal.estado)}</div>, (
                    <select value={machineFormData.estado} onChange={setCampoFicha('estado')} className={fichaInputCls}>
                      <option value="ACTIVO">ACTIVO</option>
                      <option value="INACTIVO">INACTIVO</option>
                      <option value="DE BAJA / OBSOLETO">DE BAJA / OBSOLETO</option>
                    </select>
                  ))}
                  {fichaCaja('Clasificación', fichaValor(selectedMachineModal.clasificacion ? `Clase ${selectedMachineModal.clasificacion}` : null, 'Ninguna'), (
                    <select value={machineFormData.clasificacion} onChange={setCampoFicha('clasificacion')} className={fichaInputCls}>
                      <option value="">Ninguna</option>
                      <option value="A">Clase A</option>
                      <option value="B">Clase B</option>
                      <option value="C">Clase C</option>
                    </select>
                  ))}
                  {fichaTexto('Ubicación / Bodega', 'bodega', { vacio: 'General', clase: editandoFicha ? '' : 'sm:col-span-2' })}
                </div>
              </div>

              {/* Technical Specifications */}
              <div className={`p-4.5 rounded-2xl border flex flex-col gap-2 ${editandoFicha ? 'bg-amber-50/40 border-amber-200' : 'bg-[#F6F3EE] border-gray-200'}`}>
                <h4 className="text-xs font-bold text-[#324354] uppercase tracking-wider flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-[#7B8E90]" />
                  <span>Especificaciones y Características Técnicas</span>
                </h4>
                {editandoFicha ? (
                  <textarea
                    value={machineFormData.caracteristicas}
                    onChange={setCampoFicha('caracteristicas')}
                    rows={4}
                    placeholder="Voltaje, amperaje, capacidad, tipo de aceite, dimensiones, tolerancias..."
                    className="w-full p-3 bg-white border border-amber-300 rounded-xl text-xs sm:text-sm text-[#324354] focus:outline-none focus:ring-2 focus:ring-amber-200"
                  />
                ) : (
                  <div className="text-xs sm:text-sm text-gray-800 bg-white p-4 rounded-xl border border-gray-200 whitespace-pre-wrap leading-relaxed">
                    {selectedMachineModal.caracteristicas || 'No hay especificaciones técnicas detalladas registradas en el catálogo.'}
                  </div>
                )}
              </div>

              {/* Financial & Purchase Info */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
                {fichaTexto('Fecha de Compra', 'fecha_compra', { tipo: 'date', vacio: 'Sin fecha', fondo: 'bg-white' })}
                {fichaTexto('Fecha Instalación', 'fecha_instalacion', { tipo: 'date', vacio: 'Sin fecha', fondo: 'bg-white' })}
                {fichaTexto('Valor de Compra', 'valor_compra', { tipo: 'number', vista: fichaValor(formatCOP(selectedMachineModal.valor_compra)), fondo: 'bg-white' })}
                {fichaTexto('Valor de Reposición', 'valor_nuevo', { tipo: 'number', vista: fichaValor(selectedMachineModal.valor_nuevo ? formatCOP(selectedMachineModal.valor_nuevo) : null), fondo: 'bg-white' })}
                {fichaTexto('Factura', 'factura', { fondo: 'bg-white' })}
              </div>

              {/* Provider Info */}
              <div className="flex flex-col gap-2">
                <h4 className="text-xs font-bold text-[#324354] uppercase tracking-wider">
                  Proveedor / Servicio Técnico
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  {fichaTexto('Proveedor', 'proveedor_nombre', { fondo: 'bg-slate-50' })}
                  {fichaTexto('Contacto', 'proveedor_contacto', { fondo: 'bg-slate-50' })}
                  {fichaTexto('Teléfono / Celular', 'proveedor_telefono', { fondo: 'bg-slate-50' })}
                  {fichaTexto('Email', 'proveedor_email', { tipo: 'email', fondo: 'bg-slate-50' })}
                </div>
              </div>

              {/* Documentación y notas */}
              <div className="flex flex-col gap-2">
                <h4 className="text-xs font-bold text-[#324354] uppercase tracking-wider flex items-center gap-1.5">
                  <File className="w-4 h-4 text-[#7B8E90]" />
                  <span>Documentación y Notas</span>
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  {fichaTexto('Planos técnicos (URL)', 'planos', { vista: fichaEnlace(selectedMachineModal.planos), fondo: 'bg-white' })}
                  {fichaTexto('Manuales (URL)', 'manuales', { vista: fichaEnlace(selectedMachineModal.manuales), fondo: 'bg-white' })}
                  {fichaTexto('Estándares (URL)', 'estandares', { vista: fichaEnlace(selectedMachineModal.estandares), fondo: 'bg-white' })}
                </div>
                {fichaCaja('Notas y observaciones', (
                  <p className="text-xs text-[#324354] whitespace-pre-wrap">{selectedMachineModal.notas || 'Sin notas registradas.'}</p>
                ), (
                  <textarea value={machineFormData.notas} onChange={setCampoFicha('notas')} rows={3} className={fichaInputCls} />
                ), 'bg-white')}
              </div>

              {/* Otros datos de la base que no tienen caja propia (fechas de registro, columnas nuevas…) */}
              {(() => {
                const conCaja = new Set(['id', 'fotos', ...Object.keys(machineFormData)]);
                const otros = Object.entries(selectedMachineModal).filter(([k, v]) => !conCaja.has(k) && v !== null && v !== undefined && String(v).trim() !== '');
                if (otros.length === 0) return null;
                const etiqueta = (k: string) => k.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
                const valor = (v: any) => {
                  if (typeof v === 'object') return JSON.stringify(v);
                  const s = String(v);
                  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
                    const d = new Date(s);
                    if (!isNaN(d.getTime())) return d.toLocaleString('es-CO');
                  }
                  return s;
                };
                return (
                  <div className="flex flex-col gap-2">
                    <h4 className="text-xs font-bold text-[#324354] uppercase tracking-wider">Otros datos registrados</h4>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      {otros.map(([k, v]) => (
                        <div key={k} className="p-3 bg-white rounded-xl border border-gray-200 min-w-0">
                          <span className="text-gray-400 font-bold block text-[10px] uppercase mb-0.5">{etiqueta(k)}</span>
                          <strong className="text-[#324354] text-xs block break-words">{valor(v)}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* Linked PMP Preventative Routines */}
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-[#324354] uppercase tracking-wider flex items-center gap-1.5">
                    <Wrench className="w-4 h-4 text-[#7B8E90]" />
                    <span>Planes Preventivos Vinculados a este Equipo</span>
                  </h4>
                  <span className="px-2.5 py-0.5 bg-blue-50 text-blue-800 border border-blue-200 rounded-full text-xs font-bold">
                    {getPmpForMachine(selectedMachineModal).length} Rutina(s)
                  </span>
                </div>

                {getPmpForMachine(selectedMachineModal).length === 0 ? (
                  <div className="p-4 bg-[#F6F3EE] rounded-xl text-center text-xs text-gray-500">
                    No hay rutinas de mantenimiento preventivo registradas específicamente para esta máquina.
                  </div>
                ) : (
                  <div className="divide-y divide-gray-100 border border-gray-200 rounded-2xl overflow-hidden max-h-56 overflow-y-auto">
                    {getPmpForMachine(selectedMachineModal).map(pmp => (
                      <div 
                        key={pmp.id} 
                        onClick={() => {
                          setSelectedMachineModal(null);
                          setViewingTask(pmp);
                        }}
                        className="p-3 bg-white hover:bg-blue-50/50 transition-colors flex items-center justify-between gap-3 cursor-pointer group"
                      >
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 bg-slate-100 font-mono font-bold text-slate-800 rounded text-[11px]">
                              #{pmp.code || pmp.csvId}
                            </span>
                            <span className="font-bold text-xs text-[#324354] group-hover:text-blue-900">
                              {pmp.title}
                            </span>
                          </div>
                          <div className="text-[11px] text-gray-500">
                            Frecuencia: Cada {pmp.frecuencia} días · Duración: {pmp.durationMinutes} min · Turno: {pmp.tipoIntervencion}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="px-2.5 py-1 bg-gray-100 group-hover:bg-[#324354] group-hover:text-white rounded-lg text-xs font-bold transition-colors shrink-0"
                        >
                          Ver Detalle
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Puestas a Punto (Mtto Autónomo) relacionadas con esta máquina */}
              <PuestasAPuntoMaquina maquina={selectedMachineModal} />

              {/* Rutinas de Mantenimiento Autónomo: aún no se asignan por máquina */}
              <div className="flex flex-col gap-3 pt-4 border-t border-gray-200">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-[#324354] uppercase tracking-wider flex items-center gap-1.5">
                    <Wrench className="w-4 h-4 text-[#7B8E90]" />
                    <span>Mantenimientos Autónomos</span>
                  </h4>
                  <span className="px-2.5 py-0.5 bg-purple-50 text-purple-800 border border-purple-200 rounded-full text-xs font-bold">
                    0 Rutina(s)
                  </span>
                </div>
                <div className="p-4 bg-[#F6F3EE] rounded-xl text-center text-xs text-gray-500">
                  Este equipo no tiene rutinas de mantenimiento autónomo asignadas.
                </div>
              </div>

              {/* Tarjetas TPM y auditorías OPT de Mantenimiento Autónomo ligadas a la máquina */}
              <RelacionadosMaquina maquina={selectedMachineModal} />

              {/* Repuestos asociados a la máquina (pestaña Repuestos → Máquinas asignadas) */}
              <RepuestosDeMaquina maquinaId={selectedMachineModal?.id} onVerRepuesto={desc => { setSelectedMachineModal(null); setBusquedaRepuestos(desc); setActiveTab('repuestos'); }} />

              {/* Complete Intervention History for this Machine */}
              {selectedMachineModal && (() => {
                const allInterventions = getInterventionsForMachine(selectedMachineModal);
                
                const filteredInterventions = allInterventions.filter(item => {
                  const cat = item.category || item.tipo || item['TIPO'] || 'Correctivo';
                  if (machineInterventionCategory !== 'Todos') {
                    if (machineInterventionCategory === 'Correctivo' && cat !== 'Correctivo') return false;
                    if (machineInterventionCategory === 'Preventivo' && cat !== 'Preventivo') return false;
                    if (machineInterventionCategory === 'TPM' && cat !== 'TPM' && !cat.includes('TPM') && !cat.includes('Tarjeta')) return false;
                    if (machineInterventionCategory === 'Autónomo' && cat !== 'Autónomo' && !cat.includes('Autónomo') && !cat.includes('Autonomo')) return false;
                  }

                  if (machineInterventionSearch.trim()) {
                    const q = normalize(machineInterventionSearch);
                    const tit = normalize(item['Título'] || item.titulo || item.sintoma || '');
                    const cod = normalize(item.codigoDisplay || item.codigo || '');
                    const tec = normalize(item['TECNICO'] || item.tecnico_nombre || '');
                    const obs = normalize(item['COMENTARIO DE EJECUCION'] || item.observaciones || item.accion_realizada || '');
                    if (!tit.includes(q) && !cod.includes(q) && !tec.includes(q) && !obs.includes(q)) return false;
                  }

                  return true;
                }).sort((a, b) => {
                  const dateA = new Date(a.sourceDate || a.created_at || a['FECHA DE APERTURA'] || '1970-01-01').getTime();
                  const dateB = new Date(b.sourceDate || b.created_at || b['FECHA DE APERTURA'] || '1970-01-01').getTime();
                  return machineInterventionSortAsc ? dateA - dateB : dateB - dateA;
                });

                const countCorrectivos = allInterventions.filter(i => (i.category === 'Correctivo')).length;
                const countPreventivos = allInterventions.filter(i => (i.category === 'Preventivo')).length;
                const countTpm = allInterventions.filter(i => (i.category === 'TPM' || (i.category || '').includes('Tarjeta'))).length;
                const countAutonomo = allInterventions.filter(i => ((i.category || '').includes('Autónomo') || (i.category || '').includes('Autonomo'))).length;

                return (
                  <div className="flex flex-col gap-3 pt-4 border-t border-gray-200">
                    {/* Header & Counters */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-bold text-[#324354] uppercase tracking-wider flex items-center gap-1.5">
                          <History className="w-4 h-4 text-[#324354]" />
                          <span>Historial de Intervenciones del Equipo</span>
                        </h4>
                        <p className="text-[11px] text-gray-500 mt-0.5">
                          Registro cronológico de órdenes de trabajo, correctivos, preventivos y tarjetas TPM
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2.5 py-0.5 bg-[#324354] text-white rounded-full text-xs font-bold shadow-2xs">
                          {allInterventions.length} Intervención(es)
                        </span>
                        {countCorrectivos > 0 && (
                          <span className="px-2 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 rounded-full text-[10.5px] font-bold">
                            {countCorrectivos} Correctivos
                          </span>
                        )}
                        {countPreventivos > 0 && (
                          <span className="px-2 py-0.5 bg-sky-50 text-sky-800 border border-sky-200 rounded-full text-[10.5px] font-bold">
                            {countPreventivos} Preventivos
                          </span>
                        )}
                        {(countTpm > 0 || countAutonomo > 0) && (
                          <span className="px-2 py-0.5 bg-purple-50 text-purple-800 border border-purple-200 rounded-full text-[10.5px] font-bold">
                            {countTpm + countAutonomo} TPM / Autónomo
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Filter & Search Bar */}
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-2 bg-[#F6F3EE] p-2.5 rounded-2xl border border-gray-200">
                      {/* Search */}
                      <div className="relative w-full sm:w-64">
                        <input
                          type="text"
                          value={machineInterventionSearch}
                          onChange={(e) => setMachineInterventionSearch(e.target.value)}
                          placeholder="Buscar por título, código o técnico..."
                          className="w-full pl-8 pr-3 py-1.5 bg-white text-xs border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#324354]/30"
                        />
                        <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2.5" />
                        {machineInterventionSearch && (
                          <button
                            type="button"
                            onClick={() => setMachineInterventionSearch('')}
                            className="absolute right-2 top-2 text-gray-400 hover:text-gray-600 text-xs font-bold"
                          >
                            ×
                          </button>
                        )}
                      </div>

                      {/* Category Filter Tabs & Sort */}
                      <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto justify-between sm:justify-end">
                        <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-gray-200">
                          {['Todos', 'Correctivo', 'Preventivo', 'TPM'].map(cat => (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => setMachineInterventionCategory(cat)}
                              className={`px-2.5 py-1 text-[10.5px] font-bold rounded-lg transition-colors whitespace-nowrap ${
                                machineInterventionCategory === cat 
                                  ? 'bg-[#324354] text-white shadow-2xs' 
                                  : 'text-gray-600 hover:bg-gray-100'
                              }`}
                            >
                              {cat}
                            </button>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() => setMachineInterventionSortAsc(!machineInterventionSortAsc)}
                          className="px-2.5 py-1.5 bg-white border border-gray-200 rounded-xl text-[10.5px] font-bold text-[#324354] hover:bg-gray-50 transition-colors flex items-center gap-1 shrink-0 cursor-pointer"
                          title="Cambiar orden por fecha"
                        >
                          <ArrowUpDown className="w-3 h-3 text-[#7B8E90]" />
                          <span>{machineInterventionSortAsc ? 'Más antiguo' : 'Más reciente'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Table / List */}
                    {filteredInterventions.length === 0 ? (
                      <div className="p-6 bg-[#F6F3EE] rounded-2xl border border-gray-200 text-center text-xs text-gray-500">
                        {allInterventions.length === 0
                          ? 'No hay registros de intervenciones o mantenimientos asociadas a este equipo.'
                          : 'No se encontraron intervenciones con los filtros aplicados.'}
                      </div>
                    ) : (
                      <div className="divide-y divide-gray-100 border border-gray-200 rounded-2xl overflow-hidden max-h-72 overflow-y-auto bg-white shadow-2xs">
                        {filteredInterventions.map((item, idx) => {
                          const category = item.category || item.tipo || 'Correctivo';
                          const isTpm = category === 'TPM' || (category || '').includes('Tarjeta') || (category || '').includes('Autónomo');
                          const isCorrectivo = category === 'Correctivo';
                          const isPreventivo = category === 'Preventivo';

                          const estado = item['ESTADO'] || item.estado || 'Pendiente';
                          const isComplete = estado.toLowerCase().includes('completad') || estado.toLowerCase().includes('resuelt') || estado.toLowerCase().includes('cerrad');
                          const isIncomplete = estado.toLowerCase().includes('incomplet');

                          const codigoDisplay = item.codigoDisplay || item.codigo || `OT-${idx + 1}`;
                          const fechaStr = item['FECHA DE APERTURA'] || item.fecha_apertura || (item.created_at ? item.created_at.slice(0, 10) : 'Sin fecha');
                          const fechaCierreStr = item['FECHA DE CIERRE'] || item.fecha_cierre || '';

                          return (
                            <div
                              key={`interv_${item.id || 'noid'}_${item.codigo || ''}_${idx}`}
                              onClick={() => {
                                handleOpenHistoryRowDetail({ ...item, codigoDisplay, category });
                              }}
                              className="p-3 hover:bg-amber-50/50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer group"
                              title="Haz clic para ver el detalle completo de esta intervención"
                            >
                              <div className="flex items-start sm:items-center gap-3 min-w-0">
                                {/* Code Badge */}
                                <span className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold border shrink-0 shadow-2xs ${
                                  isTpm ? 'bg-purple-50 text-purple-800 border-purple-200' :
                                  isCorrectivo ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-sky-50 text-sky-800 border-sky-200'
                                }`}>
                                  {codigoDisplay}
                                </span>

                                {/* Info */}
                                <div className="flex flex-col gap-0.5 min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-bold text-xs text-[#324354] group-hover:text-blue-900 truncate">
                                      {item['Título'] || item.titulo || item.sintoma || 'Mantenimiento General'}
                                    </span>
                                    <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold border ${
                                      isTpm ? 'bg-purple-100/70 text-purple-800 border-purple-200' :
                                      isCorrectivo ? 'bg-amber-100/70 text-amber-800 border-amber-200' : 'bg-sky-100/70 text-sky-800 border-sky-200'
                                    }`}>
                                      {category}
                                    </span>
                                  </div>
                                  
                                  <div className="text-[11px] text-gray-500 flex items-center gap-3 flex-wrap">
                                    <span>📅 Apertura: <strong>{fechaStr}</strong></span>
                                    {fechaCierreStr && (
                                      <span>🏁 Cierre: <strong>{fechaCierreStr}</strong></span>
                                    )}
                                    <span>👤 Técnico: <strong>{item['TECNICO'] || item.tecnico_asignado || 'Sin asignar'}</strong></span>
                                  </div>

                                  {(item['COMENTARIO DE EJECUCION'] || item.accion_realizada || item.observaciones) && (
                                    <p className="text-[10.5px] text-gray-600 italic line-clamp-1 mt-0.5">
                                      "{item['COMENTARIO DE EJECUCION'] || item.accion_realizada || item.observaciones}"
                                    </p>
                                  )}
                                </div>
                              </div>

                              {/* Right Badge & Action */}
                              <div className="flex items-center gap-2 shrink-0 justify-between sm:justify-end">
                                <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                                  isComplete ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                                  isIncomplete ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-amber-50 text-amber-700 border-amber-200'
                                }`}>
                                  {isComplete ? '✅ Completado' : isIncomplete ? '⚠️ Incompleto' : '⏳ Pendiente'}
                                </span>

                                <button
                                  type="button"
                                  className="px-2.5 py-1 bg-gray-100 group-hover:bg-[#324354] group-hover:text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
                                >
                                  Ver Detalle
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Fixed Footer */}
            <div className="px-6 py-4 sm:px-8 sm:py-4 border-t border-[#e2ded5] bg-[#F6F3EE] shrink-0 flex items-center justify-between flex-wrap gap-2">
              {editandoFicha ? (
                <>
                  <span className="text-[11px] font-bold text-amber-800">Los cambios se guardan al presionar Guardar.</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => { setEditandoFicha(false); resetMachineForm(); }}
                      disabled={savingMachine}
                      className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl text-xs cursor-pointer transition-all border border-gray-200 disabled:opacity-50"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveMachineSubmit({ preventDefault: () => {} } as React.FormEvent)}
                      disabled={savingMachine || uploadingMachinePhoto}
                      className="px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl text-xs cursor-pointer transition-all shadow-xs flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {savingMachine ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                      <span>{savingMachine ? 'Guardando...' : 'Guardar'}</span>
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    {puedeEditarMaquinas && <button
                      type="button"
                      onClick={() => handleRequestDeleteMachine(selectedMachineModal)}
                      className="px-3.5 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer transition-all border border-rose-200"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Eliminar Máquina</span>
                    </button>}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedMachineModal(null)}
                      className="px-5 py-2.5 bg-white hover:bg-gray-100 text-gray-700 font-bold rounded-xl text-xs cursor-pointer transition-all border border-gray-200"
                    >
                      Cerrar
                    </button>
                    {puedeEditarMaquinas && <button
                      type="button"
                      onClick={() => handleOpenEditMachine(selectedMachineModal)}
                      className="px-5 py-2.5 bg-[#324354] hover:bg-[#324354]/90 text-white font-bold rounded-xl text-xs cursor-pointer transition-all shadow-xs flex items-center gap-1.5"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Editar Máquina</span>
                    </button>}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Formulario Crear / Editar Máquina en Supabase */}
      {showMachineFormModal && (
        <div 
          className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-sm animate-in fade-in"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setShowMachineFormModal(false);
            }
          }}
        >
          <div 
            className="bg-white rounded-3xl max-w-4xl w-full max-h-[90vh] shadow-2xl border border-[#e2ded5] flex flex-col overflow-hidden relative animate-in zoom-in-95 duration-200"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Fixed Header */}
            <div className="px-6 py-4 sm:px-8 sm:py-5 border-b border-[#e2ded5] bg-white shrink-0 flex items-start justify-between gap-4">
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <span className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                    machineFormMode === 'create' ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'
                  }`}>
                    {machineFormMode === 'create' ? '+ Nuevo Registro' : '✏️ Edición Técnica'}
                  </span>
                  {editingMachineId && (
                    <span className="text-xs font-mono font-bold text-gray-400">
                      ID: #{editingMachineId}
                    </span>
                  )}
                </div>
                <h3 className="text-xl font-bold text-[#324354]">
                  {machineFormMode === 'create' ? 'Registrar Nueva Máquina o Equipo' : `Editar Ficha: ${machineFormData.nombre_equipo || 'Máquina'}`}
                </h3>
              </div>
              <button 
                type="button"
                onClick={() => setShowMachineFormModal(false)}
                className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-full transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Fixed Navigation Tabs inside Form */}
            <div className="px-6 py-2.5 sm:px-8 sm:py-2.5 bg-[#F6F3EE] border-b border-[#e2ded5] shrink-0 flex items-center gap-1.5 overflow-x-auto text-xs font-bold text-[#324354]">
              <button
                type="button"
                onClick={() => setMachineFormTab('general')}
                className={`px-3.5 py-2 rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                  machineFormTab === 'general' ? 'bg-[#324354] text-white shadow-xs' : 'text-gray-600 hover:text-[#324354] bg-white/70'
                }`}
              >
                1. Identificación y Estado
              </button>
              <button
                type="button"
                onClick={() => setMachineFormTab('specs')}
                className={`px-3.5 py-2 rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                  machineFormTab === 'specs' ? 'bg-[#324354] text-white shadow-xs' : 'text-gray-600 hover:text-[#324354] bg-white/70'
                }`}
              >
                2. Especificaciones Técnicas
              </button>
              <button
                type="button"
                onClick={() => setMachineFormTab('financial')}
                className={`px-3.5 py-2 rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                  machineFormTab === 'financial' ? 'bg-[#324354] text-white shadow-xs' : 'text-gray-600 hover:text-[#324354] bg-white/70'
                }`}
              >
                3. Financiero y Proveedor
              </button>
              <button
                type="button"
                onClick={() => setMachineFormTab('media')}
                className={`px-3.5 py-2 rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                  machineFormTab === 'media' ? 'bg-[#324354] text-white shadow-xs' : 'text-gray-600 hover:text-[#324354] bg-white/70'
                }`}
              >
                4. Enlaces y Multimedia
              </button>
            </div>

            {/* Scrollable Form Body */}
            <form 
              onSubmit={handleSaveMachineSubmit} 
              onKeyDown={(e) => {
                // Prevent accidental submit when pressing Enter in text inputs
                if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') {
                  e.preventDefault();
                }
              }}
              className="flex flex-col flex-1 overflow-hidden"
            >
              {/* Hidden File Inputs for Machine Photos & Camera */}
              <input
                type="file"
                ref={machineFileInputRef}
                accept="image/*,.pdf,.doc,.docx"
                multiple
                onChange={handleMachinePhotoUpload}
                className="hidden"
              />
              <input
                type="file"
                ref={machineCameraInputRef}
                accept="image/*"
                capture="environment"
                onChange={handleMachinePhotoUpload}
                className="hidden"
              />
              <div className="px-6 py-6 sm:px-8 sm:py-6 overflow-y-auto flex-1 flex flex-col gap-4">
                {/* TAB 1: IDENTIFICACIÓN Y ESTADO */}
                {machineFormTab === 'general' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 animate-in fade-in">
                      {/* Photo & Attachments Section in Tab 1 (2 Buttons & Multi-file up to 5) */}
                      <div className="sm:col-span-2 p-4 sm:p-4.5 bg-[#F6F3EE] rounded-2xl border border-gray-200 flex flex-col gap-3.5 shadow-2xs">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-200/80 pb-3">
                          <div className="flex items-center gap-2">
                            <Camera className="w-4 h-4 text-[#324354]" />
                            <span className="text-xs font-bold text-[#324354] uppercase tracking-wider">
                              Fotografías y Archivos Adjuntos del Equipo
                            </span>
                            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${
                              currentMachinePhotos.length >= 5
                                ? 'bg-amber-100 text-amber-900 border-amber-300'
                                : currentMachinePhotos.length > 0
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                : 'bg-gray-100 text-gray-600 border-gray-200'
                            }`}>
                              {currentMachinePhotos.length}/5 {currentMachinePhotos.length === 1 ? 'adjunto' : 'adjuntos'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setMachineFormTab('media')}
                            className="text-xs text-blue-700 hover:underline font-semibold self-start sm:self-auto"
                          >
                            Opciones Multimedia →
                          </button>
                        </div>

                        <p className="text-xs text-gray-500 -mt-1">
                          Adjunta o toma hasta 5 fotografías o archivos. La primera fotografía será utilizada automáticamente como la <strong>foto principal</strong> en catálogos y tablas.
                        </p>

                        {/* Action Buttons: 1. Adjuntar Archivo / Foto, 2. Tomar Foto */}
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => machineFileInputRef.current?.click()}
                            disabled={uploadingMachinePhoto || currentMachinePhotos.length >= 5}
                            className="px-3.5 py-2 bg-[#324354] hover:bg-[#324354]/90 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
                            title="Seleccionar fotos o archivos desde tu dispositivo"
                          >
                            {uploadingMachinePhoto ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Subiendo archivo...</span>
                              </>
                            ) : (
                              <>
                                <Upload className="w-3.5 h-3.5" />
                                <span>Adjuntar Foto / Archivo</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (currentMachinePhotos.length >= 5) {
                                alert('Ya has alcanzado el límite máximo de 5 fotos o archivos adjuntos.');
                                return;
                              }
                              setShowMachineLiveCamera(true);
                            }}
                            disabled={uploadingMachinePhoto || currentMachinePhotos.length >= 5}
                            className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
                            title="Abrir cámara en vivo o tomar foto directamente"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <span>Tomar Foto</span>
                          </button>

                          {currentMachinePhotos.length > 0 && (
                            <span className="text-[11px] text-gray-500 ml-auto hidden md:inline">
                              ★ Haz clic en una imagen para ampliarla o usa las opciones para reordenar
                            </span>
                          )}
                        </div>

                        {/* Thumbnails Gallery (1 to 5 items) */}
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-1">
                          {currentMachinePhotos.map((photoUrl, idx) => {
                            const isPdf = photoUrl.toLowerCase().includes('.pdf');
                            const isDoc = photoUrl.toLowerCase().includes('.doc');
                            return (
                              <div
                                key={idx}
                                className={`relative group rounded-xl overflow-hidden border-2 transition-all bg-white flex flex-col items-center justify-center h-24 ${
                                  idx === 0
                                    ? 'border-[#324354] shadow-xs'
                                    : 'border-gray-200 hover:border-gray-400'
                                }`}
                              >
                                {isPdf || isDoc ? (
                                  <a
                                    href={photoUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="w-full h-full flex flex-col items-center justify-center p-2 text-[#324354] hover:bg-gray-50"
                                    title="Abrir archivo adjunto"
                                  >
                                    <File className="w-7 h-7 text-[#7B8E90] mb-1" />
                                    <span className="text-[10px] font-bold truncate max-w-full px-1">
                                      {isPdf ? 'Documento PDF' : 'Archivo Doc'}
                                    </span>
                                  </a>
                                ) : (
                                  <img
                                    src={photoUrl}
                                    alt={`Foto adjunta ${idx + 1}`}
                                    className="w-full h-full object-cover cursor-zoom-in group-hover:scale-105 transition-transform"
                                    onClick={() => setZoomMachineImage(photoUrl)}
                                    title="Clic para ampliar foto"
                                  />
                                )}

                                {/* Primary Badge for index 0 */}
                                {idx === 0 && (
                                  <div className="absolute top-1 left-1 bg-[#324354] text-white text-[9px] font-black px-1.5 py-0.5 rounded-md shadow-xs flex items-center gap-0.5">
                                    <Star className="w-2.5 h-2.5 fill-amber-300 text-amber-300" />
                                    <span>Principal</span>
                                  </div>
                                )}

                                {/* Overlay action buttons */}
                                <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1.5 p-1 backdrop-blur-2xs">
                                  <button
                                    type="button"
                                    onClick={() => setZoomMachineImage(photoUrl)}
                                    className="p-1.5 bg-white/90 hover:bg-white text-gray-800 rounded-lg shadow-xs transition-transform transform active:scale-95 cursor-pointer"
                                    title="Ver / Ampliar"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>

                                  {idx > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => handleSetPrimaryMachinePhoto(idx)}
                                      className="p-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg shadow-xs transition-transform transform active:scale-95 cursor-pointer"
                                      title="Definir como foto principal"
                                    >
                                      <Star className="w-3.5 h-3.5 fill-slate-950" />
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => handleRemoveMachinePhoto(idx)}
                                    className="p-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg shadow-xs transition-transform transform active:scale-95 cursor-pointer"
                                    title="Eliminar este archivo adjunto"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}

                          {/* Empty slots placeholders if less than 5 */}
                          {currentMachinePhotos.length < 5 && (
                            <div
                              onClick={() => machineFileInputRef.current?.click()}
                              className="h-24 rounded-xl bg-white/60 hover:bg-white border-2 border-dashed border-gray-300 hover:border-[#324354] flex flex-col items-center justify-center text-gray-400 hover:text-[#324354] cursor-pointer transition-all shadow-2xs group"
                              title="Adjuntar otra foto o archivo"
                            >
                              <Plus className="w-5 h-5 mb-0.5 group-hover:scale-110 transition-transform" />
                              <span className="text-[10px] font-bold text-center leading-tight">
                                + Adjuntar<br />({5 - currentMachinePhotos.length} disp.)
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                    <div className="sm:col-span-2">
                      <label className="text-xs font-bold text-gray-600 uppercase block mb-1">
                        Nombre Oficial del Equipo / Máquina <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="text"
                        value={machineFormData.nombre_equipo}
                        onChange={(e) => setMachineFormData(prev => ({ ...prev, nombre_equipo: e.target.value }))}
                        placeholder="Ej. Prensa Hidráulica 02"
                        required
                        className="w-full px-3.5 py-2.5 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-semibold text-[#324354] focus:outline-none focus:border-[#324354]"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Nombre Alterno / Alias</label>
                      <input
                        type="text"
                        value={machineFormData.nombre_alterno}
                        onChange={(e) => setMachineFormData(prev => ({ ...prev, nombre_alterno: e.target.value }))}
                        placeholder="Ej. Prensa Principal Línea 1"
                        className="w-full px-3.5 py-2.5 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm text-[#324354] focus:outline-none focus:border-[#324354]"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-bold text-gray-600 uppercase block">Código de Equipo</label>
                        <span className="text-[10px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                          Consecutivo Automático
                        </span>
                      </div>
                      <input
                        type="text"
                        value={machineFormData.codigo_equipo}
                        onChange={(e) => setMachineFormData(prev => ({ ...prev, codigo_equipo: e.target.value }))}
                        placeholder="Ej. 1333"
                        className="w-full px-3.5 py-2.5 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-mono font-bold text-[#324354] focus:outline-none focus:border-[#324354]"
                      />
                      {/* Chips / Botones para seleccionar consecutivo o llenar huecos */}
                      {(() => {
                        const { firstGapCode, nextMaxCode, gaps } = getNextMachineConsecutiveInfo();
                        return (
                          <div className="flex items-center gap-1.5 mt-2 flex-wrap text-xs">
                            <span className="text-[11px] text-gray-500 font-semibold">Sugerencias:</span>
                            {firstGapCode && (
                              <button
                                type="button"
                                onClick={() => setMachineFormData(prev => ({ ...prev, codigo_equipo: firstGapCode }))}
                                className={`px-2.5 py-1 rounded-lg font-mono font-bold text-xs border transition-all cursor-pointer flex items-center gap-1 ${
                                  machineFormData.codigo_equipo === firstGapCode
                                    ? 'bg-amber-100 text-amber-900 border-amber-300 ring-2 ring-amber-400/40 shadow-xs'
                                    : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                                }`}
                                title="Llenar el primer espacio/hueco faltante en la secuencia numérica"
                              >
                                <span>📌 Primer hueco libre:</span>
                                <u>{firstGapCode}</u>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setMachineFormData(prev => ({ ...prev, codigo_equipo: nextMaxCode }))}
                              className={`px-2.5 py-1 rounded-lg font-mono font-bold text-xs border transition-all cursor-pointer flex items-center gap-1 ${
                                machineFormData.codigo_equipo === nextMaxCode
                                  ? 'bg-emerald-100 text-emerald-900 border-emerald-300 ring-2 ring-emerald-400/40 shadow-xs'
                                  : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                              }`}
                              title="Continuar con el consecutivo más alto registrado + 1"
                            >
                              <span>⏭️ Siguiente del último:</span>
                              <u>{nextMaxCode}</u>
                            </button>
                            {gaps.length > 0 && (
                              <span className="text-[10px] text-amber-700 font-medium">
                                ({gaps.length} espacios libres en secuencia)
                              </span>
                            )}
                          </div>
                        );
                      })()}
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-bold text-gray-600 uppercase block">Activo Fijo (SAP)</label>
                        <span className="text-[10px] font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          Opcional · Contabilidad
                        </span>
                      </div>
                      <input
                        type="text"
                        value={machineFormData.activo_fijo}
                        onChange={(e) => setMachineFormData(prev => ({ ...prev, activo_fijo: e.target.value }))}
                        placeholder="Ej. AF-100234 (opcional)"
                        className="w-full px-3.5 py-2.5 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-mono text-[#324354] focus:outline-none focus:border-[#324354]"
                      />
                      <p className="text-[10px] text-gray-400 mt-1">
                        Código otorgado por contabilidad. Si aún no ha sido asignado, déjalo en blanco (no es obligatorio).
                      </p>
                    </div>

                    <div>
                      <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Planta</label>
                      <select
                        value={normalizarPlanta(machineFormData.planta, plantasNomenclatura)}
                        onChange={(e) => setMachineFormData(prev => ({ ...prev, planta: e.target.value }))}
                        className="w-full px-3.5 py-2.5 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-semibold text-[#324354] focus:outline-none"
                      >
                        {plantasNomenclatura.filter(p => p.activo !== false).map(p => (
                          <option key={p.codigo} value={p.nombre_oficial}>
                            {p.codigo} - {p.nombre_oficial}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Proceso / Sección</label>
                      <input
                        type="text"
                        value={machineFormData.proceso}
                        onChange={(e) => setMachineFormData(prev => ({ ...prev, proceso: e.target.value }))}
                        placeholder="Ej. Pulido, Ensamble, Corte"
                        className="w-full px-3.5 py-2.5 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm text-[#324354] focus:outline-none focus:border-[#324354]"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Estado Operativo</label>
                      <select
                        value={machineFormData.estado}
                        onChange={(e) => setMachineFormData(prev => ({ ...prev, estado: e.target.value }))}
                        className="w-full px-3.5 py-2.5 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-bold text-[#324354] focus:outline-none"
                      >
                        <option value="ACTIVO">ACTIVO</option>
                        <option value="INACTIVO">INACTIVO</option>
                        <option value="DE BAJA / OBSOLETO">DE BAJA / OBSOLETO</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Criticidad</label>
                      <select
                        value={machineFormData.criticidad}
                        onChange={(e) => setMachineFormData(prev => ({ ...prev, criticidad: e.target.value }))}
                        className="w-full px-3.5 py-2.5 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-bold text-[#324354] focus:outline-none"
                      >
                        <option value="">Sin Clasificar</option>
                        <option value="A">A · Alta (Crítico)</option>
                        <option value="B">B · Media (Moderado)</option>
                        <option value="C">C · Baja (Bajo impacto)</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Clasificación</label>
                      <select
                        value={machineFormData.clasificacion}
                        onChange={(e) => setMachineFormData(prev => ({ ...prev, clasificacion: e.target.value }))}
                        className="w-full px-3.5 py-2.5 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm text-[#324354] focus:outline-none"
                      >
                        <option value="">Ninguna</option>
                        <option value="A">Clase A</option>
                        <option value="B">Clase B</option>
                        <option value="C">Clase C</option>
                      </select>
                    </div>
                  </div>
                )}

                {/* TAB 2: ESPECIFICACIONES TÉCNICAS */}
                {machineFormTab === 'specs' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 animate-in fade-in">
                    <div>
                      <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Marca</label>
                      <input
                        type="text"
                        value={machineFormData.marca}
                        onChange={(e) => setMachineFormData(prev => ({ ...prev, marca: e.target.value }))}
                        placeholder="Ej. DeWalt, Bosch, Siemens"
                        className="w-full px-3.5 py-2.5 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm text-[#324354] focus:outline-none focus:border-[#324354]"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Modelo</label>
                      <input
                        type="text"
                        value={machineFormData.modelo}
                        onChange={(e) => setMachineFormData(prev => ({ ...prev, modelo: e.target.value }))}
                        placeholder="Ej. DWS713-B3A"
                        className="w-full px-3.5 py-2.5 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm text-[#324354] focus:outline-none focus:border-[#324354]"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Tipo de Equipo</label>
                      <input
                        type="text"
                        value={machineFormData.tipo}
                        onChange={(e) => setMachineFormData(prev => ({ ...prev, tipo: e.target.value }))}
                        placeholder="Ej. Neumático, Hidráulico, Eléctrico, Mecánico"
                        className="w-full px-3.5 py-2.5 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm text-[#324354] focus:outline-none focus:border-[#324354]"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Ubicación / Bodega</label>
                      <input
                        type="text"
                        value={machineFormData.bodega}
                        onChange={(e) => setMachineFormData(prev => ({ ...prev, bodega: e.target.value }))}
                        placeholder="Ej. Bodega Principal / Cuarto 5'S"
                        className="w-full px-3.5 py-2.5 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm text-[#324354] focus:outline-none focus:border-[#324354]"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="text-xs font-bold text-gray-600 uppercase block mb-1">
                        Características y Especificaciones Técnicas Detalladas
                      </label>
                      <textarea
                        value={machineFormData.caracteristicas}
                        onChange={(e) => setMachineFormData(prev => ({ ...prev, caracteristicas: e.target.value }))}
                        placeholder="Voltaje, amperaje, capacidad en toneladas/kW, tipo de aceite, dimensiones, tolerancias..."
                        rows={4}
                        className="w-full p-3 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm text-[#324354] focus:outline-none focus:border-[#324354]"
                      />
                    </div>
                  </div>
                )}

                {/* TAB 3: FINANCIERO Y PROVEEDOR */}
                {machineFormTab === 'financial' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 animate-in fade-in">
                    <div>
                      <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Fecha de Compra</label>
                      <input
                        type="date"
                        value={machineFormData.fecha_compra}
                        onChange={(e) => setMachineFormData(prev => ({ ...prev, fecha_compra: e.target.value }))}
                        className="w-full px-3.5 py-2.5 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm text-[#324354] focus:outline-none focus:border-[#324354]"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Fecha de Instalación</label>
                      <input
                        type="date"
                        value={machineFormData.fecha_instalacion}
                        onChange={(e) => setMachineFormData(prev => ({ ...prev, fecha_instalacion: e.target.value }))}
                        className="w-full px-3.5 py-2.5 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm text-[#324354] focus:outline-none focus:border-[#324354]"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Valor de Compra (COP)</label>
                      <InputNumero
                        type="number"
                        value={machineFormData.valor_compra}
                        onChange={(e) => setMachineFormData(prev => ({ ...prev, valor_compra: e.target.value }))}
                        placeholder="Ej. 15000000"
                        className="w-full px-3.5 py-2.5 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-semibold text-[#324354] focus:outline-none focus:border-[#324354]"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Valor de Reposición / Nuevo (COP)</label>
                      <InputNumero
                        type="number"
                        value={machineFormData.valor_nuevo}
                        onChange={(e) => setMachineFormData(prev => ({ ...prev, valor_nuevo: e.target.value }))}
                        placeholder="Ej. 18000000"
                        className="w-full px-3.5 py-2.5 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm font-semibold text-[#324354] focus:outline-none focus:border-[#324354]"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Factura de Compra</label>
                      <input
                        type="text"
                        value={machineFormData.factura}
                        onChange={(e) => setMachineFormData(prev => ({ ...prev, factura: e.target.value }))}
                        placeholder="Ej. FAC-998812"
                        className="w-full px-3.5 py-2.5 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm text-[#324354] focus:outline-none focus:border-[#324354]"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Nombre Proveedor</label>
                      <input
                        type="text"
                        value={machineFormData.proveedor_nombre}
                        onChange={(e) => setMachineFormData(prev => ({ ...prev, proveedor_nombre: e.target.value }))}
                        placeholder="Ej. Maquinaria Industrial S.A.S"
                        className="w-full px-3.5 py-2.5 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm text-[#324354] focus:outline-none focus:border-[#324354]"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Contacto Proveedor</label>
                      <input
                        type="text"
                        value={machineFormData.proveedor_contacto}
                        onChange={(e) => setMachineFormData(prev => ({ ...prev, proveedor_contacto: e.target.value }))}
                        placeholder="Ej. Ing. Carlos Restrepo"
                        className="w-full px-3.5 py-2.5 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm text-[#324354] focus:outline-none focus:border-[#324354]"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Teléfono / Celular</label>
                      <input
                        type="text"
                        value={machineFormData.proveedor_telefono}
                        onChange={(e) => setMachineFormData(prev => ({ ...prev, proveedor_telefono: e.target.value }))}
                        placeholder="Ej. +57 300 123 4567"
                        className="w-full px-3.5 py-2.5 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm text-[#324354] focus:outline-none focus:border-[#324354]"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Email Proveedor</label>
                      <input
                        type="email"
                        value={machineFormData.proveedor_email}
                        onChange={(e) => setMachineFormData(prev => ({ ...prev, proveedor_email: e.target.value }))}
                        placeholder="Ej. soporte@proveedor.com"
                        className="w-full px-3.5 py-2.5 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm text-[#324354] focus:outline-none focus:border-[#324354]"
                      />
                    </div>
                  </div>
                )}

                {/* TAB 4: MULTIMEDIA Y ENLACES */}
                {machineFormTab === 'media' && (
                  <div className="flex flex-col gap-5 animate-in fade-in">
                      {/* Primary Image & Attachments Upload Card */}
                      <div className="p-4.5 bg-[#F6F3EE] rounded-2xl border border-gray-200 flex flex-col gap-3.5 shadow-2xs">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <label className="text-xs font-bold text-[#324354] uppercase tracking-wider flex items-center gap-1.5">
                            <Camera className="w-4 h-4 text-[#7B8E90]" />
                            <span>Fotografías y Archivos Adjuntos (Hasta 5 fotos/archivos)</span>
                          </label>
                          <span className={`px-2.5 py-0.5 text-xs font-bold rounded-full border ${
                            currentMachinePhotos.length >= 5
                              ? 'bg-amber-100 text-amber-900 border-amber-300'
                              : currentMachinePhotos.length > 0
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                              : 'bg-gray-100 text-gray-600 border-gray-200'
                          }`}>
                            {currentMachinePhotos.length}/5 Adjuntos {currentMachinePhotos.length > 0 && '✓'}
                          </span>
                        </div>

                        {uploadingMachinePhoto ? (
                          <div className="py-10 px-4 bg-white rounded-2xl border-2 border-dashed border-[#324354]/40 flex flex-col items-center justify-center text-center gap-3 shadow-2xs">
                            <Loader2 className="w-9 h-9 animate-spin text-[#324354]" />
                            <div>
                              <p className="text-sm font-bold text-[#324354]">Subiendo archivo a Supabase Storage...</p>
                              <p className="text-xs text-gray-500 mt-0.5">Por favor espera mientras se procesa y almacena el archivo.</p>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-col gap-3">
                            {/* Actions bar: 2 Buttons */}
                            <div className="flex items-center gap-2.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => machineFileInputRef.current?.click()}
                                disabled={uploadingMachinePhoto || currentMachinePhotos.length >= 5}
                                className="px-3.5 py-2 bg-[#324354] hover:bg-[#324354]/90 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                <Upload className="w-3.5 h-3.5" />
                                <span>Adjuntar Foto / Archivo</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  if (currentMachinePhotos.length >= 5) {
                                    alert('Ya has alcanzado el límite máximo de 5 fotos o archivos adjuntos.');
                                    return;
                                  }
                                  setShowMachineLiveCamera(true);
                                }}
                                disabled={uploadingMachinePhoto || currentMachinePhotos.length >= 5}
                                className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                <Camera className="w-3.5 h-3.5" />
                                <span>Tomar Foto con Cámara</span>
                              </button>

                              {currentMachinePhotos.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setMachineFormData(prev => ({ ...prev, fotos: '' }))}
                                  className="px-3 py-2 text-rose-600 hover:bg-rose-50 rounded-xl text-xs font-bold transition-colors cursor-pointer border border-rose-200 ml-auto"
                                >
                                  Quitar Todos ({currentMachinePhotos.length})
                                </button>
                              )}
                            </div>

                            {/* Attachments List / Grid */}
                            {currentMachinePhotos.length > 0 ? (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                                {currentMachinePhotos.map((photoUrl, idx) => {
                                  const isPdf = photoUrl.toLowerCase().includes('.pdf');
                                  const isDoc = photoUrl.toLowerCase().includes('.doc');
                                  return (
                                    <div
                                      key={idx}
                                      className={`p-3 bg-white rounded-2xl border flex items-center gap-3 shadow-2xs ${
                                        idx === 0 ? 'border-[#324354] ring-1 ring-[#324354]/20' : 'border-gray-200'
                                      }`}
                                    >
                                      <div className="relative w-20 h-20 shrink-0 bg-[#F6F3EE] rounded-xl overflow-hidden border border-gray-200 flex items-center justify-center">
                                        {isPdf || isDoc ? (
                                          <a
                                            href={photoUrl}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="flex flex-col items-center justify-center p-1 text-center"
                                            title="Abrir documento"
                                          >
                                            <File className="w-6 h-6 text-[#7B8E90] mb-0.5" />
                                            <span className="text-[9px] font-bold text-[#324354]">
                                              {isPdf ? 'PDF' : 'DOC'}
                                            </span>
                                          </a>
                                        ) : (
                                          <img
                                            src={photoUrl}
                                            alt={`Adjunto ${idx + 1}`}
                                            className="w-full h-full object-cover cursor-zoom-in hover:scale-105 transition-transform"
                                            onClick={() => setZoomMachineImage(photoUrl)}
                                          />
                                        )}
                                        {idx === 0 && (
                                          <span className="absolute bottom-1 left-1 bg-[#324354] text-white text-[8px] font-bold px-1 rounded shadow-2xs">
                                            Principal
                                          </span>
                                        )}
                                      </div>

                                      <div className="flex flex-col gap-1.5 flex-1 min-w-0">
                                        <div className="flex items-center gap-1.5">
                                          <span className="text-xs font-bold text-[#324354] truncate">
                                            {idx === 0 ? '★ Foto Principal del Equipo' : `Adjunto #${idx + 1}`}
                                          </span>
                                        </div>

                                        <div className="font-mono text-[10px] bg-[#F6F3EE] px-2 py-1 rounded border border-gray-200 truncate text-gray-500">
                                          {photoUrl}
                                        </div>

                                        <div className="flex items-center gap-1.5 pt-0.5 flex-wrap">
                                          <button
                                            type="button"
                                            onClick={() => setZoomMachineImage(photoUrl)}
                                            className="px-2 py-1 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-[11px] font-semibold transition-colors flex items-center gap-1 cursor-pointer"
                                          >
                                            <Eye className="w-3 h-3" />
                                            <span>Ver</span>
                                          </button>

                                          {idx > 0 && (
                                            <button
                                              type="button"
                                              onClick={() => handleSetPrimaryMachinePhoto(idx)}
                                              className="px-2 py-1 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-lg text-[11px] font-semibold transition-colors flex items-center gap-1 cursor-pointer border border-amber-300"
                                            >
                                              <Star className="w-3 h-3 fill-amber-700 text-amber-700" />
                                              <span>Definir Principal</span>
                                            </button>
                                          )}

                                          <button
                                            type="button"
                                            onClick={() => handleRemoveMachinePhoto(idx)}
                                            className="px-2 py-1 text-rose-600 hover:bg-rose-50 rounded-lg text-[11px] font-semibold transition-colors flex items-center gap-1 cursor-pointer ml-auto border border-rose-200"
                                          >
                                            <Trash2 className="w-3 h-3" />
                                            <span>Eliminar</span>
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <div
                                onClick={() => machineFileInputRef.current?.click()}
                                className="py-8 px-4 bg-white hover:bg-gray-50 transition-colors rounded-2xl border-2 border-dashed border-gray-300 hover:border-[#324354] flex flex-col items-center justify-center text-center cursor-pointer group shadow-2xs"
                              >
                                <div className="p-3 bg-[#F6F3EE] rounded-full border border-gray-200 group-hover:scale-110 transition-transform mb-2 text-[#324354]">
                                  <Upload className="w-6 h-6" />
                                </div>
                                <p className="text-sm font-bold text-[#324354]">
                                  Haz clic para adjuntar fotografías o documentos del equipo
                                </p>
                                <p className="text-xs text-gray-500 mt-1 max-w-sm">
                                  Puedes adjuntar hasta 5 fotos o archivos (JPG, PNG, WEBP, PDF — hasta 15MB)
                                </p>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Manual URL input fallback & SharePoint Notice */}
                        <div className="pt-2 border-t border-gray-200/80">
                          <label className="text-[11px] font-bold text-gray-500 uppercase block mb-1">
                            O ingresa / edita las URLs separadas por coma directamente (Opcional):
                          </label>
                          <input
                            type="text"
                            value={machineFormData.fotos}
                            onChange={(e) => setMachineFormData(prev => ({ ...prev, fotos: e.target.value }))}
                            placeholder="https://... , https://... (URLs públicas separadas por coma)"
                            className="w-full px-3 py-2 bg-white rounded-xl border border-gray-300 text-xs text-[#324354] focus:outline-none focus:border-[#324354]"
                          />
                          {machineFormData.fotos && (machineFormData.fotos.includes('sharepoint.com') || machineFormData.fotos.includes('AllItems.aspx')) && (
                            <div className="mt-2 p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900 flex items-start gap-2">
                              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                              <div>
                                <strong>Aviso sobre enlace de SharePoint:</strong> El enlace actual pertenece al explorador web de SharePoint y requiere inicio de sesión, por lo que no se muestra como imagen directa. Te recomendamos utilizar los botones <strong>"Adjuntar Foto / Archivo"</strong> o <strong>"Tomar Foto"</strong> para subir los archivos directamente.
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                    {/* Planos Técnicos */}
                    <div>
                      <label className="text-xs font-bold text-gray-600 uppercase block mb-1">URL Planos Técnicos</label>
                      <input
                        type="text"
                        value={machineFormData.planos}
                        onChange={(e) => setMachineFormData(prev => ({ ...prev, planos: e.target.value }))}
                        placeholder="https://..."
                        className="w-full px-3.5 py-2.5 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm text-[#324354] focus:outline-none focus:border-[#324354]"
                      />
                    </div>

                    {/* Manuales */}
                    <div>
                      <label className="text-xs font-bold text-gray-600 uppercase block mb-1">URL Manuales de Usuario / Servicio</label>
                      <input
                        type="text"
                        value={machineFormData.manuales}
                        onChange={(e) => setMachineFormData(prev => ({ ...prev, manuales: e.target.value }))}
                        placeholder="https://..."
                        className="w-full px-3.5 py-2.5 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm text-[#324354] focus:outline-none focus:border-[#324354]"
                      />
                    </div>

                    {/* Notas */}
                    <div>
                      <label className="text-xs font-bold text-gray-600 uppercase block mb-1">Notas y Observaciones Generales</label>
                      <textarea
                        value={machineFormData.notas}
                        onChange={(e) => setMachineFormData(prev => ({ ...prev, notas: e.target.value }))}
                        placeholder="Observaciones de calidad de dato, estado físico, recomendaciones..."
                        rows={3}
                        className="w-full p-3 bg-[#F6F3EE] rounded-xl border border-gray-300 text-sm text-[#324354] focus:outline-none focus:border-[#324354]"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Fixed Footer Actions */}
              <div className="px-6 py-4 sm:px-8 sm:py-4 border-t border-[#e2ded5] bg-[#F6F3EE] shrink-0 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setShowMachineFormModal(false)}
                  disabled={savingMachine}
                  className="px-5 py-2.5 bg-white hover:bg-gray-100 text-gray-700 font-bold rounded-xl text-xs sm:text-sm cursor-pointer transition-all border border-gray-200 disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingMachine}
                  className="flex items-center gap-2 px-6 py-2.5 bg-[#324354] hover:bg-[#324354]/90 text-white font-bold rounded-xl text-xs sm:text-sm cursor-pointer transition-all shadow-xs disabled:opacity-50"
                >
                  {savingMachine ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Guardando en Supabase...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      <span>{machineFormMode === 'create' ? 'Crear Máquina en Supabase' : 'Guardar Cambios'}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Machine Live Camera Modal */}
      {showMachineLiveCamera && (
        <LiveCameraModal
          isOpen={showMachineLiveCamera}
          onCapture={(dataUrl) => {
            handleCaptureMachineCamera(dataUrl);
          }}
          onClose={() => setShowMachineLiveCamera(false)}
        />
      )}

      {/* Lightbox: Zoom Machine Image */}
      {zoomMachineImage && (
        <div 
          className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in"
          onClick={() => setZoomMachineImage(null)}
        >
          <div className="relative max-w-4xl max-h-[90vh] flex flex-col items-center">
            <button
              onClick={() => setZoomMachineImage(null)}
              className="absolute -top-10 right-0 text-white hover:text-gray-300 p-1 cursor-pointer"
            >
              <X className="w-7 h-7" />
            </button>
            <img 
              src={zoomMachineImage} 
              alt="Foto ampliada" 
              className="max-w-full max-h-[85vh] object-contain rounded-2xl shadow-2xl border border-white/20"
            />
          </div>
        </div>
      )}

      {/* Modal: Gran Mensaje de Atención / Confirmación Crítica para Eliminar Máquina */}
      {machineToDelete && (
        <div 
          className="fixed inset-0 z-[11000] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !deletingMachine) {
              setMachineToDelete(null);
            }
          }}
        >
          <div 
            className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border-2 border-rose-300 flex flex-col items-center text-center gap-5 relative animate-in zoom-in-95 duration-200"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Big Alert Icon */}
            <div className="w-20 h-20 rounded-full bg-rose-100 border-4 border-rose-200 flex items-center justify-center text-rose-600 shadow-md">
              <AlertTriangle className="w-10 h-10 stroke-[2.5] animate-pulse" />
            </div>

            {/* Warning Header */}
            <div className="flex flex-col gap-1.5">
              <span className="px-3.5 py-1 bg-rose-600 text-white font-black text-xs uppercase tracking-widest rounded-full self-center shadow-xs">
                ⚠️ ¡ATENCIÓN CRÍTICA!
              </span>
              <h3 className="text-xl sm:text-2xl font-black text-[#324354] leading-tight">
                ¿Confirmas la eliminación permanente de este equipo?
              </h3>
            </div>

            {/* Machine Target Info Card */}
            <div className="w-full bg-[#F6F3EE] p-4 rounded-2xl border border-gray-200 text-left flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                {machineToDelete.codigo && (
                  <span className="px-2 py-0.5 bg-slate-100 font-mono font-bold text-slate-800 rounded text-xs border border-slate-200">
                    {machineToDelete.codigo}
                  </span>
                )}
                {machineToDelete.planta && (
                  <span className="px-2 py-0.5 bg-white text-gray-700 rounded text-xs font-semibold border border-gray-200">
                    Planta: {machineToDelete.planta}
                  </span>
                )}
                <span className="text-xs font-mono text-gray-400 ml-auto">
                  ID #{machineToDelete.id}
                </span>
              </div>
              <strong className="text-base text-[#324354] font-black break-words">
                {machineToDelete.nombre}
              </strong>
            </div>

            {/* Irreversible Impact Notice */}
            <div className="w-full bg-rose-50 border border-rose-200 p-3.5 rounded-xl text-left flex items-start gap-2.5 text-xs text-rose-900 leading-relaxed font-medium">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <strong className="block text-rose-950 font-bold mb-0.5">Esta acción es irreversible:</strong>
                El registro será borrado definitivamente de la base de datos de <strong>Supabase</strong>. Toda la ficha técnica, especificaciones y enlaces asociados se perderán.
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-3 w-full pt-2">
              <button
                type="button"
                onClick={() => setMachineToDelete(null)}
                disabled={deletingMachine}
                className="flex-1 py-3 px-4 bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold rounded-2xl text-xs sm:text-sm transition-all border border-gray-300 cursor-pointer disabled:opacity-50"
              >
                No, Cancelar y Conservar
              </button>

              <button
                type="button"
                onClick={handleConfirmDeleteMachine}
                disabled={deletingMachine}
                className="flex-1 py-3 px-4 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-2xl text-xs sm:text-sm transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {deletingMachine ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Eliminando...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    <span>Sí, Eliminar Definitivamente</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Fullscreen Photo Preview (Lightbox) */}
      {previewImage && (
        <div
          className="fixed inset-0 z-[10001] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in"
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] bg-white rounded-3xl p-4 shadow-2xl flex flex-col items-center gap-3 border border-[#e2ded5]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between w-full px-2">
              <span className="text-xs font-bold text-[#324354] uppercase tracking-wider flex items-center gap-2">
                <Camera className="w-4 h-4 text-[#7B8E90]" />
                <span>Evidencia Fotográfica del Correctivo</span>
              </span>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-full cursor-pointer transition-colors"
                title="Cerrar vista"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="max-h-[78vh] overflow-auto rounded-2xl flex items-center justify-center bg-[#F6F3EE] p-2">
              <img
                src={previewImage}
                alt="Evidencia Ampliada"
                className="max-h-[72vh] w-auto max-w-full object-contain rounded-xl shadow-md"
              />
            </div>
          </div>
        </div>
      )}

    </div>
  );
}



