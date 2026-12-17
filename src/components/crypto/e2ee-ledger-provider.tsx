"use client";

import * as React from "react";
import { createClient } from "@/lib/supabase/client";
import { useHouseholdCrypto } from "@/components/crypto/crypto-provider";
import {
  computeAccountBalances,
  computeCategoryBudgetSummary,
  computeDashboardSummary,
  computeExpenseTrend12Months,
  computeGoalAccountMatrix,
  computeGoalBalances,
  fetchAllDecryptedTransactions,
  runDueEncryptedSchedulesClient,
  type DecryptedLedgerTx,
  type ExpenseTrendData,
  type GoalAccountMatrixRow,
  type RawAccount,
  type RawCategory,
  type RawGoal,
  type RawReconciliation,
} from "@/lib/e2ee-ledger";
import {
  markLedgerMutated,
  subscribeLedgerMutations,
} from "@/lib/mutation-sync";
import { getJakartaDateParts, getJakartaTodayISO } from "@/lib/utils";
import type {
  AccountWithBalance,
  CategoryItem,
  DashboardSummary,
  ExecutedScheduleNotice,
  GoalWithBalance,
  HouseholdMember,
  ScheduledTransactionItem,
} from "@/types/database";

interface E2eeLedgerContextValue {
  /** True when household uses client-side E2EE ledger computation (non-Super Admin with key). */
  enabled: boolean;
  /** True once initial client-side decryption has completed. */
  ready: boolean;
  loading: boolean;
  transactions: DecryptedLedgerTx[];
  rawAccounts: RawAccount[];
  rawGoals: RawGoal[];
  rawCategories: RawCategory[];
  accounts: AccountWithBalance[];
  freespaceAccounts: AccountWithBalance[];
  goals: GoalWithBalance[];
  goalAccountMatrix: GoalAccountMatrixRow[];
  categories: CategoryItem[];
  schedules: ScheduledTransactionItem[];
  executedSchedules: ExecutedScheduleNotice[];
  currentMonthExpense: number;
  currentMonthlyBudget: number;
  getDashboardSummary: (
    year: number,
    month: number,
    monthsRange: number
  ) => DashboardSummary;
  getGoalsForMonth: (year: number, month: number) => GoalWithBalance[];
  getCategoriesForMonth: (year: number, month: number) => CategoryItem[];
  getExpenseTrend12Months: (
    endYear: number,
    endMonth: number
  ) => ExpenseTrendData;
  refreshLedger: () => Promise<void>;
}

const E2eeLedgerContext = React.createContext<E2eeLedgerContextValue | null>(
  null
);

