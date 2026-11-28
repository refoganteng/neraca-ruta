import { createClient, getHouseholdContext } from "@/lib/supabase/server";
import { DashboardClient } from "@/components/dashboard/dashboard-client";
import { getJakartaDateParts } from "@/lib/utils";
import {
  buildLast12Months,
  computeCumulativeSavingsSeries,
  computeExpenseTrendData,
  type GoalFlowRow,
} from "@/lib/analytics";
import type { CategoryItem, DashboardSummary, TopCategoryItem } from "@/types/database";

export default async function DashboardPage() {
  const ctx = await getHouseholdContext();
  if (!ctx?.household) return null;

  const householdId = ctx.household.id;
  const supabase = await createClient();
  const { year, month } = getJakartaDateParts();
  const slots12 = buildLast12Months(year, month);

  const [sumRes, goalFlowsRes, matrixRes, ...monthlyCatResults] = await Promise.all([
    supabase.rpc("get_dashboard_summary", {
      p_household_id: householdId,
      p_year: year,
      p_month: month,
      p_months_range: 6,
    }),
    // Lightweight query: only goal-linked rows (~260 rows total, 5 cols) for exact cumulative savings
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

  const summary = (sumRes.data as DashboardSummary | null) ?? null;
  const monthlySummaries = monthlyCatResults.map(
    (r) => (r.data ?? []) as CategoryItem[]
  );
  const currentMonthCats = monthlySummaries[monthlySummaries.length - 1] ?? [];

  const allExpenseCategories: TopCategoryItem[] = currentMonthCats
    .filter((c) => c.type === "expense" && (c.spent ?? 0) > 0)
    .sort((a, b) => (b.spent ?? 0) - (a.spent ?? 0))
    .map((c) => ({
      category_id: c.id,
      name: c.name,
      amount: c.spent ?? 0,
      budget: c.monthly_budget,
    }));

  const cumulativeSavings = computeCumulativeSavingsSeries(
    (goalFlowsRes.data ?? []) as GoalFlowRow[],
    summary?.goals ?? [],
    slots12
  );

  const expenseTrend = computeExpenseTrendData(monthlySummaries, slots12);

  return (
    <DashboardClient
      householdId={ctx.household.id}
      currentMember={ctx.currentMember}
      members={ctx.members}
      initialSummary={summary}
      initialTopCategories={allExpenseCategories}
      initialCategories={currentMonthCats}
      initialCumulativeSavings={cumulativeSavings}
      initialExpenseTrend={expenseTrend}
      initialGoalMatrix={(matrixRes.data ?? []) as never[]}
      initialYear={year}
      initialMonth={month}
    />
  );
}
