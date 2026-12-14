import { Esquema, MARCAS, Novedad, PlantaEsquema, Puesto, Seccion, Turno } from '@/lib/esquema-personal';

// Descarga el esquema de personal en Excel, con el mismo orden que la pantalla: puestos por sección,
// una columna por turno (los que se están viendo), vacantes y colores de marca. Debajo, el personal con novedades.
const argb = (hex: string) => `FF${hex.replace('#', '').toUpperCase()}`;
const NAVY = '#324354';

export async function descargarEsquemaExcel({ planta, esq, turnos, grupos, colorDe, nombreDe }: {
    planta: PlantaEsquema;
    esq: Esquema;
    turnos: Turno[];
    grupos: { seccion: Seccion | null; puestos: Puesto[] }[];
    colorDe: (t: Turno) => { base: string; tinte: string };
    nombreDe: (id: number | null) => string;
}) {
    const ExcelJS = (await import('exceljs')).default;
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(planta.codigo || 'Esquema', { pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    const nCol = turnos.length + 1;
    ws.columns = [{ width: 34 }, ...turnos.map(() => ({ width: 38 }))];
    const delgado = { style: 'thin' as const, color: { argb: 'FFD9D4CA' } };
    const bordes = { top: delgado, bottom: delgado, left: delgado, right: delgado };
    const celdas = new Map(esq.asignaciones.map(a => [`${a.puesto_id}-${a.turno_id}`, a]));

    // Título
    ws.mergeCells(1, 1, 1, nCol);
    const t = ws.getCell(1, 1);
    t.value = `Esquema de personal · ${planta.nombre} (${planta.codigo})`;
    t.font = { bold: true, size: 14, color: { argb: argb(NAVY) } };
    ws.mergeCells(2, 1, 2, nCol);
    const f = ws.getCell(2, 1);
    f.value = `Descargado el ${new Date().toLocaleString('es-CO', { dateStyle: 'long', timeStyle: 'short' })}`;
    f.font = { italic: true, size: 9, color: { argb: 'FF7B8E90' } };

    // Encabezado: Puesto + turnos con su color
    const enc = ws.getRow(4);
    enc.height = 34;
    enc.getCell(1).value = 'PUESTO';
    enc.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(NAVY) } };
    enc.getCell(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    turnos.forEach((tu, i) => {
        const c = enc.getCell(i + 2);
        const n = esq.asignaciones.filter(a => a.turno_id === tu.id && a.estado === 'ocupado' && a.empleado_id != null && esq.puestos.some(p => p.id === a.puesto_id && p.cuenta_fte)).length;
        const nov = esq.turnos.indexOf(tu) === 0 ? esq.novedades.filter(x => x.cuenta_fte).length : 0;
        c.value = `TURNO ${esq.turnos.indexOf(tu) + 1} · ${n}${nov ? ` + ${nov} nov.` : ''}${tu.horario ? `\n${tu.horario}` : ''}`;
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(colorDe(tu).base) } };
        c.font = { bold: true, color: { argb: argb(NAVY) } };
        c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    });
    for (let i = 1; i <= nCol; i++) enc.getCell(i).border = bordes;
    enc.getCell(1).alignment = { vertical: 'middle' };

    let fila = 5;
    for (const { seccion, puestos } of grupos) {
        // Fila de sección
        const rs = ws.getRow(fila++);
        rs.getCell(1).value = (seccion?.nombre || 'Sin sección').toUpperCase();
        for (let i = 1; i <= nCol; i++) {
            const c = rs.getCell(i);
            c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8E3DA' } };
            c.font = { bold: true, color: { argb: argb(NAVY) } };
            c.border = bordes;
        }
        for (const p of puestos) {
            const r = ws.getRow(fila++);
            const pc = r.getCell(1);
            pc.value = `${p.nombre.toUpperCase()}${p.cuenta_fte ? '' : ' · NO FTE'}${p.critico ? ' · CRÍTICO' : ''}`;
            pc.font = { bold: true, color: { argb: argb(NAVY) } };
            pc.border = bordes;
            turnos.forEach((tu, i) => {
                const c = r.getCell(i + 2);
                const a = celdas.get(`${p.id}-${tu.id}`);
                c.border = bordes;
                if (!a) return;
                if (a.estado === 'vacante') { c.value = 'VACANTE'; c.font = { bold: true, color: { argb: argb(NAVY) } }; c.alignment = { horizontal: 'center' }; return; }
                if (a.estado === 'vacante_no_activa') { c.value = 'Vacante no activa'; c.font = { color: { argb: 'FF64748B' } }; c.alignment = { horizontal: 'center' }; return; }
                c.value = [nombreDe(a.empleado_id), a.nuevo && '(Nuevo)', a.novedad && `· ${a.novedad}`].filter(Boolean).join(' ');
                c.font = { color: { argb: argb(NAVY) } };
                const marca = a.marca ? MARCAS.find(m => m.id === a.marca) : null;
                if (marca) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(marca.color) } };
            });
        }
    }

    // Personal con novedades
    if (esq.novedades.length) {
        fila++;
        const titulo = ws.getRow(fila++);
        titulo.getCell(1).value = `PERSONAL CON NOVEDADES (${esq.novedades.length})`;
        titulo.getCell(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
        titulo.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(NAVY) } };
        if (nCol > 1) {
            titulo.getCell(2).value = 'NOVEDAD';
            titulo.getCell(2).font = { bold: true, color: { argb: 'FFFFFFFF' } };
            titulo.getCell(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(NAVY) } };
        }
        esq.novedades.forEach((n: Novedad) => {
            const r = ws.getRow(fila++);
            r.getCell(1).value = nombreDe(n.empleado_id);
            r.getCell(1).border = bordes;
            if (nCol > 1) { r.getCell(2).value = `${n.observacion || ''}${n.cuenta_fte ? '' : ' (no cuenta FTE)'}`.trim(); r.getCell(2).border = bordes; }
        });
    }

    // Convenciones de color
    fila++;
    MARCAS.forEach(m => {
        const c = ws.getRow(fila++).getCell(1);
        c.value = m.nombre;
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(m.color) } };
        c.font = { size: 9, color: { argb: argb(NAVY) } };
    });

    ws.views = [{ state: 'frozen', xSplit: 1, ySplit: 4 }];
    const buf = await wb.xlsx.writeBuffer();
    const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    const hoy = new Date();
    const fecha = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
    const link = document.createElement('a');
    link.href = url;
    link.download = `Esquema de personal ${planta.codigo} ${fecha}.xlsx`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
