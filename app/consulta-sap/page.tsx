'use client'

import { useEffect, useState, useRef } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import Header from '@/components/opt-sistemica/Header'
import componentsData from './components_data.json'
import * as XLSX from 'xlsx'
import { toast } from 'sonner'
import { imprimirOrdenes } from '@/lib/imprimirOrdenes'
import { Boxes, FileSpreadsheet, Download, RefreshCw, Copy, Check, PackageSearch, Search, Loader2, Printer, Calendar, AlertTriangle, Camera, ArrowLeftRight, ClipboardList, ChevronDown, ChevronUp } from 'lucide-react'
import LiberacionMueblesView from '@/components/liberacion-muebles/LiberacionMueblesView'
import SolicitudTrasladoView from '@/components/sap/SolicitudTrasladoView'
import TrasladosDiariosSap from '@/components/sap/TrasladosDiariosSap'
import InventariosCiclicosPage from '@/app/inventarios-ciclicos/page'
import CarruselPestanas from '@/components/ui/CarruselPestanas'

interface ComponentItem {
    id: number;
    tipo: string;
    no: string;
    descripcion: string;
    cantBase: number | string;
    ratioBase: number | string;
    cantRequerida: number | string;
    consumido: number | string;
    disponible: number | string;
    unidadMedida: string;
    almacen: string;
    metodoEmision: string;
    ctaWip?: string;
    dimension1?: string;
    secuenciaRuta?: string;
    docAprovisionamiento?: string;
    permitirDocAprov?: boolean;
}

interface OrderData {
    tipo: string;
    estado: string;
    noProducto: string;
    descripcionProducto: string;
    cantPlanificada: number;
    nombreUN: string;
    almacen: string;
    socioNegocio: string;
    metodoEnrutamiento: string;
    aprovisionarArticulos: boolean;
    noOrden: string;
    fechaOrden: string;
    fechaInicio: string;
    fechaFinalizacion: string;
    usuario: string;
    origen: string;
    vinculadoA: string;
    pedidoVinculado: string;
    cliente: string;
    centroCostos: string;
    proyecto: string;
    comentarios: string;
    observacionesEmpaque: string;
    cantCompletada?: number;
    cantRechazada?: number;
    fechaCierreReal?: string;
    asientoContable?: string;
    componentes: ComponentItem[];
}

interface SemaforoItem {
    id: number;
    originnum: string;
    nroOp: string;
    sku: string;
    descripcion: string;
    planta: string;
    familia: string;
    tipoOrden: string;
    cantPendiente: string;
    cantPendItem: string | null;
    cantTotal: string;
    disponiblePt01: string;
    disponiblePt08: string;
    fechaCreacionOp: string;
    estado: string;
    fechaRecomendadaLiberacion: string;
    fechaRealLiberacion: string;
    consumoParaLiberar: string;
    colorLiberacionTxt: string;
    colorLiberacion: string;
    cumplimientoLiberacion: string;
    fechaEntregaLote: string;
    fechaRecomendadaEntrega: string;
    fechaCierreOp: string | null;
    fechaIdealEntregaProduccion: string;
    consumoAmortiguadorPlanta: string;
    colorProduccionTxt: string;
    colorProduccion: string;
    cumplimientoPlanta: string;
    diasRetrazoFirplak: string;
    colorFirplakTxt: string;
    colorFirplak: string;
    cumplimientoFirplak: string;
    fechaPrometidaEntregaItem: string;
    destino: string;
    numLote: string;
    molde: string | null;
    capacidadMolde: string | null;
    fechaCargaMolde: string;
    amortiguador: string;
    cliente: string;
}

interface ReleasedOrderItem {
    id: number;
    docNum: string;
    tipo: string;
    status: string;
    fechaFabricacion: string;
    fechaFinalizacion: string;
    fechaCierre: string;
    codigoCliente: string;
    nombreSN: string;
    itemCode: string;
    itemName: string;
    almacen: string;
    cantPlanificada: number;
    cantCompletada: number;
    pendiente: number;
    usuario: string;
}

interface EntregaProduccionItem {
    id: number;
    docNum: string;
    itemCode: string;
    descripcion: string;
    cantidad: number;
    whsCode: string;
    familia: string;
    ov: string;
    numLote: string;
    tipoOrden: string;
    docNumOP: string;
    bloqueado: string;
}

interface SapItemWarehouse {
    warehouseCode: string;
    warehouseName?: string;
    locked?: boolean;
    inStock: number;
    committed: number;
    ordered: number;
    available?: number;
    minStock?: number;
    maxStock?: number;
    requiredStock?: number;
    itemCost?: number;
    dispReal?: number;
    amortiguadorToc?: string | number;
    minOrderQty?: number;
    leadTime?: number;
    reabastecimientoMin?: number;
    tiempoReabastecimiento?: string | number;
}

export interface SapItemData {
    itemCode: string;
    itemName: string;
    foreignName?: string;
    itemClass?: string;
    itemsGroupCode?: string;
    uomGroup?: string;
    priceList?: string;
    price?: string;
    barCode?: string;
    inventoryItem?: boolean;
    salesItem?: boolean;
    purchaseItem?: boolean;
    assetItem?: boolean;
    manufacturer?: string;
    valid?: boolean;
    frozen?: boolean;
    activeStatus?: string;
    vatLiable?: boolean;
    taxSubject?: boolean;
    defaultWarehouse?: string;
    salesUnit?: string;
    purchaseUnit?: string;
    inventoryUOM?: string;
    quantityOnStock?: number;
    quantityOrderedFromVendors?: number;
    quantityOrderedByCustomers?: number;
    warehouses?: SapItemWarehouse[];
    bomComponents?: any[];
}

const DEFAULT_WAREHOUSES_LIST: SapItemWarehouse[] = [
    { warehouseCode: "CN-01", warehouseName: "Sala Exhibición FPK Medellín", locked: false, inStock: 1, committed: 0, ordered: 0, available: 1, minStock: 0, maxStock: 0, requiredStock: 0, itemCost: 185455.01, dispReal: 1.00 },
    { warehouseCode: "CN-02", warehouseName: "Consignación Maquila", locked: false, inStock: 0, committed: 0, ordered: 0, available: 0, minStock: 0, maxStock: 0, requiredStock: 0, itemCost: 0, dispReal: 0.00 },
    { warehouseCode: "CN-03", warehouseName: "Sala Exhibición FPK Bogotá", locked: false, inStock: 3, committed: 0, ordered: 0, available: 3, minStock: 0, maxStock: 0, requiredStock: 0, itemCost: 148128.30, dispReal: 3.00 },
    { warehouseCode: "CO-01", warehouseName: "Contabilidad", locked: false, inStock: 0, committed: 0, ordered: 0, available: 0, minStock: 0, maxStock: 0, requiredStock: 0, itemCost: 0, dispReal: 0.00 },
    { warehouseCode: "CT-01", warehouseName: "Consignación Proveedores", locked: false, inStock: 0, committed: 0, ordered: 0, available: 0, minStock: 0, maxStock: 0, requiredStock: 0, itemCost: 0, dispReal: 0.00 },
    { warehouseCode: "CT-02", warehouseName: "Recuperación de Producto", locked: false, inStock: 1, committed: 0, ordered: 0, available: 1, minStock: 0, maxStock: 0, requiredStock: 0, itemCost: 94142.26, dispReal: 1.00 },
    { warehouseCode: "CT-08", warehouseName: "Devoluciones Consignaciones", locked: false, inStock: 0, committed: 0, ordered: 0, available: 0, minStock: 0, maxStock: 0, requiredStock: 0, itemCost: 0, dispReal: 0.00 },
    { warehouseCode: "MP-01", warehouseName: "Materias Primas", locked: false, inStock: 0, committed: 0, ordered: 0, available: 0, minStock: 0, maxStock: 0, requiredStock: 0, itemCost: 0, dispReal: 0.00 },
    { warehouseCode: "MP-02", warehouseName: "Importaciones - Mercancía", locked: false, inStock: 0, committed: 0, ordered: 0, available: 0, minStock: 0, maxStock: 0, requiredStock: 0, itemCost: 0, dispReal: 0.00 },
    { warehouseCode: "MP-03", warehouseName: "Planta Fibra de Vidrio", locked: false, inStock: 0, committed: 0, ordered: 0, available: 0, minStock: 0, maxStock: 0, requiredStock: 0, itemCost: 59482.58, dispReal: 0.00 },
    { warehouseCode: "MP-04", warehouseName: "Producción Muebles", locked: false, inStock: 0, committed: 0, ordered: 0, available: 0, minStock: 0, maxStock: 0, requiredStock: 0, itemCost: 0, dispReal: 0.00 },
    { warehouseCode: "MP-05", warehouseName: "Planta RTM", locked: false, inStock: 0, committed: 0, ordered: 0, available: 0, minStock: 0, maxStock: 0, requiredStock: 0, itemCost: 0, dispReal: 0.00 },
    { warehouseCode: "MP-06", warehouseName: "Moldes", locked: false, inStock: 0, committed: 0, ordered: 0, available: 0, minStock: 0, maxStock: 0, requiredStock: 0, itemCost: 89598.20, dispReal: 0.00 },
    { warehouseCode: "MP-07", warehouseName: "Servicios", locked: false, inStock: 0, committed: 0, ordered: 0, available: 0, minStock: 0, maxStock: 0, requiredStock: 0, itemCost: 0, dispReal: 0.00 },
    { warehouseCode: "MP-08", warehouseName: "Devoluciones de Materias Primas", locked: false, inStock: 0, committed: 0, ordered: 0, available: 0, minStock: 0, maxStock: 0, requiredStock: 0, itemCost: 0, dispReal: 0.00 },
    { warehouseCode: "MP-09", warehouseName: "I+D+I", locked: false, inStock: 0, committed: 0, ordered: 0, available: 0, minStock: 0, maxStock: 0, requiredStock: 0, itemCost: 0, dispReal: 0.00 },
    { warehouseCode: "MP-10", warehouseName: "Planta Mármol Sintético", locked: false, inStock: 0, committed: 0, ordered: 0, available: 0, minStock: 0, maxStock: 0, requiredStock: 0, itemCost: 66464.74, dispReal: 0.00 },
    { warehouseCode: "MP-11", warehouseName: "Materias Primas CEFI", locked: false, inStock: 0, committed: 0, ordered: 0, available: 0, minStock: 0, maxStock: 0, requiredStock: 0, itemCost: 0, dispReal: 0.00 },
    { warehouseCode: "MP-12", warehouseName: "Producción Muebles CEFI", locked: false, inStock: 0, committed: 0, ordered: 0, available: 0, minStock: 0, maxStock: 0, requiredStock: 0, itemCost: 0, dispReal: 0.00 },
    { warehouseCode: "PT-01", warehouseName: "Producto Terminado Decorado", locked: false, inStock: 38, committed: 35, ordered: 14, available: 17, minStock: 17, maxStock: 0, requiredStock: 0, itemCost: 94817.37, dispReal: 3.00 },
    { warehouseCode: "PT-02", warehouseName: "Producto Terminado", locked: false, inStock: 33, committed: 55, ordered: 21, available: -1, minStock: 0, maxStock: 0, requiredStock: 0, itemCost: 95173.50, dispReal: -22.00 },
    { warehouseCode: "PT-03", warehouseName: "Devoluciones en sitio", locked: false, inStock: 2, committed: 0, ordered: 0, available: 2, minStock: 0, maxStock: 0, requiredStock: 0, itemCost: 94597.24, dispReal: 2.00 },
    { warehouseCode: "PT-04", warehouseName: "Devoluciones en tránsito", locked: false, inStock: 0, committed: 0, ordered: 0, available: 0, minStock: 0, maxStock: 0, requiredStock: 0, itemCost: 94163.94, dispReal: 0.00 },
    { warehouseCode: "PT-05", warehouseName: "Devoluciones cambio", locked: false, inStock: 0, committed: 0, ordered: 0, available: 0, minStock: 0, maxStock: 0, requiredStock: 0, itemCost: 93547.46, dispReal: 0.00 },
    { warehouseCode: "PT-06", warehouseName: "Saldos", locked: false, inStock: 6, committed: 0, ordered: 0, available: 6, minStock: 0, maxStock: 0, requiredStock: 0, itemCost: 92383.51, dispReal: 6.00 },
    { warehouseCode: "PT-07", warehouseName: "Ferias", locked: false, inStock: 0, committed: 0, ordered: 0, available: 0, minStock: 0, maxStock: 0, requiredStock: 0, itemCost: 99747.23, dispReal: 0.00 },
    { warehouseCode: "PT-08", warehouseName: "Eventos", locked: false, inStock: 0, committed: 0, ordered: 0, available: 0, minStock: 0, maxStock: 0, requiredStock: 0, itemCost: 93619.29, dispReal: 0.00 },
    { warehouseCode: "PT-09", warehouseName: "Fulfillment", locked: false, inStock: 0, committed: 0, ordered: 0, available: 0, minStock: 0, maxStock: 0, requiredStock: 0, itemCost: 0, dispReal: 0.00 },
    { warehouseCode: "PT-10", warehouseName: "Sala Disponible FPK Medellín", locked: false, inStock: 5, committed: 0, ordered: 0, available: 5, minStock: 2, maxStock: 0, requiredStock: 0, itemCost: 94135.89, dispReal: 5.00 },
    { warehouseCode: "PT-11", warehouseName: "Sala Disponible FPK Bogotá", locked: false, inStock: 5, committed: 0, ordered: 0, available: 5, minStock: 2, maxStock: 0, requiredStock: 0, itemCost: 94577.04, dispReal: 5.00 }
];

const DEFAULT_ITEM_MOCK: SapItemData = {
    itemCode: "VBAN01-0039-000-0100",
    itemName: "LAVAMANOS SIENA 79X48 BRILLANTE BLANCO",
    foreignName: "SIENA LAVATORY 31INX19IN WHITE 100",
    itemClass: "Artículos",
    itemsGroupCode: "BAN01-Lavam FIRPLAK",
    uomGroup: "Manual",
    priceList: "1. Lista Base 2020",
    price: "$ 433,791.00",
    barCode: "7707324386799",
    inventoryItem: true,
    salesItem: true,
    purchaseItem: false,
    assetItem: false,
    manufacturer: "FIRPLAK",
    valid: true,
    frozen: false,
    activeStatus: "Activo",
    vatLiable: true,
    taxSubject: true,
    defaultWarehouse: "PT-02",
    salesUnit: "UN",
    purchaseUnit: "UN",
    inventoryUOM: "UN",
    quantityOnStock: 103,
    quantityOrderedFromVendors: 35,
    quantityOrderedByCustomers: 90,
    warehouses: DEFAULT_WAREHOUSES_LIST
};

const BOM_SAMPLE_DATA = [
    { id: 1, tipo: "Artículo", no: "PZCO01-0002-000-0000", descripcion: "CIF POR MINUTO", cantidad: "50", uom: "MIN", almacen: "MP-10", metodoEmision: "Notificación", costoEst: "****", listaPrecios: "**** Último precio de compra", costoEstTotal: "****", precioUnitario: "", total: "", ctaWip: "0" },
    { id: 2, tipo: "Artículo", no: "PZCO01-0001-000-0000", descripcion: "MANO OBRA POR MIN MARMOL SINTETICO", cantidad: "50", uom: "MIN", almacen: "MP-10", metodoEmision: "Notificación", costoEst: "****", listaPrecios: "**** Último precio de compra", costoEstTotal: "****", precioUnitario: "", total: "", ctaWip: "0" },
    { id: 3, tipo: "Artículo", no: "PINP01-0006-000-0000", descripcion: "MEZCLA POLIMERO COLADO", cantidad: "12", uom: "KG", almacen: "MP-10", metodoEmision: "Notificación", costoEst: "****", listaPrecios: "**** Último precio de compra", costoEstTotal: "****", precioUnitario: "", total: "", ctaWip: "0" },
    { id: 4, tipo: "Artículo", no: "CMPD01-0048-000-0000", descripcion: "PEROXIDO NOROX 925H", cantidad: "14", uom: "GR", almacen: "MP-10", metodoEmision: "Manual", costoEst: "****", listaPrecios: "**** 1. Lista Base 2020", costoEstTotal: "****", precioUnitario: "", total: "", ctaWip: "0" },
    { id: 5, tipo: "Artículo", no: "CEMP02-0250-000-0000", descripcion: "INSTRUCCIONES LAVAMANOS ESP/ING NUEVA CON INSTR PERF Y CUIDADO FPK", cantidad: "1", uom: "UN", almacen: "MP-10", metodoEmision: "Manual", costoEst: "****", listaPrecios: "**** Último precio de compra", costoEstTotal: "****", precioUnitario: "$ 75.00", total: "$ 75.00", ctaWip: "0" },
    { id: 6, tipo: "Artículo", no: "PGEL01-0003-000-0100", descripcion: "GELCOAT BLANCO 888 EN PROCESO (MARMOL SINTETICO)", cantidad: "0.56", uom: "KG", almacen: "MP-10", metodoEmision: "Manual", costoEst: "****", listaPrecios: "**** Último precio de compra", costoEstTotal: "****", precioUnitario: "$ 19,015.00", total: "$ 10,648.40", ctaWip: "0" },
    { id: 7, tipo: "Artículo", no: "CEMP02-0255-000-0000", descripcion: "CAJA LVM SIENA 79X48 (31X19IN)", cantidad: "1", uom: "UN", almacen: "MP-10", metodoEmision: "Manual", costoEst: "****", listaPrecios: "**** 1. Lista Base 2020", costoEstTotal: "****", precioUnitario: "", total: "", ctaWip: "0" },
    { id: 8, tipo: "Artículo", no: "CEMP02-0226-000-0000", descripcion: "ETIQUETA REVISION CALIDAD PC", cantidad: "1", uom: "UN", almacen: "MP-10", metodoEmision: "Manual", costoEst: "****", listaPrecios: "**** 1. Lista Base 2020", costoEstTotal: "****", precioUnitario: "", total: "", ctaWip: "0" }
];

const EMPTY_ITEM: SapItemData = {
    itemCode: "",
    itemName: "",
    foreignName: "",
    itemClass: "Artículos",
    itemsGroupCode: "",
    uomGroup: "",
    priceList: "",
    price: "",
    barCode: "",
    inventoryItem: false,
    salesItem: false,
    purchaseItem: false,
    assetItem: false,
    manufacturer: "",
    valid: false,
    frozen: false,
    activeStatus: "",
    vatLiable: false,
    taxSubject: false,
    defaultWarehouse: "",
    salesUnit: "",
    purchaseUnit: "",
    inventoryUOM: "",
    quantityOnStock: 0,
    quantityOrderedFromVendors: 0,
    quantityOrderedByCustomers: 0,
    warehouses: []
};

const EMPTY_ORDER: OrderData = {
    tipo: "",
    estado: "",
    noProducto: "",
    descripcionProducto: "",
    cantPlanificada: 0,
    nombreUN: "",
    almacen: "",
    socioNegocio: "",
    metodoEnrutamiento: "",
    aprovisionarArticulos: false,
    noOrden: "",
    fechaOrden: "",
    fechaInicio: "",
    fechaFinalizacion: "",
    usuario: "",
    origen: "",
    vinculadoA: "",
    pedidoVinculado: "",
    cliente: "",
    centroCostos: "",
    proyecto: "",
    comentarios: "",
    observacionesEmpaque: "",
    componentes: []
};

// Orden del pantallazo exacto de SAP
const order2257338: OrderData = {
    tipo: "Estándar",
    estado: "Liberado",
    noProducto: "VHPT03-0003-000-0100",
    descripcionProducto: "HIDROMASAJE NORUEGA ISLA 156 BLANCO-C2-KT-0100",
    cantPlanificada: 3,
    nombreUN: "UN",
    almacen: "PT-02",
    socioNegocio: "AC890927404-01",
    metodoEnrutamiento: "En Fecha de inicio",
    aprovisionarArticulos: false,
    noOrden: "2257338",
    fechaOrden: "15/07/2026",
    fechaInicio: "15/07/2026",
    fechaFinalizacion: "29/07/2026",
    usuario: "Alejandra Londoño",
    origen: "Pedido de cliente",
    vinculadoA: "Pedido de cliente",
    pedidoVinculado: "160854",
    cliente: "CN901252141-02",
    centroCostos: "",
    proyecto: "",
    comentarios: "",
    observacionesEmpaque: "",
    cantCompletada: 0,
    cantRechazada: 0,
    fechaCierreReal: "",
    asientoContable: "",
    componentes: componentsData as ComponentItem[]
};

// Generador dinámico para simular consulta en tiempo real
const generateMockOrder = (no: string): OrderData => {
    if (no === "2257338") return order2257338;

    const numVal = parseInt(no.replace(/\D/g, '')) || 2257338;
    const productTypes = [
        { code: "VHPT01-0002-000-0100", desc: "BAÑERA LONDRES 170 BLANCO-C1" },
        { code: "VHPT02-0005-000-0200", desc: "HIDROMASAJE MILAN 160 GRIS-C2" },
        { code: "VHPT04-0010-000-0100", desc: "LAVAMANOS FLORENCIA SUSPENDIDO BLANCO" },
        { code: "VHPT05-0012-000-0300", desc: "BAÑERA CORCEGA 150 BEIGE-C3" },
        { code: "VHPT03-0003-000-0100", desc: "HIDROMASAJE NORUEGA ISLA 156 BLANCO-C2-KT-0100" }
    ];
    const prodInfo = productTypes[numVal % productTypes.length];
    const cantPlan = (numVal % 10) + 1;
    const orderStates = ["Liberado", "Planificado", "Cerrado", "Histórico"];
    const orderState = orderStates[numVal % orderStates.length];

    const componentPool = componentsData as ComponentItem[];

    return {
        tipo: "Estándar",
        estado: orderState,
        noProducto: prodInfo.code,
        descripcionProducto: prodInfo.desc,
        cantPlanificada: cantPlan,
        nombreUN: "UN",
        almacen: "PT-02",
        socioNegocio: `AC890927404-0${(numVal % 4) + 1}`,
        metodoEnrutamiento: "En Fecha de inicio",
        aprovisionarArticulos: false,
        noOrden: no,
        fechaOrden: "15/07/2026",
        fechaInicio: "15/07/2026",
        fechaFinalizacion: "29/07/2026",
        usuario: numVal % 2 === 0 ? "Alejandra Londoño" : "Mauricio Restrepo",
        origen: "Pedido de cliente",
        vinculadoA: "Pedido de cliente",
        pedidoVinculado: String(160850 + (numVal % 100)),
        cliente: `CN901252141-0${(numVal % 8) + 1}`,
        centroCostos: numVal % 2 === 0 ? "MANUF-01" : "",
        proyecto: numVal % 3 === 0 ? "PROY-ESP-FPL" : "",
        comentarios: "",
        observacionesEmpaque: "",
        cantCompletada: 0,
        cantRechazada: 0,
        fechaCierreReal: "",
        asientoContable: "",
        componentes: componentPool
    };
};

