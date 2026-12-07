import { NextRequest, NextResponse } from "next/server";

// Nivel de servicio de plantas (antes Power BI "NS plantas"). Reenvía la consulta a la API de informes
// (GET /api/v1/ns-plantas), la misma que usa el proyecto IndicadoresFirplak. El token nunca llega al navegador.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const noStore = { "Cache-Control": "no-store, max-age=0" };

export async function GET(request: NextRequest) {
  const reportingApiUrl = process.env.REPORTING_API_URL?.replace(/\/+$/, "");
  if (!reportingApiUrl) {
    return NextResponse.json(
      { error: "REPORTING_API_URL no está configurada. El nivel de servicio requiere la API de informes." },
      { status: 503, headers: noStore },
    );
  }

  try {
    const target = new URL(`${reportingApiUrl}/api/v1/ns-plantas`);
    request.nextUrl.searchParams.forEach((value, key) => target.searchParams.set(key, value));
    const headers = new Headers({ Accept: "application/json" });
    const apiToken = process.env.REPORTING_API_TOKEN;
    if (apiToken) headers.set("Authorization", `Bearer ${apiToken}`);

    const response = await fetch(target, { headers, cache: "no-store", signal: AbortSignal.timeout(60000) });
    const payload = await response.json().catch(() => ({ error: "Respuesta inválida de la API de informes." }));
    return NextResponse.json(payload, { status: response.status, headers: noStore });
  } catch (error) {
    console.error("No fue posible cargar el nivel de servicio de plantas", error);
    return NextResponse.json(
      { error: "No fue posible consultar el nivel de servicio de plantas." },
      { status: 502, headers: noStore },
    );
  }
}
