import { NextResponse } from 'next/server';
import { loginToSAP } from '@/lib/sap';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

// Tope de filas devueltas al navegador: las funciones de Vercel aceptan ~4,5 MB por respuesta y cada
// fila pesa ~400 bytes. Con "incluir stock cero" una sola bodega tiene ~27.000 artículos.
const MAX_ITEMS_RESPUESTA = 8000;

const PLANTAS_POR_BODEGA: Record<string, string> = {
    'CN-02': 'MANUFACTURA',   // Almacén Manufactura (07/12/2026)
    'MP-01': 'FV',
    'MP-02': 'MBL',
    'MP-03': 'FV',
    'MP-04': 'MBL',
    'MP-05': 'FV',
    'MP-06': 'MOLD',
    'MP-07': 'MBL',
    'MP-08': 'CENTRAL',
    'MP-09': 'I+D',
    'MP-10': 'MS',
    'MP-11': 'CEFI',
    'MP-12': 'CEFI',
    'PT-01': 'PT',
    'PT-02': 'PT',
    'PT-03': 'PT',
    'PT-06': 'PT',
    'PT-10': 'MED',
    'PT-11': 'BOG',
    'REP-01': 'MTTO',
};

// Consulta parametrizada por almacén: el filtro de bodega se aplica en SAP y no en memoria.
// Antes se traía el stock de TODAS las bodegas y Service Layer corta SQLQueries/List en
// 1.000 filas sin devolver @odata.nextLink, por lo que se perdían artículos (ej. 71 vs 189).
//
// IMPORTANTE: en SAP Service Layer un parámetro SOLO puede compararse contra una columna
// (columna <op> :param). Expresiones como `:incluirCero = 'Y'` o `(a OR :p = 'Y')` fallan con
// "Invalid parameterized expression" (error 701). Por eso todos los filtros opcionales se
// resuelven con valores centinela que dejan pasar todo cuando el usuario no filtra:
//   minStock  = 0 (ocultar stock cero) | MIN_STOCK_TODOS (incluir cero y negativos)
//   codDesde  = '' | codHasta = CODIGO_MAXIMO      (rango de artículos)
//   grpMin/grpMax = GRUPO_MIN/GRUPO_MAX             (grupo de artículos, o ambos = el grupo elegido)
const SQL_CODE = 'fir_auditoria_stock_whs';
const SQL_NAME = 'Auditoria de Stock Firplak por Almacen';
const SQL_QUERY_TEXT = `SELECT T0.[ItemCode] AS [item_code], T1.[ItemName] AS [item_name], T0.[WhsCode] AS [whs_code], T0.[OnHand] AS [in_stock], T0.[IsCommited] AS [committed], T0.[OnOrder] AS [ordered], T0.[AvgPrice] AS [costo_unitario], T1.[ItmsGrpCod] AS [grupo_codigo], T1.[SalUnitMsr] AS [unidad] FROM [OITW] T0 INNER JOIN [OITM] T1 ON T0.[ItemCode] = T1.[ItemCode] WHERE T0.[WhsCode] = :whs AND T0.[OnHand] > :minStock AND T0.[ItemCode] >= :codDesde AND T0.[ItemCode] <= :codHasta AND T1.[ItmsGrpCod] >= :grpMin AND T1.[ItmsGrpCod] <= :grpMax ORDER BY T0.[ItemCode]`;
const MIN_STOCK_TODOS = -999999999;
const CODIGO_MAXIMO = 'Z'.repeat(50);
const GRUPO_MIN = -2147483648;
const GRUPO_MAX = 2147483647;
const PAGE_SIZE = 1000;
const MAX_PAGES_POR_ALMACEN = 50; // tope de seguridad: 50.000 filas por bodega

const normalizarSql = (s: string) => String(s || '').replace(/\s+/g, ' ').trim();