// Aviso en rojo con los datos que SAP no entregó o no se reconocen (evita falsos positivos)
const AvisoFaltantesSap = ({ faltantes }: { faltantes: string[] }) => faltantes.length ? (
    <div className="mx-2 mt-1 px-2.5 py-1.5 bg-red-50 border border-red-400 text-red-800 text-[11px] font-semibold flex items-start gap-1.5 select-text" role="alert">
        <span className="shrink-0 w-4 h-4 rounded-full bg-red-600 text-white text-[10px] font-black flex items-center justify-center">!</span>
        <span>SAP no entregó o no se reconoce: {faltantes.join(' · ')}. Verifique en SAP antes de usar estos datos.</span>
    </div>
) : null;

// Estado de la última consulta a SAP (el distintivo verde solo aparece si la consulta respondió)
const EstadoConsultaSap = ({ estado }: { estado: 'sin-consulta' | 'ok' | 'error' }) => estado === 'sin-consulta' ? null : (
    <span className={`text-[10px] px-2 py-0.5 rounded font-bold border ${estado === 'ok' ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-red-100 text-red-800 border-red-300'}`}>
        {estado === 'ok' ? 'SAP respondió' : 'Error al consultar SAP'}
    </span>
);

// Aviso rojo del Semáforo: información crítica, se pide enviar captura al Director de Manufactura
const AvisoErrorSemaforo = ({ titulo, lineas, detalle, hora }: { titulo: string; lineas: string[]; detalle?: string; hora: string }) => (
    <div role="alert" className="w-full max-w-3xl bg-red-50 border-2 border-red-500 rounded-2xl p-4 sm:p-5 text-left space-y-3 select-text shadow-sm">
        <div className="flex items-start gap-3">
            <AlertTriangle size={26} className="text-red-600 shrink-0 mt-0.5" />
            <div className="min-w-0 space-y-1">
                <h3 className="text-sm sm:text-base font-black text-red-800">{titulo}</h3>
                {lineas.length === 1 ? (
                    <p className="text-sm font-semibold text-red-800">{lineas[0]}</p>
                ) : (
                    <ul className="list-disc pl-5 text-xs sm:text-sm font-semibold text-red-800 space-y-0.5">
                        {lineas.map((l, i) => <li key={i}>{l}</li>)}
                    </ul>
                )}
                {detalle && <p className="text-[11px] font-mono text-red-700/80 break-all">Detalle técnico: {detalle}</p>}
                <p className="text-[11px] text-red-700">Fecha y hora: {hora}</p>
            </div>
        </div>
        <div className="bg-red-600 text-white rounded-xl px-3 py-2 text-xs sm:text-sm font-bold flex items-center gap-2">
            <Camera size={18} className="shrink-0" />
            <span>Toma una captura de pantalla de este mensaje y envíalo al Director de Manufactura para corregirlo.</span>
        </div>
    </div>
);

const SapLinkArrow = () => (
    <span title="Navegar en SAP" className="inline-flex items-center">
        <svg
            className="w-3.5 h-3.5 text-[#f5a623] cursor-pointer inline-block mx-1 hover:scale-110 active:scale-95 transition-all shrink-0 select-none"
            viewBox="0 0 24 24"
            fill="currentColor"
        >
            <path d="M12 2l10 10-10 10v-6H2v-8h10V2z" />
        </svg>
    </span>
);

