"use client";

import * as React from "react";
import Link from "next/link";
import {
  MdAccessTime,
  MdAccountBalanceWallet,
  MdAdd,
  MdAutoAwesome,
  MdBalance,
  MdCheckCircle,
  MdNorthEast,
  MdRadioButtonUnchecked,
  MdRefresh,
  MdSavings,
  MdSouthWest,
} from "react-icons/md";
import { createClient } from "@/lib/supabase/client";
import {
  markPageSynced,
  needsLedgerSync,
  subscribeLedgerMutations,
} from "@/lib/mutation-sync";
import { DecryptedText } from "@/components/crypto/crypto-provider";
import { useE2eeLedger } from "@/components/crypto/e2ee-ledger-provider";
import {
  calcDeltaPercent,
  cn,
  estimateMonthsRemaining,
  formatIDR,
  MONTHS_ID,
  TX_TYPE_LABELS,
} from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, Skeleton } from "@/components/ui/primitives";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ShadcnSelect,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { CashflowChart } from "@/components/dashboard/cashflow-chart";
import { SavingAccountsDonutChart } from "@/components/dashboard/saving-accounts-donut-chart";
import { SavingCumulativeChart } from "@/components/dashboard/saving-cumulative-chart";
import { ExpenseTrendChart } from "@/components/dashboard/expense-trend-chart";
import {
  buildLast12Months,
  computeCumulativeSavingsSeries,
  computeExpenseTrendData,
  type CumulativeSavingsData,
  type ExpenseTrendData,
  type GoalFlowRow,
} from "@/lib/analytics";
import {
  QuickAddModal,
  type QuickAddTab,
} from "@/components/transactions/quick-add-modal";
import type {
  CategoryItem,
  DashboardSummary,
  HouseholdMember,
  TopCategoryItem,
} from "@/types/database";

interface GoalAccountMatrixRow {
  goal_id: string;
  goal_name: string;
  account_id: string;
  account_name: string;
  amount: number;
}

const SAVING_ACCOUNT_COLORS = [
  "#7CB518", // Bibit / Primary saving (Leaf green)
  "#EAB308", // Emas (Gold amber)
  "#3B82F6", // Bank tabungan (Blue)
  "#E07A47", // Terracotta
  "#14B8A6", // Teal
  "#8B5CF6", // Violet
];

interface DashboardClientProps {
  householdId: string;
  currentMember: HouseholdMember | null;
  members: HouseholdMember[];
  initialSummary: DashboardSummary | null;
  initialTopCategories: TopCategoryItem[];
  initialCategories: CategoryItem[];
  initialCumulativeSavings: CumulativeSavingsData;
  initialExpenseTrend: ExpenseTrendData;
  initialGoalMatrix: GoalAccountMatrixRow[];
  initialYear: number;
  initialMonth: number;
}