async function crearQueryStock(baseUrl: string, cookieHeader: string) {
    return fetch(`${baseUrl}/SQLQueries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Cookie': cookieHeader },
        body: JSON.stringify({ SqlCode: SQL_CODE, SqlName: SQL_NAME, SqlText: SQL_QUERY_TEXT })
    });
}

// Garantiza que la consulta guardada exista en SAP y tenga el texto vigente.
// Si ya existía con otro texto (versión anterior con parámetros inválidos) la actualiza con PATCH.
async function asegurarQueryStock(baseUrl: string, cookieHeader: string) {
    const checkRes = await fetch(`${baseUrl}/SQLQueries('${SQL_CODE}')`, {
        headers: { 'Cookie': cookieHeader },
        cache: 'no-store'
    });
    if (checkRes.ok) {
        const actual = await checkRes.json().catch(() => null);
        if (actual && normalizarSql(actual.SqlText) === normalizarSql(SQL_QUERY_TEXT)) return;
        const patchRes = await fetch(`${baseUrl}/SQLQueries('${SQL_CODE}')`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', 'Cookie': cookieHeader },
            body: JSON.stringify({ SqlName: SQL_NAME, SqlText: SQL_QUERY_TEXT })
        });
        if (!patchRes.ok) {
            throw new Error(`No se pudo actualizar la consulta ${SQL_CODE} en SAP: ${patchRes.status} ${await patchRes.text()}`);
        }
        return;
    }
    if (checkRes.status !== 404) {
        throw new Error(`No se pudo verificar la consulta ${SQL_CODE} en SAP: ${checkRes.status} ${await checkRes.text()}`);
    }
    const createRes = await crearQueryStock(baseUrl, cookieHeader);
    if (!createRes.ok) {
        // Carrera: otra petición la creó al mismo tiempo; si ya existe, seguimos.
        const verifica = await fetch(`${baseUrl}/SQLQueries('${SQL_CODE}')`, { headers: { 'Cookie': cookieHeader }, cache: 'no-store' });
        if (verifica.ok) return;
        throw new Error(`No se pudo crear la consulta ${SQL_CODE} en SAP: ${createRes.status} ${await createRes.text()}`);
    }
}

const escaparSql = (v: string) => v.replace(/'/g, "''");

interface FiltrosSql {
    incluirCero: boolean;
    codDesde: string;
    codHasta: string;
    grupo: number | null;
}

// Los valores de texto viajan dentro de ParamList (clave='valor' separados por &): se escapan las
// comillas y se rechazan los caracteres que rompen ese formato (& = y de control).
const CARACTERES_VALIDOS = /^[^&=%\u0000-\u001f\u007f]*$/;
const validarTextoParam = (valor: string, etiqueta: string) => {
    if (valor.length > 50 || !CARACTERES_VALIDOS.test(valor)) {
        throw new ErrorFiltro(`${etiqueta} contiene caracteres no permitidos (& = % o de control) o es demasiado largo.`);
    }
};

class ErrorFiltro extends Error {}

function armarParamList(whs: string, f: FiltrosSql) {
    validarTextoParam(whs, 'El código de almacén');
    validarTextoParam(f.codDesde, 'El código de artículo "desde"');
    validarTextoParam(f.codHasta, 'El código de artículo "hasta"');
    const txt = (v: string) => `'${escaparSql(v)}'`;
    const grpMin = f.grupo === null ? GRUPO_MIN : f.grupo;
    const grpMax = f.grupo === null ? GRUPO_MAX : f.grupo;
    return [
        `whs=${txt(whs)}`,
        `minStock=${f.incluirCero ? MIN_STOCK_TODOS : 0}`,
        `codDesde=${txt(f.codDesde)}`,
        `codHasta=${txt(f.codHasta || CODIGO_MAXIMO)}`,
        `grpMin=${grpMin}`,
        `grpMax=${grpMax}`
    ].join('&');
}

// Trae todas las filas de stock de una bodega, paginando con $skip hasta agotar resultados.
async function consultarStockAlmacen(baseUrl: string, cookieHeader: string, whs: string, filtros: FiltrosSql) {
    const filas: any[] = [];
    const vistos = new Set<string>();
    const paramList = armarParamList(whs, filtros);

    for (let page = 0; page < MAX_PAGES_POR_ALMACEN; page++) {
        const skip = page * PAGE_SIZE;
        const url = `${baseUrl}/SQLQueries('${SQL_CODE}')/List${skip > 0 ? `?$skip=${skip}` : ''}`;
        const res = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Cookie': cookieHeader,
                'Prefer': `odata.maxpagesize=${PAGE_SIZE}`
            },
            body: JSON.stringify({ ParamList: paramList }),
            cache: 'no-store'
        });

        if (!res.ok) {
            throw new Error(`Error consultando stock del almacén ${whs} en SAP (página ${page + 1}): ${res.status} ${await res.text()}`);
        }

        const data = await res.json();
        const value: any[] = Array.isArray(data.value) ? data.value : [];
        let nuevos = 0;
        for (const row of value) {
            const key = `${row.item_code}__${row.whs_code}`;
            if (vistos.has(key)) continue;
            vistos.add(key);
            filas.push(row);
            nuevos++;
        }

        // Fin: página incompleta, o SAP ignoró $skip y repitió filas
        if (value.length < PAGE_SIZE || nuevos === 0) break;
    }

    return filas;
}

// Plan B (10/12/2026): si el usuario de SAP no tiene permiso para ejecutar consultas guardadas
// (SQLQueries/List responde 403 / -6006 "not permitted"), se lee el mismo stock con OData de solo lectura:
// $crossjoin de Items con su ItemWarehouseInfoCollection filtrado por bodega. Devuelve las mismas columnas.
const sinPermisoSql = (m: string) => /\b403\b|-6006|not permitted|permission/i.test(m);
const q = (v: string) => `'${String(v).replace(/'/g, "''")}'`;