export default function ConsultaSAPPage() {
    const router = useRouter()
    const [user, setUser] = useState<any>(null)
    const [loading, setLoading] = useState(true)

    // SubHeader Tabs: Consulta Ordenes vs Consulta por Producto vs Query - Semáforo vs Query - Ordenes Liberadas vs Query - Entregas Producción vs Liberación Muebles
    const [subHeaderTab, setSubHeaderTab] = useState<'consulta-ordenes' | 'consulta-producto' | 'query-semaforo' | 'query-ordenes-liberadas' | 'query-entregas-produccion' | 'liberacion-muebles' | 'solicitud-traslados-pedidos' | 'traslados-diarios' | 'informe-auditoria-stocks'>(
        // Al llegar desde el recibo físico con ?solicitud=1, abre directo la Solicitud de traslado (prellenada)
        typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('solicitud') === '1' ? 'solicitud-traslados-pedidos' : 'consulta-ordenes'
    )
    // La flecha de la pestaña "Inventarios Cíclicos" oculta/muestra su barra de sub-pestañas
    const [invSubnavAbierta, setInvSubnavAbierta] = useState(true)

    // Estados Consulta por Producto (Datos maestros de artículo) - Inicialmente Vacíos
    const [itemCodeInput, setItemCodeInput] = useState("")
    const [itemNameInput, setItemNameInput] = useState("")
    const [activeItem, setActiveItem] = useState<SapItemData>(EMPTY_ITEM)
    const [itemLoading, setItemLoading] = useState(false)
    const [itemInnerTab, setItemInnerTab] = useState<'inventario' | 'lista-materiales'>('inventario')
    const [itemMatches, setItemMatches] = useState<Array<{ itemCode: string; itemName: string }>>([])
    const [itemFaltantes, setItemFaltantes] = useState<string[]>([])
    const [itemEstadoSap, setItemEstadoSap] = useState<'sin-consulta' | 'ok' | 'error'>('sin-consulta')

    // ===== Buscador unificado de artículos (código o descripción, se anticipa mientras escribe) =====
    const [prodBusqueda, setProdBusqueda] = useState('')
    const [prodSug, setProdSug] = useState<Array<{ codigo: string; descripcion: string; unidad: string }>>([])
    const [prodSugAbierta, setProdSugAbierta] = useState(false)
    const [prodSugIdx, setProdSugIdx] = useState(0)
    const [prodSugCargando, setProdSugCargando] = useState(false)
    const [prodSugPos, setProdSugPos] = useState<{ left: number; top: number; width: number } | null>(null)
    const prodInputRef = useRef<HTMLInputElement>(null)

    // Busca mientras escribe (espera un momento a que deje de escribir y cancela la consulta anterior)
    useEffect(() => {
        const t = prodBusqueda.trim()
        if (t.length < 2) { setProdSug([]); setProdSugAbierta(false); setProdSugCargando(false); return }
        let vigente = true
        const ctrl = new AbortController()
        setProdSugCargando(true)
        const id = setTimeout(() => {
            supabase.auth.getSession()
                .then(({ data }) => fetch(`/api/sap/solicitud-traslado?accion=articulos&q=${encodeURIComponent(t)}`, {
                    signal: ctrl.signal,
                    headers: { Authorization: `Bearer ${data.session?.access_token ?? ''}` },
                }))
                .then(r => r.json())
                .then(j => {
                    if (!vigente) return
                    setProdSug(j.articulos || []); setProdSugIdx(0)
                    const r2 = prodInputRef.current?.getBoundingClientRect()
                    if (r2) setProdSugPos({ left: r2.left, top: r2.bottom + 1, width: Math.max(r2.width, 520) })
                    setProdSugAbierta(document.activeElement === prodInputRef.current)
                })
                .catch(() => { if (vigente) setProdSug([]) })
                .finally(() => { if (vigente) setProdSugCargando(false) })
        }, 180)
        return () => { vigente = false; ctrl.abort(); clearTimeout(id) }
    }, [prodBusqueda])

    // La lista sigue al campo si la página se desplaza o cambia de tamaño
    useEffect(() => {
        if (!prodSugAbierta) return
        const mover = () => { const r = prodInputRef.current?.getBoundingClientRect(); if (r) setProdSugPos({ left: r.left, top: r.bottom + 1, width: Math.max(r.width, 520) }) }
        window.addEventListener('scroll', mover, true); window.addEventListener('resize', mover)
        return () => { window.removeEventListener('scroll', mover, true); window.removeEventListener('resize', mover) }
    }, [prodSugAbierta])

    const elegirProd = (codigo: string) => {
        setProdSugAbierta(false); setProdSug([])
        setProdBusqueda(codigo)
        void handleItemSearch('code', codigo)
    }

    const handleItemSearch = async (byField: 'code' | 'name', searchTermOverride?: string) => {
        const val = searchTermOverride || (byField === 'code' ? itemCodeInput.trim() : itemNameInput.trim());
        if (!val) {
            toast.error("Por favor ingresa un número de artículo o descripción");
            return;
        }
        setItemLoading(true);
        setItemMatches([]);
        try {
            const param = byField === 'code' ? `code=${encodeURIComponent(val)}` : `query=${encodeURIComponent(val)}`;
            const res = await fetch(`/api/sap/items?${param}`);
            const data = await res.json();
            if (res.ok && data.item) {
                const faltantes: string[] = data.faltantes || [];
                setActiveItem(data.item);
                setItemCodeInput(data.item.itemCode);
                setItemNameInput(data.item.itemName);
                setItemMatches(data.matches || []);
                setItemFaltantes(faltantes);
                setItemEstadoSap('ok');
                if (faltantes.length) toast.error(`Artículo ${data.item.itemCode}: SAP no entregó ${faltantes.length} dato(s). Revise el aviso en rojo.`);
                else toast.success(`Artículo ${data.item.itemCode} cargado desde SAP B1`);
            } else {
                // No se deja en pantalla el artículo anterior: parecería el consultado
                setActiveItem(EMPTY_ITEM);
                setItemFaltantes([]);
                setItemEstadoSap('error');
                toast.error(data.error || "No se encontró el artículo en SAP B1");
            }
        } catch (err: any) {
            console.error("Error al consultar artículo SAP:", err);
            setActiveItem(EMPTY_ITEM);
            setItemFaltantes([]);
            setItemEstadoSap('error');
            toast.error("Error al conectar con SAP B1");
        } finally {
            setItemLoading(false);
        }
    };

    // Estados de búsqueda e interfaz SAP (Consulta Ordenes) - Inicialmente Vacíos
    const [searchQuery, setSearchQuery] = useState("")
    const [activeOrder, setActiveOrder] = useState<OrderData>(EMPTY_ORDER)
    const [orderFaltantes, setOrderFaltantes] = useState<string[]>([])
    const [orderEstadoSap, setOrderEstadoSap] = useState<'sin-consulta' | 'ok' | 'error'>('sin-consulta')
    const [tabActive, setTabActive] = useState<'componentes' | 'resumen' | 'anexos'>('componentes')
    const [currentTime, setCurrentTime] = useState("")

    // Estado para ordenamiento de tabla Componentes
    const [compSortCol, setCompSortCol] = useState<keyof ComponentItem | null>(null)
    const [compSortDir, setCompSortDir] = useState<'asc' | 'desc'>('asc')
    // Orden de la Lista de Materiales (Consulta por Producto): clic en el encabezado, igual que en Consulta Órdenes
    const [bomSortCol, setBomSortCol] = useState<string | null>(null)
    const [bomSortDir, setBomSortDir] = useState<'asc' | 'desc'>('asc')

    // Anchos redimensionables para tabla Componentes
    const [compColWidths, setCompColWidths] = useState<Record<string, number>>({
        id: 45,
        tipo: 70,
        no: 190,
        descripcion: 340,
        cantBase: 100,
        ratioBase: 90,
        cantRequerida: 110,
        consumido: 90,
        disponible: 110,
        unidadMedida: 170,
        almacen: 90,
        metodoEmision: 120,
        ctaWip: 90,
        dimension1: 100,
        secuenciaRuta: 120,
        docAprovisionamiento: 190,
        permitirDocAprov: 210
    });

    // Anchos redimensionables para tabla Query - Semáforo
    const [semaforoColWidths, setSemaforoColWidths] = useState<Record<string, number>>({
        id: 45,
        originnum: 100,
        nroOp: 110,
        sku: 190,
        descripcion: 350,
        planta: 75,
        familia: 85,
        tipoOrden: 110,
        cantPendiente: 110,
        cantPendItem: 110,
        cantTotal: 110
    });

    // Estados para pestaña Query - Semáforo
    const [semaforoFilter, setSemaforoFilter] = useState("")
    const [isExecuting, setIsExecuting] = useState(false)
    const [copiedData, setCopiedData] = useState(false)
    const [semaforoDataList, setSemaforoDataList] = useState<SemaforoItem[]>([])
    const [semaforoHasLoaded, setSemaforoHasLoaded] = useState<boolean>(false)
    const [semaforoDataSource, setSemaforoDataSource] = useState<string>('')
    // Error de la última consulta (se muestra en rojo; nunca se dejan en pantalla datos de una consulta anterior)
    const [semaforoError, setSemaforoError] = useState<{ mensaje: string; detalle?: string; hora: string } | null>(null)
    // Datos faltantes o no reconocidos que informa /api/sap/semaforo aunque la consulta haya respondido
    const [semaforoAdvertencias, setSemaforoAdvertencias] = useState<string[]>([])
    const [semaforoConsultaHora, setSemaforoConsultaHora] = useState<string>("") // hora fija de la consulta (no un reloj)

    // Estados para pestaña Query - Órdenes Liberadas (FPK - Ordenes de fabricación liberadas)
    const [releasedOrdersList, setReleasedOrdersList] = useState<ReleasedOrderItem[]>([])
    const [releasedOrdersLoading, setReleasedOrdersLoading] = useState<boolean>(false)
    const [releasedOrdersHasLoaded, setReleasedOrdersHasLoaded] = useState<boolean>(false)
    const [copiedReleasedData, setCopiedReleasedData] = useState<boolean>(false)

    // Estados para pestaña Query - Entregas Producción (FPK - Entregas Producción Fabián Agudelo)
    const [entregasFromDate, setEntregasFromDate] = useState<string>(() => {
        const now = new Date();
        const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
        const d = String(firstDay.getDate()).padStart(2, '0');
        const m = String(firstDay.getMonth() + 1).padStart(2, '0');
        const y = firstDay.getFullYear();
        return `${d}/${m}/${y}`;
    });
    const [entregasToDate, setEntregasToDate] = useState<string>(() => {
        const now = new Date();
        const d = String(now.getDate()).padStart(2, '0');
        const m = String(now.getMonth() + 1).padStart(2, '0');
        const y = now.getFullYear();
        return `${d}/${m}/${y}`;
    });
    const [entregasList, setEntregasList] = useState<EntregaProduccionItem[]>([]);
    const [entregasLoading, setEntregasLoading] = useState<boolean>(false);
    const [entregasHasLoaded, setEntregasHasLoaded] = useState<boolean>(false);
    const [copiedEntregasData, setCopiedEntregasData] = useState<boolean>(false);

    // Estado para ordenamiento de tabla Query - Semáforo
    const [semaforoSortCol, setSemaforoSortCol] = useState<keyof SemaforoItem | null>(null)
    const [semaforoSortDir, setSemaforoSortDir] = useState<'asc' | 'desc'>('asc')

    useEffect(() => {
        const checkUser = async () => {
            const { data: { user: authUser } } = await supabase.auth.getUser()
            if (!authUser) {
                router.push('/login')
                return
            }
            setUser(authUser)
            setLoading(false)
        }
        checkUser()
    }, [router])

    useEffect(() => {
        // Actualizar reloj de la barra de estado de SAP
        const updateClock = () => {
            const now = new Date()
            const timeStr = now.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
            setCurrentTime(timeStr)
        }
        updateClock()
        const interval = setInterval(updateClock, 1000)
        return () => clearInterval(interval)
    }, [])

    const handleLogout = async () => {
        await supabase.auth.signOut()
        router.push('/login')
    }

    const fetchOrderFromSAP = async (orderNum: string) => {
        const loadingId = toast.loading(`Consultando orden ${orderNum} en SAP...`);
        try {
            const res = await fetch(`/api/sap/production-orders/${orderNum}`);
            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                // No se deja en pantalla la orden anterior: parecería la consultada
                setActiveOrder(EMPTY_ORDER);
                setOrderFaltantes([]);
                setOrderEstadoSap('error');
                toast.error(errData.error || "Orden no encontrada en SAP", { id: loadingId });
                return;
            }
            const data = await res.json();
            const faltantes: string[] = data.faltantes || [];
            setActiveOrder(data);
            setOrderFaltantes(faltantes);
            setOrderEstadoSap('ok');
            setCompSortCol(null);
            if (faltantes.length) toast.error(`Orden ${orderNum}: SAP no entregó ${faltantes.length} dato(s). Revise el aviso en rojo.`, { id: loadingId });
            else toast.success(`Orden ${orderNum} cargada correctamente`, { id: loadingId });
        } catch (error) {
            console.error(error);
            setActiveOrder(EMPTY_ORDER);
            setOrderFaltantes([]);
            setOrderEstadoSap('error');
            toast.error("Error de conexión con SAP", { id: loadingId });
        }
    }

    // Incrustada en el detalle de la orden (?embed=1): sin banner ni pestañas. ?of=NNN consulta esa orden al abrir.
    const [embebida, setEmbebida] = useState(false)
    useEffect(() => {
        const p = new URLSearchParams(window.location.search)
        setEmbebida(p.get('embed') === '1')
        const of = (p.get('of') || '').trim()
        if (/^\d+$/.test(of)) { setSearchQuery(of); fetchOrderFromSAP(of) }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    // Doble clic en el Nº o la descripción de un componente (o clic en su flecha): abre Consulta por Producto con ese artículo
    const abrirArticulo = (codigo: string) => {
        const c = (codigo || '').trim()
        if (!c) return
        setItemCodeInput(c)
        setItemInnerTab('inventario')
        setSubHeaderTab('consulta-producto')
        handleItemSearch('code', c)
    }

    const handleSearch = (e?: React.FormEvent) => {
        if (e) e.preventDefault()
        if (searchQuery.trim() === "") return
        fetchOrderFromSAP(searchQuery.trim());
    }

    useEffect(() => {
        // Al abrir por primera vez los campos salen vacíos
    }, []);

    // Lógica para arrastrar y redimensionar ancho de columnas (Tabla Componentes)
    const handleCompResizeStart = (colKey: string, e: React.MouseEvent) => {
        e.stopPropagation();
        e.preventDefault();

        const startX = e.clientX;
        const startWidth = compColWidths[colKey] || 100;

        const handleMouseMove = (moveEvent: MouseEvent) => {
            const deltaX = moveEvent.clientX - startX;
            const newWidth = Math.max(35, startWidth + deltaX);
            setCompColWidths(prev => ({
                ...prev,
                [colKey]: newWidth
            }));
        };

        const handleMouseUp = () => {
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };

        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);
    };

    // Lógica para arrastrar y redimensionar ancho de columnas (Tabla Semáforo)
    const handleSemaforoResizeStart = (colKey: string, e: React.MouseEvent) => {
        e.stopPropagation();
        e.preventDefault();

        const startX = e.clientX;
        const startWidth = semaforoColWidths[colKey] || 100;

        const handleMouseMove = (moveEvent: MouseEvent) => {
            const deltaX = moveEvent.clientX - startX;
            const newWidth = Math.max(35, startWidth + deltaX);
            setSemaforoColWidths(prev => ({
                ...prev,
                [colKey]: newWidth
            }));
        };

        const handleMouseUp = () => {
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };

        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);
    };

    // Manejo de ordenamiento de Componentes
    const handleCompSort = (col: keyof ComponentItem) => {
        if (compSortCol === col) {
            setCompSortDir(prev => prev === 'asc' ? 'desc' : 'asc');
        } else {
            setCompSortCol(col);
            setCompSortDir('asc');
        }
    };

    const sortedComponentes = [...activeOrder.componentes].sort((a, b) => {
        if (!compSortCol) return 0;
        const valA = a[compSortCol];
        const valB = b[compSortCol];
        if (valA === valB) return 0;
        if (typeof valA === 'number' && typeof valB === 'number') {
            return compSortDir === 'asc' ? valA - valB : valB - valA;
        }
        const strA = String(valA ?? '').toLowerCase();
        const strB = String(valB ?? '').toLowerCase();
        return compSortDir === 'asc' ? strA.localeCompare(strB) : strB.localeCompare(strA);
    });

    // Manejo de ordenamiento de Semáforo
    const handleSemaforoSort = (col: keyof SemaforoItem) => {
        if (semaforoSortCol === col) {
            setSemaforoSortDir(prev => prev === 'asc' ? 'desc' : 'asc');
        } else {
            setSemaforoSortCol(col);
            setSemaforoSortDir('asc');
        }
    };

    // Filtrar los datos de Semáforo
    const filteredSemaforoData = semaforoDataList.filter(item => {
        if (!semaforoFilter.trim()) return true;
        const q = semaforoFilter.toLowerCase();
        return (
            item.originnum.toLowerCase().includes(q) ||
            item.nroOp.toLowerCase().includes(q) ||
            item.sku.toLowerCase().includes(q) ||
            item.descripcion.toLowerCase().includes(q) ||
            item.planta.toLowerCase().includes(q) ||
            item.familia.toLowerCase().includes(q) ||
            item.tipoOrden.toLowerCase().includes(q)
        );
    });

    const sortedSemaforoData = [...filteredSemaforoData].sort((a, b) => {
        if (!semaforoSortCol) return 0;
        const valA = a[semaforoSortCol];
        const valB = b[semaforoSortCol];
        if (valA === valB) return 0;

        const numA = parseFloat(String(valA).replace(',', '.'));
        const numB = parseFloat(String(valB).replace(',', '.'));
        if (!isNaN(numA) && !isNaN(numB) && typeof valA !== 'number' && typeof valB !== 'number' && !String(valA).includes('-') && !String(valB).includes('-')) {
            return semaforoSortDir === 'asc' ? numA - numB : numB - numA;
        }

        const strA = String(valA).toLowerCase();
        const strB = String(valB).toLowerCase();
        return semaforoSortDir === 'asc' ? strA.localeCompare(strB) : strB.localeCompare(strA);
    });

    // Helper seguro para consultar la API de Semáforo evitando errores de parsing HTML
    const fetchSemaforoApi = async () => {
        const res = await fetch('/api/sap/semaforo');
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
            const text = await res.text();
            let errorMsg = `Error HTTP ${res.status}`;
            let detalle: string | undefined;
            try {
                const json = JSON.parse(text);
                errorMsg = json.error || json.details || errorMsg;
                detalle = json.details && json.details !== errorMsg ? json.details : undefined;
            } catch {
                if (text.startsWith('<')) {
                    errorMsg = `El servidor de la app respondió con una página HTML (HTTP ${res.status}) en lugar de datos. Puede que la consulta haya tardado demasiado o que el servidor haya fallado.`;
                } else if (text) {
                    errorMsg = text.slice(0, 150);
                }
            }
            throw Object.assign(new Error(errorMsg), { detalle });
        }
        return await res.json();
    };

    // Consulta el Semáforo y deja en pantalla el resultado real: si falla, se borran los datos
    // anteriores y se muestra el error en rojo (con instrucción de enviar captura al Director de Manufactura)
    const consultarSemaforo = async (): Promise<SemaforoItem[] | null> => {
        const hora = new Date().toLocaleString('es-CO');
        try {
            const result = await fetchSemaforoApi();
            if (!result.success || !Array.isArray(result.data) || result.data.length === 0) {
                throw Object.assign(new Error(result.error || 'La consulta del Semáforo respondió sin registros.'), { detalle: result.details });
            }
            setSemaforoDataList(result.data);
            setSemaforoDataSource(result.source || 'Fuente no informada');
            setSemaforoHasLoaded(true);
            setSemaforoAdvertencias(Array.isArray(result.advertencias) ? result.advertencias : []);
            setSemaforoConsultaHora(hora);
            setSemaforoError(null);
            return result.data;
        } catch (err: any) {
            setSemaforoDataList([]);
            setSemaforoHasLoaded(false);
            setSemaforoAdvertencias([]);
            setSemaforoError({ mensaje: err?.message || 'Error de red al consultar el Semáforo.', detalle: err?.detalle, hora });
            return null;
        }
    };

    // Exportar Query FPK - Semaforo - DJP a Excel con TODAS las 39 columnas
    const handleExportExcel = async () => {
        setSemaforoError(null);
        try {
            let dataToExport = semaforoDataList;
            if (dataToExport.length === 0) {
                const toastId = toast.loading("Consultando datos del Semáforo para generar Excel...");
                const datos = await consultarSemaforo();
                if (!datos) {
                    toast.error("No se pudo consultar el Semáforo. Revise el aviso en rojo.", { id: toastId });
                    return;
                }
                dataToExport = datos;
                toast.dismiss(toastId);
            }

            const exportRows = dataToExport.map(item => ({
                "#": item.id,
                "Originnum": item.originnum,
                "Nro OP": item.nroOp,
                "SKU": item.sku,
                "Descripción Artículo": item.descripcion,
                "Planta": item.planta,
                "Familia": item.familia,
                "Tipo Orden": item.tipoOrden,
                "Cant. Pendiente": item.cantPendiente,
                "Cant. Pend. Item": item.cantPendItem,
                "Cantidad total": item.cantTotal,
                "Disponible PT01": item.disponiblePt01,
                "Disponible PT08": item.disponiblePt08,
                "Fecha Creación OP": item.fechaCreacionOp,
                "Estado": item.estado,
                "Fecha Recomendada Liberación": item.fechaRecomendadaLiberacion,
                "Fecha Real Liberación": item.fechaRealLiberacion,
                "Consumo Para Liberar": item.consumoParaLiberar,
                "Color Liberación Txt": item.colorLiberacionTxt,
                "Color Liberación": item.colorLiberacion,
                "Cumplimiento Liberación": item.cumplimientoLiberacion,
                "Fecha Entrega Lote": item.fechaEntregaLote,
                "Fecha Recomendada de Entrega": item.fechaRecomendadaEntrega,
                "Fecha Cierre OP": item.fechaCierreOp,
                "Fecha Ideal Entrega Producción": item.fechaIdealEntregaProduccion,
                "Consumo Amortiguador Planta": item.consumoAmortiguadorPlanta,
                "Color Producción Txt": item.colorProduccionTxt,
                "Color Producción": item.colorProduccion,
                "Cumplimiento Planta": item.cumplimientoPlanta,
                "Dias Retrazo Firplak": item.diasRetrazoFirplak,
                "Color Firplak Txt": item.colorFirplakTxt,
                "Color Firplak": item.colorFirplak,
                "Cumplimiento Firplak": item.cumplimientoFirplak,
                "Fecha Prometida Entrega Item": item.fechaPrometidaEntregaItem,
                "Destino": item.destino,
                "NumLote": item.numLote,
                "Molde": item.molde,
                "Capacidad Molde": item.capacidadMolde,
                "Fecha Carga Molde": item.fechaCargaMolde,
                "Amortiguador": item.amortiguador,
                "Cliente": item.cliente
            }));

            const ws = XLSX.utils.json_to_sheet(exportRows);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "FPK - Semaforo");
            XLSX.writeFile(wb, "FPK_Semaforo_DJP.xlsx");
            toast.success(`Query FPK-Semaforo descargado a Excel (${exportRows.length.toLocaleString('es-CO')} registros, 39 columnas)`);
        } catch (err) {
            console.error(err);
            toast.error("Error al generar el archivo Excel");
            setSemaforoError({ mensaje: 'Error al generar el archivo Excel del Semáforo.', detalle: (err as any)?.message, hora: new Date().toLocaleString('es-CO') });
        }
    };

    // Exportar "Prioridades Diarias Plantas" con todas las 10 pestañas procesadas
    const handleDownloadPrioridades = async () => {
        setSemaforoError(null);
        try {
            let dataToExport = semaforoDataList;
            if (dataToExport.length === 0) {
                const toastId = toast.loading("Consultando datos del Semáforo para generar Prioridades...");
                const datos = await consultarSemaforo();
                if (!datos) {
                    toast.error("No se pudo consultar el Semáforo. Revise el aviso en rojo.", { id: toastId });
                    return;
                }
                dataToExport = datos;
                toast.dismiss(toastId);
            }

            const toastId = toast.loading("Generando archivo 'Prioridades Diarias de Plantas'...");
            const { descargarPrioridadesPlantas } = await import('@/lib/prioridadesPlantas');
            // Hoja FV: proceso actual de cada unidad según el control de piso de la app (si falla, el error queda en la hoja)
            const { procesosActualesFv } = await import('@/lib/fibra/procesoActual');
            const procesosFv = await procesosActualesFv().catch((e: any) => ({ error: e?.message || String(e) }));
            if (!(procesosFv instanceof Map)) toast.error(`No se pudo leer el proceso actual de Fibra: ${procesosFv.error}`);
            const totalFilas = await descargarPrioridadesPlantas(dataToExport, procesosFv);
            toast.success(`Archivo 'Prioridades Diarias de Plantas' generado exitosamente (${totalFilas.toLocaleString('es-CO')} registros procesados en pestañas de planta)`, { id: toastId });
        } catch (err: any) {
            console.error("Error al generar Prioridades Diarias:", err);
            toast.error(`Error al generar el archivo: ${err.message || 'error desconocido'}`);
            setSemaforoError({ mensaje: "Error al generar el archivo 'Prioridades diarias de Plantas'.", detalle: err?.message, hora: new Date().toLocaleString('es-CO') });
        }
    };

    // Botón Actualizar Semáforo (FPK - Semaforo - DJP) vía API de Sistemas
    const handleUpdateSemaforo = async () => {
        setIsExecuting(true);
        const toastId = toast.loading("Consultando query 'FPK - Semaforo - DJP'...");
        try {
            const datos = await consultarSemaforo();
            if (!datos) toast.error("Error al consultar el Semáforo. Revise el aviso en rojo.", { id: toastId });
            else toast.success(`Semáforo actualizado (${datos.length.toLocaleString('es-CO')} registros)`, { id: toastId });
        } finally {
            setIsExecuting(false);
        }
    };

    // Re-ejecución del Query SAP
    const handleExecuteQuery = () => {
        handleUpdateSemaforo();
    };

    // Copiar tabla completa al portapapeles
    const handleCopyData = async () => {
        setSemaforoError(null);
        let dataToCopy = semaforoDataList;
        if (dataToCopy.length === 0) {
            const toastId = toast.loading("Consultando datos del Semáforo para copiar...");
            const datos = await consultarSemaforo();
            if (!datos) {
                toast.error("No se pudo consultar el Semáforo. Revise el aviso en rojo.", { id: toastId });
                return;
            }
            dataToCopy = datos;
            toast.dismiss(toastId);
        }

        const headerText = "Originnum\tNro OP\tSKU\tDescripción Artículo\tPlanta\tFamilia\tTipo Orden\tCant. Pendiente\tCant. Pend. Item\tCantidad total\tDisponible PT01\tDisponible PT08\tFecha Creación OP\tEstado\tFecha Recomendada Liberación\tFecha Real Liberación\tConsumo Para Liberar\tColor Liberación Txt\tColor Liberación\tCumplimiento Liberación\tFecha Entrega Lote\tFecha Recomendada de Entrega\tFecha Cierre OP\tFecha Ideal Entrega Producción\tConsumo Amortiguador Planta\tColor Producción Txt\tColor Producción\tCumplimiento Planta\tDias Retrazo Firplak\tColor Firplak Txt\tColor Firplak\tCumplimiento Firplak\tFecha Prometida Entrega Item\tDestino\tNumLote\tMolde\tCapacidad Molde\tFecha Carga Molde\tAmortiguador\tCliente\n";
        // Celdas sin dato se copian vacías (antes salía el texto "null")
        const columnas: Array<keyof SemaforoItem> = ['originnum', 'nroOp', 'sku', 'descripcion', 'planta', 'familia', 'tipoOrden', 'cantPendiente', 'cantPendItem', 'cantTotal', 'disponiblePt01', 'disponiblePt08', 'fechaCreacionOp', 'estado', 'fechaRecomendadaLiberacion', 'fechaRealLiberacion', 'consumoParaLiberar', 'colorLiberacionTxt', 'colorLiberacion', 'cumplimientoLiberacion', 'fechaEntregaLote', 'fechaRecomendadaEntrega', 'fechaCierreOp', 'fechaIdealEntregaProduccion', 'consumoAmortiguadorPlanta', 'colorProduccionTxt', 'colorProduccion', 'cumplimientoPlanta', 'diasRetrazoFirplak', 'colorFirplakTxt', 'colorFirplak', 'cumplimientoFirplak', 'fechaPrometidaEntregaItem', 'destino', 'numLote', 'molde', 'capacidadMolde', 'fechaCargaMolde', 'amortiguador', 'cliente'];
        const rowsText = dataToCopy.map(item => columnas.map(c => item[c] ?? '').join('\t')).join('\n');

        try {
            await navigator.clipboard.writeText(headerText + rowsText);
        } catch (err: any) {
            toast.error("No se pudieron copiar los datos al portapapeles");
            setSemaforoError({ mensaje: 'No se pudieron copiar los datos del Semáforo al portapapeles.', detalle: err?.message, hora: new Date().toLocaleString('es-CO') });
            return;
        }
        setCopiedData(true);
        toast.success(`Datos de la consulta SAP (${dataToCopy.length.toLocaleString('es-CO')} registros) copiados al portapapeles`);
        setTimeout(() => setCopiedData(false), 2000);
    };

    // Actualizar Query FPK - Ordenes de fabricación liberadas desde SAP
    const handleUpdateReleasedOrders = async () => {
        setReleasedOrdersLoading(true);
        const toastId = toast.loading("Conectando con SAP para consultar Órdenes Liberadas...");
        try {
            const res = await fetch('/api/sap/ordenes-liberadas');
            const result = await res.json();
            if (result.success && result.data) {
                setReleasedOrdersList(result.data);
                setReleasedOrdersHasLoaded(true);
                toast.success(`Se encontraron ${result.data.length} órdenes de fabricación liberadas en SAP`, { id: toastId });
            } else {
                toast.error(`Error al consultar SAP: ${result.error || 'Respuesta inválida'}`, { id: toastId });
            }
        } catch (err: any) {
            console.error("Error al consultar órdenes liberadas:", err);
            toast.error(`Error de conexión con SAP: ${err.message || 'Error de red'}`, { id: toastId });
        } finally {
            setReleasedOrdersLoading(false);
        }
    };

    // Copiar datos de Órdenes Liberadas al portapapeles
    const handleCopyReleasedData = () => {
        if (releasedOrdersList.length === 0) return;
        const headers = [
            "Número de documento", "Clase orden de trabajo", "Status de pedido de fabricación",
            "Fecha Fabricación", "Fecha Finalización", "Fecha de cierre",
            "Código de cliente", "Nombre SN", "Nº de artículo", "Descripción del artículo",
            "Almacén", "Cant. Planificada", "Cant. Completada", "Pendiente", "Usuario"
        ];
        const rows = releasedOrdersList.map(item => [
            item.docNum, item.tipo, item.status,
            item.fechaFabricacion, item.fechaFinalizacion, item.fechaCierre,
            item.codigoCliente, item.nombreSN, item.itemCode, item.itemName,
            item.almacen, item.cantPlanificada, item.cantCompletada, item.pendiente, item.usuario
        ]);
        const tsvContent = [headers.join('\t'), ...rows.map(r => r.join('\t'))].join('\n');
        navigator.clipboard.writeText(tsvContent).then(() => {
            setCopiedReleasedData(true);
            toast.success(`Datos de Órdenes Liberadas (${releasedOrdersList.length} registros) copiados al portapapeles`);
            setTimeout(() => setCopiedReleasedData(false), 2500);
        });
    };

    // Exportar Query FPK - Ordenes de fabricación liberadas a Excel (.xlsx)
    const handleExportReleasedExcel = () => {
        if (releasedOrdersList.length === 0) {
            toast.error("No hay datos para exportar. Presiona Actualizar primero.");
            return;
        }
        const exportRows = releasedOrdersList.map(item => ({
            "Número de documento": item.docNum,
            "Clase orden de trabajo": item.tipo,
            "Status de pedido de fabricación": item.status,
            "Fecha Fabricación": item.fechaFabricacion,
            "Fecha Finalización": item.fechaFinalizacion,
            "Fecha de cierre": item.fechaCierre,
            "Código de cliente": item.codigoCliente,
            "Nombre SN": item.nombreSN,
            "Nº de artículo": item.itemCode,
            "Descripción del artículo": item.itemName,
            "Almacén": item.almacen,
            "Cant. Planificada": item.cantPlanificada,
            "Cant. Completada": item.cantCompletada,
            "Pendiente": item.pendiente,
            "Usuario": item.usuario
        }));
        const worksheet = XLSX.utils.json_to_sheet(exportRows);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Ordenes_Liberadas");
        XLSX.writeFile(workbook, `FPK_Ordenes_Fabricacion_Liberadas_${new Date().toISOString().slice(0, 10)}.xlsx`);
        toast.success("Archivo Excel de Órdenes Liberadas descargado exitosamente");
    };

    // Actualizar Query FPK - Entregas Producción (Fabián Agudelo) desde SAP
    const handleUpdateEntregas = async () => {
        if (!entregasFromDate.trim() || !entregasToDate.trim()) {
            toast.error("Por favor ingresa las fechas de contabilización Desde y Hasta");
            return;
        }
        setEntregasLoading(true);
        const toastId = toast.loading(`Consultando Entregas Producción (${entregasFromDate} al ${entregasToDate}) en SAP...`);
        try {
            const res = await fetch(`/api/sap/entregas-produccion?fromDate=${encodeURIComponent(entregasFromDate)}&toDate=${encodeURIComponent(entregasToDate)}`);
            const result = await res.json();
            if (result.success && result.data) {
                setEntregasList(result.data);
                setEntregasHasLoaded(true);
                toast.success(`Se encontraron ${result.data.length} entregas de producción en SAP`, { id: toastId });
            } else {
                toast.error(`Error al consultar SAP: ${result.error || 'Respuesta inválida'}`, { id: toastId });
            }
        } catch (err: any) {
            console.error("Error al consultar entregas:", err);
            toast.error(`Error de conexión con SAP: ${err.message || 'Error de red'}`, { id: toastId });
        } finally {
            setEntregasLoading(false);
        }
    };

    // Copiar datos de Entregas Producción al portapapeles
    const handleCopyEntregasData = () => {
        if (entregasList.length === 0) return;
        const headers = [
            "Número de documento", "Número de artículo", "Descripción artículo/serv.",
            "Cantidad", "Código de almacén", "Familia", "OV", "Num. Lote",
            "Tipo de Orden", "Nº Documento OP", "Bloqueado"
        ];
        const rows = entregasList.map(item => [
            item.docNum, item.itemCode, item.descripcion,
            item.cantidad, item.whsCode, item.familia, item.ov, item.numLote,
            item.tipoOrden, item.docNumOP, item.bloqueado
        ]);
        const tsvContent = [headers.join('\t'), ...rows.map(r => r.join('\t'))].join('\n');
        navigator.clipboard.writeText(tsvContent).then(() => {
            setCopiedEntregasData(true);
            toast.success(`Datos de Entregas Producción (${entregasList.length} registros) copiados al portapapeles`);
            setTimeout(() => setCopiedEntregasData(false), 2500);
        });
    };

    // Exportar Query FPK - Entregas Producción a Excel (.xlsx)
    const handleExportEntregasExcel = () => {
        if (entregasList.length === 0) {
            toast.error("No hay datos para exportar. Presiona Actualizar primero.");
            return;
        }
        const exportRows = entregasList.map(item => ({
            "Número de documento": item.docNum,
            "Número de artículo": item.itemCode,
            "Descripción artículo/serv.": item.descripcion,
            "Cantidad": item.cantidad,
            "Código de almacén": item.whsCode,
            "Familia": item.familia,
            "OV": item.ov,
            "Num. Lote": item.numLote,
            "Tipo de Orden": item.tipoOrden,
            "Nº Documento OP": item.docNumOP,
            "Bloqueado": item.bloqueado
        }));
        const worksheet = XLSX.utils.json_to_sheet(exportRows);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Entregas_Produccion");
        XLSX.writeFile(workbook, `FPK_Entregas_Produccion_${new Date().toISOString().slice(0, 10)}.xlsx`);
        toast.success("Archivo Excel de Entregas Producción descargado exitosamente");
    };

    const handleBomSort = (col: string) => {
        if (bomSortCol === col) setBomSortDir(prev => prev === 'asc' ? 'desc' : 'asc')
        else { setBomSortCol(col); setBomSortDir('asc') }
    };
    // Números con formato de SAP ("11.03", "$ 1.234,50") se comparan como número; lo demás como texto
    const numeroBom = (v: unknown): number | null => {
        if (typeof v === 'number') return v
        const t = String(v ?? '').replace(/[^0-9.,-]/g, '')
        if (!t || !/[0-9]/.test(t)) return null
        const n = Number(t.includes(',') ? t.split('.').join('').replace(',', '.') : t)
        return isNaN(n) ? null : n
    };
    const ordenarBom = <T,>(filas: T[]): T[] => {
        if (!bomSortCol) return filas
        const signo = bomSortDir === 'asc' ? 1 : -1
        return [...filas].sort((a, b) => {
            const va = (a as Record<string, unknown>)[bomSortCol], vb = (b as Record<string, unknown>)[bomSortCol]
            const na = numeroBom(va), nb = numeroBom(vb)
            if (na != null && nb != null) return (na - nb) * signo
            return String(va ?? '').localeCompare(String(vb ?? ''), 'es', { numeric: true }) * signo
        })
    };

    const renderSortIcon = (currentCol: string, activeCol: string | null, dir: 'asc' | 'desc') => {
        if (activeCol !== currentCol) return <span className="text-gray-400 opacity-30 ml-1 text-[10px]">↕</span>;
        return <span className="text-amber-600 font-bold ml-1 text-[10px]">{dir === 'asc' ? '▲' : '▼'}</span>;
    };

    // Componente visual para la línea divisoria vertical redimensionable
        const renderColorBadge = (val: string) => {
        if (!val) return <span className="text-gray-400 font-normal">-</span>;
        const v = val.toUpperCase().trim();
        if (v === 'CYAN') return <span className="inline-block px-2 py-0.5 text-[10px] font-bold rounded bg-cyan-100 text-cyan-900 border border-cyan-300">CYAN</span>;
        if (v === 'GREEN') return <span className="inline-block px-2 py-0.5 text-[10px] font-bold rounded bg-emerald-100 text-emerald-900 border border-emerald-300">GREEN</span>;
        if (v === 'YELLOW') return <span className="inline-block px-2 py-0.5 text-[10px] font-bold rounded bg-amber-100 text-amber-900 border border-amber-300">YELLOW</span>;
        if (v === 'RED') return <span className="inline-block px-2 py-0.5 text-[10px] font-bold rounded bg-red-100 text-red-900 border border-red-300">RED</span>;
        if (v === 'BLACK') return <span className="inline-block px-2 py-0.5 text-[10px] font-bold rounded bg-gray-900 text-white">BLACK</span>;
        return <span className="inline-block px-2 py-0.5 text-[10px] font-bold rounded bg-gray-100 text-gray-800 border border-gray-300">{val}</span>;
    };

    const ResizerHandle = ({ colKey, onResize }: { colKey: string; onResize: (colKey: string, e: React.MouseEvent) => void }) => (
        <div
            onMouseDown={(e) => onResize(colKey, e)}
            onClick={(e) => e.stopPropagation()}
            className="absolute -right-1.5 top-0 bottom-0 w-3 cursor-col-resize flex items-center justify-center z-20 group"
            title="Haga clic y arrastre para redimensionar columna"
        >
            <div className="w-[2px] h-full opacity-0 group-hover:opacity-100 group-active:opacity-100 bg-amber-500 transition-opacity" />
        </div>
    );

    if (loading) {
        return (
            <div className="min-h-screen bg-[#324354] flex items-center justify-center">
                <div className="text-white text-xl">Cargando...</div>
            </div>
        )
    }

    return (
        <div className={`${embebida ? 'min-h-0' : 'min-h-screen pb-1'} bg-[#F6F3EE] flex flex-col font-sans text-[#000000] select-none`}>
            {!embebida && <Header
                title="SAP"
                subtitle="Módulo de Consulta"
                userEmail={user?.email}
                showLogout={true}
                onLogout={handleLogout}
            />}

            {/* SUBHEADER BAR FIXED WITH TABS */}
            <div className={`${embebida ? 'hidden' : ''} bg-white border-b border-[#e2ded5] px-3 shadow-2xs relative z-30 w-full font-sans py-1.5 xl:py-0 xl:h-10 flex items-center sticky top-0`}>
                <CarruselPestanas className="max-w-7xl mx-auto">
                    {/* 1. Consulta Ordenes */}
                    <button
                        onClick={() => setSubHeaderTab('consulta-ordenes')}
                        className={`flex items-center gap-1.5 h-7 px-3 rounded-lg font-bold transition-all text-[11px] sm:text-xs cursor-pointer whitespace-nowrap ${
                            subHeaderTab === 'consulta-ordenes'
                                ? 'bg-[#324354] text-white shadow-md'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                    >
                        <Boxes size={16} />
                        <span>Ordenes</span>
                    </button>

                    {/* 2. Consulta por Producto */}
                    <button
                        onClick={() => setSubHeaderTab('consulta-producto')}
                        className={`flex items-center gap-1.5 h-7 px-3 rounded-lg font-bold transition-all text-[11px] sm:text-xs cursor-pointer whitespace-nowrap ${
                            subHeaderTab === 'consulta-producto'
                                ? 'bg-[#324354] text-white shadow-md'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                    >
                        <PackageSearch size={16} />
                        <span>Producto</span>
                    </button>

                    {/* 3. Query - Semáforo */}
                    <button
                        onClick={() => setSubHeaderTab('query-semaforo')}
                        className={`flex items-center gap-1.5 h-7 px-3 rounded-lg font-bold transition-all text-[11px] sm:text-xs cursor-pointer whitespace-nowrap ${
                            subHeaderTab === 'query-semaforo'
                                ? 'bg-[#324354] text-white shadow-md'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                    >
                        <FileSpreadsheet size={16} />
                        <span>Semáforo</span>
                    </button>

                    {/* 4. Query - Ordenes Liberadas (Nuevo) */}
                    <button
                        onClick={() => setSubHeaderTab('query-ordenes-liberadas')}
                        className={`flex items-center gap-1.5 h-7 px-3 rounded-lg font-bold transition-all text-[11px] sm:text-xs cursor-pointer whitespace-nowrap ${
                            subHeaderTab === 'query-ordenes-liberadas'
                                ? 'bg-[#324354] text-white shadow-md'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                    >
                        <FileSpreadsheet size={16} />
                        <span>Ordenes Liberadas</span>
                    </button>

                    {/* 5. Query - Entregas Producción (Nuevo) */}
                    <button
                        onClick={() => setSubHeaderTab('query-entregas-produccion')}
                        className={`flex items-center gap-1.5 h-7 px-3 rounded-lg font-bold transition-all text-[11px] sm:text-xs cursor-pointer whitespace-nowrap ${
                            subHeaderTab === 'query-entregas-produccion'
                                ? 'bg-[#324354] text-white shadow-md'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                    >
                        <FileSpreadsheet size={16} />
                        <span>Entregas Producción</span>
                    </button>

                    {/* 6. Liberación Muebles */}
                    <button
                        onClick={() => setSubHeaderTab('liberacion-muebles')}
                        className={`flex items-center gap-1.5 h-7 px-3 rounded-lg font-bold transition-all text-[11px] sm:text-xs cursor-pointer whitespace-nowrap ${
                            subHeaderTab === 'liberacion-muebles'
                                ? 'bg-[#324354] text-white shadow-md'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                    >
                        <Check size={16} />
                        <span>Liberación Muebles</span>
                    </button>

                    {/* 7. Solicitud de Traslados y Pedidos (en construcción) */}
                    <button
                        onClick={() => setSubHeaderTab('solicitud-traslados-pedidos')}
                        className={`flex items-center gap-1.5 h-7 px-3 rounded-lg font-bold transition-all text-[11px] sm:text-xs cursor-pointer whitespace-nowrap ${
                            subHeaderTab === 'solicitud-traslados-pedidos'
                                ? 'bg-[#324354] text-white shadow-md'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                    >
                        <ArrowLeftRight size={16} />
                        <span>Solicitud de traslado</span>
                    </button>

                    {/* 8. Traslados diarios (vista de control de piso, con filtro de planta) */}
                    <button
                        onClick={() => setSubHeaderTab('traslados-diarios')}
                        className={`flex items-center gap-1.5 h-7 px-3 rounded-lg font-bold transition-all text-[11px] sm:text-xs cursor-pointer whitespace-nowrap ${
                            subHeaderTab === 'traslados-diarios'
                                ? 'bg-[#324354] text-white shadow-md'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                    >
                        <Calendar size={16} />
                        <span>Traslados diarios</span>
                    </button>

                    {/* 9. Informe Auditoría Stocks (Inventarios Cíclicos embebido) */}
                    <button
                        onClick={() => {
                            // Si ya está activa, el clic alterna el subnivel; si no, la activa (y lo muestra)
                            if (subHeaderTab === 'informe-auditoria-stocks') setInvSubnavAbierta(v => !v)
                            else { setSubHeaderTab('informe-auditoria-stocks'); setInvSubnavAbierta(true) }
                        }}
                        className={`flex items-center gap-1.5 h-7 px-3 rounded-lg font-bold transition-all text-[11px] sm:text-xs cursor-pointer whitespace-nowrap ${
                            subHeaderTab === 'informe-auditoria-stocks'
                                ? 'bg-[#324354] text-white shadow-md'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                        title={subHeaderTab === 'informe-auditoria-stocks' ? (invSubnavAbierta ? 'Ocultar sub-pestañas' : 'Mostrar sub-pestañas') : undefined}
                    >
                        <ClipboardList size={16} />
                        <span>Inventarios Cíclicos</span>
                        {subHeaderTab === 'informe-auditoria-stocks' && (invSubnavAbierta ? <ChevronUp size={15} /> : <ChevronDown size={15} />)}
                    </button>
                </CarruselPestanas>
            </div>

            {embebida && subHeaderTab !== 'consulta-ordenes' && (
                <div className="px-2 pt-1.5">
                    <button type="button" onClick={() => setSubHeaderTab('consulta-ordenes')}
                        className="flex items-center gap-1.5 h-7 px-3 rounded-lg font-bold text-[11px] bg-[#324354] text-white hover:bg-[#254153]">
                        ← Volver a la orden de fabricación
                    </button>
                </div>
            )}

            {/* MAIN CONTENT AREA */}
            {subHeaderTab === 'consulta-ordenes' ? (
                /* TAB 1: CONSULTA ORDENES (VISTA ORIGINAL DE ORDEN DE FABRICACION SAP) */
                <main className="flex-1 max-w-[1700px] w-full mx-auto p-1 md:p-1.5 flex flex-col font-sans">
                    
                    {/* SAP CLIENT WINDOW REPLICA CONTAINER */}
                    <div className="bg-[#eceae6] border border-[#a3a3a3] shadow-2xl flex flex-col font-sans select-none text-xs w-full text-black overflow-hidden relative">
                        
                        {/* SAP WINDOW TITLE BAR */}
                        <div className="bg-gradient-to-r from-[#eceae6] to-[#d6d3cc] px-2.5 py-1 flex items-center justify-between border-b border-[#a3a3a3]">
                            <div className="flex items-center gap-2">
                                {/* SAP Business One Icon Mock */}
                                <div className="w-4 h-4 bg-amber-500 rounded-sm flex items-center justify-center text-[10px] text-white font-black select-none shadow-sm">
                                    S
                                </div>
                                <span className="font-semibold text-gray-800 text-[11px] tracking-wide">
                                    Orden de fabricación{activeOrder.noOrden ? ` - ${activeOrder.noOrden}` : ''}
                                </span>
                                <EstadoConsultaSap estado={orderEstadoSap} />
                            </div>
                            
                            {/* Search container con botón Buscar estilizado */}
                            <div>
                                <form 
                                    onSubmit={(e) => {
                                        e.preventDefault();
                                        handleSearch();
                                    }} 
                                    className="flex items-center gap-1.5"
                                >
                                    <span className="text-[10px] text-gray-800 font-bold select-none">Buscar OF:</span>
                                    <input
                                        type="text"
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                                        className="bg-[#fffde6] text-black text-xs font-mono font-bold px-1.5 py-0.5 outline-none border border-[#b2b2b2] rounded-none focus:bg-white select-text w-24"
                                        placeholder="Nº Orden"
                                    />
                                    <button 
                                        type="submit" 
                                        className="bg-[#324354] hover:bg-[#253342] text-white px-2.5 py-0.5 text-xs font-bold transition-colors flex items-center gap-1 shadow-sm shrink-0 rounded-none cursor-pointer"
                                        title="Buscar Orden de Fabricación en SAP"
                                    >
                                        <Search size={12} />
                                        <span>Buscar</span>
                                    </button>
                                    {/* Imprimir la orden (misma hoja del PDF de SAP: recuadro de la orden + recuadro que se pega en la pieza) */}
                                    <button
                                        type="button"
                                        disabled={!activeOrder.noOrden || orderEstadoSap !== 'ok'}
                                        onClick={() => {
                                            // Se imprime ahí mismo (sin abrir otra pestaña): se abre el diálogo de imprimir
                                            const id = toast.loading(`Preparando la orden ${activeOrder.noOrden}…`)
                                            imprimirOrdenes([activeOrder.noOrden])
                                                .then(() => toast.dismiss(id))
                                                .catch(e => toast.error(e?.message || 'No se pudo imprimir la orden', { id }))
                                        }}
                                        className="bg-[#f4b000] hover:bg-[#dc9f00] text-[#253342] px-2.5 py-0.5 text-xs font-black transition-colors flex items-center gap-1 shadow-sm shrink-0 rounded-none cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                        title="Imprimir la orden de fabricación para pegarla en la pieza"
                                    >
                                        <Printer size={12} />
                                        <span>Imprimir OF</span>
                                    </button>
                                </form>
                            </div>
                        </div>

                        {/* SAP GOLD SHARP ACCENT BORDER */}
                        <div className="h-[3px] bg-[#f4b000] w-full"></div>
                        <AvisoFaltantesSap faltantes={orderFaltantes} />

                        {/* SAP WINDOW BODY */}
                        <div className="py-0.5 px-2 bg-[#f3f0ea] flex flex-col gap-0.5">

                            {/* HEADER DETAILS FORM - TWO COLUMNS (COMPACT SIZING) */}
                            <div className="flex flex-wrap lg:flex-nowrap gap-x-6 gap-y-0.5 items-start justify-between w-full">
                                
                                {/* LEFT COLUMN FIELDS */}
                                <div className="space-y-0 shrink-0">
                                    {/* Tipo */}
                                    <div className="flex items-center h-5">
                                        <span className="w-[125px] shrink-0 text-[10px] text-gray-800 select-none">Tipo</span>
                                        <select 
                                            value={activeOrder.tipo} 
                                            disabled 
                                            className="bg-[#fcfdfd] border border-[#b2b2b2] px-1 py-0 text-[10.5px] h-[19px] text-black w-[140px] rounded-none focus:outline-none disabled:bg-[#fcfdfd]"
                                        >
                                            <option>Estándar</option>
                                            <option>Especial</option>
                                            <option>Desmontaje</option>
                                        </select>
                                    </div>

                                    {/* Estado */}
                                    <div className="flex items-center h-5">
                                        <span className="w-[125px] shrink-0 text-[10px] text-gray-800 select-none">Estado</span>
                                        <select 
                                            value={activeOrder.estado} 
                                            disabled 
                                            className={`bg-[#fcfdfd] border border-[#b2b2b2] px-1 py-0 text-[10.5px] h-[19px] w-[140px] rounded-none focus:outline-none disabled:bg-[#fcfdfd] font-semibold ${activeOrder.estado === 'Cancelado' ? 'text-red-700' : 'text-emerald-800'}`}
                                        >
                                            {/* Si SAP trae un estado que no está en la lista se muestra tal cual (antes caía en "Liberado") */}
                                            {[...new Set(['Liberado', 'Planificado', 'Cerrado', 'Cancelado', activeOrder.estado].filter(Boolean))].map(e => <option key={e}>{e}</option>)}
                                        </select>
                                    </div>

                                    {/* Nº producto */}
                                    <div className="flex items-center h-5">
                                        <span className="w-[125px] shrink-0 text-[10px] text-gray-800 select-none flex items-center">
                                            Nº producto <SapLinkArrow />
                                        </span>
                                        <input 
                                            type="text" 
                                            value={activeOrder.noProducto} 
                                            readOnly 
                                            className="bg-white border border-[#b2b2b2] px-1 py-0 text-[10.5px] h-[19px] font-mono font-bold text-black w-[190px] rounded-none focus:outline-none select-text" 
                                        />
                                    </div>

                                    {/* Descripción producto */}
                                    <div className="flex items-center h-5">
                                        <span className="w-[125px] shrink-0 text-[10px] text-gray-800 select-none">Descripción producto</span>
                                        <input 
                                            type="text" 
                                            value={activeOrder.descripcionProducto} 
                                            readOnly 
                                            className="bg-white border border-[#b2b2b2] px-1 py-0 text-[10.5px] h-[19px] text-black w-[420px] rounded-none focus:outline-none select-text truncate font-medium" 
                                        />
                                    </div>

                                    {/* Cantidad planificada y Nombre de */}
                                    <div className="flex items-center h-5">
                                        <span className="w-[125px] shrink-0 text-[10px] text-gray-800 select-none">Cantidad planificada</span>
                                        <input 
                                            type="text" 
                                            value={activeOrder.cantPlanificada} 
                                            readOnly 
                                            className="bg-white border border-[#b2b2b2] px-1 py-0 text-[10.5px] h-[19px] font-semibold text-black w-[55px] text-right rounded-none focus:outline-none select-text" 
                                        />
                                        <span className="ml-2 text-[10px] text-gray-800 select-none mr-1">Nombre de</span>
                                        <input 
                                            type="text" 
                                            value={activeOrder.nombreUN} 
                                            readOnly 
                                            className="bg-[#fcfdfd] border border-[#b2b2b2] px-1 py-0 text-[10.5px] h-[19px] text-black w-[130px] rounded-none focus:outline-none" 
                                        />
                                    </div>

                                    {/* Almacén */}
                                    <div className="flex items-center h-5">
                                        <span className="w-[125px] shrink-0 text-[10px] text-gray-800 select-none flex items-center">
                                            Almacén <SapLinkArrow />
                                        </span>
                                        <input 
                                            type="text" 
                                            value={activeOrder.almacen} 
                                            readOnly 
                                            className="bg-white border border-[#b2b2b2] px-1 py-0 text-[10.5px] h-[19px] text-black w-[90px] rounded-none focus:outline-none font-bold" 
                                        />
                                    </div>

                                    {/* Socio de negocio */}
                                    <div className="flex items-center h-5">
                                        <span className="w-[125px] shrink-0 text-[10px] text-gray-800 select-none">Socio de negocio</span>
                                        <input 
                                            type="text" 
                                            value={activeOrder.socioNegocio} 
                                            readOnly 
                                            className="bg-white border border-[#b2b2b2] px-1 py-0 text-[10.5px] h-[19px] text-black w-[190px] rounded-none focus:outline-none font-mono" 
                                        />
                                    </div>

                                    {/* Cálculo de fecha enr. */}
                                    <div className="flex items-center h-5">
                                        <span className="w-[125px] shrink-0 text-[10px] text-gray-800 select-none">Cálculo de fecha enr.</span>
                                        <select 
                                            value={activeOrder.metodoEnrutamiento} 
                                            disabled 
                                            className="bg-[#fcfdfd] border border-[#b2b2b2] px-1 py-0 text-[10.5px] h-[19px] text-black w-[140px] rounded-none focus:outline-none disabled:bg-[#fcfdfd]"
                                        >
                                            <option>En Fecha de inicio</option>
                                            <option>En Fecha de finalización</option>
                                        </select>
                                    </div>

                                    {/* Aprovisionar artículos */}
                                    <div className="flex items-center h-5 pt-0.5">
                                        <input 
                                            type="checkbox" 
                                            checked={activeOrder.aprovisionarArticulos} 
                                            disabled 
                                            className="w-3 h-3 border-[#b2b2b2] rounded-none text-amber-600 focus:ring-0 mr-1.5" 
                                        />
                                        <span className="text-[10px] text-gray-800 select-none">Aprovisionar artículos no almacenados</span>
                                    </div>
                                </div>

                                {/* RIGHT COLUMN FIELDS */}
                                <div className="space-y-0 shrink-0">
                                    {/* Nº OF-Produ */}
                                    <div className="flex items-center justify-end h-5">
                                        <span className="w-[130px] text-[10px] text-gray-800 text-right mr-1.5 select-none">Nº OF-Produ</span>
                                        <input 
                                            type="text" 
                                            value={activeOrder.noOrden} 
                                            readOnly 
                                            className="bg-white border border-[#b2b2b2] px-1 py-0 text-[10.5px] h-[19px] font-bold text-black w-[140px] text-right rounded-none focus:outline-none select-text" 
                                        />
                                    </div>

                                    {/* Fecha orden de fabricac */}
                                    <div className="flex items-center justify-end h-5">
                                        <span className="w-[130px] text-[10px] text-gray-800 text-right mr-1.5 select-none">Fecha orden de fabricac</span>
                                        <input 
                                            type="text" 
                                            value={activeOrder.fechaOrden} 
                                            readOnly 
                                            className="bg-[#fcfdfd] border border-[#b2b2b2] px-1 py-0 text-[10.5px] h-[19px] text-black w-[140px] text-right rounded-none focus:outline-none" 
                                        />
                                    </div>

                                    {/* Fecha de inicio */}
                                    <div className="flex items-center justify-end h-5">
                                        <span className="w-[130px] text-[10px] text-gray-800 text-right mr-1.5 select-none">Fecha de inicio</span>
                                        <input 
                                            type="text" 
                                            value={activeOrder.fechaInicio} 
                                            readOnly 
                                            className="bg-[#fcfdfd] border border-[#b2b2b2] px-1 py-0 text-[10.5px] h-[19px] text-black w-[140px] text-right rounded-none focus:outline-none" 
                                        />
                                    </div>

                                    {/* Fecha de finalización */}
                                    <div className="flex items-center justify-end h-5">
                                        <span className="w-[130px] text-[10px] text-gray-800 text-right mr-1.5 select-none">Fecha de finalización</span>
                                        <input 
                                            type="text" 
                                            value={activeOrder.fechaFinalizacion} 
                                            readOnly 
                                            className="bg-[#fcfdfd] border border-[#b2b2b2] px-1 py-0 text-[10.5px] h-[19px] text-black w-[140px] text-right rounded-none focus:outline-none" 
                                        />
                                    </div>

                                    {/* Usuario */}
                                    <div className="flex items-center justify-end h-5">
                                        <span className="w-[130px] text-[10px] text-gray-800 text-right mr-1.5 select-none">Usuario</span>
                                        <select 
                                            value={activeOrder.usuario} 
                                            disabled 
                                            className="bg-[#fcfdfd] border border-[#b2b2b2] px-1 py-0 text-[10.5px] h-[19px] text-black w-[140px] rounded-none focus:outline-none disabled:bg-[#fcfdfd]"
                                        >
                                            <option>{activeOrder.usuario}</option>
                                        </select>
                                    </div>

                                    {/* Origen */}
                                    <div className="flex items-center justify-end h-5">
                                        <span className="w-[130px] text-[10px] text-gray-800 text-right mr-1.5 select-none">Origen</span>
                                        <select 
                                            value={activeOrder.origen} 
                                            disabled 
                                            className="bg-[#fcfdfd] border border-[#b2b2b2] px-1 py-0 text-[10.5px] h-[19px] text-black w-[140px] rounded-none focus:outline-none disabled:bg-[#fcfdfd]"
                                        >
                                            <option>Pedido de cliente</option>
                                            <option>Manual</option>
                                        </select>
                                    </div>

                                    {/* Vinculados a */}
                                    <div className="flex items-center justify-end h-5">
                                        <span className="w-[130px] text-[10px] text-gray-800 text-right mr-1.5 select-none">Vinculados a</span>
                                        <select 
                                            value={activeOrder.vinculadoA} 
                                            disabled 
                                            className="bg-[#fcfdfd] border border-[#b2b2b2] px-1 py-0 text-[10.5px] h-[19px] text-black w-[140px] rounded-none focus:outline-none disabled:bg-[#fcfdfd]"
                                        >
                                            <option>Pedido de cliente</option>
                                        </select>
                                    </div>

                                    {/* Pedido vinculado */}
                                    <div className="flex items-center justify-end h-5">
                                        <span className="w-[130px] text-[10px] text-gray-800 text-right mr-1.5 select-none flex items-center justify-end">
                                            Pedido vinculado <SapLinkArrow />
                                        </span>
                                        <input 
                                            type="text" 
                                            value={activeOrder.pedidoVinculado} 
                                            readOnly 
                                            className="bg-white border border-[#b2b2b2] px-1 py-0 text-[10.5px] h-[19px] font-mono font-bold text-black w-[140px] text-right rounded-none focus:outline-none select-text" 
                                        />
                                    </div>

                                    {/* Cliente */}
                                    <div className="flex items-center justify-end h-5">
                                        <span className="w-[130px] text-[10px] text-gray-800 text-right mr-1.5 select-none flex items-center justify-end">
                                            Cliente <SapLinkArrow />
                                        </span>
                                        <input 
                                            type="text" 
                                            value={activeOrder.cliente} 
                                            readOnly 
                                            className="bg-white border border-[#b2b2b2] px-1 py-0 text-[10.5px] h-[19px] font-mono text-black w-[140px] text-right rounded-none focus:outline-none select-text" 
                                        />
                                    </div>

                                    {/* Centro de Costos y Proyecto en el mismo renglón (ahorra alto) */}
                                    <div className="flex items-center justify-end h-5">
                                        <span className="text-[10px] text-gray-800 text-right mr-1.5 select-none">Centro de Costos</span>
                                        <input
                                            type="text"
                                            value={activeOrder.centroCostos}
                                            readOnly
                                            className="bg-white border border-[#b2b2b2] px-1 py-0 text-[10.5px] h-[19px] text-black w-[90px] text-right rounded-none focus:outline-none select-text mr-3"
                                        />
                                        <span className="text-[10px] text-gray-800 text-right mr-1.5 select-none">Proyecto</span>
                                        <input 
                                            type="text" 
                                            value={activeOrder.proyecto} 
                                            readOnly 
                                            className="bg-white border border-[#b2b2b2] px-1 py-0 text-[10.5px] h-[19px] text-black w-[140px] text-right rounded-none focus:outline-none select-text" 
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* TABS COMPONENTES / RESUMEN / ANEXOS (en pantalla ancha suben junto a la columna derecha) */}
                            <div className="mt-1 lg:-mt-4 flex flex-col">
                                <div className="flex border-b border-[#a3a3a3] gap-1 pl-1">
                                    <button 
                                        onClick={() => setTabActive('componentes')}
                                        className={`px-4 py-1 text-xs font-semibold rounded-t-sm border-t border-l border-r transition-colors select-none ${
                                            tabActive === 'componentes' 
                                                ? 'bg-white border-[#a3a3a3] border-b-white text-black -mb-[1px] z-10 font-bold' 
                                                : 'bg-[#dedbd5] border-[#c0beb9] text-gray-700 hover:bg-[#e6e3dd]'
                                        }`}
                                    >
                                        Componentes ({activeOrder.componentes.length})
                                    </button>
                                    <button 
                                        onClick={() => setTabActive('resumen')}
                                        className={`px-4 py-1 text-xs font-semibold rounded-t-sm border-t border-l border-r transition-colors select-none ${
                                            tabActive === 'resumen' 
                                                ? 'bg-white border-[#a3a3a3] border-b-white text-black -mb-[1px] z-10 font-bold' 
                                                : 'bg-[#dedbd5] border-[#c0beb9] text-gray-700 hover:bg-[#e6e3dd]'
                                        }`}
                                    >
                                        Resumen
                                    </button>
                                    <button 
                                        onClick={() => setTabActive('anexos')}
                                        className={`px-4 py-1 text-xs font-semibold rounded-t-sm border-t border-l border-r transition-colors select-none ${
                                            tabActive === 'anexos' 
                                                ? 'bg-white border-[#a3a3a3] border-b-white text-black -mb-[1px] z-10 font-bold' 
                                                : 'bg-[#dedbd5] border-[#c0beb9] text-gray-700 hover:bg-[#e6e3dd]'
                                        }`}
                                    >
                                        Anexos
                                    </button>
                                </div>

                                {/* TAB CONTENT CONTAINER WITH RESIZABLE COLUMNS */}
                                <div className={`bg-white border-x border-b border-[#a3a3a3] shadow-inner overflow-hidden ${embebida ? 'min-h-[max(280px,calc(100dvh-290px))]' : 'min-h-[max(280px,calc(100dvh-375px))]'}`}>
                                    
                                    {tabActive === 'componentes' && (
                                        <div className={`overflow-x-auto overflow-y-auto ${embebida ? 'max-h-[max(280px,calc(100dvh-290px))]' : 'max-h-[max(280px,calc(100dvh-375px))]'}`}>
                                            <table className="border-collapse text-[11px] font-sans table-fixed w-max">
                                                <thead className="sticky top-0 bg-[#eceae6] border-b border-[#c2c0bb] shadow-sm select-none z-10">
                                                    <tr className="text-gray-700 font-semibold">
                                                        {/* # */}
                                                        <th 
                                                            style={{ width: `${compColWidths.id}px` }}
                                                            onClick={() => handleCompSort('id')} 
                                                            className="relative px-1.5 py-1 border-r border-[#c2c0bb] text-center cursor-pointer hover:bg-[#dedbd5]"
                                                        >
                                                            <div className="flex items-center justify-center">
                                                                <span>#</span>
                                                                {renderSortIcon('id', compSortCol, compSortDir)}
                                                            </div>
                                                            <ResizerHandle colKey="id" onResize={handleCompResizeStart} />
                                                        </th>

                                                        {/* Tipo */}
                                                        <th 
                                                            style={{ width: `${compColWidths.tipo}px` }}
                                                            onClick={() => handleCompSort('tipo')} 
                                                            className="relative px-1.5 py-1 border-r border-[#c2c0bb] text-center cursor-pointer hover:bg-[#dedbd5]"
                                                        >
                                                            <div className="flex items-center justify-center">
                                                                <span>Tipo</span>
                                                                {renderSortIcon('tipo', compSortCol, compSortDir)}
                                                            </div>
                                                            <ResizerHandle colKey="tipo" onResize={handleCompResizeStart} />
                                                        </th>

                                                        {/* Nº */}
                                                        <th 
                                                            style={{ width: `${compColWidths.no}px` }}
                                                            onClick={() => handleCompSort('no')} 
                                                            className="relative px-1.5 py-1 border-r border-[#c2c0bb] text-left cursor-pointer hover:bg-[#dedbd5]"
                                                        >
                                                            <div className="flex items-center justify-start overflow-hidden">
                                                                <span className="truncate">Nº</span>
                                                                {renderSortIcon('no', compSortCol, compSortDir)}
                                                            </div>
                                                            <ResizerHandle colKey="no" onResize={handleCompResizeStart} />
                                                        </th>

                                                        {/* Descripción */}
                                                        <th 
                                                            style={{ width: `${compColWidths.descripcion}px` }}
                                                            onClick={() => handleCompSort('descripcion')} 
                                                            className="relative px-2 py-1 border-r border-[#c2c0bb] text-left cursor-pointer hover:bg-[#dedbd5]"
                                                        >
                                                            <div className="flex items-center justify-start overflow-hidden">
                                                                <span className="truncate">Descripción</span>
                                                                {renderSortIcon('descripcion', compSortCol, compSortDir)}
                                                            </div>
                                                            <ResizerHandle colKey="descripcion" onResize={handleCompResizeStart} />
                                                        </th>

                                                        {/* Cantidad base */}
                                                        <th 
                                                            style={{ width: `${compColWidths.cantBase}px` }}
                                                            onClick={() => handleCompSort('cantBase')} 
                                                            className="relative px-1.5 py-1 border-r border-[#c2c0bb] text-right cursor-pointer hover:bg-[#dedbd5]"
                                                        >
                                                            <div className="flex items-center justify-end overflow-hidden">
                                                                <span className="truncate">Cantidad base</span>
                                                                {renderSortIcon('cantBase', compSortCol, compSortDir)}
                                                            </div>
                                                            <ResizerHandle colKey="cantBase" onResize={handleCompResizeStart} />
                                                        </th>

                                                        {/* Ratio base */}
                                                        <th 
                                                            style={{ width: `${compColWidths.ratioBase}px` }}
                                                            onClick={() => handleCompSort('ratioBase')} 
                                                            className="relative px-1.5 py-1 border-r border-[#c2c0bb] text-right cursor-pointer hover:bg-[#dedbd5]"
                                                        >
                                                            <div className="flex items-center justify-end overflow-hidden">
                                                                <span className="truncate">Ratio base</span>
                                                                {renderSortIcon('ratioBase', compSortCol, compSortDir)}
                                                            </div>
                                                            <ResizerHandle colKey="ratioBase" onResize={handleCompResizeStart} />
                                                        </th>

                                                        {/* Ctd.requerida */}
                                                        <th 
                                                            style={{ width: `${compColWidths.cantRequerida}px` }}
                                                            onClick={() => handleCompSort('cantRequerida')} 
                                                            className="relative px-1.5 py-1 border-r border-[#c2c0bb] text-right font-bold text-black cursor-pointer hover:bg-[#dedbd5]"
                                                        >
                                                            <div className="flex items-center justify-end overflow-hidden">
                                                                <span className="truncate">Ctd.requerida</span>
                                                                {renderSortIcon('cantRequerida', compSortCol, compSortDir)}
                                                            </div>
                                                            <ResizerHandle colKey="cantRequerida" onResize={handleCompResizeStart} />
                                                        </th>

                                                        {/* Consumido */}
                                                        <th 
                                                            style={{ width: `${compColWidths.consumido}px` }}
                                                            onClick={() => handleCompSort('consumido')} 
                                                            className="relative px-1.5 py-1 border-r border-[#c2c0bb] text-right cursor-pointer hover:bg-[#dedbd5]"
                                                        >
                                                            <div className="flex items-center justify-end overflow-hidden">
                                                                <span className="truncate">Consumido</span>
                                                                {renderSortIcon('consumido', compSortCol, compSortDir)}
                                                            </div>
                                                            <ResizerHandle colKey="consumido" onResize={handleCompResizeStart} />
                                                        </th>

                                                        {/* Disponible */}
                                                        <th 
                                                            style={{ width: `${compColWidths.disponible}px` }}
                                                            onClick={() => handleCompSort('disponible')} 
                                                            className="relative px-1.5 py-1 border-r border-[#c2c0bb] text-right font-bold cursor-pointer hover:bg-[#dedbd5]"
                                                        >
                                                            <div className="flex items-center justify-end overflow-hidden">
                                                                <span className="truncate">Disponible</span>
                                                                {renderSortIcon('disponible', compSortCol, compSortDir)}
                                                            </div>
                                                            <ResizerHandle colKey="disponible" onResize={handleCompResizeStart} />
                                                        </th>

                                                        {/* Código de unidad de medida */}
                                                        <th 
                                                            style={{ width: `${compColWidths.unidadMedida}px` }}
                                                            onClick={() => handleCompSort('unidadMedida')} 
                                                            className="relative px-1.5 py-1 border-r border-[#c2c0bb] text-left cursor-pointer hover:bg-[#dedbd5]"
                                                        >
                                                            <div className="flex items-center justify-start overflow-hidden">
                                                                <span className="truncate">Código de unidad de medida</span>
                                                                {renderSortIcon('unidadMedida', compSortCol, compSortDir)}
                                                            </div>
                                                            <ResizerHandle colKey="unidadMedida" onResize={handleCompResizeStart} />
                                                        </th>

                                                        {/* Almacén */}
                                                        <th 
                                                            style={{ width: `${compColWidths.almacen}px` }}
                                                            onClick={() => handleCompSort('almacen')} 
                                                            className="relative px-1.5 py-1 border-r border-[#c2c0bb] text-center cursor-pointer hover:bg-[#dedbd5]"
                                                        >
                                                            <div className="flex items-center justify-center overflow-hidden">
                                                                <span className="truncate">Almacén</span>
                                                                {renderSortIcon('almacen', compSortCol, compSortDir)}
                                                            </div>
                                                            <ResizerHandle colKey="almacen" onResize={handleCompResizeStart} />
                                                        </th>

                                                        {/* Método emisión */}
                                                        <th 
                                                            style={{ width: `${compColWidths.metodoEmision}px` }}
                                                            onClick={() => handleCompSort('metodoEmision')} 
                                                            className="relative px-1.5 py-1 border-r border-[#c2c0bb] text-left cursor-pointer hover:bg-[#dedbd5]"
                                                        >
                                                            <div className="flex items-center justify-start overflow-hidden">
                                                                <span className="truncate">Método emisión</span>
                                                                {renderSortIcon('metodoEmision', compSortCol, compSortDir)}
                                                            </div>
                                                            <ResizerHandle colKey="metodoEmision" onResize={handleCompResizeStart} />
                                                        </th>

                                                        {/* Cta.WIP */}
                                                        <th style={{ width: `${compColWidths.ctaWip}px` }} className="relative px-1.5 py-1 border-r border-[#c2c0bb] text-left overflow-hidden">
                                                            <span className="truncate">Cta.WIP</span>
                                                            <ResizerHandle colKey="ctaWip" onResize={handleCompResizeStart} />
                                                        </th>

                                                        {/* Dimensión 1 */}
                                                        <th style={{ width: `${compColWidths.dimension1}px` }} className="relative px-1.5 py-1 border-r border-[#c2c0bb] text-center overflow-hidden">
                                                            <span className="truncate">Dimensión 1</span>
                                                            <ResizerHandle colKey="dimension1" onResize={handleCompResizeStart} />
                                                        </th>

                                                        {/* Secuencia de ruta */}
                                                        <th style={{ width: `${compColWidths.secuenciaRuta}px` }} className="relative px-1.5 py-1 border-r border-[#c2c0bb] text-left overflow-hidden">
                                                            <span className="truncate">Secuencia de ruta</span>
                                                            <ResizerHandle colKey="secuenciaRuta" onResize={handleCompResizeStart} />
                                                        </th>

                                                        {/* Documento de aprovisionamiento */}
                                                        <th style={{ width: `${compColWidths.docAprovisionamiento}px` }} className="relative px-1.5 py-1 border-r border-[#c2c0bb] text-left overflow-hidden">
                                                            <span className="truncate">Documento de aprovisionamiento</span>
                                                            <ResizerHandle colKey="docAprovisionamiento" onResize={handleCompResizeStart} />
                                                        </th>

                                                        {/* Permitir doc.de aprovisionamiento */}
                                                        <th style={{ width: `${compColWidths.permitirDocAprov}px` }} className="relative px-1.5 py-1 text-center overflow-hidden">
                                                            <span className="truncate">Permitir doc.de aprovisionamiento</span>
                                                            <ResizerHandle colKey="permitirDocAprov" onResize={handleCompResizeStart} />
                                                        </th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-[#e5e5e5] bg-white">
                                                    {sortedComponentes.map((item) => (
                                                        <tr key={item.id} className="hover:bg-[#f2f7ff] transition-colors select-text">
                                                            <td style={{ width: `${compColWidths.id}px` }} className="px-1.5 py-0.5 border-r border-[#e5e5e5] text-center text-gray-500 select-none font-mono overflow-hidden">
                                                                {item.id}
                                                            </td>
                                                            <td style={{ width: `${compColWidths.tipo}px` }} className="px-1.5 py-0.5 border-r border-[#e5e5e5] text-center text-gray-700 overflow-hidden truncate">
                                                                {item.tipo}
                                                            </td>
                                                            <td style={{ width: `${compColWidths.no}px` }} className="px-1.5 py-0.5 border-r border-[#e5e5e5] font-mono text-black whitespace-nowrap overflow-hidden cursor-pointer"
                                                                onDoubleClick={() => abrirArticulo(item.no)} title="Doble clic: ver inventario del artículo">
                                                                <span className="flex items-center">
                                                                    <span onClick={() => abrirArticulo(item.no)} className="cursor-pointer" title="Ver inventario del artículo"><SapLinkArrow /></span>
                                                                    <span className="truncate">{item.no}</span>
                                                                </span>
                                                            </td>
                                                            <td style={{ width: `${compColWidths.descripcion}px` }} className="px-2 py-0.5 border-r border-[#e5e5e5] text-black font-medium truncate overflow-hidden cursor-pointer"
                                                                onDoubleClick={() => abrirArticulo(item.no)} title={`${item.descripcion} · doble clic: ver inventario`}>
                                                                {item.descripcion}
                                                            </td>
                                                            <td style={{ width: `${compColWidths.cantBase}px` }} className="px-1.5 py-0.5 border-r border-[#e5e5e5] text-right text-gray-800 font-mono overflow-hidden truncate">
                                                                {item.cantBase}
                                                            </td>
                                                            <td style={{ width: `${compColWidths.ratioBase}px` }} className="px-1.5 py-0.5 border-r border-[#e5e5e5] text-right text-gray-800 font-mono overflow-hidden truncate">
                                                                {item.ratioBase}
                                                            </td>
                                                            <td style={{ width: `${compColWidths.cantRequerida}px` }} className="px-1.5 py-0.5 border-r border-[#e5e5e5] text-right font-bold font-mono text-black overflow-hidden truncate">
                                                                {typeof item.cantRequerida === 'number' ? item.cantRequerida.toLocaleString('es-CO') : item.cantRequerida}
                                                            </td>
                                                            <td style={{ width: `${compColWidths.consumido}px` }} className="px-1.5 py-0.5 border-r border-[#e5e5e5] text-right text-gray-600 font-mono overflow-hidden truncate">
                                                                {item.consumido}
                                                            </td>
                                                            <td style={{ width: `${compColWidths.disponible}px` }} className={`px-1.5 py-0.5 border-r border-[#e5e5e5] text-right font-mono font-bold overflow-hidden truncate ${
                                                                String(item.disponible).startsWith('-') ? 'text-[#d14747]' : 'text-black'
                                                            }`}>
                                                                {item.disponible}
                                                            </td>
                                                            <td style={{ width: `${compColWidths.unidadMedida}px` }} className="px-1.5 py-0.5 border-r border-[#e5e5e5] text-left text-gray-700 overflow-hidden truncate">
                                                                {item.unidadMedida}
                                                            </td>
                                                            <td style={{ width: `${compColWidths.almacen}px` }} className="px-1.5 py-0.5 border-r border-[#e5e5e5] text-center text-black font-mono whitespace-nowrap overflow-hidden">
                                                                <span className="flex items-center justify-center">
                                                                    <SapLinkArrow />
                                                                    <span>{item.almacen}</span>
                                                                </span>
                                                            </td>
                                                            <td style={{ width: `${compColWidths.metodoEmision}px` }} className="px-1.5 py-0.5 border-r border-[#e5e5e5] text-left text-gray-700 overflow-hidden truncate">
                                                                {item.metodoEmision}
                                                            </td>
                                                            <td style={{ width: `${compColWidths.ctaWip}px` }} className="px-1.5 py-0.5 border-r border-[#e5e5e5] text-left text-gray-600 font-mono overflow-hidden truncate">
                                                                {item.ctaWip || ""}
                                                            </td>
                                                            <td style={{ width: `${compColWidths.dimension1}px` }} className="px-1.5 py-0.5 border-r border-[#e5e5e5] text-center text-gray-700 font-mono overflow-hidden truncate">
                                                                {item.dimension1 || "0"}
                                                            </td>
                                                            <td style={{ width: `${compColWidths.secuenciaRuta}px` }} className="px-1.5 py-0.5 border-r border-[#e5e5e5] text-left text-gray-600 overflow-hidden truncate">
                                                                {item.secuenciaRuta || ""}
                                                            </td>
                                                            <td style={{ width: `${compColWidths.docAprovisionamiento}px` }} className="px-1.5 py-0.5 border-r border-[#e5e5e5] text-left text-gray-600 overflow-hidden truncate">
                                                                {item.docAprovisionamiento || ""}
                                                            </td>
                                                            <td style={{ width: `${compColWidths.permitirDocAprov}px` }} className="px-1.5 py-0.5 text-center overflow-hidden">
                                                                <input type="checkbox" checked={item.permitirDocAprov || false} disabled className="w-3.5 h-3.5 border-[#b2b2b2] rounded-none text-amber-600 focus:ring-0" />
                                                            </td>
                                                        </tr>
                                                    ))}

                                                    {/* FILA 85 DE CIERRE VACÍA DE SAP */}
                                                    <tr className="bg-white h-6 hover:bg-[#f2f7ff] transition-colors select-text">
                                                        <td style={{ width: `${compColWidths.id}px` }} className="px-1.5 py-0.5 border-r border-[#e5e5e5] text-center text-gray-500 font-mono">85</td>
                                                        <td style={{ width: `${compColWidths.tipo}px` }} className="px-1.5 py-0.5 border-r border-[#e5e5e5]"></td>
                                                        <td style={{ width: `${compColWidths.no}px` }} className="px-1.5 py-0.5 border-r border-[#e5e5e5]"></td>
                                                        <td style={{ width: `${compColWidths.descripcion}px` }} className="px-2 py-0.5 border-r border-[#e5e5e5]"></td>
                                                        <td style={{ width: `${compColWidths.cantBase}px` }} className="px-1.5 py-0.5 border-r border-[#e5e5e5]"></td>
                                                        <td style={{ width: `${compColWidths.ratioBase}px` }} className="px-1.5 py-0.5 border-r border-[#e5e5e5]"></td>
                                                        <td style={{ width: `${compColWidths.cantRequerida}px` }} className="px-1.5 py-0.5 border-r border-[#e5e5e5] text-right font-mono">0</td>
                                                        <td style={{ width: `${compColWidths.consumido}px` }} className="px-1.5 py-0.5 border-r border-[#e5e5e5] text-right font-mono">0</td>
                                                        <td style={{ width: `${compColWidths.disponible}px` }} className="px-1.5 py-0.5 border-r border-[#e5e5e5] text-right font-mono font-bold">0</td>
                                                        <td style={{ width: `${compColWidths.unidadMedida}px` }} className="px-1.5 py-0.5 border-r border-[#e5e5e5]"></td>
                                                        <td style={{ width: `${compColWidths.almacen}px` }} className="px-1.5 py-0.5 border-r border-[#e5e5e5]"></td>
                                                        <td style={{ width: `${compColWidths.metodoEmision}px` }} className="px-1.5 py-0.5 border-r border-[#e5e5e5]"></td>
                                                        <td style={{ width: `${compColWidths.ctaWip}px` }} className="px-1.5 py-0.5 border-r border-[#e5e5e5]"></td>
                                                        <td style={{ width: `${compColWidths.dimension1}px` }} className="px-1.5 py-0.5 border-r border-[#e5e5e5] text-center font-mono">0</td>
                                                        <td style={{ width: `${compColWidths.secuenciaRuta}px` }} className="px-1.5 py-0.5 border-r border-[#e5e5e5] text-center font-mono">0</td>
                                                        <td style={{ width: `${compColWidths.docAprovisionamiento}px` }} className="px-1.5 py-0.5 border-r border-[#e5e5e5]"></td>
                                                        <td style={{ width: `${compColWidths.permitirDocAprov}px` }} className="px-1.5 py-0.5 text-center">
                                                            <input type="checkbox" disabled className="w-3.5 h-3.5 border-[#b2b2b2] rounded-none text-amber-600 focus:ring-0" />
                                                        </td>
                                                    </tr>
                                                </tbody>
                                            </table>
                                        </div>
                                    )}

                                    {tabActive === 'resumen' && (
                                        <div className="p-3.5 bg-[#fcfdfd] text-xs font-sans text-black min-h-[320px]">
                                            <div className="flex flex-wrap lg:flex-nowrap justify-between gap-8 items-start max-w-6xl">
                                                
                                                {/* SECCIÓN 1: COSTOS */}
                                                <div className="space-y-1.5 w-[340px] shrink-0">
                                                    <h4 className="font-semibold text-gray-800 border-b border-gray-300 pb-0.5 mb-2 text-xs">Costos</h4>
                                                    
                                                    <div className="flex items-center justify-between">
                                                        <span className="text-gray-800 text-[11px]">Costo de componente real-SAL</span>
                                                        <input type="text" readOnly className="bg-white border border-[#b2b2b2] px-1 py-0.5 w-[140px] text-right text-xs rounded-none focus:outline-none" />
                                                    </div>

                                                    <div className="flex items-center justify-between">
                                                        <span className="text-gray-800 text-[11px]">Costo de componente de recurso real</span>
                                                        <input type="text" readOnly className="bg-white border border-[#b2b2b2] px-1 py-0.5 w-[140px] text-right text-xs rounded-none focus:outline-none" />
                                                    </div>

                                                    <div className="flex items-center justify-between">
                                                        <span className="text-gray-800 text-[11px] font-bold">Costo adicional real MO+CIF</span>
                                                        <input type="text" readOnly className="bg-white border border-[#b2b2b2] px-1 py-0.5 w-[140px] text-right text-xs rounded-none focus:outline-none" />
                                                    </div>

                                                    <div className="flex items-center justify-between">
                                                        <span className="text-gray-800 text-[11px] font-bold">Costo de producto real+VALE P</span>
                                                        <input type="text" readOnly className="bg-white border border-[#b2b2b2] px-1 py-0.5 w-[140px] text-right text-xs rounded-none focus:outline-none" />
                                                    </div>

                                                    <div className="flex items-center justify-between">
                                                        <span className="text-gray-800 text-[11px]">Coste real de subproductos</span>
                                                        <input type="text" readOnly className="bg-white border border-[#b2b2b2] px-1 py-0.5 w-[140px] text-right text-xs rounded-none focus:outline-none" />
                                                    </div>

                                                    <div className="flex items-center justify-between">
                                                        <span className="text-gray-800 text-[11px]">Desviación total</span>
                                                        <input type="text" readOnly className="bg-white border border-[#b2b2b2] px-1 py-0.5 w-[140px] text-right text-xs rounded-none focus:outline-none" />
                                                    </div>

                                                    <div className="flex items-center justify-between">
                                                        <span className="text-gray-800 text-[11px]">Asiento contable</span>
                                                        <input 
                                                            type="text" 
                                                            value={activeOrder.asientoContable || ""} 
                                                            readOnly 
                                                            className="bg-white border border-[#b2b2b2] px-1 py-0.5 w-[210px] text-xs text-black rounded-none focus:outline-none truncate" 
                                                        />
                                                    </div>

                                                    <div className="flex items-center justify-between">
                                                        <span className="text-gray-800 text-[11px]">Documento de referencia</span>
                                                        <div className="w-[140px] flex justify-center">
                                                            <button className="bg-gradient-to-b from-[#f5eee0] to-[#ded6c3] hover:from-[#ebdcc5] hover:to-[#cebe9f] border border-[#a3987e] px-3 py-0.5 text-xs text-black cursor-pointer font-bold rounded-none shadow-xs flex items-center justify-center h-[20px]">
                                                                ...
                                                            </button>
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* SECCIÓN 2: CANTIDADES Y FECHAS */}
                                                <div className="space-y-4 w-[280px] shrink-0">
                                                    {/* CANTIDADES */}
                                                    <div className="space-y-1.5">
                                                        <h4 className="font-semibold text-gray-800 border-b border-gray-300 pb-0.5 mb-2 text-xs">Cantidades</h4>
                                                        
                                                        <div className="flex items-center justify-between">
                                                            <span className="text-gray-800 text-[11px]">Cantidad planificada</span>
                                                            <input type="text" value={activeOrder.cantPlanificada} readOnly className="bg-white border border-[#b2b2b2] px-1 py-0.5 w-[120px] text-right text-xs rounded-none focus:outline-none font-semibold" />
                                                        </div>

                                                        <div className="flex items-center justify-between">
                                                            <span className="text-gray-800 text-[11px]">Cantidad completada</span>
                                                            <input type="text" value={activeOrder.cantCompletada ?? ""} readOnly className="bg-white border border-[#b2b2b2] px-1 py-0.5 w-[120px] text-right text-xs rounded-none focus:outline-none" />
                                                        </div>

                                                        <div className="flex items-center justify-between">
                                                            <span className="text-gray-800 text-[11px]">Cantidad rechazada</span>
                                                            <input type="text" value={activeOrder.cantRechazada ?? ""} readOnly className="bg-white border border-[#b2b2b2] px-1 py-0.5 w-[120px] text-right text-xs rounded-none focus:outline-none" />
                                                        </div>
                                                    </div>

                                                    {/* FECHAS */}
                                                    <div className="space-y-1.5 pt-2">
                                                        <h4 className="font-semibold text-gray-800 border-b border-gray-300 pb-0.5 mb-2 text-xs">Fechas</h4>
                                                        
                                                        <div className="flex items-center justify-between">
                                                            <span className="text-gray-800 text-[11px]">Fecha de finalización</span>
                                                            <input type="text" value={activeOrder.fechaFinalizacion} readOnly className="bg-white border border-[#b2b2b2] px-1 py-0.5 w-[120px] text-center text-xs rounded-none focus:outline-none" />
                                                        </div>

                                                        <div className="flex items-center justify-between">
                                                            <span className="text-gray-800 text-[11px]">Fecha de cierre real</span>
                                                            <input type="text" value={activeOrder.fechaCierreReal || ""} readOnly className="bg-white border border-[#b2b2b2] px-1 py-0.5 w-[120px] text-center text-xs rounded-none focus:outline-none" />
                                                        </div>

                                                        <div className="flex items-center justify-between">
                                                            <span className="text-gray-800 text-[11px]">Vencido</span>
                                                            <input type="text" readOnly className="bg-white border border-[#b2b2b2] px-1 py-0.5 w-[120px] text-center text-xs rounded-none focus:outline-none" />
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* SECCIÓN 3: TIEMPOS PLANIFICADOS Y DÍAS PLANIFICADOS */}
                                                <div className="space-y-4 w-[280px] shrink-0">
                                                    {/* TIEMPOS PLANIFICADOS */}
                                                    <div className="space-y-1.5">
                                                        <h4 className="font-semibold text-gray-800 border-b border-gray-300 pb-0.5 mb-2 text-xs">Tiempos planificados</h4>
                                                        
                                                        <div className="flex items-center justify-between">
                                                            <span className="text-gray-800 text-[11px]">Tiempo de producción total</span>
                                                            <input type="text" readOnly className="bg-white border border-[#b2b2b2] px-1 py-0.5 w-[120px] text-right text-xs rounded-none focus:outline-none" />
                                                        </div>

                                                        <div className="flex items-center justify-between">
                                                            <span className="text-gray-800 text-[11px]">Tiempo adicional total</span>
                                                            <input type="text" readOnly className="bg-white border border-[#b2b2b2] px-1 py-0.5 w-[120px] text-right text-xs rounded-none focus:outline-none" />
                                                        </div>

                                                        <div className="flex items-center justify-between">
                                                            <span className="text-gray-800 text-[11px]">Tiempo de ejecución total</span>
                                                            <input type="text" readOnly className="bg-white border border-[#b2b2b2] px-1 py-0.5 w-[120px] text-right text-xs rounded-none focus:outline-none" />
                                                        </div>
                                                    </div>

                                                    {/* DÍAS PLANIFICADOS */}
                                                    <div className="space-y-1.5 pt-2">
                                                        <h4 className="font-semibold text-gray-800 border-b border-gray-300 pb-0.5 mb-2 text-xs">Días planificados</h4>
                                                        
                                                        <div className="flex items-center justify-between">
                                                            <span className="text-gray-800 text-[11px]">Total de días solicitados</span>
                                                            <input type="text" readOnly className="bg-white border border-[#b2b2b2] px-1 py-0.5 w-[120px] text-right text-xs rounded-none focus:outline-none" />
                                                        </div>

                                                        <div className="flex items-center justify-between">
                                                            <span className="text-gray-800 text-[11px]">Total de días de espera</span>
                                                            <input type="text" readOnly className="bg-white border border-[#b2b2b2] px-1 py-0.5 w-[120px] text-right text-xs rounded-none focus:outline-none" />
                                                        </div>

                                                        <div className="flex items-center justify-between">
                                                            <span className="text-gray-800 text-[11px]">Días totales</span>
                                                            <input type="text" readOnly className="bg-white border border-[#b2b2b2] px-1 py-0.5 w-[120px] text-right text-xs rounded-none focus:outline-none" />
                                                        </div>
                                                    </div>
                                                </div>

                                            </div>
                                        </div>
                                    )}

                                    {tabActive === 'anexos' && (
                                        <div className="p-2 bg-[#f3f0ea] flex gap-2 min-h-[350px]">
                                            {/* TABLA DE ANEXOS CON TODAS LAS COLUMNAS SAP */}
                                            <div className="flex-1 border border-[#a3a3a3] bg-white overflow-x-auto max-h-[360px] shadow-inner">
                                                <table className="w-full border-collapse text-[11px] font-sans text-left min-w-[950px]">
                                                    <thead className="sticky top-0 bg-[#eceae6] border-b border-[#c2c0bb] shadow-sm select-none z-10">
                                                        <tr className="text-gray-700 font-semibold">
                                                            <th className="px-1.5 py-1 border-r border-[#c2c0bb] text-center w-8">#</th>
                                                            <th className="px-2 py-1 border-r border-[#c2c0bb] text-left min-w-[180px]">Vía de acceso destino</th>
                                                            <th className="px-2 py-1 border-r border-[#c2c0bb] text-left min-w-[180px]">Nombre de archivo</th>
                                                            <th className="px-2 py-1 border-r border-[#c2c0bb] text-left w-32">Extensión de archivo</th>
                                                            <th className="px-2 py-1 border-r border-[#c2c0bb] text-right w-36">Tamaño del archivo</th>
                                                            <th className="px-2 py-1 border-r border-[#c2c0bb] text-center w-32">Fecha del anexo</th>
                                                            <th className="px-2 py-1 border-r border-[#c2c0bb] text-left w-36">Adjuntado por</th>
                                                            <th className="px-2 py-1 text-left min-w-[160px] relative">
                                                                <div className="flex items-center justify-between">
                                                                    <span>Texto libre</span>
                                                                    <span className="text-gray-400 font-normal hover:text-black cursor-pointer text-xs pr-1" title="Ampliar">↗</span>
                                                                </div>
                                                            </th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-[#e5e5e5] bg-white">
                                                        {/* Filas vacías de cuadrícula SAP */}
                                                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                                                            <tr key={num} className="border-b border-[#e5e5e5] h-6 bg-white hover:bg-[#f2f7ff] transition-colors">
                                                                <td className="px-1.5 py-1 border-r border-[#e5e5e5] text-center text-gray-400 font-mono text-xs">{num}</td>
                                                                <td className="px-2 py-1 border-r border-[#e5e5e5]"></td>
                                                                <td className="px-2 py-1 border-r border-[#e5e5e5]"></td>
                                                                <td className="px-2 py-1 border-r border-[#e5e5e5]"></td>
                                                                <td className="px-2 py-1 border-r border-[#e5e5e5]"></td>
                                                                <td className="px-2 py-1 border-r border-[#e5e5e5]"></td>
                                                                <td className="px-2 py-1 border-r border-[#e5e5e5]"></td>
                                                                <td className="px-2 py-1"></td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>

                                            {/* BOTONES LATERALES DERECHOS SAP */}
                                            <div className="flex flex-col gap-2 shrink-0 pt-1">
                                                <button className="bg-gradient-to-b from-[#f5eee0] to-[#ded6c3] hover:from-[#ebdcc5] hover:to-[#cebe9f] border border-[#a3987e] px-4 py-1 text-xs text-black cursor-pointer font-bold rounded-none shadow-xs text-center w-24">
                                                    Explorar
                                                </button>
                                                <button className="bg-gradient-to-b from-[#f5eee0] to-[#ded6c3] hover:from-[#ebdcc5] hover:to-[#cebe9f] border border-[#a3987e] px-4 py-1 text-xs text-black cursor-pointer font-bold rounded-none shadow-xs text-center w-24">
                                                    Visualizar
                                                </button>
                                                <button className="bg-gradient-to-b from-[#f5eee0] to-[#ded6c3] hover:from-[#ebdcc5] hover:to-[#cebe9f] border border-[#a3987e] px-4 py-1 text-xs text-black cursor-pointer font-bold rounded-none shadow-xs text-center w-24">
                                                    Borrar
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* COMMENTS & PACKAGING AREA */}
                            <div className="flex items-start justify-between w-full mt-1.5">
                                <div className="flex items-start gap-1">
                                    <span className="text-[11px] text-gray-800 select-none w-[75px] shrink-0 pt-0.5">Comentarios</span>
                                    <textarea
                                        value={activeOrder.comentarios}
                                        readOnly
                                        className="bg-white border border-[#b2b2b2] p-1 text-[11px] text-black w-[250px] h-[34px] rounded-none focus:outline-none resize-none font-sans leading-tight"
                                    />
                                </div>

                                <div className="flex items-start gap-1">
                                    <span className="text-[11px] text-gray-800 select-none w-[150px] shrink-0 pt-0.5 text-right">Observaciones sobre empaque</span>
                                    <textarea
                                        value={activeOrder.observacionesEmpaque}
                                        readOnly
                                        className="bg-white border border-[#b2b2b2] p-1 text-[11px] text-black w-[250px] h-[34px] rounded-none focus:outline-none resize-none font-sans leading-tight"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                </main>
            ) : subHeaderTab === 'query-semaforo' ? (
                /* TAB 2: QUERY - SEMAFORO (QUERY MANAGER DE SAP) */
                <main className="flex-1 max-w-[1700px] w-full mx-auto p-2 md:p-3 flex flex-col gap-3 font-sans">
                    
                    {/* SAP QUERY MANAGER WINDOW REPLICA CONTAINER */}
                    <div className="bg-[#eceae6] border border-[#a3a3a3] shadow-2xl flex flex-col font-sans select-none text-xs w-full text-black overflow-hidden relative">
                        
                        {/* SAP WINDOW TITLE BAR */}
                        <div className="bg-gradient-to-r from-[#eceae6] to-[#d6d3cc] px-3 py-1.5 flex items-center justify-between border-b border-[#a3a3a3]">
                            <div className="flex items-center gap-2">
                                <div className="w-4 h-4 bg-amber-500 rounded-sm flex items-center justify-center text-[10px] text-white font-black select-none shadow-sm">
                                    Q
                                </div>
                                <span className="font-semibold text-gray-800 text-[11px] tracking-wide">
                                    FPK - Semaforo - DJP — Query Manager (Proceso Produccion)
                                </span>
                            </div>
                        </div>

                        {/* SAP GOLD SHARP ACCENT BORDER */}
                        <div className="h-[3px] bg-[#f4b000] w-full"></div>

                        {/* QUERY MANAGER BODY: CENTERED ACTIONS & STATUS CARD */}
                        <div className="p-8 md:p-12 bg-[#f3f0ea] flex flex-col items-center justify-center gap-8 min-h-[380px]">
                            
                            {/* RENGLON 1: BOTON ACTUALIZAR SEMAFORO, SOLO Y CENTRADO */}
                            <div className="flex items-center justify-center w-full">
                                <button
                                    onClick={handleUpdateSemaforo}
                                    disabled={isExecuting}
                                    className="bg-[#324354] hover:bg-[#233140] text-white font-bold px-6 py-3 rounded-xl text-sm transition-all shadow-md active:scale-95 cursor-pointer flex items-center gap-2.5"
                                >
                                    <RefreshCw size={18} className={isExecuting ? "animate-spin" : ""} />
                                    <span>Actualizar Semáforo</span>
                                </button>
                            </div>

                            {/* RENGLON 2: 3 COLUMNAS, SOLO VISIBLE DESPUES DE ACTUALIZAR */}
                            {semaforoHasLoaded && (
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6 w-full max-w-3xl">
                                    <button
                                        onClick={handleCopyData}
                                        className="bg-white hover:bg-slate-100 text-[#324354] border border-[#b2b2b2] font-bold px-6 py-3 rounded-xl text-sm transition-all shadow-sm active:scale-95 cursor-pointer flex items-center justify-center gap-2.5"
                                    >
                                        {copiedData ? <Check size={18} className="text-green-600" /> : <Copy size={18} />}
                                        <span>{copiedData ? "¡Copiado!" : "Copiar Datos Semáforo"}</span>
                                    </button>

                                    <button
                                        onClick={handleExportExcel}
                                        className="bg-[#107c41] hover:bg-[#0b5c30] text-white font-bold px-6 py-3 rounded-xl text-sm transition-all shadow-md active:scale-95 cursor-pointer flex items-center justify-center gap-2.5"
                                    >
                                        <Download size={18} />
                                        <span>Descargar Semáforo</span>
                                    </button>

                                    <button
                                        onClick={handleDownloadPrioridades}
                                        className="bg-[#324354] hover:bg-[#24313e] text-white font-bold px-6 py-3 rounded-xl text-sm transition-all shadow-md active:scale-95 cursor-pointer flex items-center justify-center gap-2.5"
                                    >
                                        <Download size={18} />
                                        <span>Descargar Prioridades diarias de Plantas</span>
                                    </button>
                                </div>
                            )}

                            {/* ERROR DE CONSULTA: siempre visible y en rojo */}
                            {semaforoError && (
                                <AvisoErrorSemaforo
                                    titulo={semaforoHasLoaded ? 'Error al generar el archivo' : 'Error en la consulta del Semáforo: no hay datos válidos para usar'}
                                    lineas={[semaforoError.mensaje]}
                                    detalle={semaforoError.detalle}
                                    hora={semaforoError.hora}
                                />
                            )}
                            {/* La consulta respondió, pero con datos faltantes o no reconocidos */}
                            {semaforoHasLoaded && semaforoAdvertencias.length > 0 && (
                                <AvisoErrorSemaforo
                                    titulo={`La consulta respondió, pero con ${semaforoAdvertencias.length} problema(s) en los datos. Úselos con precaución.`}
                                    lineas={semaforoAdvertencias}
                                    hora={semaforoConsultaHora}
                                />
                            )}

                            {/* MENSAJE CENTRAL CON REGISTROS ENCONTRADOS / ESTADO */}
                            <div className="w-full max-w-lg bg-white border border-[#a3a3a3] rounded-2xl p-6 sm:p-8 shadow-sm text-center space-y-3">
                                {semaforoError && !semaforoHasLoaded ? (
                                    <div className="space-y-2">
                                        <div className="inline-flex items-center justify-center w-14 h-14 bg-red-100 text-red-700 rounded-full mb-1">
                                            <AlertTriangle size={28} />
                                        </div>
                                        <h3 className="text-lg font-bold text-red-700">Consulta fallida: 0 registros válidos</h3>
                                        <p className="text-xs text-slate-500">Intente de nuevo con <strong>"Actualizar Semáforo"</strong>. Si el error continúa, envíe la captura del aviso en rojo.</p>
                                    </div>
                                ) : !semaforoHasLoaded ? (
                                    <div className="space-y-2">
                                        <div className="inline-flex items-center justify-center w-14 h-14 bg-amber-100 text-amber-800 rounded-full mb-1">
                                            <FileSpreadsheet size={28} />
                                        </div>
                                        <h3 className="text-lg font-bold text-[#324354]">Semáforo de Producción SAP</h3>
                                        <p className="text-xs text-slate-500 leading-relaxed max-w-md mx-auto">
                                            Haz clic en <strong>"Actualizar Semáforo"</strong> para consultar la base de datos de SAP o presiona <strong>"Descargar a Excel"</strong> para exportar los datos directamente.
                                        </p>
                                    </div>
                                ) : (
                                    <div className="space-y-3">
                                        <div className={`inline-flex items-center justify-center w-14 h-14 rounded-full mb-1 ${semaforoAdvertencias.length ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-800'}`}>
                                            {semaforoAdvertencias.length ? <AlertTriangle size={28} /> : <Check size={28} />}
                                        </div>
                                        <h3 className="text-2xl font-extrabold text-[#324354]">
                                            {semaforoDataList.length.toLocaleString('es-CO')} Registros Encontrados
                                        </h3>
                                        {semaforoAdvertencias.length ? (
                                            <div className="inline-block text-xs text-red-800 font-semibold bg-red-50 py-1.5 px-4 rounded-xl border border-red-300">
                                                ⚠ Consulta con {semaforoAdvertencias.length} problema(s) en los datos ({semaforoDataSource}). Revise el aviso en rojo.
                                            </div>
                                        ) : (
                                            <div className="inline-block text-xs text-emerald-800 font-semibold bg-emerald-50 py-1.5 px-4 rounded-xl border border-emerald-200">
                                                ✓ Consulta completada y validada desde: <strong>{semaforoDataSource}</strong>
                                            </div>
                                        )}
                                        <p className="text-xs text-slate-500 pt-1">
                                            Los datos están listos para ser descargados directamente en Excel o copiados al portapapeles.
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* SAP BOTTOM FOOTER BAR */}
                        <div className="bg-[#eceae6] border-t border-[#a3a3a3] px-4 py-2 flex items-center justify-between text-xs text-gray-700">
                            <div className="flex items-center gap-4">
                                <span>
                                    {!semaforoHasLoaded 
                                        ? "(0 registros - Listo para actualizar o exportar)" 
                                        : `(${semaforoDataList.length.toLocaleString('es-CO')} registros listos para exportación)`
                                    }
                                </span>
                                <span className="text-gray-400">|</span>
                                <span className={`font-semibold flex items-center gap-1 ${semaforoError || semaforoAdvertencias.length ? 'text-red-700' : 'text-emerald-700'}`}>
                                    <span className={`w-2 h-2 rounded-full inline-block ${semaforoError || semaforoAdvertencias.length ? 'bg-red-600' : semaforoHasLoaded ? 'bg-emerald-500' : 'bg-amber-500'}`}></span>
                                    {semaforoError
                                        ? "Error (ver aviso en rojo)"
                                        : semaforoHasLoaded
                                            ? semaforoAdvertencias.length ? `Consulta con ${semaforoAdvertencias.length} problema(s) en los datos` : "Consulta ejecutada y validada"
                                            : "Estado: Listo para actualización u orden de descarga"
                                    }
                                </span>
                            </div>
                            <div className="flex items-center gap-3">
                                <span className="font-mono text-gray-500">{currentTime || '29/07/2026'}</span>
                                <span className="font-bold text-amber-600 text-xs">SAP Business One</span>
                            </div>
                        </div>

                    </div>
                </main>) : subHeaderTab === 'consulta-producto' ? (
                /* TAB 3: CONSULTA POR PRODUCTO (DATOS MAESTROS DE ARTÍCULO SAP) */
                <main className="flex-1 max-w-[1700px] w-full mx-auto p-2 md:p-3 flex flex-col gap-3 font-sans">
                    {/* SAP CLIENT WINDOW REPLICA CONTAINER */}
                    <div className="bg-[#eceae6] border border-[#a3a3a3] shadow-2xl flex flex-col font-sans select-text text-xs w-full text-black overflow-hidden relative">
                        
                        {/* SAP WINDOW TITLE BAR */}
                        <div className="bg-gradient-to-r from-[#eceae6] to-[#d6d3cc] px-3 py-1.5 flex items-center justify-between border-b border-[#a3a3a3]">
                            <div className="flex items-center gap-2">
                                <div className="w-4 h-4 bg-amber-500 rounded-sm flex items-center justify-center text-[10px] text-white font-black select-none shadow-sm">
                                    S
                                </div>
                                <span className="font-semibold text-gray-800 text-[11px] tracking-wide">
                                    Datos maestros de artículo{activeItem.itemCode ? ` - ${activeItem.itemCode}` : ''}
                                    {activeItem.itemName ? <span className="font-bold text-[#324354]"> · {activeItem.itemName}</span> : ''}
                                </span>
                            </div>
                            
                            <div className="flex items-center gap-2">
                                {itemLoading && (
                                    <span className="text-[11px] text-amber-700 font-semibold flex items-center gap-1 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 animate-pulse">
                                        <Loader2 size={12} className="animate-spin" />
                                        Consultando SAP B1...
                                    </span>
                                )}
                                <EstadoConsultaSap estado={itemEstadoSap} />
                            </div>
                        </div>

                        {/* SAP GOLD SHARP ACCENT BORDER */}
                        <div className="h-[3px] bg-[#f4b000] w-full"></div>
                        <AvisoFaltantesSap faltantes={itemFaltantes} />

                        {/* SAP WINDOW BODY */}
                        <div className="py-2 px-3 bg-[#f3f0ea] flex flex-col gap-2">

                            {/* HEADER DETAILS FORM WITH RED HIGHLIGHTED SEARCH FIELDS */}
                            <div className="bg-[#eceae6] p-2.5 border border-[#d0cdcf] rounded-none flex flex-col gap-3 shadow-inner">
                                
                                <div className="flex flex-wrap lg:flex-nowrap gap-x-8 gap-y-3 justify-between items-start">
                                    {/* LEFT COLUMN FIELDS - WIDENED TO REACH THE RIGHT AREA */}
                                    <div className="flex flex-wrap lg:flex-nowrap items-center gap-x-6 gap-y-1.5 w-full">
                                        
                                        {/* BUSCADOR UNIFICADO: código o descripción, se anticipa mientras escribe */}
                                        <div className="flex flex-col sm:flex-row sm:items-center flex-1 min-w-0 sm:min-w-[320px] gap-1 sm:gap-0 w-full">
                                            <span className="shrink-0 sm:mr-2 text-[11px] font-bold text-gray-900 select-none flex items-center whitespace-nowrap">
                                                Número de artículo o descripción <SapLinkArrow />
                                            </span>
                                            <div className="relative flex items-center flex-1">
                                                <Search size={13} className="absolute left-2 text-gray-500 pointer-events-none" />
                                                <input
                                                    ref={prodInputRef}
                                                    type="text"
                                                    value={prodBusqueda}
                                                    onChange={(e) => setProdBusqueda(e.target.value)}
                                                    onFocus={() => { if (prodSug.length) setProdSugAbierta(true) }}
                                                    onBlur={() => setTimeout(() => setProdSugAbierta(false), 150)}
                                                    onKeyDown={(e) => {
                                                        const abierta = prodSugAbierta && prodSug.length > 0 && !prodSugCargando
                                                        if (abierta && e.key === 'ArrowDown') { e.preventDefault(); setProdSugIdx(i => Math.min(i + 1, prodSug.length - 1)); return }
                                                        if (abierta && e.key === 'ArrowUp') { e.preventDefault(); setProdSugIdx(i => Math.max(i - 1, 0)); return }
                                                        if (e.key === 'Enter') {
                                                            e.preventDefault()
                                                            if (abierta) elegirProd(prodSug[prodSugIdx].codigo)
                                                            else if (prodBusqueda.trim()) void handleItemSearch('code', prodBusqueda.trim())
                                                        }
                                                        if (e.key === 'Escape') setProdSugAbierta(false)
                                                    }}
                                                    className="w-full bg-[#fffde6] text-black text-xs font-mono font-bold pl-7 pr-7 py-1 outline-none border border-[#b2b2b2] focus:bg-white select-text"
                                                    placeholder="Escriba el número o la descripción del artículo"
                                                    autoComplete="off"
                                                />
                                                {(itemLoading || prodSugCargando) && <Loader2 size={14} className="absolute right-2 animate-spin text-[#324354]" />}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Lista rápida de artículos mientras escribe (portal a <body>, para que no la recorte ni descoloque la ventana SAP) */}
                                    {prodSugAbierta && prodSugPos && (prodSug.length > 0 || prodSugCargando) && createPortal(
                                        <div style={{ left: prodSugPos.left, top: prodSugPos.top, width: prodSugPos.width }}
                                            className="fixed z-[140] bg-white border border-[#7a7a7a] shadow-xl text-[11px] text-black max-h-[280px] overflow-y-auto"
                                            onMouseDown={(e) => e.preventDefault()}>
                                            {prodSugCargando && <div className="px-2 h-[22px] flex items-center gap-1 text-gray-500 bg-[#f7f6f3] border-b border-[#e2e0db]"><Loader2 size={11} className="animate-spin" /> Buscando…</div>}
                                            {!prodSugCargando && prodSug.length === 0 ? (
                                                <div className="px-2 py-1.5 text-gray-500">Ningún artículo coincide</div>
                                            ) : prodSug.map((a, i) => (
                                                <div key={a.codigo} onMouseEnter={() => setProdSugIdx(i)} onClick={() => elegirProd(a.codigo)}
                                                    className={`flex items-center gap-3 px-2 h-[24px] cursor-pointer border-b border-[#f0eee9] ${i === prodSugIdx && !prodSugCargando ? 'bg-[#f4b000]/50' : 'hover:bg-slate-50'}`}>
                                                    <span className="font-mono font-bold w-[180px] shrink-0">{a.codigo}</span>
                                                    <span className="truncate flex-1">{a.descripcion}</span>
                                                    <span className="text-gray-500 shrink-0">{a.unidad}</span>
                                                </div>
                                            ))}
                                        </div>,
                                        document.body
                                    )}
                                </div>
                            </div>

                            {/* TABS INTERNAS DE DATOS MAESTROS DE ARTÍCULO (SOLO INVENTARIO Y LISTA DE MATERIALES) */}
                            <div className="mt-1">
                                <div className="flex border-b border-[#a3a3a3] bg-[#e0ddd5] text-xs font-semibold overflow-x-auto scrollbar-hide">
                                    {[
                                        { id: 'inventario', label: 'Datos de inventario' },
                                        { id: 'lista-materiales', label: 'Lista de Materiales' }
                                    ].map((tab) => (
                                        <button
                                            key={tab.id}
                                            onClick={() => setItemInnerTab(tab.id as any)}
                                            className={`px-4 py-1.5 border-t border-l border-r border-[#a3a3a3] -mb-[1px] transition-colors whitespace-nowrap ${
                                                itemInnerTab === tab.id
                                                    ? 'bg-[#f3f0ea] border-b-[#f3f0ea] font-bold text-black shadow-sm'
                                                    : 'bg-[#d6d3cb] text-gray-700 hover:bg-[#e6e3db]'
                                            }`}
                                        >
                                            {tab.label}
                                        </button>
                                    ))}
                                </div>
                                {/* TAB CONTENT BODY */}
                                <div className="bg-[#f3f0ea] border-x border-b border-[#a3a3a3] p-2.5 min-h-[320px]">
                                    
                                    {/* PESTAÑA 1: DATOS DE INVENTARIO (RÉPLICA CON LAS 21 COLUMNAS EXACTAS DE SAP B1) */}
                                    {itemInnerTab === 'inventario' && (
                                        <div className="space-y-2 font-sans select-none text-[11px]">
                                            
                                            {/* SECCIÓN SUPERIOR DE CAMPOS CONFIGURATIVOS */}
                                            <div className="flex flex-wrap items-center gap-6 bg-[#f3f0ea] p-1.5 border-b border-[#c8c5bc]">
                                                <div className="flex items-center">
                                                    <span className="w-36 text-gray-800 shrink-0">Fijar ctas de mayor según</span>
                                                    <select disabled className="bg-[#fcfdfd] border border-[#b2b2b2] px-1.5 py-0.5 text-xs text-black w-40 rounded-none focus:outline-none">
                                                        <option>Grupo de artículos</option>
                                                    </select>
                                                </div>
                                                <div className="flex items-center">
                                                    <span className="w-36 text-gray-800 shrink-0">Nombre unid. de medida</span>
                                                    <input type="text" value={activeItem.inventoryUOM || ''} readOnly className="bg-[#fcfdfd] border border-[#b2b2b2] px-1.5 py-0.5 text-xs text-black w-40 rounded-none focus:outline-none select-text" />
                                                </div>
                                            </div>

                                            {/* TABLA DE ALMACENES CON LAS 21 COLUMNAS COMPLETAS DE SAP B1 */}
                                            <div className="bg-white border border-[#a3a3a3] shadow-inner overflow-x-auto min-h-[280px] max-h-[60vh] overflow-y-auto">
                                                <table className="w-full border-collapse text-[11px] font-sans table-auto whitespace-nowrap">
                                                    <thead className="sticky top-0 bg-[#eceae6] border-b border-[#c2c0bb] shadow-sm select-none z-10">
                                                        <tr className="text-gray-800 font-semibold">
                                                            <th className="px-1.5 py-1 border-r border-[#c2c0bb] text-center w-8">#</th>
                                                            <th className="px-2 py-1 border-r border-[#c2c0bb] text-left">Código de almacén</th>
                                                            <th className="px-2 py-1 border-r border-[#c2c0bb] text-left">Nombre del almacén</th>
                                                            <th className="px-2 py-1 border-r border-[#c2c0bb] text-center">Bloqueado</th>
                                                            <th className="px-2.5 py-1 border-r border-[#c2c0bb] text-right">En stock</th>
                                                            <th className="px-2.5 py-1 border-r border-[#c2c0bb] text-right">Comprometido</th>
                                                            <th className="px-2.5 py-1 border-r border-[#c2c0bb] text-right">Pedido</th>
                                                            <th className="px-2.5 py-1 border-r border-[#c2c0bb] text-right">Disponible</th>
                                                            <th className="px-2 py-1 border-r border-[#c2c0bb] text-right">Stock mínimo</th>
                                                            <th className="px-2 py-1 border-r border-[#c2c0bb] text-right">Stock máximo</th>
                                                            <th className="px-2 py-1 border-r border-[#c2c0bb] text-right">Nivel de stock necesario</th>
                                                            <th className="px-2.5 py-1 border-r border-[#c2c0bb] text-right">Costo del artículo</th>
                                                            <th className="px-2 py-1 border-r border-[#c2c0bb] text-center">Cuerpo</th>
                                                            <th className="px-2 py-1 border-r border-[#c2c0bb] text-center">Modulo</th>
                                                            <th className="px-2 py-1 border-r border-[#c2c0bb] text-center">Piso</th>
                                                            <th className="px-2.5 py-1 border-r border-[#c2c0bb] text-right">Disp Real</th>
                                                            <th className="px-2 py-1 border-r border-[#c2c0bb] text-center">Amortiguador TOC</th>
                                                            <th className="px-2 py-1 border-r border-[#c2c0bb] text-right">MINORDRQTY</th>
                                                            <th className="px-2 py-1 border-r border-[#c2c0bb] text-right">Tiempo Lead</th>
                                                            <th className="px-2 py-1 border-r border-[#c2c0bb] text-right">Reabastecimiento Mínimo</th>
                                                            <th className="px-2 py-1 text-center">Tiempo de Reabastecimiento</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-[#e0ddd5]">
                                                        {activeItem.warehouses && activeItem.warehouses.length > 0 ? (
                                                            activeItem.warehouses.map((wh, idx) => {
                                                                const disp = wh.available !== undefined ? wh.available : (wh.inStock - wh.committed + wh.ordered);
                                                                const dispReal = wh.dispReal;
                                                                const isHighlight = wh.warehouseCode === 'PT-02';
                                                                return (
                                                                    <tr 
                                                                        key={idx} 
                                                                        className={`h-5 hover:bg-[#fff9e6] ${isHighlight ? 'bg-amber-100/60 font-bold' : idx % 2 === 0 ? 'bg-white' : 'bg-[#faf9f5]'}`}
                                                                    >
                                                                        <td className="px-1.5 py-0.5 border-r border-[#e0ddd5] text-center text-gray-600">{idx + 1}</td>
                                                                        <td className="px-2 py-0.5 border-r border-[#e0ddd5] font-mono text-gray-900">
                                                                            <span className="flex items-center gap-1">
                                                                                <SapLinkArrow />
                                                                                <span>{wh.warehouseCode}</span>
                                                                            </span>
                                                                        </td>
                                                                        <td className="px-2 py-0.5 border-r border-[#e0ddd5] text-gray-800">{wh.warehouseName || wh.warehouseCode}</td>
                                                                        <td className="px-2 py-0.5 border-r border-[#e0ddd5] text-center">
                                                                            <input type="checkbox" checked={wh.locked || false} readOnly className="w-3 h-3 text-amber-600 rounded-none" />
                                                                        </td>
                                                                        <td className="px-2.5 py-0.5 border-r border-[#e0ddd5] text-right font-mono text-black">{wh.inStock > 0 ? wh.inStock : ''}</td>
                                                                        <td className="px-2.5 py-0.5 border-r border-[#e0ddd5] text-right font-mono text-black">{wh.committed > 0 ? wh.committed : ''}</td>
                                                                        <td className="px-2.5 py-0.5 border-r border-[#e0ddd5] text-right font-mono text-black">{wh.ordered > 0 ? wh.ordered : ''}</td>
                                                                        <td className="px-2.5 py-0.5 border-r border-[#e0ddd5] text-right font-mono text-black font-semibold">{disp !== 0 ? disp : ''}</td>
                                                                        <td className="px-2 py-0.5 border-r border-[#e0ddd5] text-right font-mono text-gray-600">{wh.minStock && wh.minStock > 0 ? wh.minStock : ''}</td>
                                                                        <td className="px-2 py-0.5 border-r border-[#e0ddd5] text-right font-mono text-gray-600">{wh.maxStock && wh.maxStock > 0 ? wh.maxStock : ''}</td>
                                                                        <td className="px-2 py-0.5 border-r border-[#e0ddd5] text-right font-mono text-gray-600">{wh.requiredStock && wh.requiredStock > 0 ? wh.requiredStock : ''}</td>
                                                                        <td className="px-2.5 py-0.5 border-r border-[#e0ddd5] text-right font-mono text-gray-700">{wh.itemCost && wh.itemCost > 0 ? wh.itemCost.toLocaleString('es-CO', { minimumFractionDigits: 2 }) : ''}</td>
                                                                        <td className="px-2 py-0.5 border-r border-[#e0ddd5] text-center"></td>
                                                                        <td className="px-2 py-0.5 border-r border-[#e0ddd5] text-center"></td>
                                                                        <td className="px-2 py-0.5 border-r border-[#e0ddd5] text-center"></td>
                                                                        <td className="px-2.5 py-0.5 border-r border-[#e0ddd5] text-right font-mono text-black font-semibold">{dispReal != null ? dispReal.toFixed(2) : ''}</td>
                                                                        <td className="px-2 py-0.5 border-r border-[#e0ddd5] text-center font-mono">{wh.amortiguadorToc || ''}</td>
                                                                        <td className="px-2 py-0.5 border-r border-[#e0ddd5] text-right font-mono">{wh.minOrderQty && wh.minOrderQty > 0 ? wh.minOrderQty : ''}</td>
                                                                        <td className="px-2 py-0.5 border-r border-[#e0ddd5] text-right font-mono">{wh.leadTime && wh.leadTime > 0 ? wh.leadTime : ''}</td>
                                                                        <td className="px-2 py-0.5 border-r border-[#e0ddd5] text-right font-mono">{wh.reabastecimientoMin && wh.reabastecimientoMin > 0 ? wh.reabastecimientoMin : ''}</td>
                                                                        <td className="px-2 py-0.5 text-center font-mono">{wh.tiempoReabastecimiento || ''}</td>
                                                                    </tr>
                                                                );
                                                            })
                                                        ) : (
                                                            <tr>
                                                                <td colSpan={21} className="py-6 text-center text-gray-500 italic">
                                                                    No hay almacenes registrados para este artículo.
                                                                </td>
                                                            </tr>
                                                        )}
                                                    </tbody>
                                                    {/* FILA CONSOLIDADA DE TOTALES DE SAP B1 */}
                                                    <tfoot className="sticky bottom-0 bg-[#eceae6] border-t-2 border-[#a3a3a3] font-bold font-mono text-[11px] z-10 text-black">
                                                        <tr>
                                                            <td className="px-1.5 py-1 border-r border-[#c2c0bb] text-center"></td>
                                                            <td className="px-2 py-1 border-r border-[#c2c0bb]"></td>
                                                            <td className="px-2 py-1 border-r border-[#c2c0bb]"></td>
                                                            <td className="px-2 py-1 border-r border-[#c2c0bb]"></td>
                                                            <td className="px-2.5 py-1 border-r border-[#c2c0bb] text-right">{activeItem.warehouses?.reduce((acc, curr) => acc + curr.inStock, 0) || activeItem.quantityOnStock || 0}</td>
                                                            <td className="px-2.5 py-1 border-r border-[#c2c0bb] text-right">{activeItem.warehouses?.reduce((acc, curr) => acc + curr.committed, 0) || activeItem.quantityOrderedByCustomers || 0}</td>
                                                            <td className="px-2.5 py-1 border-r border-[#c2c0bb] text-right">{activeItem.warehouses?.reduce((acc, curr) => acc + curr.ordered, 0) || activeItem.quantityOrderedFromVendors || 0}</td>
                                                            <td className="px-2.5 py-1 border-r border-[#c2c0bb] text-right">
                                                                {activeItem.warehouses?.reduce((acc, curr) => acc + (curr.available !== undefined ? curr.available : (curr.inStock - curr.committed + curr.ordered)), 0) || ((activeItem.quantityOnStock || 0) - (activeItem.quantityOrderedByCustomers || 0) + (activeItem.quantityOrderedFromVendors || 0))}
                                                            </td>
                                                            <td className="px-2 py-1 border-r border-[#c2c0bb]" colSpan={13}></td>
                                                        </tr>
                                                    </tfoot>
                                                </table>
                                            </div>
                                        <div className="flex justify-end pt-1">
                                                <button disabled className="bg-[#dedbd5] border border-[#a3a3a3] px-3 py-0.5 text-xs text-gray-700 font-medium cursor-not-allowed shadow-xs hover:bg-gray-200">
                                                    Fijar almacén estándar
                                                </button>
                                            </div>
                                        </div>
                                    )}

                                    {/* PESTAÑA 2: LISTA DE MATERIALES (RÉPLICA EXACTA DE LA VENTANA 'LISTA DE MATERIALES' DE SAP B1 - IMÁGENES 1 Y 2) */}
                                    {itemInnerTab === 'lista-materiales' && (
                                        <div className="bg-[#f3f0ea] border border-[#a3a3a3] shadow-sm font-sans text-[11px] select-text">
                                            
                                            {/* TABLA DE COMPONENTES LdM (LAS 16 COLUMNAS IDÉNTICAS A IMÁGENES 1 Y 2 DE SAP B1) */}
                                            <div className="bg-white border border-[#a3a3a3] shadow-inner overflow-x-auto max-h-[300px] overflow-y-auto select-text">
                                                <table className="w-full border-collapse text-[11px] font-sans table-auto whitespace-nowrap select-text">
                                                    <thead className="sticky top-0 bg-[#eceae6] border-b border-[#c2c0bb] shadow-sm select-none z-10">
                                                        <tr className="text-gray-800 font-semibold">
                                                            <th className="px-1.5 py-1 border-r border-[#c2c0bb] text-center w-8 cursor-pointer hover:bg-[#dcd9d3]" onClick={() => handleBomSort('id')} title="Ordenar por #">#{renderSortIcon('id', bomSortCol, bomSortDir)}</th>
                                                            <th className="px-2 py-1 border-r border-[#c2c0bb] text-left cursor-pointer hover:bg-[#dcd9d3]" onClick={() => handleBomSort('tipo')} title="Ordenar por Tipo">Tipo{renderSortIcon('tipo', bomSortCol, bomSortDir)}</th>
                                                            <th className="px-2 py-1 border-r border-[#c2c0bb] text-left cursor-pointer hover:bg-[#dcd9d3]" onClick={() => handleBomSort('no')} title="Ordenar por Nº">Nº{renderSortIcon('no', bomSortCol, bomSortDir)}</th>
                                                            <th className="px-2.5 py-1 border-r border-[#c2c0bb] text-left cursor-pointer hover:bg-[#dcd9d3]" onClick={() => handleBomSort('descripcion')} title="Ordenar por Descripción">Descripción{renderSortIcon('descripcion', bomSortCol, bomSortDir)}</th>
                                                            <th className="px-2.5 py-1 border-r border-[#c2c0bb] text-right cursor-pointer hover:bg-[#dcd9d3]" onClick={() => handleBomSort('cantidad')} title="Ordenar por Cantidad">Cantidad{renderSortIcon('cantidad', bomSortCol, bomSortDir)}</th>
                                                            <th className="px-2 py-1 border-r border-[#c2c0bb] text-left cursor-pointer hover:bg-[#dcd9d3]" onClick={() => handleBomSort('uom')} title="Ordenar por Nombre de unidad de medida">Nombre de unidad de medida{renderSortIcon('uom', bomSortCol, bomSortDir)}</th>
                                                            <th className="px-2 py-1 border-r border-[#c2c0bb] text-left cursor-pointer hover:bg-[#dcd9d3]" onClick={() => handleBomSort('almacen')} title="Ordenar por Almacén">Almacén{renderSortIcon('almacen', bomSortCol, bomSortDir)}</th>
                                                            <th className="px-2 py-1 border-r border-[#c2c0bb] text-center cursor-pointer hover:bg-[#dcd9d3]" onClick={() => handleBomSort('metodoEmision')} title="Ordenar por Método emisión">Método emisión{renderSortIcon('metodoEmision', bomSortCol, bomSortDir)}</th>
                                                            <th className="px-2.5 py-1 border-r border-[#c2c0bb] text-right cursor-pointer hover:bg-[#dcd9d3]" onClick={() => handleBomSort('costoEst')} title="Ordenar por Costo estándar de producción">Costo estándar de producción{renderSortIcon('costoEst', bomSortCol, bomSortDir)}</th>
                                                            <th className="px-2.5 py-1 border-r border-[#c2c0bb] text-left cursor-pointer hover:bg-[#dcd9d3]" onClick={() => handleBomSort('listaPrecios')} title="Ordenar por Lista de precios">Lista de precios{renderSortIcon('listaPrecios', bomSortCol, bomSortDir)}</th>
                                                            <th className="px-2.5 py-1 border-r border-[#c2c0bb] text-right cursor-pointer hover:bg-[#dcd9d3]" onClick={() => handleBomSort('costoEstTotal')} title="Ordenar por Costo estándar de producción total">Costo estándar de producción total{renderSortIcon('costoEstTotal', bomSortCol, bomSortDir)}</th>
                                                            <th className="px-2.5 py-1 border-r border-[#c2c0bb] text-right cursor-pointer hover:bg-[#dcd9d3]" onClick={() => handleBomSort('precioUnitario')} title="Ordenar por Precio unitario">Precio unitario{renderSortIcon('precioUnitario', bomSortCol, bomSortDir)}</th>
                                                            <th className="px-2.5 py-1 border-r border-[#c2c0bb] text-right cursor-pointer hover:bg-[#dcd9d3]" onClick={() => handleBomSort('total')} title="Ordenar por Total">Total{renderSortIcon('total', bomSortCol, bomSortDir)}</th>
                                                            <th className="px-2 py-1 border-r border-[#c2c0bb] text-left cursor-pointer hover:bg-[#dcd9d3]" onClick={() => handleBomSort('comentarios')} title="Ordenar por Comentarios">Comentarios{renderSortIcon('comentarios', bomSortCol, bomSortDir)}</th>
                                                            <th className="px-2 py-1 border-r border-[#c2c0bb] text-center cursor-pointer hover:bg-[#dcd9d3]" onClick={() => handleBomSort('ctaWip')} title="Ordenar por Cta.WIP">Cta.WIP{renderSortIcon('ctaWip', bomSortCol, bomSortDir)}</th>
                                                            <th className="px-2 py-1 text-center">Secuen...</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-[#e0ddd5] select-text">
                                                        {activeItem.bomComponents && activeItem.bomComponents.length > 0 ? (
                                                            ordenarBom(activeItem.bomComponents).map((row, idx) => (
                                                                <tr key={idx} className="h-5 hover:bg-[#fff9e6] select-text cursor-text">
                                                                    <td className="px-1.5 py-0.5 border-r border-[#e0ddd5] text-center text-gray-600 select-text">{row.id}</td>
                                                                    <td className="px-2 py-0.5 border-r border-[#e0ddd5] text-gray-800 select-text">{row.tipo}</td>
                                                                    <td className="px-2 py-0.5 border-r border-[#e0ddd5] font-mono text-gray-900 select-text">
                                                                        <span className="flex items-center gap-1 select-text">
                                                                            <span onClick={() => handleItemSearch('code', row.no)} className="cursor-pointer shrink-0" title="Consultar este artículo en SAP">
                                                                                <SapLinkArrow />
                                                                            </span>
                                                                            <span 
                                                                                onClick={() => handleItemSearch('code', row.no)}
                                                                                className="hover:underline cursor-pointer hover:text-blue-700 select-text font-bold"
                                                                                title="Haz clic para consultar este artículo directamente o selecciónalo para copiar"
                                                                            >
                                                                                {row.no}
                                                                            </span>
                                                                        </span>
                                                                    </td>
                                                                    <td className="px-2.5 py-0.5 border-r border-[#e0ddd5] text-gray-900 font-medium select-text">{row.descripcion}</td>
                                                                    <td className="px-2.5 py-0.5 border-r border-[#e0ddd5] text-right font-mono font-bold text-black select-text">{row.cantidad}</td>
                                                                    <td className="px-2 py-0.5 border-r border-[#e0ddd5] text-gray-800 select-text">{row.uom}</td>
                                                                    <td className="px-2 py-0.5 border-r border-[#e0ddd5] font-mono text-amber-900 select-text">
                                                                        <span className="flex items-center gap-1 select-text">
                                                                            <SapLinkArrow />
                                                                            <span className="select-text">{row.almacen}</span>
                                                                        </span>
                                                                    </td>
                                                                    <td className="px-2 py-0.5 border-r border-[#e0ddd5] text-center text-gray-700 select-text">{row.metodoEmision}</td>
                                                                    <td className="px-2.5 py-0.5 border-r border-[#e0ddd5] text-right font-mono text-gray-500 select-text">{row.costoEst}</td>
                                                                    <td className="px-2.5 py-0.5 border-r border-[#e0ddd5] text-gray-700 select-text">{row.listaPrecios}</td>
                                                                    <td className="px-2.5 py-0.5 border-r border-[#e0ddd5] text-right font-mono text-gray-500 select-text">{row.costoEstTotal}</td>
                                                                    <td className="px-2.5 py-0.5 border-r border-[#e0ddd5] text-right font-mono text-gray-900 font-semibold select-text">{row.precioUnitario}</td>
                                                                    <td className="px-2.5 py-0.5 border-r border-[#e0ddd5] text-right font-mono text-gray-900 font-bold select-text">{row.total}</td>
                                                                    <td className="px-2 py-0.5 border-r border-[#e0ddd5] select-text">{row.comentarios}</td>
                                                                    <td className="px-2 py-0.5 border-r border-[#e0ddd5] text-center font-mono text-gray-600 select-text">{row.ctaWip}</td>
                                                                    <td className="px-2 py-0.5 text-center select-text"></td>
                                                                </tr>
                                                            ))
                                                        ) : (
                                                            Array.from({ length: 12 }).map((_, idx) => (
                                                                <tr key={idx} className="h-5 bg-white border-b border-[#e0ddd5]">
                                                                    <td className="border-r border-[#e0ddd5]"></td>
                                                                    <td className="border-r border-[#e0ddd5]"></td>
                                                                    <td className="border-r border-[#e0ddd5]"></td>
                                                                    <td className="border-r border-[#e0ddd5]"></td>
                                                                    <td className="border-r border-[#e0ddd5]"></td>
                                                                    <td className="border-r border-[#e0ddd5]"></td>
                                                                    <td className="border-r border-[#e0ddd5]"></td>
                                                                    <td className="border-r border-[#e0ddd5]"></td>
                                                                    <td className="border-r border-[#e0ddd5]"></td>
                                                                    <td className="border-r border-[#e0ddd5]"></td>
                                                                    <td className="border-r border-[#e0ddd5]"></td>
                                                                    <td className="border-r border-[#e0ddd5]"></td>
                                                                    <td className="border-r border-[#e0ddd5]"></td>
                                                                    <td className="border-r border-[#e0ddd5]"></td>
                                                                    <td className="border-r border-[#e0ddd5]"></td>
                                                                    <td></td>
                                                                </tr>
                                                            ))
                                                        )}
                                                    </tbody>
                                                    {/* FILA DE TOTALES CONSOLIDADOS AL PIE DE LA TABLA */}
                                                    <tfoot className="sticky bottom-0 bg-[#eceae6] border-t-2 border-[#a3a3a3] font-bold font-mono text-[11px] z-10 text-black">
                                                        <tr>
                                                            <td colSpan={10} className="px-2 py-1 border-r border-[#c2c0bb] text-right text-gray-600 font-sans">Totales:</td>
                                                            <td className="px-2.5 py-1 border-r border-[#c2c0bb] text-right font-mono"></td>
                                                            <td className="px-2.5 py-1 border-r border-[#c2c0bb] text-right"></td>
                                                            <td className="px-2.5 py-1 border-r border-[#c2c0bb] text-right font-mono text-emerald-800">
                                                                {activeItem.bomComponents && activeItem.bomComponents.length > 0 ? `$ ${activeItem.bomComponents.reduce((a: number, r: any) => a + (Number(r.totalNum) || 0), 0).toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : ''}
                                                            </td>
                                                            <td colSpan={3} className="px-2 py-1"></td>
                                                        </tr>
                                                    </tfoot>
                                                </table>
                                            </div>
                                            <div className="p-2 bg-[#f3f0ea] flex items-center justify-between border-t border-[#c8c5bc]">
                                                <div className="flex items-center gap-2">
                                                    <button disabled className="bg-[#dedbd5] border border-[#a3a3a3] px-4 py-0.5 text-xs font-bold text-gray-800 cursor-not-allowed shadow-xs hover:bg-gray-200">
                                                        OK
                                                    </button>
                                                    <button disabled className="bg-[#dedbd5] border border-[#a3a3a3] px-3 py-0.5 text-xs text-gray-700 cursor-not-allowed shadow-xs hover:bg-gray-200">
                                                        Cancelar
                                                    </button>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <span className="text-gray-800 font-semibold">Precio de producto</span>
                                                    <input type="text" value={activeItem.price || ''} readOnly className="bg-white border border-[#b2b2b2] px-2 py-0.5 text-xs font-mono font-bold text-black w-32 text-right rounded-none" />
                                                </div>
                                            </div>

                                        </div>
                                    )}

                                </div>
                            </div>

                            {/* SAP BOTTOM FOOTER BAR */}
                            <div className="bg-[#eceae6] border border-[#a3a3a3] px-3 py-1 flex items-center justify-between text-[11px] text-gray-700 mt-1">
                                <div className="flex items-center gap-4">
                                    <span className="text-emerald-700 font-semibold flex items-center gap-1">
                                        <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>
                                        Artículo consultado desde SAP B1 Service Layer
                                    </span>
                                </div>
                                <div className="flex items-center gap-3">
                                    <span className="font-mono text-gray-500">{currentTime || '2026-07-28'}</span>
                                    <span className="font-bold text-amber-600 text-xs">SAP Business One</span>
                                </div>
                            </div>

                        </div>
                    </div>
                </main>
            ) : subHeaderTab === 'query-ordenes-liberadas' ? (
                /* TAB 4: QUERY - ORDENES LIBERADAS (FPK - Ordenes de fabricación liberadas) */
                <main className="flex-1 max-w-[1700px] w-full mx-auto p-2 md:p-3 flex flex-col gap-3 font-sans">
                    {/* SAP QUERY MANAGER WINDOW REPLICA CONTAINER */}
                    <div className="bg-[#eceae6] border border-[#a3a3a3] shadow-2xl flex flex-col font-sans select-none text-xs w-full text-black overflow-hidden relative">
                        
                        {/* SAP WINDOW TITLE BAR */}
                        <div className="bg-gradient-to-r from-[#eceae6] to-[#d6d3cc] px-3 py-1.5 flex items-center justify-between border-b border-[#a3a3a3]">
                            <div className="flex items-center gap-2">
                                <div className="w-4 h-4 bg-amber-500 rounded-sm flex items-center justify-center text-[10px] text-white font-black select-none shadow-sm">
                                    Q
                                </div>
                                <span className="font-semibold text-gray-800 text-[11px] tracking-wide">
                                    FPK - Ordenes de fabricación liberadas — Query Manager
                                </span>
                            </div>
                        </div>

                        {/* SAP GOLD SHARP ACCENT BORDER */}
                        <div className="h-[3px] bg-[#f4b000] w-full"></div>

                        {/* QUERY MANAGER BODY: CENTERED ACTIONS & STATUS CARD */}
                        <div className="p-8 md:p-12 bg-[#f3f0ea] flex flex-col items-center justify-center gap-8 min-h-[380px]">
                            
                            {/* RENGLON 1: BOTON ACTUALIZAR ÓRDENES LIBERADAS */}
                            <div className="flex items-center justify-center w-full">
                                <button
                                    onClick={handleUpdateReleasedOrders}
                                    disabled={releasedOrdersLoading}
                                    className="bg-[#324354] hover:bg-[#233140] text-white font-bold px-6 py-3 rounded-xl text-sm transition-all shadow-md active:scale-95 cursor-pointer flex items-center gap-2.5 disabled:opacity-60"
                                >
                                    <RefreshCw size={18} className={releasedOrdersLoading ? "animate-spin" : ""} />
                                    <span>Actualizar Órdenes Liberadas</span>
                                </button>
                            </div>

                            {/* RENGLON 2: ACCIONES VISIBLES DESPUÉS DE ACTUALIZAR */}
                            {releasedOrdersHasLoaded && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 w-full max-w-xl">
                                    <button
                                        onClick={handleCopyReleasedData}
                                        className="bg-white hover:bg-slate-100 text-[#324354] border border-[#b2b2b2] font-bold px-6 py-3 rounded-xl text-sm transition-all shadow-sm active:scale-95 cursor-pointer flex items-center justify-center gap-2.5"
                                    >
                                        {copiedReleasedData ? <Check size={18} className="text-green-600" /> : <Copy size={18} />}
                                        <span>{copiedReleasedData ? "¡Copiado!" : "Copiar Datos Órdenes Liberadas"}</span>
                                    </button>

                                    <button
                                        onClick={handleExportReleasedExcel}
                                        className="bg-[#107c41] hover:bg-[#0b5c30] text-white font-bold px-6 py-3 rounded-xl text-sm transition-all shadow-md active:scale-95 cursor-pointer flex items-center justify-center gap-2.5"
                                    >
                                        <Download size={18} />
                                        <span>Descargar a Excel</span>
                                    </button>
                                </div>
                            )}

                            {/* MENSAJE CENTRAL CON REGISTROS ENCONTRADOS / ESTADO */}
                            <div className="w-full max-w-lg bg-white border border-[#a3a3a3] rounded-2xl p-6 sm:p-8 shadow-sm text-center space-y-3">
                                {!releasedOrdersHasLoaded ? (
                                    <div className="space-y-2">
                                        <div className="inline-flex items-center justify-center w-14 h-14 bg-amber-100 text-amber-800 rounded-full mb-1">
                                            <FileSpreadsheet size={28} />
                                        </div>
                                        <h3 className="text-lg font-bold text-[#324354]">Órdenes de Fabricación Liberadas SAP</h3>
                                        <p className="text-xs text-slate-500 leading-relaxed max-w-md mx-auto">
                                            Haz clic en <strong>"Actualizar Órdenes Liberadas"</strong> para consultar en tiempo real las órdenes activas en SAP o presiona <strong>"Descargar a Excel"</strong> para exportar el reporte oficial.
                                        </p>
                                    </div>
                                ) : (
                                    <div className="space-y-3">
                                        <div className="inline-flex items-center justify-center w-14 h-14 bg-emerald-100 text-emerald-800 rounded-full mb-1">
                                            <Check size={28} />
                                        </div>
                                        <h3 className="text-2xl font-extrabold text-[#324354]">
                                            {releasedOrdersList.length.toLocaleString('es-CO')} Órdenes Encontradas
                                        </h3>
                                        <div className="inline-block text-xs text-emerald-800 font-semibold bg-emerald-50 py-1.5 px-4 rounded-xl border border-emerald-200">
                                            ✓ Consulta [FPK - Ordenes de fabricación liberadas] completada exitosamente
                                        </div>
                                        <p className="text-xs text-slate-500 pt-1">
                                            Los datos están listos para ser descargados directamente en Excel o copiados al portapapeles.
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* SAP BOTTOM FOOTER BAR */}
                        <div className="bg-[#eceae6] border-t border-[#a3a3a3] px-4 py-2 flex items-center justify-between text-xs text-gray-700">
                            <div className="flex items-center gap-4">
                                <span>
                                    {!releasedOrdersHasLoaded 
                                        ? "(0 registros - Listo para actualizar o exportar)" 
                                        : `(${releasedOrdersList.length.toLocaleString('es-CO')} registros listos para exportación)`
                                    }
                                </span>
                                <span className="text-gray-400">|</span>
                                <span className="text-emerald-700 font-semibold flex items-center gap-1">
                                    <span className={`w-2 h-2 rounded-full inline-block ${releasedOrdersHasLoaded ? 'bg-emerald-500' : 'bg-amber-500'}`}></span>
                                    {releasedOrdersHasLoaded 
                                        ? "Consulta ejecutada con éxito [200 OK]"
                                        : "Estado: Listo para actualización u orden de descarga"
                                    }
                                </span>
                            </div>
                            <div className="flex items-center gap-3">
                                <span className="font-mono text-gray-500">{currentTime || '30/08/2026'}</span>
                                <span className="font-bold text-amber-600 text-xs">SAP Business One</span>
                            </div>
                        </div>

                    </div>
                </main>
            ) : subHeaderTab === 'query-entregas-produccion' ? (
                /* TAB 5: QUERY - ENTREGAS PRODUCCIÓN (FPK - Entregas Producción Fabián Agudelo) */
                <main className="flex-1 max-w-[1700px] w-full mx-auto p-2 md:p-3 flex flex-col gap-3 font-sans">
                    {/* SAP QUERY MANAGER WINDOW REPLICA CONTAINER */}
                    <div className="bg-[#eceae6] border border-[#a3a3a3] shadow-2xl flex flex-col font-sans select-none text-xs w-full text-black overflow-hidden relative">
                        
                        {/* SAP WINDOW TITLE BAR */}
                        <div className="bg-gradient-to-r from-[#eceae6] to-[#d6d3cc] px-3 py-1.5 flex items-center justify-between border-b border-[#a3a3a3]">
                            <div className="flex items-center gap-2">
                                <div className="w-4 h-4 bg-amber-500 rounded-sm flex items-center justify-center text-[10px] text-white font-black select-none shadow-sm">
                                    Q
                                </div>
                                <span className="font-semibold text-gray-800 text-[11px] tracking-wide">
                                    FPK - Entregas Producción (Fabián Agudelo) — Query Manager
                                </span>
                            </div>
                        </div>

                        {/* SAP GOLD SHARP ACCENT BORDER */}
                        <div className="h-[3px] bg-[#f4b000] w-full"></div>

                        {/* QUERY MANAGER BODY: CENTERED ACTIONS & STATUS CARD */}
                        <div className="p-8 md:p-12 bg-[#f3f0ea] flex flex-col items-center justify-center gap-6 min-h-[380px]">
                            
                            {/* CRITERIOS DE SELECCIÓN DE FECHAS (ESTILO MODAL SAP) */}
                            <div className="bg-white border border-[#a3a3a3] rounded-2xl p-5 sm:p-6 shadow-sm w-full max-w-xl space-y-4">
                                <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
                                    <Calendar size={18} className="text-[#324354]" />
                                    <h4 className="text-xs font-bold text-[#324354] uppercase tracking-wider">
                                        Consulta: Criterios de Selección (Fecha Contabilización)
                                    </h4>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    {/* Fecha Desde */}
                                    <div className="space-y-1.5">
                                        <label className="block text-[11px] font-semibold text-gray-700">
                                            Fecha de contabilización (Desde):
                                        </label>
                                        <div className="relative">
                                            <input
                                                type="text"
                                                value={entregasFromDate}
                                                onChange={(e) => setEntregasFromDate(e.target.value)}
                                                placeholder="DD/MM/AAAA"
                                                className="w-full bg-[#fefee9] border border-[#b2b2b2] px-3 py-2 text-xs font-mono font-bold text-black rounded-lg focus:ring-2 focus:ring-[#324354] focus:outline-none"
                                            />
                                            <span className="absolute right-2.5 top-2.5 text-gray-400 text-[11px]">📅</span>
                                        </div>
                                    </div>

                                    {/* Fecha Hasta */}
                                    <div className="space-y-1.5">
                                        <label className="block text-[11px] font-semibold text-gray-700">
                                            Fecha de contabilización (Hasta):
                                        </label>
                                        <div className="relative">
                                            <input
                                                type="text"
                                                value={entregasToDate}
                                                onChange={(e) => setEntregasToDate(e.target.value)}
                                                placeholder="DD/MM/AAAA"
                                                className="w-full bg-white border border-[#b2b2b2] px-3 py-2 text-xs font-mono font-bold text-black rounded-lg focus:ring-2 focus:ring-[#324354] focus:outline-none"
                                            />
                                            <span className="absolute right-2.5 top-2.5 text-gray-400 text-[11px]">📅</span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* RENGLON 1: BOTON ACTUALIZAR ENTREGAS PRODUCCIÓN */}
                            <div className="flex items-center justify-center w-full">
                                <button
                                    onClick={handleUpdateEntregas}
                                    disabled={entregasLoading}
                                    className="bg-[#324354] hover:bg-[#233140] text-white font-bold px-6 py-3 rounded-xl text-sm transition-all shadow-md active:scale-95 cursor-pointer flex items-center gap-2.5 disabled:opacity-60"
                                >
                                    <RefreshCw size={18} className={entregasLoading ? "animate-spin" : ""} />
                                    <span>Actualizar Entregas Producción</span>
                                </button>
                            </div>

                            {/* RENGLON 2: ACCIONES VISIBLES DESPUÉS DE ACTUALIZAR */}
                            {entregasHasLoaded && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 w-full max-w-xl">
                                    <button
                                        onClick={handleCopyEntregasData}
                                        className="bg-white hover:bg-slate-100 text-[#324354] border border-[#b2b2b2] font-bold px-6 py-3 rounded-xl text-sm transition-all shadow-sm active:scale-95 cursor-pointer flex items-center justify-center gap-2.5"
                                    >
                                        {copiedEntregasData ? <Check size={18} className="text-green-600" /> : <Copy size={18} />}
                                        <span>{copiedEntregasData ? "¡Copiado!" : "Copiar Datos Entregas"}</span>
                                    </button>

                                    <button
                                        onClick={handleExportEntregasExcel}
                                        className="bg-[#107c41] hover:bg-[#0b5c30] text-white font-bold px-6 py-3 rounded-xl text-sm transition-all shadow-md active:scale-95 cursor-pointer flex items-center justify-center gap-2.5"
                                    >
                                        <Download size={18} />
                                        <span>Descargar a Excel</span>
                                    </button>
                                </div>
                            )}

                            {/* MENSAJE CENTRAL CON REGISTROS ENCONTRADOS / ESTADO */}
                            <div className="w-full max-w-lg bg-white border border-[#a3a3a3] rounded-2xl p-6 sm:p-8 shadow-sm text-center space-y-3">
                                {!entregasHasLoaded ? (
                                    <div className="space-y-2">
                                        <div className="inline-flex items-center justify-center w-14 h-14 bg-amber-100 text-amber-800 rounded-full mb-1">
                                            <FileSpreadsheet size={28} />
                                        </div>
                                        <h3 className="text-lg font-bold text-[#324354]">Entregas de Producción SAP</h3>
                                        <p className="text-xs text-slate-500 leading-relaxed max-w-md mx-auto">
                                            Ingresa el rango de fechas de contabilización (<strong>{entregasFromDate}</strong> al <strong>{entregasToDate}</strong>) y haz clic en <strong>"Actualizar Entregas Producción"</strong> para consultar o exportar los datos.
                                        </p>
                                    </div>
                                ) : (
                                    <div className="space-y-3">
                                        <div className="inline-flex items-center justify-center w-14 h-14 bg-emerald-100 text-emerald-800 rounded-full mb-1">
                                            <Check size={28} />
                                        </div>
                                        <h3 className="text-2xl font-extrabold text-[#324354]">
                                            {entregasList.length.toLocaleString('es-CO')} Registros Encontrados
                                        </h3>
                                        <div className="inline-block text-xs text-emerald-800 font-semibold bg-emerald-50 py-1.5 px-4 rounded-xl border border-emerald-200">
                                            ✓ Consulta [FPK - Entregas Producción (Fabián Agudelo)] completada ({entregasFromDate} - {entregasToDate})
                                        </div>
                                        <p className="text-xs text-slate-500 pt-1">
                                            Los datos están listos para ser descargados directamente en Excel o copiados al portapapeles.
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* SAP BOTTOM FOOTER BAR */}
                        <div className="bg-[#eceae6] border-t border-[#a3a3a3] px-4 py-2 flex items-center justify-between text-xs text-gray-700">
                            <div className="flex items-center gap-4">
                                <span>
                                    {!entregasHasLoaded 
                                        ? "(0 registros - Listo para actualización u orden de descarga)" 
                                        : `(${entregasList.length.toLocaleString('es-CO')} registros listos para exportación)`
                                    }
                                </span>
                                <span className="text-gray-400">|</span>
                                <span className="text-emerald-700 font-semibold flex items-center gap-1">
                                    <span className={`w-2 h-2 rounded-full inline-block ${entregasHasLoaded ? 'bg-emerald-500' : 'bg-amber-500'}`}></span>
                                    {entregasHasLoaded 
                                        ? "Consulta ejecutada con éxito [200 OK]"
                                        : "Estado: Listo para selección de fechas y consulta"
                                    }
                                </span>
                            </div>
                            <div className="flex items-center gap-3">
                                <span className="font-mono text-gray-500">{currentTime || '30/08/2026'}</span>
                                <span className="font-bold text-amber-600 text-xs">SAP Business One</span>
                            </div>
                        </div>

                    </div>
                </main>
            ) : subHeaderTab === 'liberacion-muebles' ? (
                <main className="flex-1 max-w-[1700px] w-full mx-auto p-1 md:p-1.5 flex flex-col font-sans h-full min-h-0">
                    <LiberacionMueblesView />
                </main>
            ) : subHeaderTab === 'solicitud-traslados-pedidos' ? (
                <main className="flex-1 max-w-[1700px] w-full mx-auto p-2 md:p-3 font-sans">
                    <SolicitudTrasladoView />
                </main>
            ) : subHeaderTab === 'traslados-diarios' ? (
                <main className="flex-1 w-full mx-auto font-sans min-h-0">
                    <TrasladosDiariosSap />
                </main>
            ) : subHeaderTab === 'informe-auditoria-stocks' ? (
                <main className="flex-1 w-full mx-auto font-sans">
                    <InventariosCiclicosPage embebida mostrarSubnav={invSubnavAbierta} />
                </main>
            ) : null}
        </div>
    )
}
