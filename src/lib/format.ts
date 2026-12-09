import { formatDateBR } from "./dates";

export function toNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(String(value).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

export function formatMoney(value: string | number | null | undefined): string {
  const n = toNumber(value);
  if (n === null) return "—";
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);
}

export function formatMoneySigned(value: string | number | null | undefined): string {
  const n = toNumber(value);
  if (n === null) return "—";
  const base = formatMoney(Math.abs(n));
  if (n === 0) return base;
  return `${n > 0 ? "+" : "−"}${base}`;
}

export function formatQuantity(value: string | number | null | undefined, casas = 0): string {
  const n = toNumber(value);
  if (n === null) return "—";
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: casas,
    maximumFractionDigits: Math.max(casas, 3),
  }).format(n);
}

export function formatPercent(value: number | null | undefined, casas = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  }).format(value)}%`;
}

/** Converte texto digitado (1.250,50 / 1250.50 / 0) em string decimal para o banco. */
export function parseMoneyInput(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  let text = String(value).trim();
  if (text === "") return null;
  text = text.replace(/\s/g, "").replace(/R\$/gi, "");
  const negative = /^\(.*\)$/.test(text) || text.startsWith("-");
  text = text.replace(/[()]/g, "").replace(/^-/, "");
  if (text.includes(",")) {
    text = text.replace(/\./g, "").replace(",", ".");
  } else if ((text.match(/\./g) ?? []).length > 1) {
    text = text.replace(/\./g, "");
  }
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  const n = Number(text);
  if (!Number.isFinite(n)) return null;
  return (negative ? -n : n).toFixed(2);
}

export function parseQuantityInput(value: string | null | undefined, casas = 0): string | null {
  if (value === null || value === undefined) return null;
  let text = String(value).trim();
  if (text === "") return null;
  if (text.includes(",")) text = text.replace(/\./g, "").replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(text)) return null;
  const n = Number(text);
  if (!Number.isFinite(n)) return null;
  return n.toFixed(casas);
}

export function formatDecimalBR(value: string | number | null | undefined, casas = 2): string {
  const n = toNumber(value);
  if (n === null) return "";
  return n.toFixed(casas).replace(".", ",");
}

export function formatDate(value: string | null | undefined) {
  return formatDateBR(value ?? null);
}
