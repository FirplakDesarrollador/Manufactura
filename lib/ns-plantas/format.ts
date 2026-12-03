// Formatos es-CO y colores de gráfica del tablero NS Plantas (traídos de IndicadoresFirplak: lib/dashboard/format.ts y lib/brand.ts).
const number = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });
const percent = new Intl.NumberFormat("es-CO", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function formatNumber(value: number) { return number.format(value); }
export function formatPercent(value: number) { return percent.format(value); }
export function formatMonthName(month: number) {
  const name = new Intl.DateTimeFormat("es-CO", { month: "long" }).format(new Date(2026, month - 1, 1));
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function dateValue(value: string) { return new Date(`${value}T12:00:00`); }
export function formatDate(value: string) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("es-CO", { day: "2-digit", month: "short" }).format(dateValue(value)).replace(".", "");
}
export function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

// Recharts no lee variables CSS: réplica de los tokens de la hoja ns-plantas.css.
export const chartColors = {
  primary: "#324354",
  secondary: "#7B8E90",
  grid: "#E3E7EB",
  axis: "#5F6B73",
  surface: "#FFFFFF",
};

export const chartTooltipStyle = {
  background: "#FFFFFF",
  border: "1px solid #E3E7EB",
  borderRadius: 8,
  boxShadow: "0 8px 24px rgb(50 67 84 / .08)",
  color: "#324354",
  fontFamily: "inherit",
  fontSize: 13,
};

// Lee la respuesta JSON de la API; si no es JSON (p. ej. una redirección al login), da un error legible.
export async function readJsonPayload<T extends { error?: string }>(response: Response, sourceLabel: string): Promise<T> {
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    if (response.url.includes("/login")) {
      throw new Error("La sesión expiró. Vuelve a iniciar sesión para consultar los indicadores.");
    }
    throw new Error(`${sourceLabel} devolvió una respuesta no válida (HTTP ${response.status}).`);
  }
  return response.json() as Promise<T>;
}
