import { createClient, getHouseholdContext } from "@/lib/supabase/server";
import { TransactionsClient } from "@/components/transactions/transactions-client";
import type {
  AccountWithBalance,
  CategoryItem,
  GoalWithBalance,
} from "@/types/database";

export default async function TransaksiPage({
  searchParams,
}: {
  searchParams: Promise<{ catat?: string }>;
}) {
  const ctx = await getHouseholdContext();
  if (!ctx?.household) return null;

  const params = await searchParams;
  const supabase = await createClient();

  const [{ data: accs }, { data: goals }, { data: cats }] = await Promise.all([
    supabase.rpc("get_account_balances", { p_household_id: ctx.household.id }),
    supabase.rpc("get_goal_balances", { p_household_id: ctx.household.id }),
    supabase
      .from("categories")
      .select("id, name, type, monthly_budget, is_system")
      .eq("household_id", ctx.household.id)
      .eq("is_archived", false)
      .order("name", { ascending: true }),
  ]);

  return (
    <TransactionsClient
      householdId={ctx.household.id}
      currentMember={ctx.currentMember}
      members={ctx.members}
      accounts={(accs ?? []) as AccountWithBalance[]}
      goals={(goals ?? []) as GoalWithBalance[]}
      categories={(cats ?? []) as CategoryItem[]}
      openAddInitially={params.catat === "1"}
    />
  );
}
