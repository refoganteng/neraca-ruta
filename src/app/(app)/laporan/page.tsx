import { redirect } from "next/navigation";
import { createClient, getHouseholdContext } from "@/lib/supabase/server";
import { ReportsClient } from "@/components/reports/reports-client";
import type { AccountWithBalance, GoalWithBalance } from "@/types/database";

export default async function LaporanPage() {
  const ctx = await getHouseholdContext();
  if (!ctx?.household) redirect("/login");

  const supabase = await createClient();
  const householdId = ctx.household.id;

  const [accRes, goalRes] = await Promise.all([
    supabase.rpc("get_account_balances", { p_household_id: householdId }),
    supabase.rpc("get_goal_balances", { p_household_id: householdId }),
  ]);

  return (
    <ReportsClient
      householdId={householdId}
      householdName={ctx.household.name}
      accounts={(accRes.data ?? []) as AccountWithBalance[]}
      goals={(goalRes.data ?? []) as GoalWithBalance[]}
    />
  );
}
