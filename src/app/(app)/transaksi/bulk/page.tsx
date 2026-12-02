import { createClient, getHouseholdContext } from "@/lib/supabase/server";
import { BulkAiClient } from "@/components/transactions/bulk-ai-client";
import type {
  AccountWithBalance,
  CategoryItem,
  GoalWithBalance,
} from "@/types/database";

export default async function BulkTransaksiPage() {
  const ctx = await getHouseholdContext();
  if (!ctx?.household) return null;

  const supabase = await createClient();
  const householdId = ctx.household.id;

  const [accsRes, goalsRes, catsRes, aiRes] = await Promise.all([
    supabase.rpc("get_account_balances", { p_household_id: householdId }),
    supabase.rpc("get_goal_balances", { p_household_id: householdId }),
    supabase
      .from("categories")
      .select("id, name, type, monthly_budget, is_system")
      .eq("household_id", householdId)
      .eq("is_archived", false)
      .order("name", { ascending: true }),
    supabase
      .from("household_ai_settings")
      .select("household_id")
      .eq("household_id", householdId)
      .maybeSingle(),
  ]);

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
    <BulkAiClient
      householdId={householdId}
      currentMember={ctx.currentMember}
      members={ctx.members}
      accounts={(accsRes.data ?? []) as AccountWithBalance[]}
      goals={(goalsRes.data ?? []) as GoalWithBalance[]}
      categories={(catsRes.data ?? []) as CategoryItem[]}
      initialHasGeminiKey={hasGeminiKey}
      aiTableReady={aiTableReady}
    />
  );
}