async function consultarStockCrossjoin(baseUrl: string, cookieHeader: string, whs: string, f: FiltrosSql, extra = '') {
    const filtro = [
        'Items/ItemCode eq Items/ItemWarehouseInfoCollection/ItemCode',
        `Items/ItemWarehouseInfoCollection/WarehouseCode eq ${q(whs)}`,
        f.incluirCero ? '' : 'Items/ItemWarehouseInfoCollection/InStock gt 0',
        f.codDesde ? `Items/ItemCode ge ${q(f.codDesde)}` : '',
        f.codHasta ? `Items/ItemCode le ${q(f.codHasta)}` : '',
        f.grupo !== null ? `Items/ItemsGroupCode eq ${f.grupo}` : '',
        extra,
    ].filter(Boolean).join(' and ');
    const base = `${baseUrl}/$crossjoin(Items,Items/ItemWarehouseInfoCollection)?$expand=Items($select=ItemCode,ItemName,ItemsGroupCode,SalesUnit,InventoryUOM),Items/ItemWarehouseInfoCollection($select=WarehouseCode,InStock,Committed,Ordered,StandardAveragePrice)&$filter=${encodeURIComponent(filtro)}&$orderby=Items/ItemCode`;
    const filas: any[] = [];
    const vistos = new Set<string>();
    for (let page = 0; page < MAX_PAGES_POR_ALMACEN; page++) {
        const res = await fetch(`${base}&$skip=${page * PAGE_SIZE}`, {
            headers: { 'Cookie': cookieHeader, 'Prefer': `odata.maxpagesize=${PAGE_SIZE}` }, cache: 'no-store'
        });
        if (!res.ok) throw new Error(`Error consultando stock del almacén ${whs} en SAP (lectura OData, página ${page + 1}): ${res.status} ${await res.text()}`);
        const data = await res.json();
        const value: any[] = Array.isArray(data.value) ? data.value : [];
        let nuevos = 0;
        for (const r of value) {
            const it = r['Items'] || {}; const w = r['Items/ItemWarehouseInfoCollection'] || {};
            const key = `${it.ItemCode}__${w.WarehouseCode}`;
            if (vistos.has(key)) continue;
            vistos.add(key); nuevos++;
            filas.push({
                item_code: it.ItemCode, item_name: it.ItemName, whs_code: w.WarehouseCode, in_stock: w.InStock,
                committed: w.Committed, ordered: w.Ordered, costo_unitario: w.StandardAveragePrice,
                grupo_codigo: it.ItemsGroupCode, unidad: it.SalesUnit || it.InventoryUOM,
            });
        }
        if (value.length < PAGE_SIZE || nuevos === 0) break;
    }
    return filas;
}