export function E2eeLedgerProvider({
  householdId,
  members,
  children,
}: {
  householdId: string;
  members: HouseholdMember[];
  children: React.ReactNode;
}) {
  const {
    isSuperAdmin,
    hasKey,
    passphrase,
    decryptAmount,
    encryptAmount,
    encryptField,
  } = useHouseholdCrypto();

  const enabled = !isSuperAdmin && hasKey && Boolean(householdId);

  const [loadedReady, setLoadedReady] = React.useState(false);
  const ready = enabled && loadedReady;
  const [loading, setLoading] = React.useState(false);
  const [transactions, setTransactions] = React.useState<DecryptedLedgerTx[]>(
    []
  );
  const [rawAccounts, setRawAccounts] = React.useState<RawAccount[]>([]);
  const [rawGoals, setRawGoals] = React.useState<RawGoal[]>([]);
  const [rawCategories, setRawCategories] = React.useState<RawCategory[]>([]);
  const [lastRecon, setLastRecon] = React.useState<RawReconciliation | null>(
    null
  );
  const [schedules, setSchedules] = React.useState<ScheduledTransactionItem[]>(
    []
  );
  const [executedSchedules, setExecutedSchedules] = React.useState<
    ExecutedScheduleNotice[]
  >([]);

  const schedRunnerDoneRef = React.useRef<string>("");
  const loadingInFlightRef = React.useRef(false);

  const loadLedger = React.useCallback(async () => {
    if (!enabled) return;
    if (loadingInFlightRef.current) return;
    loadingInFlightRef.current = true;
    setLoading(true);
    try {
      const supabase = createClient();
      const [accRes, goalRes, catRes, reconRes, schedRes, decryptedTxs] =
        await Promise.all([
          supabase
            .from("accounts")
            .select("id, name, type, institution_type, color, is_archived")
            .eq("household_id", householdId),
          supabase
            .from("saving_goals")
            .select("id, name, target_amount, monthly_target, is_archived")
            .eq("household_id", householdId),
          supabase
            .from("categories")
            .select("id, name, type, monthly_budget, is_system, is_archived")
            .eq("household_id", householdId),
          supabase
            .from("reconciliations")
            .select("checked_at, difference, account_id")
            .eq("household_id", householdId)
            .order("checked_at", { ascending: false })
            .limit(1),
          supabase
            .from("scheduled_transactions")
            .select("*")
            .eq("household_id", householdId)
            .order("next_run_date", { ascending: true }),
          fetchAllDecryptedTransactions(supabase, householdId, decryptAmount),
        ]);

      const accList = (accRes.data ?? []) as RawAccount[];
      const goalList = (goalRes.data ?? []) as RawGoal[];
      const catList = (catRes.data ?? []) as RawCategory[];
      const reconRow =
        Array.isArray(reconRes.data) && reconRes.data.length > 0
          ? (reconRes.data[0] as RawReconciliation)
          : null;
      const rawSchedList = (schedRes.data ?? []) as ScheduledTransactionItem[];

      let finalTxs = decryptedTxs;
      let finalSchedsRaw = rawSchedList;

      // Run due encrypted scheduled transactions once per session/passphrase
      const todayISO = getJakartaTodayISO();
      const runnerKey = `${householdId}:${todayISO}:${passphrase.slice(0, 4)}`;
      if (schedRunnerDoneRef.current !== runnerKey) {
        schedRunnerDoneRef.current = runnerKey;
        const ran = await runDueEncryptedSchedulesClient({
          supabase,
          householdId,
          todayISO,
          schedules: rawSchedList,
          accounts: accList,
          txs: decryptedTxs,
          encryptAmount,
          decryptAmount,
          encryptField,
        });
        if (ran.length > 0) {
          setExecutedSchedules((prev) => [...prev, ...ran]);
          const [refreshedTxs, refreshedScheds] = await Promise.all([
            fetchAllDecryptedTransactions(supabase, householdId, decryptAmount),
            supabase
              .from("scheduled_transactions")
              .select("*")
              .eq("household_id", householdId)
              .order("next_run_date", { ascending: true }),
          ]);
          finalTxs = refreshedTxs;
          finalSchedsRaw = (refreshedScheds.data ??
            []) as ScheduledTransactionItem[];
          markLedgerMutated({ source: "local", broadcast: false });
        }
      }

      const decryptedScheds = await Promise.all(
        finalSchedsRaw.map(async (s) => ({
          ...s,
          amount: await decryptAmount(s.amount, s.amount_enc),
        }))
      );

      setRawAccounts(accList);
      setRawGoals(goalList);
      setRawCategories(catList);
      setLastRecon(reconRow);
      setTransactions(finalTxs);
      setSchedules(decryptedScheds);
      setLoadedReady(true);
    } finally {
      loadingInFlightRef.current = false;
      setLoading(false);
    }
  }, [
    enabled,
    householdId,
    passphrase,
    decryptAmount,
    encryptAmount,
    encryptField,
  ]);

  React.useEffect(() => {
    if (!enabled) return;
    void loadLedger();
  }, [enabled, loadLedger]);

  React.useEffect(() => {
    if (!enabled) return;
    return subscribeLedgerMutations(() => {
      void loadLedger();
    });
  }, [enabled, loadLedger]);

  const { year: curYear, month: curMonth } = getJakartaDateParts();

  const accounts = React.useMemo(
    () => computeAccountBalances(rawAccounts, transactions),
    [rawAccounts, transactions]
  );

  const freespaceAccounts = React.useMemo(
    () => accounts.filter((a) => a.type === "freespace"),
    [accounts]
  );

  const goals = React.useMemo(
    () => computeGoalBalances(rawGoals, transactions, curYear, curMonth),
    [rawGoals, transactions, curYear, curMonth]
  );

  const goalAccountMatrix = React.useMemo(
    () => computeGoalAccountMatrix(rawGoals, rawAccounts, transactions),
    [rawGoals, rawAccounts, transactions]
  );

  const categories = React.useMemo(
    () =>
      computeCategoryBudgetSummary(
        rawCategories,
        transactions,
        curYear,
        curMonth
      ),
    [rawCategories, transactions, curYear, curMonth]
  );

  const currentMonthlyBudget = React.useMemo(
    () =>
      categories
        .filter((c) => c.type === "expense")
        .reduce((s, c) => s + Number(c.monthly_budget || 0), 0),
    [categories]
  );

  const currentMonthExpense = React.useMemo(
    () =>
      categories
        .filter((c) => c.type === "expense")
        .reduce((s, c) => s + Number(c.spent || 0), 0),
    [categories]
  );

  const getDashboardSummary = React.useCallback(
    (year: number, month: number, monthsRange: number) =>
      computeDashboardSummary({
        accounts: rawAccounts,
        goals: rawGoals,
        categories: rawCategories,
        members,
        lastRecon,
        txs: transactions,
        year,
        month,
        monthsRange,
      }),
    [rawAccounts, rawGoals, rawCategories, members, lastRecon, transactions]
  );

  const getGoalsForMonth = React.useCallback(
    (year: number, month: number) =>
      computeGoalBalances(rawGoals, transactions, year, month),
    [rawGoals, transactions]
  );

  const getCategoriesForMonth = React.useCallback(
    (year: number, month: number) =>
      computeCategoryBudgetSummary(rawCategories, transactions, year, month),
    [rawCategories, transactions]
  );

  const getExpenseTrend12Months = React.useCallback(
    (endYear: number, endMonth: number) =>
      computeExpenseTrend12Months(rawCategories, transactions, endYear, endMonth),
    [rawCategories, transactions]
  );

  const value = React.useMemo<E2eeLedgerContextValue>(
    () => ({
      enabled,
      ready,
      loading,
      transactions,
      rawAccounts,
      rawGoals,
      rawCategories,
      accounts,
      freespaceAccounts,
      goals,
      goalAccountMatrix,
      categories,
      schedules,
      executedSchedules,
      currentMonthExpense,
      currentMonthlyBudget,
      getDashboardSummary,
      getGoalsForMonth,
      getCategoriesForMonth,
      getExpenseTrend12Months,
      refreshLedger: loadLedger,
    }),
    [
      enabled,
      ready,
      loading,
      transactions,
      rawAccounts,
      rawGoals,
      rawCategories,
      accounts,
      freespaceAccounts,
      goals,
      goalAccountMatrix,
      categories,
      schedules,
      executedSchedules,
      currentMonthExpense,
      currentMonthlyBudget,
      getDashboardSummary,
      getGoalsForMonth,
      getCategoriesForMonth,
      getExpenseTrend12Months,
      loadLedger,
    ]
  );

  return (
    <E2eeLedgerContext.Provider value={value}>
      {children}
    </E2eeLedgerContext.Provider>
  );
}

export function useE2eeLedger(): E2eeLedgerContextValue | null {
  return React.useContext(E2eeLedgerContext);
}
