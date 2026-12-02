import { createClient, getHouseholdContext } from "@/lib/supabase/server";
import { QuickEntryClient } from "@/components/quick/quick-entry-client";
import { getJakartaDateParts } from "@/lib/utils";
import type {
  AccountWithBalance,
  CategoryItem,
  DashboardSummary,
  GoalWithBalance,
} from "@/types/database";

export default async function CepatPage() {
  const ctx = await getHouseholdContext();
  if (!ctx?.household) return null;

  const supabase = await createClient();
  const { year, month } = getJakartaDateParts();

  const [{ data: sumData }, { data: cats }, aiRes] = await Promise.all([
    supabase.rpc("get_dashboard_summary", {
      p_household_id: ctx.household.id,
      p_year: year,
      p_month: month,
      p_months_range: 1,
    }),
    supabase
      .from("categories")
      .select("id, name, type, monthly_budget, is_system")
      .eq("household_id", ctx.household.id)
      .eq("is_archived", false)
      .order("name", { ascending: true }),
    supabase
      .from("household_ai_settings")
      .select("household_id")
      .eq("household_id", ctx.household.id)
      .maybeSingle(),
  ]);

  const summary = sumData as DashboardSummary | null;
  const aiErrCode = (aiRes.error as { code?: string } | null)?.code ?? "";
  const aiErrMsg = aiRes.error?.message ?? "";
  const aiTableReady = !(
    aiRes.error &&
    (aiErrCode === "42P01" ||
      aiErrCode === "PGRST205" ||
      aiErrMsg.includes("does not exist") ||
      aiErrMsg.includes("schema cache"))
  );
  const hasGeminiKey = Boolean(!aiRes.error && aiRes.data?.household_id);

  return (
    <QuickEntryClient
      householdId={ctx.household.id}
      currentMember={ctx.currentMember}
      members={ctx.members}
      accounts={(summary?.accounts ?? []) as AccountWithBalance[]}
      goals={(summary?.goals ?? []) as GoalWithBalance[]}
      categories={(cats ?? []) as CategoryItem[]}
      initialStats={{
        month_income: summary?.month_income ?? 0,
        month_expense: summary?.month_expense ?? 0,
        month_saving: summary?.month_saving ?? 0,
        total_freespace: summary?.total_freespace ?? 0,
      }}
      year={year}
      month={month}
      initialHasGeminiKey={hasGeminiKey}
      aiTableReady={aiTableReady}
    />
  );
}
