import { getJakartaDateParts, getJakartaTodayISO } from "@/lib/utils";
import type { ReminderItem } from "@/types/database";

export const REMINDERS_DISMISS_EVENT = "neruta:reminders-dismiss-changed";

export function makeDefaultReminder(householdId: string): ReminderItem {
  return {
    id: "default-balancing-freespace",
    household_id: householdId,
    title: "Cek Balancing Freespace",
    description:
      "Cocokkan saldo nyata rekening & dompet Freespace dengan catatan NERUTA di akhir dan awal bulan agar neraca selalu seimbang.",
    days: [1, 14, 28],
    action_path: "/wadah",
    action_label: "Buka Wadah & Cek Saldo",
    is_enabled: true,
    is_default: true,
  };
}

export const REMINDER_ACTION_PRESETS = [
  { path: "/cepat", label: "Buka Catat Transaksi Cepat" },
  { path: "/wadah", label: "Buka Wadah & Cek Saldo" },
  { path: "/tabungan", label: "Buka Tabungan & Target" },
  { path: "/budget", label: "Buka Budget & Kategori" },
  { path: "/transaksi", label: "Buka Riwayat Transaksi" },
  { path: "", label: "Tanpa tautan halaman" },
] as const;

export function getDismissedStorageKey(householdId: string): string {
  return `neruta:reminders-dismissed:${householdId}`;
}

export function getTodayLocalKey(): string {
  return getJakartaTodayISO();
}

export function getTodayDayOfMonth(): number {
  return getJakartaDateParts().day;
}

export function readDismissedKey(householdId: string): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(getDismissedStorageKey(householdId)) ?? "";
  } catch {
    return "";
  }
}

export function dismissRemindersForToday(householdId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      getDismissedStorageKey(householdId),
      getTodayLocalKey()
    );
    window.dispatchEvent(new Event(REMINDERS_DISMISS_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function resetDismissedToday(householdId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(getDismissedStorageKey(householdId));
    window.dispatchEvent(new Event(REMINDERS_DISMISS_EVENT));
  } catch {
    // ignore
  }
}

export function getDueReminders(
  items: ReminderItem[],
  dayOfMonth: number
): ReminderItem[] {
  return items.filter((r) => r.is_enabled && r.days.includes(dayOfMonth));
}

export function formatDaysSummary(days: number[]): string {
  if (days.length === 0) return "Belum ada tanggal dipilih";
  const unique = Array.from(new Set(days)).sort((a, b) => a - b);
  return `Tgl ${unique.join(", ")}`;
}
