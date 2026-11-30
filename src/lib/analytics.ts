import type { CategoryItem, GoalWithBalance } from "@/types/database";

const SHORT_MONTHS_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agt",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

export interface MonthSlot {
  year: number;
  month: number; // 1..12
  key: string;   // YYYY-MM
  label: string; // e.g. "Nov 25"
}

export function buildLast12Months(endYear: number, endMonth: number): MonthSlot[] {
  const slots: MonthSlot[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(endYear, endMonth - 1 - i, 1);
    const y = d.getFullYear();
    const m = d.getMonth() + 1;
    const yy = String(y).slice(-2);
    slots.push({
      year: y,
      month: m,
      key: `${y}-${String(m).padStart(2, "0")}`,
      label: `${SHORT_MONTHS_ID[m - 1]} ${yy}`,
    });
  }
  return slots;
}

export interface GoalFlowRow {
  date: string;
  type: string;
  amount: number;
  source_goal_id: string | null;
  target_goal_id: string | null;
}

export interface CumulativeSavingsData {
  labels: string[];
  allocations: {
    id: string;
    name: string;
    series: number[];
  }[];
  totalSeries: number[];
}

export function computeCumulativeSavingsSeries(
  rows: GoalFlowRow[],
  goals: GoalWithBalance[],
  slots: MonthSlot[]
): CumulativeSavingsData {
  const goalNames = new Map(goals.map((g) => [g.id, g.name]));
  const running = new Map<string, number>();

  // Sort transactions chronologically
  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));

  const perGoalSeries = new Map<string, number[]>();
  for (const g of goals) {
    perGoalSeries.set(g.id, []);
    running.set(g.id, 0);
  }

  let cursor = 0;
  const totalSeries: number[] = [];

  for (const slot of slots) {
    // Last day of slot month in YYYY-MM-DD (using 31 works safely for lexicographical YYYY-MM-DD compare)
    const cutoff = `${slot.key}-31`;

    while (cursor < sorted.length && sorted[cursor].date <= cutoff) {
      const tx = sorted[cursor];
      if (
        tx.target_goal_id &&
        [
          "opening_balance",
          "saving_deposit",
          "reallocate",
          "investment_return",
          "transfer",
        ].includes(tx.type)
      ) {
        running.set(
          tx.target_goal_id,
          (running.get(tx.target_goal_id) ?? 0) + Number(tx.amount)
        );
      }
      if (
        tx.source_goal_id &&
        ["expense_from_saving", "reallocate", "transfer"].includes(tx.type)
      ) {
        running.set(
          tx.source_goal_id,
          (running.get(tx.source_goal_id) ?? 0) - Number(tx.amount)
        );
      }
      cursor++;
    }

    let monthTotal = 0;
    for (const g of goals) {
      const val = Math.max(0, running.get(g.id) ?? 0);
      perGoalSeries.get(g.id)!.push(val);
      monthTotal += val;
    }
    totalSeries.push(monthTotal);
  }

  // Keep allocations that have > 0 in at least one month, ordered by latest value DESC
  const allocations = Array.from(perGoalSeries.entries())
    .map(([id, series]) => ({
      id,
      name: goalNames.get(id) ?? "Lainnya",
      series,
    }))
    .filter((a) => a.series.some((v) => v > 0))
    .sort(
      (a, b) =>
        (b.series[b.series.length - 1] ?? 0) -
        (a.series[a.series.length - 1] ?? 0)
    );

  return {
    labels: slots.map((s) => s.label),
    allocations,
    totalSeries,
  };
}

export interface ExpenseTrendData {
  labels: string[];
  totalSeries: number[];
  categories: {
    id: string;
    name: string;
    series: number[];
  }[];
}

export function computeExpenseTrendData(
  monthlySummaries: CategoryItem[][],
  slots: MonthSlot[]
): ExpenseTrendData {
  const catMap = new Map<string, { id: string; name: string; series: number[] }>();
  const totalSeries: number[] = new Array(slots.length).fill(0);

  monthlySummaries.forEach((cats, monthIdx) => {
    for (const c of cats) {
      if (c.type !== "expense") continue;
      const spent = Number(c.spent ?? 0);
      totalSeries[monthIdx] += spent;
      let entry = catMap.get(c.id);
      if (!entry) {
        entry = {
          id: c.id,
          name: c.name,
          series: new Array(slots.length).fill(0),
        };
        catMap.set(c.id, entry);
      }
      entry.series[monthIdx] = spent;
    }
  });

  const categories = Array.from(catMap.values())
    .filter((c) => c.series.some((v) => v > 0))
    .sort((a, b) => {
      const sumB = b.series.reduce((s, v) => s + v, 0);
      const sumA = a.series.reduce((s, v) => s + v, 0);
      return sumB - sumA;
    });

  return {
    labels: slots.map((s) => s.label),
    totalSeries,
    categories,
  };
}