export function DashboardClient({
  householdId,
  currentMember,
  members,
  initialSummary,
  initialTopCategories,
  initialCategories,
  initialCumulativeSavings,
  initialExpenseTrend,
  initialGoalMatrix,
  initialYear,
  initialMonth,
}: DashboardClientProps) {
  const ledger = useE2eeLedger();
  const useClientLedger = Boolean(ledger?.enabled && ledger.ready);
  const [year, setYear] = React.useState(initialYear);
  // 0 = Setahun Penuh, 1..12 = Januari..Desember
  const [month, setMonth] = React.useState(initialMonth);
  const [rangeMonths, setRangeMonths] = React.useState<6 | 12>(6);
  const [serverSummary, setSummary] = React.useState<DashboardSummary | null>(initialSummary);
  const [serverExpenseCategories, setExpenseCategories] =
    React.useState<TopCategoryItem[]>(initialTopCategories);
  const [serverCumulativeSavings, setCumulativeSavings] =
    React.useState<CumulativeSavingsData>(initialCumulativeSavings);
  const [serverGoalMatrix, setGoalMatrix] =
    React.useState<GoalAccountMatrixRow[]>(initialGoalMatrix);
  const [savingFilterGoalId, setSavingFilterGoalId] = React.useState<string>("all");
  const [serverExpenseTrend, setExpenseTrend] =
    React.useState<ExpenseTrendData>(initialExpenseTrend);
  const [trendCategoryId, setTrendCategoryId] = React.useState<string>("all");
  const [serverLoading, setLoading] = React.useState(!initialSummary);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const [quickOpen, setQuickOpen] = React.useState(false);
  const [quickTab, setQuickTab] = React.useState<QuickAddTab>("expense");

  const isFullYear = month === 0;

  const fetchSummary = React.useCallback(
    async (y: number, m: number, range: 6 | 12, silent = false) => {
      if (ledger?.enabled) return;
      if (!silent) setLoading(true);
      setErrorMsg(null);
      try {
        const supabase = createClient();
        const endMonthFor12 = m === 0 ? 12 : m;
        const slots12 = buildLast12Months(y, endMonthFor12);

        const [sumRes, goalFlowsRes, matrixRes, ...monthlyCatResults] = await Promise.all([
          supabase.rpc("get_dashboard_summary", {
            p_household_id: householdId,
            p_year: y,
            p_month: endMonthFor12,
            p_months_range: m === 0 ? 12 : range,
          }),
          supabase
            .from("transactions")
            .select("date, type, amount, source_goal_id, target_goal_id")
            .eq("household_id", householdId)
            .or("source_goal_id.not.is.null,target_goal_id.not.is.null"),
          supabase.rpc("get_goal_account_matrix", {
            p_household_id: householdId,
          }),
          ...slots12.map((s) =>
            supabase.rpc("get_category_budget_summary", {
              p_household_id: householdId,
              p_year: s.year,
              p_month: s.month,
            })
          ),
        ]);

        if (sumRes.error) throw new Error(sumRes.error.message);
        markPageSynced("dashboard");
        const raw = sumRes.data as DashboardSummary;
        const monthlySummaries = monthlyCatResults.map(
          (r) => (r.data ?? []) as CategoryItem[]
        );

        setGoalMatrix((matrixRes.data ?? []) as GoalAccountMatrixRow[]);

        setCumulativeSavings(
          computeCumulativeSavingsSeries(
            (goalFlowsRes.data ?? []) as GoalFlowRow[],
            raw.goals ?? [],
            slots12
          )
        );
        setExpenseTrend(computeExpenseTrendData(monthlySummaries, slots12));

        if (m === 0) {
          const yearIncome = raw.monthly_series.reduce((s, p) => s + p.income, 0);
          const yearExpense = raw.monthly_series.reduce((s, p) => s + p.expense, 0);
          const yearSaving = raw.monthly_series.reduce((s, p) => s + p.saving, 0);

          setSummary({
            ...raw,
            month_income: yearIncome,
            prev_month_income: 0,
            month_expense: yearExpense,
            month_expense_saving: 0,
            prev_month_expense: 0,
            month_saving: yearSaving,
            prev_month_saving: 0,
            total_monthly_budget: raw.total_monthly_budget * 12,
          });

          const catTotals = new Map<string, TopCategoryItem>();
          for (const cats of monthlySummaries) {
            for (const c of cats) {
              if (c.type !== "expense") continue;
              const spent = c.spent ?? 0;
              if (spent <= 0) continue;
              const prev = catTotals.get(c.id);
              if (prev) {
                prev.amount += spent;
              } else {
                catTotals.set(c.id, {
                  category_id: c.id,
                  name: c.name,
                  amount: spent,
                  budget: c.monthly_budget * 12,
                });
              }
            }
          }
          setExpenseCategories(
            Array.from(catTotals.values()).sort((a, b) => b.amount - a.amount)
          );
        } else {
          setSummary(raw);
          const currentCats = monthlySummaries[monthlySummaries.length - 1] ?? [];
          setExpenseCategories(
            currentCats
              .filter((c) => c.type === "expense" && (c.spent ?? 0) > 0)
              .sort((a, b) => (b.spent ?? 0) - (a.spent ?? 0))
              .map((c) => ({
                category_id: c.id,
                name: c.name,
                amount: c.spent ?? 0,
                budget: c.monthly_budget,
              }))
          );
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Gagal memuat ringkasan dashboard."
        );
      } finally {
        setLoading(false);
      }
    },
    [householdId, ledger?.enabled]
  );

  // When E2EE client-side ledger is active, compute entire Dashboard locally from decrypted transactions
  const clientComputed = React.useMemo(() => {
    if (!useClientLedger || !ledger) return null;
    const endMonthFor12 = month === 0 ? 12 : month;
    const slots12 = buildLast12Months(year, endMonthFor12);
    const raw = ledger.getDashboardSummary(
      year,
      endMonthFor12,
      month === 0 ? 12 : rangeMonths
    );
    const goalFlows: GoalFlowRow[] = ledger.transactions
      .filter((t) => Boolean(t.source_goal_id || t.target_goal_id))
      .map((t) => ({
        date: t.date,
        type: t.type,
        amount: t.amount,
        source_goal_id: t.source_goal_id,
        target_goal_id: t.target_goal_id,
      }));
    const monthlySummaries = slots12.map((s) =>
      ledger.getCategoriesForMonth(s.year, s.month)
    );

    const nextCumulativeSavings = computeCumulativeSavingsSeries(
      goalFlows,
      raw.goals ?? [],
      slots12
    );
    const nextExpenseTrend = computeExpenseTrendData(monthlySummaries, slots12);

    if (month === 0) {
      const yearIncome = raw.monthly_series.reduce((s, p) => s + p.income, 0);
      const yearExpense = raw.monthly_series.reduce((s, p) => s + p.expense, 0);
      const yearSaving = raw.monthly_series.reduce((s, p) => s + p.saving, 0);

      const catTotals = new Map<string, TopCategoryItem>();
      for (const cats of monthlySummaries) {
        for (const c of cats) {
          if (c.type !== "expense") continue;
          const spent = c.spent ?? 0;
          if (spent <= 0) continue;
          const prev = catTotals.get(c.id);
          if (prev) {
            prev.amount += spent;
          } else {
            catTotals.set(c.id, {
              category_id: c.id,
              name: c.name,
              amount: spent,
              budget: c.monthly_budget * 12,
            });
          }
        }
      }

      return {
        summary: {
          ...raw,
          month_income: yearIncome,
          prev_month_income: 0,
          month_expense: yearExpense,
          month_expense_saving: 0,
          prev_month_expense: 0,
          month_saving: yearSaving,
          prev_month_saving: 0,
          total_monthly_budget: raw.total_monthly_budget * 12,
        } as DashboardSummary,
        goalMatrix: ledger.goalAccountMatrix,
        cumulativeSavings: nextCumulativeSavings,
        expenseTrend: nextExpenseTrend,
        expenseCategories: Array.from(catTotals.values()).sort(
          (a, b) => b.amount - a.amount
        ),
      };
    }

    const currentCats = monthlySummaries[monthlySummaries.length - 1] ?? [];
    return {
      summary: raw,
      goalMatrix: ledger.goalAccountMatrix,
      cumulativeSavings: nextCumulativeSavings,
      expenseTrend: nextExpenseTrend,
      expenseCategories: currentCats
        .filter((c) => c.type === "expense" && (c.spent ?? 0) > 0)
        .sort((a, b) => (b.spent ?? 0) - (a.spent ?? 0))
        .map((c) => ({
          category_id: c.id,
          name: c.name,
          amount: c.spent ?? 0,
          budget: c.monthly_budget,
        })),
    };
  }, [useClientLedger, ledger, year, month, rangeMonths]);

  const summary = clientComputed ? clientComputed.summary : serverSummary;
  const expenseCategories = clientComputed
    ? clientComputed.expenseCategories
    : serverExpenseCategories;
  const cumulativeSavings = clientComputed
    ? clientComputed.cumulativeSavings
    : serverCumulativeSavings;
  const goalMatrix = clientComputed ? clientComputed.goalMatrix : serverGoalMatrix;
  const expenseTrend = clientComputed
    ? clientComputed.expenseTrend
    : serverExpenseTrend;
  const loading = clientComputed ? false : serverLoading;

  // Sync Dashboard state during render whenever router.refresh() delivers fresh Server Component props
  // (e.g. after mobile + FAB, another tab, Realtime push from another device, or route refresh).
  const [prevInitialSummary, setPrevInitialSummary] = React.useState(initialSummary);
  if (prevInitialSummary !== initialSummary) {
    setPrevInitialSummary(initialSummary);
    if (year === initialYear && month === initialMonth && rangeMonths === 6) {
      setSummary(initialSummary);
      setExpenseCategories(initialTopCategories);
      setCumulativeSavings(initialCumulativeSavings);
      setExpenseTrend(initialExpenseTrend);
      setGoalMatrix(initialGoalMatrix);
    }
  }

  const prevSyncedSummaryRef = React.useRef(initialSummary);
  React.useEffect(() => {
    if (prevSyncedSummaryRef.current === initialSummary) return;
    prevSyncedSummaryRef.current = initialSummary;
    if (year === initialYear && month === initialMonth && rangeMonths === 6) {
      markPageSynced("dashboard");
    }
  }, [initialSummary, year, month, rangeMonths, initialYear, initialMonth]);

  React.useEffect(() => {
    if (!needsLedgerSync("dashboard")) return;
    markPageSynced("dashboard");
    void Promise.resolve().then(() => {
      void fetchSummary(year, month, rangeMonths, true);
    });
  }, [fetchSummary, year, month, rangeMonths]);

  // If user is viewing a custom period/range (e.g. Setahun Penuh or a past month),
  // refetch via RPC when any live mutation happens since Server Component only renders the default month.
  React.useEffect(() => {
    return subscribeLedgerMutations(() => {
      if (year !== initialYear || month !== initialMonth || rangeMonths !== 6) {
        void fetchSummary(year, month, rangeMonths, true);
      }
    });
  }, [fetchSummary, year, month, rangeMonths, initialYear, initialMonth]);

  const handlePeriodChange = (nextYear: number, nextMonth: number, nextRange = rangeMonths) => {
    const effectiveRange: 6 | 12 = nextMonth === 0 ? 12 : nextRange;
    setYear(nextYear);
    setMonth(nextMonth);
    setRangeMonths(effectiveRange);
    fetchSummary(nextYear, nextMonth, effectiveRange);
  };

  const openQuickAdd = (tab: QuickAddTab) => {
    setQuickTab(tab);
    setQuickOpen(true);
  };

  const incomeDelta =
    summary && !isFullYear
      ? calcDeltaPercent(summary.month_income, summary.prev_month_income)
      : null;
  const expenseDelta =
    summary && !isFullYear
      ? calcDeltaPercent(summary.month_expense, summary.prev_month_expense)
      : null;
  const savingDelta =
    summary && !isFullYear
      ? calcDeltaPercent(summary.month_saving, summary.prev_month_saving)
      : null;

  const freespaceAccounts = React.useMemo(
    () => (summary?.accounts ?? []).filter((a) => a.type === "freespace"),
    [summary]
  );

  const periodLabel = isFullYear
    ? `Setahun Penuh ${year}`
    : `${MONTHS_ID[month - 1]} ${year}`;

  return (
    <div className="space-y-5">
      {/* Header + Period Picker + Primary Actions (Seamless Mobile & Desktop) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Ringkasan Neraca
          </h1>
          <p className="text-xs text-[var(--text-muted)]">Periode {periodLabel}</p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
          <div className="flex items-center gap-2">
            <ShadcnSelect
              value={String(month)}
              onValueChange={(v) => handlePeriodChange(year, Number(v))}
            >
              <SelectTrigger aria-label="Pilih bulan" className="flex-1 sm:flex-none sm:w-[152px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">Setahun Penuh</SelectItem>
                {MONTHS_ID.map((mName, idx) => (
                  <SelectItem key={mName} value={String(idx + 1)}>
                    {mName}
                  </SelectItem>
                ))}
              </SelectContent>
            </ShadcnSelect>

            <ShadcnSelect
              value={String(year)}
              onValueChange={(v) => handlePeriodChange(Number(v), month)}
            >
              <SelectTrigger aria-label="Pilih tahun" className="w-[88px] sm:w-[94px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[2024, 2025, 2026, 2027].map((y) => (
                  <SelectItem key={y} value={String(y)}>
                    {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </ShadcnSelect>

            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => fetchSummary(year, month, rangeMonths)}
              aria-label="Muat ulang data"
              title="Muat ulang"
              className="shrink-0"
            >
              <MdRefresh
                className={cn("h-4 w-4", loading && "animate-spin")}
                aria-hidden="true"
              />
            </Button>
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-2">
            <Button asChild variant="outline" className="w-full sm:w-auto">
              <Link href="/wadah">
                <MdBalance className="h-4 w-4" aria-hidden="true" />
                Cek Balance
              </Link>
            </Button>

            <Button asChild variant="outline" className="w-full sm:w-auto">
              <Link href="/transaksi/bulk">
                <MdAutoAwesome className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
                Catat AI
              </Link>
            </Button>

            <Button
              type="button"
              onClick={() => openQuickAdd("expense")}
              className="col-span-2 sm:col-span-1 w-full sm:w-auto"
            >
              <MdAdd className="h-4 w-4" aria-hidden="true" />
              Catat Transaksi
            </Button>
          </div>
        </div>
      </div>

      {errorMsg ? (
        <Card className="border-[var(--danger-border)] bg-[var(--danger-tint)]">
          <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm text-[var(--danger-text)]">{errorMsg}</p>
            <Button
              type="button"
              variant="outline"
              onClick={() => fetchSummary(year, month, rangeMonths)}
            >
              Coba Lagi
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {loading && !summary ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3.5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-28 rounded-2xl" />
            ))}
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <Skeleton className="xl:col-span-8 h-[340px] rounded-2xl" />
            <Skeleton className="xl:col-span-4 h-[340px] rounded-2xl" />
          </div>
        </div>
      ) : summary ? (
        <>
          {/* ROW 1: 5 Solid-Tinted KPI Cards (Mobile Hero Wallet + 2x2 Grid | Desktop 5-Column) */}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-2.5 sm:gap-3.5">
            {/* 1. Freespace (Leaf Green — Hero full-width on Mobile) */}
            <Card className="col-span-2 md:col-span-1 min-w-0 bg-[#CFE8AE] dark:bg-[#1E3814] border-[#8CC34B] dark:border-[#4D7C0F]">
              <CardContent className="p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#365314] dark:text-[#BEF264] truncate">
                    Freespace
                  </span>
                  <MdAccountBalanceWallet className="h-4 w-4 text-[#365314] dark:text-[#BEF264] shrink-0" aria-hidden="true" />
                </div>
                <p className="font-display text-2xl sm:text-lg 2xl:text-xl font-bold text-[#161916] dark:text-[#F2F5F0] tabular-nums truncate">
                  {formatIDR(summary.total_freespace)}
                </p>
                <p className="text-[11px] text-[#3F5328] dark:text-[#C5D8B8] truncate">
                  Siap dibelanjakan ({freespaceAccounts.length} wadah)
                </p>
              </CardContent>
            </Card>

            {/* 2. Total Tabungan (Warm Amber) */}
            <Card className="min-w-0 bg-[#FDE08D] dark:bg-[#3D2E0D] border-[#EAB308] dark:border-[#8A6414]">
              <CardContent className="p-3.5 sm:p-4 space-y-1 sm:space-y-1.5">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[11px] sm:text-xs font-semibold text-[#713F12] dark:text-[#FDE047] truncate">
                    Total Tabungan
                  </span>
                  <MdSavings className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#713F12] dark:text-[#FDE047] shrink-0" aria-hidden="true" />
                </div>
                <p className="font-display text-base sm:text-lg 2xl:text-xl font-bold text-[#161916] dark:text-[#F2F5F0] tabular-nums truncate">
                  {formatIDR(summary.total_saving)}
                </p>
                <p className="text-[10px] sm:text-[11px] text-[#6B4E16] dark:text-[#E5D4A1] truncate">
                  Akumulasi tabungan
                </p>
              </CardContent>
            </Card>

            {/* 3. Pendapatan (Emerald) */}
            <Card className="min-w-0 bg-[#A7F3D0] dark:bg-[#0F3D2B] border-[#34D399] dark:border-[#1E825A]">
              <CardContent className="p-3.5 sm:p-4 space-y-1 sm:space-y-1.5">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[11px] sm:text-xs font-semibold text-[#065F46] dark:text-[#6EE7B7] truncate">
                    Pendapatan
                  </span>
                  <MdSouthWest className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#065F46] dark:text-[#6EE7B7] shrink-0" aria-hidden="true" />
                </div>
                <p className="font-display text-base sm:text-lg 2xl:text-xl font-bold text-[#161916] dark:text-[#F2F5F0] tabular-nums truncate">
                  {formatIDR(summary.month_income)}
                </p>
                <p className="text-[10px] sm:text-[11px] text-[#065F46] dark:text-[#A7F3D0] truncate">
                  {incomeDelta !== null
                    ? `${incomeDelta >= 0 ? "+" : ""}${incomeDelta}% vs bln lalu`
                    : periodLabel}
                </p>
              </CardContent>
            </Card>

            {/* 4. Pengeluaran (Terracotta) */}
            <Card className="min-w-0 bg-[#FDBA9E] dark:bg-[#472213] border-[#F08A55] dark:border-[#9E4520]">
              <CardContent className="p-3.5 sm:p-4 space-y-1 sm:space-y-1.5">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[11px] sm:text-xs font-semibold text-[#9A3412] dark:text-[#FDBA74] truncate">
                    Pengeluaran
                  </span>
                  <MdNorthEast className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#9A3412] dark:text-[#FDBA74] shrink-0" aria-hidden="true" />
                </div>
                <p className="font-display text-base sm:text-lg 2xl:text-xl font-bold text-[#161916] dark:text-[#F2F5F0] tabular-nums truncate">
                  {formatIDR(summary.month_expense)}
                </p>
                <p className="text-[10px] sm:text-[11px] text-[#9A3412] dark:text-[#FED7AA] truncate">
                  {summary.month_expense_saving > 0
                    ? `Termasuk ${formatIDR(summary.month_expense_saving, true)} dr Tabungan`
                    : expenseDelta !== null
                      ? `${expenseDelta >= 0 ? "+" : ""}${expenseDelta}% vs bln lalu`
                      : periodLabel}
                </p>
              </CardContent>
            </Card>

            {/* 5. Nabung Periode Ini (Sky Blue) */}
            <Card className="min-w-0 md:col-span-2 xl:col-span-1 bg-[#BFDBFE] dark:bg-[#152E52] border-[#60A5FA] dark:border-[#2E5FA3]">
              <CardContent className="p-3.5 sm:p-4 space-y-1 sm:space-y-1.5">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[11px] sm:text-xs font-semibold text-[#1E40AF] dark:text-[#93C5FD] truncate">
                    {isFullYear ? `Nabung ${year}` : "Nabung Bulan Ini"}
                  </span>
                  <MdBalance className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#1E40AF] dark:text-[#93C5FD] shrink-0" aria-hidden="true" />
                </div>
                <p className="font-display text-base sm:text-lg 2xl:text-xl font-bold text-[#161916] dark:text-[#F2F5F0] tabular-nums truncate">
                  {formatIDR(summary.month_saving)}
                </p>
                <p className="text-[10px] sm:text-[11px] text-[#1E40AF] dark:text-[#BFDBFE] truncate">
                  {savingDelta !== null
                    ? `${savingDelta >= 0 ? "+" : ""}${savingDelta}% vs bln lalu`
                    : periodLabel}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* ROW 2: Chart Arus Kas (8) + Semua Wadah Freespace, Aksi Cepat & Tombol Cek Saldo (4) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <Card className="xl:col-span-8 min-w-0">
              <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
                <div>
                  <p className="text-xs font-medium text-[var(--text-muted)]">
                    Total Kekayaan Bersih (Tabungan + Freespace)
                  </p>
                  <p className="font-display text-3xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums mt-1">
                    {formatIDR(summary.total_balance)}
                  </p>
                </div>
                {!isFullYear ? (
                  <Tabs
                    value={String(rangeMonths)}
                    onValueChange={(v) =>
                      handlePeriodChange(year, month, Number(v) as 6 | 12)
                    }
                  >
                    <TabsList className="h-auto rounded-lg p-0.5">
                      {([6, 12] as const).map((r) => (
                        <TabsTrigger
                          key={r}
                          value={String(r)}
                          className="rounded-md px-2.5 py-1 text-xs"
                        >
                          {r}B
                        </TabsTrigger>
                      ))}
                    </TabsList>
                  </Tabs>
                ) : (
                  <Badge variant="neutral">Jan - Des {year}</Badge>
                )}
              </CardHeader>
              <CardContent>
                <CashflowChart series={summary.monthly_series} />
              </CardContent>
            </Card>

            {/* Right: Compact Recent Transactions (Deskripsi, Jenis Transaksi, Nominal) */}
            <Card className="xl:col-span-4 min-w-0 flex flex-col">
              <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
                <div>
                  <CardTitle>Transaksi Terakhir</CardTitle>
                  <CardDescription>Mutasi terbaru rumah tangga</CardDescription>
                </div>
                <Link
                  href="/transaksi"
                  className="text-xs font-medium text-[var(--accent-text)] hover:underline"
                >
                  Lihat Semua
                </Link>
              </CardHeader>
              <CardContent className="flex-1 flex flex-col">
                {summary.recent_transactions.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center py-8 text-center space-y-2">
                    <p className="text-xs text-[var(--text-muted)]">
                      Belum ada transaksi tercatat.
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => openQuickAdd("income")}
                    >
                      Catat Transaksi Pertama
                    </Button>
                  </div>
                ) : (
                  <ul className="divide-y divide-[var(--border-default)] rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)]/50 px-3 max-h-[300px] overflow-y-auto">
                    {summary.recent_transactions.map((tx) => {
                      const isPositive =
                        tx.type === "income" ||
                        tx.type === "opening_balance" ||
                        tx.type === "investment_return";
                      const isExpense =
                        tx.type === "expense" ||
                        tx.type === "expense_from_saving";
                      const typeVariant = isPositive
                        ? "income"
                        : isExpense
                          ? "expense"
                          : "saving";
                      return (
                        <li
                          key={tx.id}
                          className="py-2.5 flex items-center justify-between gap-2.5"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                              <DecryptedText value={tx.description} />
                            </p>
                            <Badge
                              variant={typeVariant}
                              className="text-[10px] px-1.5 py-0 font-medium"
                            >
                              {TX_TYPE_LABELS[tx.type] ?? tx.type}
                            </Badge>
                          </div>
                          <span
                            className={cn(
                              "text-xs font-semibold tabular-nums shrink-0",
                              isPositive
                                ? "text-[var(--accent-text)]"
                                : isExpense
                                  ? "text-[var(--expense-text)]"
                                  : "text-[var(--saving-text)]"
                            )}
                          >
                            {isPositive ? "+" : isExpense ? "-" : ""}
                            {formatIDR(tx.amount)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          {/* ROW 3: SECTION KHUSUS TABUNGAN */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                Tabungan & Progres Alokasi
              </h2>
              <Link
                href="/tabungan"
                className="text-xs font-medium text-[var(--accent-text)] hover:underline"
              >
                Kelola Tabungan
              </Link>
            </div>

            {(() => {
              // Consistent color map per saving account across donut chart & all goal bars
              const uniqueSavingAccounts = Array.from(
                new Map([
                  ...summary.accounts
                    .filter((a) => a.type === "saving" && a.balance > 0)
                    .map((a) => [a.id, a.name] as const),
                  ...goalMatrix
                    .filter((m) => m.amount > 0)
                    .map((m) => [m.account_id, m.account_name] as const),
                ]).entries()
              ).sort((a, b) => a[1].localeCompare(b[1]));

              const accColorMap = new Map(
                uniqueSavingAccounts.map(([id], idx) => [
                  id,
                  SAVING_ACCOUNT_COLORS[idx % SAVING_ACCOUNT_COLORS.length],
                ])
              );

              const donutItems = summary.accounts
                .filter((a) => a.type === "saving" && a.balance > 0)
                .map((a) => ({
                  id: a.id,
                  name: a.name,
                  amount: a.balance,
                  color: accColorMap.get(a.id) ?? SAVING_ACCOUNT_COLORS[0],
                }));

              const goalsWithMonthlyTarget = summary.goals.filter(
                (g) => g.monthly_target > 0
              );
              const achievedCount = goalsWithMonthlyTarget.filter(
                (g) => g.saved_this_month >= g.monthly_target
              ).length;

              const getGoalStatusRank = (g: (typeof summary.goals)[number]) => {
                const hasTarget = g.monthly_target > 0;
                if (hasTarget && g.saved_this_month >= g.monthly_target) return 0; // sudah tercapai
                if (g.saved_this_month > 0) return 1; // pending / sebagian
                return 2; // 0 / belum setor
              };

              const sortedMonthlyGoals = [...summary.goals].sort((a, b) => {
                const rankDiff = getGoalStatusRank(a) - getGoalStatusRank(b);
                if (rankDiff !== 0) return rankDiff;
                if (b.saved_this_month !== a.saved_this_month) {
                  return b.saved_this_month - a.saved_this_month;
                }
                return b.monthly_target - a.monthly_target;
              });

              return (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
                    {/* Left (5): Saving Accounts Donut + Spacious Monthly Saving Checklist */}
                    <Card className="xl:col-span-5 min-w-0 flex flex-col">
                      <CardHeader className="pb-2">
                        <CardTitle>Setoran Bulanan & Saldo Wadah</CardTitle>
                        <CardDescription>
                          Sebaran tabungan per wadah dan status setoran bulan ini
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-5 flex-1 flex flex-col justify-between">
                        <SavingAccountsDonutChart items={donutItems} />

                        <div className="space-y-2.5 pt-4 border-t border-[var(--border-default)] flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[var(--text-primary)]">
                              Setoran {MONTHS_ID[month - 1]}
                            </span>
                            {goalsWithMonthlyTarget.length > 0 ? (
                              <Badge
                                variant={
                                  achievedCount === goalsWithMonthlyTarget.length
                                    ? "income"
                                    : "saving"
                                }
                              >
                                {achievedCount}/{goalsWithMonthlyTarget.length} tercapai
                              </Badge>
                            ) : null}
                          </div>

                          {summary.goals.length === 0 ? (
                            <p className="text-xs text-[var(--text-muted)] py-3">
                              Belum ada alokasi tabungan.
                            </p>
                          ) : (
                            <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
                              {sortedMonthlyGoals.map((g) => {
                                const hasTarget = g.monthly_target > 0;
                                const isDone =
                                  hasTarget && g.saved_this_month >= g.monthly_target;
                                const isPartial =
                                  hasTarget &&
                                  g.saved_this_month > 0 &&
                                  g.saved_this_month < g.monthly_target;

                                return (
                                  <div
                                    key={g.id}
                                    className="flex items-center justify-between gap-3 rounded-lg bg-[var(--bg-subtle)]/55 px-2.5 py-2 text-xs"
                                    title={
                                      hasTarget
                                        ? `${g.name}: ${formatIDR(g.saved_this_month)} / target ${formatIDR(g.monthly_target)}`
                                        : `${g.name}: ${formatIDR(g.saved_this_month)} (tanpa target bulanan)`
                                    }
                                  >
                                    <span className="inline-flex items-center gap-2 min-w-0">
                                      {isDone ? (
                                        <MdCheckCircle
                                          className="h-4 w-4 text-[var(--accent-text)] shrink-0"
                                          aria-label="Target bulanan tercapai"
                                        />
                                      ) : isPartial ? (
                                        <MdAccessTime
                                          className="h-4 w-4 text-[var(--saving-text)] shrink-0"
                                          aria-label="Baru sebagian"
                                        />
                                      ) : (
                                        <MdRadioButtonUnchecked
                                          className="h-4 w-4 text-[var(--text-muted)] shrink-0"
                                          aria-label="Belum setor"
                                        />
                                      )}
                                      <span
                                        className={cn(
                                          "truncate privacy-blur",
                                          isDone
                                            ? "font-medium text-[var(--text-primary)]"
                                            : "text-[var(--text-secondary)]"
                                        )}
                                      >
                                        {g.name}
                                      </span>
                                    </span>
                                    <span
                                      className={cn(
                                        "tabular-nums shrink-0 font-semibold text-xs",
                                        isDone
                                          ? "text-[var(--accent-text)]"
                                          : isPartial
                                            ? "text-[var(--saving-text)]"
                                            : "text-[var(--text-muted)]"
                                      )}
                                    >
                                      {hasTarget
                                        ? `${formatIDR(g.saved_this_month, true)} / ${formatIDR(g.monthly_target, true)}`
                                        : formatIDR(g.saved_this_month, true)}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </CardContent>
                    </Card>

                    {/* Right (7): Cumulative Savings Combo Chart */}
                    <Card className="xl:col-span-7 min-w-0 flex flex-col">
                      <CardHeader className="flex-col sm:flex-row sm:items-center justify-between gap-3 space-y-0">
                        <div>
                          <CardTitle>Kumulatif Tabungan per Bulan</CardTitle>
                          <CardDescription>
                            Progres kumulatif 12 bulan terakhir berdasarkan alokasi
                          </CardDescription>
                        </div>
                        <ShadcnSelect
                          value={savingFilterGoalId}
                          onValueChange={setSavingFilterGoalId}
                        >
                          <SelectTrigger
                            aria-label="Filter alokasi tabungan"
                            className="w-full sm:w-[220px] h-9 text-xs"
                          >
                            <SelectValue placeholder="Semua Alokasi" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">Semua Alokasi</SelectItem>
                            {cumulativeSavings.allocations.map((a) => (
                              <SelectItem key={a.id} value={a.id}>
                                {a.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </ShadcnSelect>
                      </CardHeader>
                      <CardContent className="flex-1 flex flex-col">
                        <SavingCumulativeChart
                          data={cumulativeSavings}
                          selectedGoalId={savingFilterGoalId}
                        />
                      </CardContent>
                    </Card>
                  </div>

                  {/* Full-width Bottom Card: Stacked Goal Progress Bars */}
                  <Card>
                    <CardHeader className="flex-col sm:flex-row sm:items-center justify-between gap-3 space-y-0 pb-3">
                      <div>
                        <CardTitle>Progres Target per Alokasi</CardTitle>
                        <CardDescription>
                          Pencapaian saldo terhadap target akhir dan komposisi wadah tabungan
                        </CardDescription>
                      </div>
                      {uniqueSavingAccounts.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-secondary)]">
                          {uniqueSavingAccounts.map(([accId, accName]) => (
                            <span
                              key={accId}
                              className="inline-flex items-center gap-1.5"
                            >
                              <span
                                className="h-2.5 w-2.5 rounded-xs shrink-0"
                                style={{ backgroundColor: accColorMap.get(accId) }}
                              />
                              <span className="privacy-blur">{accName}</span>
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </CardHeader>
                    <CardContent>
                      {summary.goals.length === 0 ? (
                        <p className="text-xs text-[var(--text-muted)] text-center py-4">
                          Belum ada alokasi tabungan.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
                          {summary.goals.map((g) => {
                            const pct =
                              g.target_amount > 0
                                ? Math.min(
                                    100,
                                    Math.round((g.current_amount / g.target_amount) * 100)
                                  )
                                : 0;
                            const slices = goalMatrix
                              .filter((m) => m.goal_id === g.id && m.amount > 0)
                              .sort((a, b) => b.amount - a.amount);
                            const totalSliceAmt = slices.reduce(
                              (s, x) => s + x.amount,
                              0
                            );

                            return (
                              <div key={g.id} className="space-y-1.5">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5 truncate">
                                    <span className="truncate privacy-blur">{g.name}</span>
                                    {g.is_saved_this_month ? (
                                      <MdCheckCircle
                                        className="h-3.5 w-3.5 text-[var(--accent-text)] shrink-0"
                                        aria-label="Sudah nabung bulan ini"
                                      />
                                    ) : null}
                                  </span>
                                  <span className="text-[var(--text-secondary)] tabular-nums shrink-0">
                                    {formatIDR(g.current_amount, true)} /{" "}
                                    {formatIDR(g.target_amount, true)}
                                  </span>
                                </div>

                                {/* Stacked progress bar by saving account */}
                                <div className="h-2.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden flex">
                                  {slices.length > 0 && totalSliceAmt > 0 ? (
                                    slices.map((sl) => {
                                      const segWidth =
                                        (sl.amount / totalSliceAmt) * pct;
                                      return (
                                        <div
                                          key={sl.account_id}
                                          style={{
                                            width: `${segWidth}%`,
                                            backgroundColor:
                                              accColorMap.get(sl.account_id) ??
                                              "#7CB518",
                                          }}
                                          className="h-full first:rounded-l-full last:rounded-r-full border-r border-[var(--bg-surface)]/60 last:border-r-0"
                                          title={`${sl.account_name}: ${formatIDR(sl.amount)}`}
                                        />
                                      );
                                    })
                                  ) : (
                                    <div
                                      className="h-full rounded-full bg-[var(--accent-fill)]"
                                      style={{ width: `${pct}%` }}
                                    />
                                  )}
                                </div>

                                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                                  <span>
                                    {estimateMonthsRemaining(
                                      g.current_amount,
                                      g.target_amount,
                                      g.monthly_target
                                    )}
                                  </span>
                                  {slices.length > 0 ? (
                                    <span className="truncate text-right tabular-nums">
                                      {slices
                                        .map(
                                          (sl) =>
                                            `${sl.account_name} ${formatIDR(sl.amount, true)}`
                                        )
                                        .join(" • ")}
                                    </span>
                                  ) : null}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>
              );
            })()}
          </section>

          {/* ROW 5: SECTION KHUSUS PENGELUARAN (Analisis Semua Kategori [4] + Tren Line Chart + Filter Kategori [8]) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                Pengeluaran & Tren Bulanan
              </h2>
              <Link
                href="/transaksi"
                className="text-xs font-medium text-[var(--accent-text)] hover:underline"
              >
                Lihat Transaksi
              </Link>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
              {/* Left: Cost Analysis (ALL Expense Categories) */}
              <Card className="xl:col-span-4 min-w-0 flex flex-col xl:max-h-[430px]">
                <CardHeader className="pb-2">
                  <CardTitle>
                    Analisis Pengeluaran ({expenseCategories.length} Kategori)
                  </CardTitle>
                  <CardDescription>
                    Semua kategori pengeluaran {periodLabel}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 flex-1 min-h-0 flex flex-col">
                  <p className="font-display text-2xl font-bold text-[var(--text-primary)] tabular-nums shrink-0">
                    {formatIDR(summary.month_expense)}
                  </p>

                  {expenseCategories.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)] py-6 text-center">
                      Belum ada pengeluaran pada periode ini.
                    </p>
                  ) : (
                    <div className="space-y-3 flex-1 max-h-[270px] overflow-y-auto pr-1.5">
                      {(() => {
                        const maxCatAmount = Math.max(
                          ...expenseCategories.map((c) => c.amount),
                          1
                        );
                        return expenseCategories.map((cat, idx) => {
                          const hasBudget = cat.budget > 0;
                          const rawCatPct = hasBudget
                            ? Math.round((cat.amount / cat.budget) * 100)
                            : 0;
                          // Visual 0..125% scale purely to show overflow past 100% cutoff tick (at 80% track width)
                          const fillWidth = hasBudget
                            ? Math.min(100, (rawCatPct / 125) * 100)
                            : Math.min(80, (cat.amount / maxCatAmount) * 80);
                          const barColor = !hasBudget
                            ? "bg-[var(--text-muted)]/60"
                            : rawCatPct > 100
                              ? "bg-[#DC2626]"
                              : rawCatPct >= 90
                                ? "bg-[#E07A47]"
                                : rawCatPct >= 70
                                  ? "bg-[#EAB308]"
                                  : "bg-[#7CB518]";

                          return (
                            <div key={cat.name} className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="flex items-center gap-1.5 min-w-0">
                                  <span className="text-[11px] font-semibold text-[var(--text-muted)] tabular-nums w-5 shrink-0">
                                    {idx + 1}.
                                  </span>
                                  <span className="text-[var(--text-primary)] font-medium truncate privacy-blur">
                                    {cat.name}
                                  </span>
                                </span>
                                <span className="flex items-baseline gap-1 shrink-0 tabular-nums text-right">
                                  <span className="font-semibold text-[var(--text-primary)]">
                                    {formatIDR(cat.amount, true)}
                                  </span>
                                  {hasBudget ? (
                                    <span className="text-[11px] text-[var(--text-muted)]">
                                      / {formatIDR(cat.budget, true)}
                                    </span>
                                  ) : null}
                                </span>
                              </div>
                              <div className="flex items-center gap-2.5 pl-6">
                                <div
                                  className="relative flex-1 h-2 rounded-full bg-[var(--bg-subtle)]"
                                  title={
                                    hasBudget
                                      ? `Aktual ${formatIDR(cat.amount)} dari budget ${formatIDR(cat.budget)} (${rawCatPct}%)`
                                      : `Aktual ${formatIDR(cat.amount)} (Non-rutin)`
                                  }
                                >
                                  <div
                                    className={cn(
                                      "h-full rounded-full transition-all",
                                      barColor
                                    )}
                                    style={{ width: `${Math.max(fillWidth, 3)}%` }}
                                  />
                                  {/* 100% Cutoff line (at 80% of 125% visual track) */}
                                  {hasBudget ? (
                                    <div
                                      aria-hidden="true"
                                      className="pointer-events-none absolute -top-0.5 -bottom-0.5 w-0.5 bg-[var(--text-primary)]/60"
                                      style={{ left: "80%" }}
                                    />
                                  ) : null}
                                </div>
                                <span
                                  className={cn(
                                    "text-[11px] tabular-nums min-w-[60px] text-right shrink-0",
                                    hasBudget && rawCatPct > 100
                                      ? "text-[var(--danger-text)] font-semibold"
                                      : hasBudget && rawCatPct >= 90
                                        ? "text-[var(--expense-text)] font-medium"
                                        : "text-[var(--text-muted)]"
                                  )}
                                >
                                  {hasBudget
                                    ? rawCatPct > 100
                                      ? `${rawCatPct}% Over`
                                      : `${rawCatPct}%`
                                    : "Non-rutin"}
                                </span>
                              </div>
                            </div>
                          );
                        });
                      })()}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Right: Monthly Expense Line Chart with Category Filter & Last Month Label */}
              <Card className="xl:col-span-8 min-w-0 flex flex-col">
                <CardHeader className="flex-col sm:flex-row sm:items-center justify-between gap-3 space-y-0">
                  <div>
                    <CardTitle>Tren Pengeluaran per Bulan</CardTitle>
                    <CardDescription>
                      Perbandingan 12 bulan terakhir berdasarkan kategori
                    </CardDescription>
                  </div>
                  <SearchableSelect
                    value={trendCategoryId}
                    onValueChange={setTrendCategoryId}
                    ariaLabel="Filter kategori tren pengeluaran"
                    placeholder="Semua Kategori"
                    searchPlaceholder="Cari kategori..."
                    className="w-full sm:w-[220px] h-9 text-xs"
                    options={[
                      { value: "all", label: "Semua Kategori" },
                      ...expenseTrend.categories.map((c) => ({
                        value: c.id,
                        label: c.name,
                      })),
                    ]}
                  />
                </CardHeader>
                <CardContent className="flex-1 flex flex-col">
                  <ExpenseTrendChart
                    trend={expenseTrend}
                    selectedCategoryId={trendCategoryId}
                  />
                </CardContent>
              </Card>
            </div>
          </section>
        </>
      ) : null}

      <QuickAddModal
        open={quickOpen}
        onClose={() => setQuickOpen(false)}
        defaultTab={quickTab}
        householdId={householdId}
        currentMember={currentMember}
        members={members}
        accounts={summary?.accounts ?? []}
        goals={summary?.goals ?? []}
        categories={initialCategories}
        onSaved={() => fetchSummary(year, month, rangeMonths)}
      />
    </div>
  );
}
