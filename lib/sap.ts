// lib/sap.ts

export interface SAPLoginResponse {
  SessionId: string;
  Version: string;
  SessionTimeout: number;
}

export const SAP_BASE_URL = 'https://200.7.96.194:50000/b1s/v1';
export const SAP_LOGIN_URL = 'https://200.7.96.194:50000/b1s/v1/Login';
export const SAP_COMPANY_DB = 'Firplak_SA';
export const SAP_USERNAME = 'manager';

export async function loginToSAP() {
  // Asegurarnos de que no rechace certificados auto-firmados
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";

  const rawBase = process.env.SAP_BASE_URL ? `${process.env.SAP_BASE_URL.replace(/\/$/, '')}/Login` : null;
  const url = process.env.SAP_API_URL || rawBase || SAP_LOGIN_URL;
  const username = process.env.SAP_USERNAME || SAP_USERNAME;
  const password = process.env.SAP_PASSWORD;
  const db = process.env.SAP_COMPANY_DB || SAP_COMPANY_DB;
  if (!password) {
    throw new Error('Falta SAP_PASSWORD en las variables de entorno.');
  }

  // Sin límite, un inicio de sesión trabado en SAP dejaba la pantalla cargando varios minutos
  const response = await fetch(url, {
    signal: AbortSignal.timeout(45_000),
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      CompanyDB: db,
      Password: password,
      UserName: username,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    // Registro de transacciones de la base lleno: es un problema del servidor de SAP, no de la app
    if (/LOG_BACKUP|registro de transacciones|transaction log/i.test(errorText)) {
      throw new Error('SAP no está recibiendo conexiones: el registro de transacciones de la base Firplak_SA está lleno. Avise al administrador de SAP para que lo libere (copia de seguridad del log) y vuelva a intentar.');
    }
    throw new Error(`Error en login de SAP: ${response.status} ${response.statusText} - ${errorText}`);
  }

  const data: SAPLoginResponse = await response.json();

  // Extraemos las cookies del response si están disponibles
  const setCookie = response.headers.get("set-cookie") || "";
  let routeId = "";

  const routeIdMatch = setCookie.match(/ROUTEID=([^;]+)/);
  if (routeIdMatch) {
    routeId = routeIdMatch[1];
  }

  return {
    sessionId: data.SessionId,
    routeId,
    data,
    // Header listo para enviar en las siguientes llamadas a la API de SAP
    cookieHeader: `B1SESSION=${data.SessionId}; ROUTEID=${routeId}`,
  };
}

// ===== Sesión de SAP reutilizable =====
// Iniciar sesión en el Service Layer cuesta un viaje completo a SAP en cada consulta. La sesión se guarda en
// memoria del servidor y se reutiliza hasta 5 minutos antes de que SAP la venza (SessionTimeout, normalmente 30).
// Si SAP responde 401 (sesión vencida o cerrada), se inicia sesión de nuevo y se repite la consulta una vez.
// Un solo inicio de sesión a la vez: SAP falla ("Get access token error, invalid_client") o se queda colgado varios
// minutos cuando le llegan varios Login al mismo tiempo, y eso pasaba al abrir una pantalla que consulta SAP en paralelo
// sin sesión guardada. Las consultas que llegan mientras se inicia sesión esperan ese mismo inicio.
let sesionCache: { cookieHeader: string; vence: number } | null = null
let loginEnCurso: Promise<{ cookieHeader: string; vence: number }> | null = null

export async function sesionSAP(forzar = false) {
  if (!forzar && sesionCache && Date.now() < sesionCache.vence) return sesionCache
  if (!loginEnCurso) {
    loginEnCurso = (async () => {
      const login = await loginToSAP()
      const minutos = Math.max(1, Math.min((login.data.SessionTimeout || 30) - 5, 25))
      sesionCache = { cookieHeader: login.cookieHeader, vence: Date.now() + minutos * 60_000 }
      return sesionCache
    })().finally(() => { loginEnCurso = null })
  }
  return loginEnCurso
}

export async function fetchSAP(url: string, init: RequestInit = {}) {
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0"
  const pedir = (cookie: string) => fetch(url, { ...init, headers: { 'Content-Type': 'application/json', ...(init.headers || {}), Cookie: cookie } })
  let respuesta = await pedir((await sesionSAP()).cookieHeader)
  if (respuesta.status === 401) respuesta = await pedir((await sesionSAP(true)).cookieHeader)
  return respuesta
}
