// Aviso por correo de cada movimiento de inventario de repuestos (11/12/2026).
// Lo envía Microsoft Graph con la aplicación de Azure de SharePoint (necesita el permiso de aplicación Mail.Send)
// desde el buzón MAIL_REMITENTE a MAIL_AVISO_REPUESTOS. La foto del repuesto va pegada en el cuerpo (adjunto en línea
// con cid), no como archivo adjunto. En rojo solo si el stock queda POR DEBAJO del mínimo.
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

const REMITENTE = process.env.MAIL_REMITENTE || 'hector.chinchilla@firplak.com';
const DESTINO = process.env.MAIL_AVISO_REPUESTOS || 'maria.perez@firplak.com';
const URL_APP = 'https://manufactura-xi.vercel.app/mantenimiento/gestion-mantenimiento?tab=repuestos';

const esc = (v: unknown) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = (v: unknown) => { const n = Number(String(v ?? '').replace(',', '.')); return isNaN(n) ? null : n; };
const TIPOS: Record<string, string> = { entrada: 'Entrada (suma al inventario)', salida: 'Salida (resta del inventario)', consumo: 'Salida por consumo', ajuste: 'Ajuste de inventario' };

export async function POST(req: Request) {
  try {
    const b = await req.json();
    const repuestoId = Number(b?.repuesto_id);
    const anterior = num(b?.stock_anterior) ?? 0;
    const nuevo = num(b?.stock_nuevo) ?? 0;
    if (!repuestoId) return NextResponse.json({ ok: false, error: 'Falta el repuesto' }, { status: 400 });

    const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
    const { data: r } = await supabase.from('mantenimiento_repuestos').select('*').eq('Modified', repuestoId).maybeSingle();
    const rep: Record<string, any> = r || { Descripcion: b?.descripcion, 'Sku/Modelo': b?.sku, Maquina: b?.maquina };

    const minimo = num(rep.Minimo), maximo = num(rep.Maximo);
    const cantidad = nuevo - anterior;
    const bajoMinimo = minimo != null && nuevo < minimo;
    const aPedir = bajoMinimo ? Math.max(0, (maximo && maximo > minimo! ? maximo : minimo!) - nuevo) : 0;
    const fecha = new Date().toLocaleString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'short', timeStyle: 'short' });
    const usuario = [b?.usuario_nombre, b?.usuario_email ? `(${b.usuario_email})` : ''].filter(Boolean).join(' ') || 'Usuario no identificado';
    const tipo = TIPOS[String(b?.tipo || '').toLowerCase()] || (cantidad >= 0 ? TIPOS.entrada : TIPOS.salida);
    const desc = rep.Descripcion || 'Repuesto sin descripción';

    // Foto pegada en el cuerpo (cid)
    let foto: { contentBytes: string; contentType: string } | null = null;
    if (rep.Imagen) {
      try {
        const u = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/Repuestos/${encodeURIComponent(rep.Imagen)}`;
        const res = await fetch(u);
        if (res.ok) {
          const buf = Buffer.from(await res.arrayBuffer());
          if (buf.length < 3_000_000) foto = { contentBytes: buf.toString('base64'), contentType: res.headers.get('content-type') || 'image/jpeg' };
        }
      } catch { /* sin foto: el correo sale igual */ }
    }

    const fila = (k: string, v: string) => `<tr><td style="padding:6px 10px;background:#F6F3EE;border:1px solid #e2ded5;font-weight:700;color:#324354;white-space:nowrap">${k}</td><td style="padding:6px 10px;border:1px solid #e2ded5">${v}</td></tr>`;
    const signo = cantidad > 0 ? `+${cantidad}` : String(cantidad);
    const html = `
<div style="font-family:Montserrat,Arial,sans-serif;font-size:14px;color:#1f2937;max-width:640px">
  <p>Hola Maria Elena,</p>
  <p>Acaban de realizar un movimiento de inventario en la aplicación de repuestos.</p>
  ${bajoMinimo ? `<div style="background:#d14747;color:#ffffff;padding:12px 14px;border-radius:8px;margin:12px 0;font-weight:700">
    ⚠ DEBE REALIZAR PEDIDO. El stock (${esc(nuevo)}) quedó por debajo del mínimo (${esc(minimo)}). Cantidad a pedir para llegar al máximo: ${esc(aPedir)} unidad(es)${rep.Proveedor ? ` a ${esc(rep.Proveedor)}` : ''}.</div>`
    : `<div style="background:#ecf7ee;color:#2f7a42;padding:8px 12px;border-radius:8px;margin:12px 0;font-weight:700">Stock dentro del rango (mínimo ${esc(minimo ?? '—')} · máximo ${esc(maximo ?? '—')}).</div>`}
  <table style="border-collapse:collapse;width:100%;margin:8px 0">
    <tr><td colspan="2" style="padding:8px 10px;background:#324354;color:#fff;font-weight:700">Detalle del movimiento</td></tr>
    ${fila('Tipo', esc(tipo))}
    ${fila('Cantidad', `<b style="font-size:16px;color:${cantidad < 0 ? '#d14747' : '#2f7a42'}">${esc(signo)}</b>`)}
    ${fila('Stock anterior → nuevo', `${esc(anterior)} → <b style="${bajoMinimo ? 'color:#d14747' : ''}">${esc(nuevo)}</b>`)}
    ${fila('Referencia / motivo', esc(b?.referencia || '—'))}
    ${fila('Fecha y hora', esc(fecha))}
    ${fila('Realizado por', esc(usuario))}
  </table>
  <table style="border-collapse:collapse;width:100%;margin:12px 0">
    <tr><td colspan="2" style="padding:8px 10px;background:#324354;color:#fff;font-weight:700">Datos del repuesto</td></tr>
    ${foto ? `<tr><td colspan="2" style="padding:10px;border:1px solid #e2ded5;text-align:center"><img src="cid:foto-repuesto" alt="${esc(desc)}" style="max-width:260px;max-height:260px;border-radius:8px"></td></tr>` : ''}
    ${fila('Repuesto', `<b>${esc(desc)}</b>`)}
    ${fila('SKU / modelo', esc(rep['Sku/Modelo'] || '—'))}
    ${fila('Máquina', esc(rep.Maquina || '—'))}
    ${fila('Marca / proveedor', `${esc(rep.Marca || '—')} / ${esc(rep.Proveedor || '—')}`)}
    ${fila('Ubicación', `${esc(rep['Ubicación'] || '—')}${rep['Almacén'] ? ` · Almacén ${esc(rep['Almacén'])}` : ''}`)}
    ${fila('Mínimo / máximo', `${esc(minimo ?? '—')} / ${esc(maximo ?? '—')}`)}
    ${fila('Costo unitario', esc(rep['Costo unitario'] || 'Sin dato'))}
  </table>
  <p><a href="${URL_APP}" style="color:#324354;font-weight:700">Ver repuestos en la aplicación</a></p>
  <p style="font-size:11px;color:#6b7280">Este correo se envía automáticamente desde el Gestor de Mantenimiento de FIRPLAK.</p>
</div>`;

    const asunto = `${bajoMinimo ? '🔴 ' : ''}Movimiento de inventario · ${desc} · ${cantidad < 0 ? 'Salida' : 'Entrada'} ${signo}${bajoMinimo ? ' · DEBE PEDIR' : ''}`;

    // Token de aplicación (mismas credenciales de SharePoint)
    const tk = await fetch(`https://login.microsoftonline.com/${process.env.SHAREPOINT_TENANT_ID}/oauth2/v2.0/token`, {
      method: 'POST',
      body: new URLSearchParams({ client_id: process.env.SHAREPOINT_CLIENT_ID || '', client_secret: process.env.SHAREPOINT_CLIENT_SECRET || '', scope: 'https://graph.microsoft.com/.default', grant_type: 'client_credentials' }),
    }).then(r => r.json());
    if (!tk.access_token) return NextResponse.json({ ok: false, error: 'No se pudo autenticar con Microsoft' }, { status: 502 });

    const envio = await fetch(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(REMITENTE)}/sendMail`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tk.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: {
          subject: asunto,
          importance: bajoMinimo ? 'high' : 'normal',
          body: { contentType: 'HTML', content: html },
          toRecipients: [{ emailAddress: { address: DESTINO } }],
          attachments: foto ? [{ '@odata.type': '#microsoft.graph.fileAttachment', name: 'repuesto.jpg', contentType: foto.contentType, contentBytes: foto.contentBytes, contentId: 'foto-repuesto', isInline: true }] : [],
        },
        saveToSentItems: true,
      }),
    });
    if (!envio.ok) {
      const det = await envio.text();
      console.error('Aviso de repuesto no enviado:', envio.status, det);
      return NextResponse.json({ ok: false, error: envio.status === 403 ? 'La aplicación de Microsoft no tiene el permiso Mail.Send' : `Graph ${envio.status}` }, { status: 502 });
    }
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || String(e) }, { status: 500 });
  }
}
