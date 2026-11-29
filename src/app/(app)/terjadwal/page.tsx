import { redirect } from "next/navigation";
import { createClient, getHouseholdContext } from "@/lib/supabase/server";
import { ScheduledClient } from "@/components/scheduled/scheduled-client";
import type {
  AccountWithBalance,
  CategoryItem,
  GoalWithBalance,
  ScheduledTransactionItem,
} from "@/types/database";

export default async function TerjadwalPage() {
  const ctx = await getHouseholdContext();
  if (!ctx?.household) redirect("/login");

  const supabase = await createClient();
  const householdId = ctx.household.id;

  const [accRes, goalRes, catRes, schedRes] = await Promise.all([
    supabase.rpc("get_account_balances", { p_household_id: householdId }),
    supabase.rpc("get_goal_balances", { p_household_id: householdId }),
    supabase
      .from("categories")
      .select("id, name, type, monthly_budget, is_system")
      .eq("household_id", householdId)
      .eq("is_archived", false)
      .order("name"),
    supabase
      .from("scheduled_transactions")
      .select("*")
      .eq("household_id", householdId)
      .order("is_active", { ascending: false })
      .order("next_run_date", { ascending: true }),
  ]);

  const tableReady = !schedRes.error;

  return (
    <ScheduledClient
      householdId={householdId}
      currentMember={ctx.currentMember}
      members={ctx.members}
      accounts={(accRes.data ?? []) as AccountWithBalance[]}
      goals={(goalRes.data ?? []) as GoalWithBalance[]}
      categories={(catRes.data ?? []) as CategoryItem[]}
      initialSchedules={
        tableReady ? ((schedRes.data ?? []) as ScheduledTransactionItem[]) : []
      }
      tableReady={tableReady}
    />
  );
}
