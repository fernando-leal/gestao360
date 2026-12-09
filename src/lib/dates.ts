const TZ = "America/Sao_Paulo";

export function todayISO(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function isDateISO(value: string | null | undefined): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const data = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(data.getTime()) && data.toISOString().slice(0, 10) === value;
}

/** Converte "DD/MM/AAAA" ou "AAAA-MM-DD" em "AAAA-MM-DD". */
export function parseDateInput(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return isDateISO(trimmed) ? trimmed : null;
  const br = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (br) {
    const data = `${br[3]}-${br[2].padStart(2, "0")}-${br[1].padStart(2, "0")}`;
    return isDateISO(data) ? data : null;
  }
  return null;
}

function isoAsUTC(iso: string) {
  return new Date(`${iso}T12:00:00Z`);
}

export function addDaysISO(iso: string, days: number): string {
  const d = isoAsUTC(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function startOfMonthISO(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}

export function endOfMonthISO(iso: string): string {
  const d = isoAsUTC(startOfMonthISO(iso));
  d.setUTCMonth(d.getUTCMonth() + 1);
  d.setUTCDate(0);
  return d.toISOString().slice(0, 10);
}

/** 1 = segunda ... 7 = domingo */
export function isoWeekday(iso: string): number {
  const day = isoAsUTC(iso).getUTCDay();
  return day === 0 ? 7 : day;
}

export function diffDaysISO(fromISO: string, toISO: string): number {
  const a = isoAsUTC(fromISO).getTime();
  const b = isoAsUTC(toISO).getTime();
  return Math.round((b - a) / 86_400_000);
}

export function listDates(fromISO: string, toISO: string): string[] {
  const out: string[] = [];
  let current = fromISO;
  let guard = 0;
  while (current <= toISO && guard < 1500) {
    out.push(current);
    current = addDaysISO(current, 1);
    guard++;
  }
  return out;
}

export function formatDateBR(value: string | Date | null | undefined): string {
  if (!value) return "—";
  if (typeof value === "string") {
    const iso = value.slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
      const [y, m, d] = iso.split("-");
      return `${d}/${m}/${y}`;
    }
    return value;
  }
  return new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" }).format(value);
}

export function formatDateTimeBR(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: TZ,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function formatTimeBR(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(date);
}

export function monthLabel(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", month: "long", year: "numeric" }).format(isoAsUTC(`${iso.slice(0, 7)}-01`));
}

export function weekdayLabel(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", weekday: "long" }).format(isoAsUTC(iso));
}

export type PeriodoPreset =
  | "hoje"
  | "ontem"
  | "semana"
  | "mes"
  | "mes_anterior"
  | "personalizado";

export function resolverPeriodo(
  preset: string | null | undefined,
  de?: string | null,
  ate?: string | null,
): { de: string; ate: string; preset: PeriodoPreset } {
  const hoje = todayISO();
  switch (preset) {
    case "ontem": {
      const d = addDaysISO(hoje, -1);
      return { de: d, ate: d, preset: "ontem" };
    }
    case "semana": {
      const weekday = isoWeekday(hoje);
      return { de: addDaysISO(hoje, -(weekday - 1)), ate: hoje, preset: "semana" };
    }
    case "mes":
      return { de: startOfMonthISO(hoje), ate: hoje, preset: "mes" };
    case "mes_anterior": {
      const prev = addDaysISO(startOfMonthISO(hoje), -1);
      return { de: startOfMonthISO(prev), ate: endOfMonthISO(prev), preset: "mes_anterior" };
    }
    case "personalizado": {
      const start = isDateISO(de) ? de : hoje;
      const end = isDateISO(ate) ? ate : start;
      return { de: start, ate: end, preset: "personalizado" };
    }
    default:
      return { de: hoje, ate: hoje, preset: "hoje" };
  }
}

export function elapsedLabel(since: string | Date | null | undefined): string {
  if (!since) return "—";
  const start = typeof since === "string" ? new Date(since) : since;
  const ms = Date.now() - start.getTime();
  if (ms < 0) return "agora";
  const mins = Math.floor(ms / 60000);
  if (mins < 60) return `${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} h`;
  const days = Math.floor(hours / 24);
  return `${days} dia${days === 1 ? "" : "s"}`;
}
