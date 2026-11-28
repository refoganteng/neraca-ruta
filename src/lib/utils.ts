import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatIDR(amount: number | null | undefined, compact = false): string {
  const val = Number(amount ?? 0);
  if (compact) {
    const abs = Math.abs(val);
    const sign = val < 0 ? "-" : "";
    if (abs >= 1_000_000_000) {
      return `${sign}Rp ${(abs / 1_000_000_000).toFixed(1).replace(".", ",")} M`;
    }
    if (abs >= 1_000_000) {
      return `${sign}Rp ${(abs / 1_000_000).toFixed(1).replace(".", ",")} jt`;
    }
    if (abs >= 1_000) {
      return `${sign}Rp ${(abs / 1_000).toFixed(0)} rb`;
    }
  }
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(val);
}

export const APP_TIMEZONE = "Asia/Jakarta";

export function getJakartaDateParts(date: Date = new Date()): {
  year: number;
  month: number;
  day: number;
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = Number(parts.find((p) => p.type === "year")?.value ?? 0);
  const month = Number(parts.find((p) => p.type === "month")?.value ?? 1);
  const day = Number(parts.find((p) => p.type === "day")?.value ?? 1);
  return { year, month, day };
}

export function getJakartaTodayISO(date: Date = new Date()): string {
  const { year, month, day } = getJakartaDateParts(date);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function formatDateID(dateStr: string): string {
  if (!dateStr) return "-";
  const d = new Date(
    dateStr.includes("T") ? dateStr : `${dateStr}T00:00:00+07:00`
  );
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: APP_TIMEZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}

export const MONTHS_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

export const FAMILY_ROLE_LABELS: Record<string, string> = {
  kepala_ruta: "Kepala Ruta",
  suami: "Suami",
  istri: "Istri",
  anak: "Anak",
  lainnya: "Anggota",
};

export const TX_TYPE_LABELS: Record<string, string> = {
  opening_balance: "Saldo Awal",
  income: "Pendapatan",
  expense: "Pengeluaran",
  expense_from_saving: "Belanja dari Tabungan",
  saving_deposit: "Nabung",
  transfer: "Pindah Wadah",
  reallocate: "Tukar Alokasi",
  balance_adjustment: "Penyesuaian Saldo",
  investment_return: "Imbal Hasil",
};

export function calcDeltaPercent(current: number, previous: number): number | null {
  if (!previous || previous === 0) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
}

export function formatGrams(grams: number): string {
  const rounded = Math.round(grams * 100) / 100;
  return `${new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2,
  }).format(rounded)} gram`;
}

export function parseGoldGrams(notes?: string | null, description?: string | null): number {
  const n = notes || "";
  const tagged = n.match(/\[gram:(\d+(?:[.,]\d+)?)\]/i);
  if (tagged) {
    return parseFloat(tagged[1].replace(",", ".")) || 0;
  }
  const combined = `${description || ""} ${n}`;
  const fallback = combined.match(/(\d+(?:[.,]\d+)?)\s*(?:gram|gr)\b/i);
  if (fallback) {
    return parseFloat(fallback[1].replace(",", ".")) || 0;
  }
  return 0;
}

export function estimateMonthsRemaining(
  current: number,
  target: number,
  monthlyTarget: number
): string {
  if (target <= 0) return "Target belum diatur";
  if (current >= target) return "Target tercapai";
  if (monthlyTarget <= 0) return "Atur target bulanan";
  const months = Math.ceil((target - current) / monthlyTarget);
  const years = Math.floor(months / 12);
  const remMonths = months % 12;
  if (years > 0 && remMonths > 0) return `${years} thn ${remMonths} bln lagi`;
  if (years > 0) return `${years} tahun lagi`;
  return `${remMonths} bulan lagi`;
}
