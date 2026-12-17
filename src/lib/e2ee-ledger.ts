import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  AccountType,
  AccountWithBalance,
  CategoryItem,
  CategoryType,
  DashboardSummary,
  ExecutedScheduleNotice,
  GoalWithBalance,
  HouseholdMember,
  InstitutionType,
  MonthlySeriesPoint,
  RecentTransactionItem,
  SavingUsageStatus,
  ScheduledTransactionItem,
  TopCategoryItem,
  TransactionType,
} from "@/types/database";
import { isEncryptedText } from "@/lib/crypto";

export interface RawAccount {
  id: string;
  name: string;
  type: AccountType;
  institution_type: InstitutionType;
  color: string;
  is_archived: boolean;
}

export interface RawGoal {
  id: string;
  name: string;
  target_amount: number;
  monthly_target: number;
  is_archived: boolean;
}

export interface RawCategory {
  id: string;
  name: string;
  type: CategoryType;
  monthly_budget: number;
  is_system: boolean;
  is_archived: boolean;
}

export interface RawReconciliation {
  checked_at: string;
  difference: number;
  account_id: string;
}

export interface DecryptedLedgerTx {
  id: string;
  date: string;
  type: TransactionType;
  amount: number;
  amount_enc: string | null;
  category_id: string | null;
  source_account_id: string | null;
  target_account_id: string | null;
  source_goal_id: string | null;
  target_goal_id: string | null;
  saving_usage_status: SavingUsageStatus | null;
  actor_member_id: string | null;
  actor: string | null;
  description: string;
  notes: string | null;
  created_at: string;
}

export interface GoalAccountMatrixRow {
  goal_id: string;
  goal_name: string;
  account_id: string;
  account_name: string;
  amount: number;
}

export interface ExpenseTrendData {
  labels: string[];
  totalSeries: number[];
  categories: { id: string; name: string; series: number[] }[];
}

const INFLOW_ACCOUNT_TYPES = new Set<TransactionType>([
  "opening_balance",
  "income",
  "saving_deposit",
  "transfer",
  "investment_return",
  "balance_adjustment",
]);

const OUTFLOW_ACCOUNT_TYPES = new Set<TransactionType>([
  "expense",
  "expense_from_saving",
  "saving_deposit",
  "transfer",
  "balance_adjustment",
]);

const INFLOW_GOAL_TYPES = new Set<TransactionType>([
  "opening_balance",
  "saving_deposit",
  "reallocate",
  "investment_return",
  "transfer",
]);

const OUTFLOW_GOAL_TYPES = new Set<TransactionType>([
  "expense_from_saving",
  "reallocate",
  "transfer",
]);

const BUDGET_TYPES = new Set<TransactionType>([
  "income",
  "expense",
  "expense_from_saving",
]);

const SHORT_EN_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const SHORT_ID_MONTHS = [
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
];

function parseDateYM(iso: string): { year: number; month: number } {
  const y = Number(iso.slice(0, 4));
  const m = Number(iso.slice(5, 7));
  return { year: y, month: m };
}

function addMonthsYM(
  year: number,
  month: number,
  delta: number
): { year: number; month: number } {
  const total = year * 12 + (month - 1) + delta;
  const nextY = Math.floor(total / 12);
  const nextM = ((total % 12) + 12) % 12 + 1;
  return { year: nextY, month: nextM };
}

function formatMonYY(year: number, month: number): string {
  const mLabel = SHORT_EN_MONTHS[month - 1] ?? "Jan";
  return `${mLabel} ${String(year).slice(-2)}`;
}