export async function POST(req: Request) {
    try {
        const body = await req.json();
        const {
            codigoDesde,
            codigoHasta,
            grupoArticulos,
            almacenes = [],
            ocultarStockCero = true,
            skus
        } = body;
        // Solo los SKU pedidos (cronograma de inventario): incluye stock cero y no tiene tope de 8.000 filas.
        // Un SKU que no vuelve es porque no existe en esa bodega (el cronograma lo marca "Sin dato SAP").
        const skusLista: string[] = Array.isArray(skus) ? Array.from(new Set(skus.map((x: any) => String(x || '').trim().toUpperCase()).filter(Boolean))) : [];
        if (skusLista.length) {
            const whsLista: string[] = (Array.isArray(almacenes) ? almacenes : [almacenes]).map((x: any) => String(x || '').trim().toUpperCase()).filter(Boolean);
            if (whsLista.length !== 1 || skusLista.length > 2000) return NextResponse.json({ error: 'Con "skus" se consulta una sola bodega y hasta 2.000 artículos.' }, { status: 400 });
            process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
            const login = await loginToSAP();
            const base = process.env.SAP_API_URL?.replace('/Login', '') || 'https://200.7.96.194:50000/b1s/v1';
            const filtrosSku: FiltrosSql = { incluirCero: true, codDesde: '', codHasta: '', grupo: null };
            const filas: any[] = [];
            for (let i = 0; i < skusLista.length; i += 20) {
                const o = skusLista.slice(i, i + 20).map(k => `Items/ItemCode eq ${q(k)}`).join(' or ');
                filas.push(...await consultarStockCrossjoin(base, login.cookieHeader, whsLista[0], filtrosSku, `(${o})`));
            }
            const items = filas.map(r => {
                const st = Number(r.in_stock || 0), cu = Number(r.costo_unitario || 0), co = Number(r.committed || 0), pe = Number(r.ordered || 0);
                return { sku: String(r.item_code).trim(), descripcion: r.item_name, almacen: whsLista[0], stockTeorico: st, costoUnitario: cu, valorTotal: st * cu, comprometido: co, pedido: pe, disponible: st - co + pe, unidad: r.unidad || 'UN' };
            });
            return NextResponse.json({ items, total: items.length, truncado: false });
        }

        const almacenesLista: string[] = Array.from(new Set(
            (Array.isArray(almacenes) ? almacenes : []).map((w: any) => String(w).trim().toUpperCase()).filter(Boolean)
        ));
        const almacenesSet = new Set(almacenesLista);

        if (almacenesLista.length === 0) {
            return NextResponse.json({ error: 'Debe seleccionar al menos un almacén.' }, { status: 400 });
        }

        const codDesdeTrim = String(codigoDesde ?? '').trim().toUpperCase();
        const codHastaTrim = String(codigoHasta ?? '').trim().toUpperCase();
        const grupoTexto = String(grupoArticulos ?? '').trim();
        const sinGrupo = grupoTexto === '' || ['TODOS', 'TODAS'].includes(grupoTexto.toUpperCase());
        const grupoNum = sinGrupo ? null : Number(grupoTexto);
        if (grupoNum !== null && !Number.isInteger(grupoNum)) {
            return NextResponse.json({ error: `Grupo de artículos inválido: "${grupoTexto}".` }, { status: 400 });
        }
        const ocultarCero = !(ocultarStockCero === false || ocultarStockCero === 'false');

        const filtros: FiltrosSql = {
            incluirCero: !ocultarCero,
            codDesde: codDesdeTrim,
            codHasta: codHastaTrim,
            grupo: grupoNum
        };
        // Valida los filtros antes de abrir sesión en SAP (lanza ErrorFiltro si hay caracteres no permitidos)
        almacenesLista.forEach(whs => armarParamList(whs, filtros));

        // Iniciar sesión en SAP Service Layer
        process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
        const loginData = await loginToSAP();
        const baseUrl = process.env.SAP_API_URL?.replace('/Login', '') || 'https://200.7.96.194:50000/b1s/v1';
        const cookieHeader = loginData.cookieHeader;

        // Garantizar que la consulta guardada existe en SAP con el texto vigente
        // Consultar stock por almacén directamente en SAP (almacén, stock, rango de códigos y grupo se filtran en SQL).
        // Si el usuario de SAP no puede ejecutar la consulta guardada, se usa la lectura OData (plan B).
        let porAlmacen: any[][];
        try {
            await asegurarQueryStock(baseUrl, cookieHeader);
            porAlmacen = await Promise.all(
                almacenesLista.map(whs => consultarStockAlmacen(baseUrl, cookieHeader, whs, filtros))
            );
        } catch (e: any) {
            if (!sinPermisoSql(String(e?.message || e))) throw e;
            console.warn('[auditoria-stock] Sin permiso para SQLQueries; se usa lectura OData:', String(e?.message || e).slice(0, 200));
            porAlmacen = [];
            for (const whs of almacenesLista) porAlmacen.push(await consultarStockCrossjoin(baseUrl, cookieHeader, whs, filtros));
        }
        const rawStockRows = porAlmacen.flat();

        const resultados: any[] = [];

        for (const row of rawStockRows) {
            const whCode = String(row.whs_code || '').trim().toUpperCase();
            const itemCode = String(row.item_code || '').trim().toUpperCase();
            const inStock = Number(row.in_stock || 0);

            // Filtro por almacén
            if (almacenesSet.size > 0 && !almacenesSet.has(whCode)) {
                continue;
            }

            // Filtro ocultar stock cero
            if (ocultarCero && inStock <= 0) {
                continue;
            }

            // Filtro rango de códigos
            if (codDesdeTrim && itemCode < codDesdeTrim) {
                continue;
            }
            if (codHastaTrim && itemCode > codHastaTrim) {
                continue;
            }

            // Filtro grupo de artículos
            if (grupoNum !== null && Number(row.grupo_codigo) !== grupoNum) {
                continue;
            }

            const committed = Number(row.committed || 0);
            const ordered = Number(row.ordered || 0);
            const available = inStock - committed + ordered;
            const costoUnitario = Number(row.costo_unitario || 0);
            const valorTotal = inStock * costoUnitario;

            // Determinar categoría ABC
            let categoria: 'A' | 'B' | 'C' = 'C';
            if (itemCode.startsWith('CMPD01') || itemCode.startsWith('PGEL') || itemCode.startsWith('CMPD09') || inStock > 500) {
                categoria = 'A';
            } else if (itemCode.startsWith('CMPD') || inStock > 100) {
                categoria = 'B';
            }

            resultados.push({
                id: `${row.item_code}__${whCode}`,
                sku: row.item_code,
                descripcion: row.item_name || 'Sin descripción',
                almacen: whCode,
                planta: PLANTAS_POR_BODEGA[whCode] || 'MS',
                categoria,
                stockTeorico: inStock,
                conteoFisico: null,
                costoUnitario,
                precio: costoUnitario,
                valorTotal,
                comprometido: committed,
                pedido: ordered,
                disponible: available,
                unidad: row.unidad || 'UN',
                fechaConteo: null,
                responsable: null,
                estado: 'Pendiente',
                observacion: ''
            });
        }

        const truncado = resultados.length > MAX_ITEMS_RESPUESTA;
        return NextResponse.json({
            total: Math.min(resultados.length, MAX_ITEMS_RESPUESTA),
            totalCoincidencias: resultados.length,
            truncado,
            items: truncado ? resultados.slice(0, MAX_ITEMS_RESPUESTA) : resultados,
            filtrosAplicados: {
                codigoDesde,
                codigoHasta,
                grupoArticulos,
                almacenes,
                ocultarStockCero
            }
        });

    } catch (error: any) {
        if (error instanceof ErrorFiltro) {
            return NextResponse.json({ error: error.message }, { status: 400 });
        }
        console.error('Error en /api/sap/auditoria-stock:', error);
        return NextResponse.json({
            error: error.message || 'Error interno al consultar SAP Service Layer'
        }, { status: 500 });
    }
}
