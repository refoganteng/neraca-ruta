import { getJakartaDateParts, getJakartaTodayISO } from "@/lib/utils";
import type {
  ScheduledTransactionItem,
  ScheduleFrequency,
} from "@/types/database";

export const SCHEDULE_FREQUENCY_LABELS: Record<ScheduleFrequency, string> = {
  once: "Sekali",
  weekly: "Mingguan",
  monthly: "Bulanan",
};

export interface MonthlyQueueOccurrence {
  scheduleId: string;
  date: string; // YYYY-MM-DD
  description: string;
  amount: number;
  tx_type: ScheduledTransactionItem["tx_type"];
  frequency: ScheduleFrequency;
  status?: "executed" | "pending" | "upcoming";
}

function addDaysISO(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function addMonthsISO(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const targetYear = y + Math.floor((m - 1 + months) / 12);
  const targetMonth = ((m - 1 + months) % 12 + 12) % 12; // 0-indexed
  const lastDayOfTarget = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(d, lastDayOfTarget);
  return `${targetYear}-${String(targetMonth + 1).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
}

/**
 * Expands all active scheduled transactions into chronological occurrences
 * falling within the current Jakarta month (from next_run_date up to end of month).
 */
export function buildCurrentMonthQueue(
  schedules: ScheduledTransactionItem[],
  refDate: Date = new Date()
): MonthlyQueueOccurrence[] {
  const { year, month } = getJakartaDateParts(refDate);
  const monthStart = `${year}-${String(month).padStart(2, "0")}-01`;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const monthEnd = `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;

  const queue: MonthlyQueueOccurrence[] = [];

  for (const s of schedules) {
    if (!s.is_active) continue;
    let cursor = s.next_run_date;
    let guard = 0;

    while (cursor <= monthEnd && guard < 10) {
      guard += 1;
      if (s.end_date && cursor > s.end_date) break;

      if (cursor >= monthStart && cursor <= monthEnd) {
        queue.push({
          scheduleId: s.id,
          date: cursor,
          description: s.description,
          amount: s.amount,
          tx_type: s.tx_type,
          frequency: s.frequency,
        });
      }

      if (s.frequency === "once") break;
      cursor =
        s.frequency === "weekly"
          ? addDaysISO(cursor, 7)
          : addMonthsISO(cursor, 1);
    }
  }

  return queue.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Builds a rolling window queue: past `pastDays` (executed via last_run_date)
 * plus pending (next_run_date <= today) and upcoming within `futureDays`.
 */
export function buildRollingWindowQueue(
  schedules: ScheduledTransactionItem[],
  pastDays = 10,
  futureDays = 20,
  refDate: Date = new Date()
): MonthlyQueueOccurrence[] {
  const todayISO = getJakartaTodayISO(refDate);
  const windowStart = addDaysISO(todayISO, -pastDays);
  const windowEnd = addDaysISO(todayISO, futureDays);

  const queue: MonthlyQueueOccurrence[] = [];
  const seen = new Set<string>();

  for (const s of schedules) {
    // 1. Recently executed occurrence within pastDays
    if (s.last_run_date && s.last_run_date >= windowStart && s.last_run_date <= todayISO) {
      const key = `${s.id}:${s.last_run_date}:executed`;
      if (!seen.has(key)) {
        seen.add(key);
        queue.push({
          scheduleId: s.id,
          date: s.last_run_date,
          description: s.description,
          amount: s.amount,
          tx_type: s.tx_type,
          frequency: s.frequency,
          status: "executed",
        });
      }
    }

    // 2. Active pending or upcoming occurrences up to windowEnd
    if (!s.is_active) continue;
    let cursor = s.next_run_date;
    let guard = 0;

    while (cursor <= windowEnd && guard < 10) {
      guard += 1;
      if (s.end_date && cursor > s.end_date) break;

      if (cursor >= windowStart && cursor <= windowEnd) {
        const status = cursor <= todayISO ? "pending" : "upcoming";
        const key = `${s.id}:${cursor}:${status}`;
        if (!seen.has(key)) {
          seen.add(key);
          queue.push({
            scheduleId: s.id,
            date: cursor,
            description: s.description,
            amount: s.amount,
            tx_type: s.tx_type,
            frequency: s.frequency,
            status,
          });
        }
      }

      if (s.frequency === "once") break;
      cursor =
        s.frequency === "weekly"
          ? addDaysISO(cursor, 7)
          : addMonthsISO(cursor, 1);
    }
  }

  return queue.sort((a, b) => a.date.localeCompare(b.date));
}