function addDaysISO(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function addOneMonthISO(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const targetMonth = m; // 0-indexed next month = m
  const lastDayOfTarget = new Date(Date.UTC(y, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(d, lastDayOfTarget);
  const dt = new Date(Date.UTC(y, targetMonth, clampedDay));
  return dt.toISOString().slice(0, 10);
}

export async function fetchAllDecryptedTransactions(
  supabase: SupabaseClient,
  householdId: string,
  decryptAmount: (amount: number, amountEnc?: string | null) => Promise<number>
): Promise<DecryptedLedgerTx[]> {
  const PAGE_SIZE = 1000;
  const rawRows: DecryptedLedgerTx[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from("transactions")
      .select(
        "id, date, type, amount, amount_enc, category_id, source_account_id, target_account_id, source_goal_id, target_goal_id, saving_usage_status, actor_member_id, actor, description, notes, created_at"
      )
      .eq("household_id", householdId)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .range(from, from + PAGE_SIZE - 1);

    if (error || !data) break;
    rawRows.push(...(data as DecryptedLedgerTx[]));
    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  return Promise.all(
    rawRows.map(async (row) => {
      if (!row.amount_enc || !isEncryptedText(row.amount_enc)) {
        return { ...row, amount: Number(row.amount || 0) };
      }
      const decrypted = await decryptAmount(row.amount, row.amount_enc);
      return { ...row, amount: decrypted };
    })
  );
}

export function computeAccountBalances(
  accounts: RawAccount[],
  txs: DecryptedLedgerTx[]
): AccountWithBalance[] {
  const balanceMap = new Map<string, number>();

  for (const tx of txs) {
    const amt = Number(tx.amount || 0);
    if (tx.target_account_id && INFLOW_ACCOUNT_TYPES.has(tx.type)) {
      balanceMap.set(
        tx.target_account_id,
        (balanceMap.get(tx.target_account_id) ?? 0) + amt
      );
    }
    if (tx.source_account_id && OUTFLOW_ACCOUNT_TYPES.has(tx.type)) {
      balanceMap.set(
        tx.source_account_id,
        (balanceMap.get(tx.source_account_id) ?? 0) - amt
      );
    }
  }

  return accounts
    .filter((a) => !a.is_archived)
    .map((a) => ({
      ...a,
      balance: balanceMap.get(a.id) ?? 0,
    }))
    .sort((a, b) => {
      if (a.type !== b.type) return a.type.localeCompare(b.type);
      return a.name.localeCompare(b.name);
    });
}

export function computeGoalBalances(
  goals: RawGoal[],
  txs: DecryptedLedgerTx[],
  year: number,
  month: number
): GoalWithBalance[] {
  const goalIn = new Map<string, number>();
  const goalOut = new Map<string, number>();
  const monthIn = new Map<string, number>();

  for (const tx of txs) {
    const amt = Number(tx.amount || 0);
    if (tx.target_goal_id && INFLOW_GOAL_TYPES.has(tx.type)) {
      goalIn.set(
        tx.target_goal_id,
        (goalIn.get(tx.target_goal_id) ?? 0) + amt
      );
    }
    if (tx.source_goal_id && OUTFLOW_GOAL_TYPES.has(tx.type)) {
      goalOut.set(
        tx.source_goal_id,
        (goalOut.get(tx.source_goal_id) ?? 0) + amt
      );
    }
    if (tx.target_goal_id && tx.type === "saving_deposit") {
      const ym = parseDateYM(tx.date);
      if (ym.year === year && ym.month === month) {
        monthIn.set(
          tx.target_goal_id,
          (monthIn.get(tx.target_goal_id) ?? 0) + amt
        );
      }
    }
  }

  return goals
    .filter((g) => !g.is_archived)
    .map((g) => {
      const current_amount = (goalIn.get(g.id) ?? 0) - (goalOut.get(g.id) ?? 0);
      const saved_this_month = monthIn.get(g.id) ?? 0;
      const monthly_target = Number(g.monthly_target || 0);
      return {
        id: g.id,
        name: g.name,
        target_amount: Number(g.target_amount || 0),
        monthly_target,
        current_amount,
        saved_this_month,
        is_saved_this_month:
          saved_this_month >= monthly_target && monthly_target > 0,
      };
    })
    .sort((a, b) => {
      if (b.current_amount !== a.current_amount) {
        return b.current_amount - a.current_amount;
      }
      return a.name.localeCompare(b.name);
    });
}

export function computeGoalAccountMatrix(
  goals: RawGoal[],
  accounts: RawAccount[],
  txs: DecryptedLedgerTx[]
): GoalAccountMatrixRow[] {
  const goalNameById = new Map(goals.map((g) => [g.id, g.name]));
  const accNameById = new Map(accounts.map((a) => [a.id, a.name]));
  const totals = new Map<string, number>();

  for (const tx of txs) {
    const amt = Number(tx.amount || 0);
    if (
      tx.target_goal_id &&
      tx.target_account_id &&
      INFLOW_GOAL_TYPES.has(tx.type)
    ) {
      const k = `${tx.target_goal_id}:${tx.target_account_id}`;
      totals.set(k, (totals.get(k) ?? 0) + amt);
    }
    if (
      tx.source_goal_id &&
      tx.source_account_id &&
      OUTFLOW_GOAL_TYPES.has(tx.type)
    ) {
      const k = `${tx.source_goal_id}:${tx.source_account_id}`;
      totals.set(k, (totals.get(k) ?? 0) - amt);
    }
  }

  const rows: GoalAccountMatrixRow[] = [];
  for (const [key, amount] of totals.entries()) {
    if (amount === 0) continue;
    const [goal_id, account_id] = key.split(":");
    const goal_name = goalNameById.get(goal_id);
    const account_name = accNameById.get(account_id);
    if (!goal_name || !account_name) continue;
    rows.push({ goal_id, goal_name, account_id, account_name, amount });
  }

  return rows.sort((a, b) => {
    const gCmp = a.goal_name.localeCompare(b.goal_name);
    if (gCmp !== 0) return gCmp;
    return b.amount - a.amount;
  });
}

export function computeCategoryBudgetSummary(
  categories: RawCategory[],
  txs: DecryptedLedgerTx[],
  year: number,
  month: number
): CategoryItem[] {
  const spentMap = new Map<string, number>();

  for (const tx of txs) {
    if (!tx.category_id || !BUDGET_TYPES.has(tx.type)) continue;
    const ym = parseDateYM(tx.date);
    if (ym.year === year && ym.month === month) {
      spentMap.set(
        tx.category_id,
        (spentMap.get(tx.category_id) ?? 0) + Number(tx.amount || 0)
      );
    }
  }

  return categories
    .filter((c) => !c.is_archived)
    .map((c) => ({
      id: c.id,
      name: c.name,
      type: c.type,
      monthly_budget: Number(c.monthly_budget || 0),
      is_system: c.is_system,
      spent: spentMap.get(c.id) ?? 0,
    }))
    .sort((a, b) => {
      if (a.type !== b.type) return a.type.localeCompare(b.type);
      const sDiff = Number(b.spent || 0) - Number(a.spent || 0);
      if (sDiff !== 0) return sDiff;
      return a.name.localeCompare(b.name);
    });
}

export function computeExpenseTrend12Months(
  categories: RawCategory[],
  txs: DecryptedLedgerTx[],
  endYear: number,
  endMonth: number
): ExpenseTrendData {
  const months: { year: number; month: number; key: string; label: string }[] =
    [];
  for (let i = 11; i >= 0; i -= 1) {
    const ym = addMonthsYM(endYear, endMonth, -i);
    const key = `${ym.year}-${String(ym.month).padStart(2, "0")}`;
    const label = `${SHORT_ID_MONTHS[ym.month - 1]} ${String(ym.year).slice(-2)}`;
    months.push({ ...ym, key, label });
  }

  const monthIndex = new Map(months.map((m, idx) => [m.key, idx]));
  const catNameById = new Map(categories.map((c) => [c.id, c.name]));
  const totalSeries = new Array<number>(12).fill(0);
  const catSeriesMap = new Map<string, { name: string; series: number[] }>();

  for (const tx of txs) {
    if (tx.type !== "expense" && tx.type !== "expense_from_saving") continue;
    const key = tx.date.slice(0, 7);
    const idx = monthIndex.get(key);
    if (idx === undefined) continue;
    const amt = Number(tx.amount || 0);
    totalSeries[idx] += amt;

    const cid = tx.category_id ?? "uncategorized";
    const cname = tx.category_id
      ? catNameById.get(tx.category_id) ?? "Tanpa Kategori"
      : "Tanpa Kategori";
    let entry = catSeriesMap.get(cid);
    if (!entry) {
      entry = { name: cname, series: new Array<number>(12).fill(0) };
      catSeriesMap.set(cid, entry);
    }
    entry.series[idx] += amt;
  }

  const sortedCategories = Array.from(catSeriesMap.entries())
    .map(([id, val]) => ({ id, name: val.name, series: val.series }))
    .sort(
      (a, b) =>
        b.series.reduce((s, n) => s + n, 0) -
        a.series.reduce((s, n) => s + n, 0)
    );

  return {
    labels: months.map((m) => m.label),
    totalSeries,
    categories: sortedCategories,
  };
}

export function computeDashboardSummary({
  accounts,
  goals,
  categories,
  members,
  lastRecon,
  txs,
  year,
  month,
  monthsRange,
}: {
  accounts: RawAccount[];
  goals: RawGoal[];
  categories: RawCategory[];
  members: HouseholdMember[];
  lastRecon: RawReconciliation | null;
  txs: DecryptedLedgerTx[];
  year: number;
  month: number;
  monthsRange: number;
}): DashboardSummary {
  const accountBalances = computeAccountBalances(accounts, txs);
  const total_freespace = accountBalances
    .filter((a) => a.type === "freespace")
    .reduce((s, a) => s + a.balance, 0);
  const total_saving = accountBalances
    .filter((a) => a.type === "saving")
    .reduce((s, a) => s + a.balance, 0);

  const goalBalances = computeGoalBalances(goals, txs, year, month);
  const total_monthly_budget = categories
    .filter((c) => !c.is_archived && c.type === "expense")
    .reduce((s, c) => s + Number(c.monthly_budget || 0), 0);

  const prevYM = addMonthsYM(year, month, -1);

  let month_income = 0;
  let prev_month_income = 0;
  let month_expense_freespace = 0;
  let month_expense_saving = 0;
  let prev_month_expense = 0;
  let month_saving = 0;
  let prev_month_saving = 0;

  // Build monthly series buckets
  const rangeCount = Math.max(monthsRange, 1);
  const seriesBuckets: MonthlySeriesPoint[] = [];
  const seriesMap = new Map<string, MonthlySeriesPoint>();
  for (let i = rangeCount - 1; i >= 0; i -= 1) {
    const ym = addMonthsYM(year, month, -i);
    const point: MonthlySeriesPoint = {
      year: ym.year,
      month: ym.month,
      label: formatMonYY(ym.year, ym.month),
      income: 0,
      expense: 0,
      saving: 0,
    };
    seriesBuckets.push(point);
    seriesMap.set(`${ym.year}-${String(ym.month).padStart(2, "0")}`, point);
  }

  // Top categories accumulator
  const catById = new Map(categories.map((c) => [c.id, c]));
  const topCatMap = new Map<string, TopCategoryItem>();

  for (const tx of txs) {
    const amt = Number(tx.amount || 0);
    const ym = parseDateYM(tx.date);
    const isCur = ym.year === year && ym.month === month;
    const isPrev = ym.year === prevYM.year && ym.month === prevYM.month;

    if (isCur) {
      if (tx.type === "income") month_income += amt;
      else if (tx.type === "expense") month_expense_freespace += amt;
      else if (tx.type === "expense_from_saving") month_expense_saving += amt;
      else if (tx.type === "saving_deposit") month_saving += amt;

      if (tx.type === "expense" || tx.type === "expense_from_saving") {
        const key = tx.category_id ?? "__none__";
        const cat = tx.category_id ? catById.get(tx.category_id) : null;
        const existing = topCatMap.get(key);
        if (existing) {
          existing.amount += amt;
        } else {
          topCatMap.set(key, {
            category_id: cat?.id ?? null,
            name: cat?.name ?? "Tanpa Kategori",
            amount: amt,
            budget: Number(cat?.monthly_budget || 0),
          });
        }
      }
    } else if (isPrev) {
      if (tx.type === "income") prev_month_income += amt;
      else if (tx.type === "expense" || tx.type === "expense_from_saving")
        prev_month_expense += amt;
      else if (tx.type === "saving_deposit") prev_month_saving += amt;
    }

    const bucket = seriesMap.get(tx.date.slice(0, 7));
    if (bucket) {
      if (tx.type === "income") bucket.income += amt;
      else if (tx.type === "expense" || tx.type === "expense_from_saving")
        bucket.expense += amt;
      else if (tx.type === "saving_deposit") bucket.saving += amt;
    }
  }

  const top_categories = Array.from(topCatMap.values())
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 6);

  const accNameById = new Map(accounts.map((a) => [a.id, a.name]));
  const goalNameById = new Map(goals.map((g) => [g.id, g.name]));
  const memberNameById = new Map(members.map((m) => [m.id, m.display_name]));

  const recent_transactions: RecentTransactionItem[] = txs
    .slice(0, 7)
    .map((t) => ({
      id: t.id,
      date: t.date,
      type: t.type,
      amount: t.amount,
      description: t.description,
      actor:
        (t.actor_member_id ? memberNameById.get(t.actor_member_id) : null) ||
        t.actor ||
        "Anggota",
      category_name: t.category_id
        ? catById.get(t.category_id)?.name ?? null
        : null,
      source_account_name: t.source_account_id
        ? accNameById.get(t.source_account_id) ?? null
        : null,
      target_account_name: t.target_account_id
        ? accNameById.get(t.target_account_id) ?? null
        : null,
      source_goal_name: t.source_goal_id
        ? goalNameById.get(t.source_goal_id) ?? null
        : null,
      target_goal_name: t.target_goal_id
        ? goalNameById.get(t.target_goal_id) ?? null
        : null,
      saving_usage_status: t.saving_usage_status,
    }));

  const last_reconciliation = lastRecon
    ? {
        checked_at: lastRecon.checked_at,
        difference: Number(lastRecon.difference || 0),
        account_name: accNameById.get(lastRecon.account_id) ?? "Wadah",
      }
    : null;

  return {
    total_balance: total_freespace + total_saving,
    total_freespace,
    total_saving,
    total_monthly_budget,
    month_income,
    prev_month_income,
    month_expense: month_expense_freespace + month_expense_saving,
    month_expense_freespace,
    month_expense_saving,
    prev_month_expense,
    month_saving,
    prev_month_saving,
    accounts: accountBalances,
    goals: goalBalances,
    monthly_series: seriesBuckets,
    top_categories,
    recent_transactions,
    last_reconciliation,
  };
}

/**
 * Client-side runner for E2EE scheduled transactions (`amount_enc IS NOT NULL`).
 * Runs income schedules first, verifies live decrypted balance before deducting,
 * inserts encrypted transactions, and advances `next_run_date`.
 */
export async function runDueEncryptedSchedulesClient({
  supabase,
  householdId,
  todayISO,
  schedules,
  accounts,
  txs,
  encryptAmount,
  decryptAmount,
  encryptField,
}: {
  supabase: SupabaseClient;
  householdId: string;
  todayISO: string;
  schedules: ScheduledTransactionItem[];
  accounts: RawAccount[];
  txs: DecryptedLedgerTx[];
  encryptAmount: (
    amount: number
  ) => Promise<{ amount: number; amount_enc: string | null }>;
  decryptAmount: (amount: number, amountEnc?: string | null) => Promise<number>;
  encryptField: (plain: string) => Promise<string>;
}): Promise<ExecutedScheduleNotice[]> {
  const dueEncrypted = schedules
    .filter(
      (s) =>
        s.is_active &&
        s.next_run_date <= todayISO &&
        Boolean(s.amount_enc && isEncryptedText(s.amount_enc))
    )
    .sort((a, b) => {
      const aInc = a.tx_type === "income" ? 0 : 1;
      const bInc = b.tx_type === "income" ? 0 : 1;
      if (aInc !== bInc) return aInc - bInc;
      return a.next_run_date.localeCompare(b.next_run_date);
    });

  if (dueEncrypted.length === 0) return [];

  // Running account balances map
  const balanceMap = new Map<string, number>();
  for (const acc of computeAccountBalances(accounts, txs)) {
    balanceMap.set(acc.id, acc.balance);
  }

  const executed: ExecutedScheduleNotice[] = [];

  for (const sched of dueEncrypted) {
    const amt = await decryptAmount(sched.amount, sched.amount_enc);
    if (amt <= 0) continue;

    let runDate = sched.next_run_date;
    let stillActive = true;
    let guard = 0;
    let ranCount = 0;
    let lastRanDate = sched.last_run_date;

    while (stillActive && runDate <= todayISO && guard < 36) {
      guard += 1;

      if (sched.end_date && runDate > sched.end_date) {
        stillActive = false;
        break;
      }

      const needsBalanceCheck =
        Boolean(sched.source_account_id) &&
        (sched.tx_type === "expense" ||
          sched.tx_type === "expense_from_saving" ||
          sched.tx_type === "saving_deposit" ||
          sched.tx_type === "transfer");

      if (needsBalanceCheck && sched.source_account_id) {
        const avail = balanceMap.get(sched.source_account_id) ?? 0;
        if (avail < amt) {
          break;
        }
      }

      const encAmt = await encryptAmount(amt);
      const notesVal = sched.notes?.trim()
        ? sched.notes
        : await encryptField("Transaksi terjadwal otomatis");

      const { error: insErr } = await supabase.from("transactions").insert({
        household_id: householdId,
        date: runDate,
        type: sched.tx_type,
        amount: encAmt.amount,
        amount_enc: encAmt.amount_enc,
        category_id: sched.category_id,
        source_account_id: sched.source_account_id,
        target_account_id: sched.target_account_id,
        source_goal_id: sched.source_goal_id,
        target_goal_id: sched.target_goal_id,
        saving_usage_status: sched.saving_usage_status,
        actor_member_id: sched.actor_member_id,
        actor: sched.actor,
        description: sched.description,
        notes: notesVal,
      });

      if (insErr) break;

      // Update running balances in memory
      if (sched.target_account_id) {
        balanceMap.set(
          sched.target_account_id,
          (balanceMap.get(sched.target_account_id) ?? 0) + amt
        );
      }
      if (sched.source_account_id) {
        balanceMap.set(
          sched.source_account_id,
          (balanceMap.get(sched.source_account_id) ?? 0) - amt
        );
      }

      ranCount += 1;
      lastRanDate = runDate;
      executed.push({
        id: sched.id,
        description: sched.description,
        amount: amt,
        tx_type: sched.tx_type,
        run_date: runDate,
      });

      let nextDate = runDate;
      if (sched.frequency === "once") {
        stillActive = false;
      } else if (sched.frequency === "weekly") {
        nextDate = addDaysISO(runDate, 7);
      } else {
        nextDate = addOneMonthISO(runDate);
      }

      if (sched.end_date && nextDate > sched.end_date) {
        stillActive = false;
      }

      runDate = nextDate;
    }

    if (ranCount > 0 || !stillActive) {
      await supabase
        .from("scheduled_transactions")
        .update({
          last_run_date: lastRanDate,
          next_run_date: runDate,
          is_active: stillActive,
        })
        .eq("id", sched.id);
    }
  }

  return executed;
}
