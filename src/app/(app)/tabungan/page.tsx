import { createClient, getHouseholdContext } from "@/lib/supabase/server";
import { SavingsClient } from "@/components/savings/savings-client";
import { parseGoldGrams } from "@/lib/utils";
import type {
  AccountWithBalance,
  CategoryItem,
  GoalWithBalance,
} from "@/types/database";

export default async function TabunganPage() {
  const ctx = await getHouseholdContext();
  if (!ctx?.household) return null;

  const supabase = await createClient();
  const [
    { data: goals },
    { data: archivedGoals },
    { data: matrix },
    { data: accs },
    { data: cats },
  ] = await Promise.all([
    supabase.rpc("get_goal_balances", { p_household_id: ctx.household.id }),
    supabase
      .from("saving_goals")
      .select("id, name, target_amount, monthly_target, is_archived")
      .eq("household_id", ctx.household.id)
      .eq("is_archived", true)
      .order("name", { ascending: true }),
    supabase.rpc("get_goal_account_matrix", { p_household_id: ctx.household.id }),
    supabase.rpc("get_account_balances", { p_household_id: ctx.household.id }),
    supabase
      .from("categories")
      .select("id, name, type, monthly_budget, is_system")
      .eq("household_id", ctx.household.id)
      .eq("is_archived", false)
      .order("name", { ascending: true }),
  ]);

  const accountList = (accs ?? []) as AccountWithBalance[];
  const goldIds = accountList
    .filter((a) => a.institution_type === "gold")
    .map((a) => a.id);

  // Map key: `${goal_id}:${account_id}` -> total grams
  const goldGramsByGoalAccount: Record<string, number> = {};
  if (goldIds.length > 0) {
    const { data: goldTxs } = await supabase
      .from("transactions")
      .select("target_account_id, source_account_id, target_goal_id, source_goal_id, description, notes")
      .eq("household_id", ctx.household.id)
      .or(
        `target_account_id.in.(${goldIds.join(",")}),source_account_id.in.(${goldIds.join(",")})`
      );
    for (const tx of goldTxs ?? []) {
      const g = parseGoldGrams(tx.notes, tx.description);
      if (g <= 0) continue;
      if (tx.target_account_id && tx.target_goal_id && goldIds.includes(tx.target_account_id)) {
        const k = `${tx.target_goal_id}:${tx.target_account_id}`;
        goldGramsByGoalAccount[k] = (goldGramsByGoalAccount[k] ?? 0) + g;
      }
      if (tx.source_account_id && tx.source_goal_id && goldIds.includes(tx.source_account_id)) {
        const k = `${tx.source_goal_id}:${tx.source_account_id}`;
        goldGramsByGoalAccount[k] = (goldGramsByGoalAccount[k] ?? 0) - g;
      }
    }
  }

  return (
    <SavingsClient
      householdId={ctx.household.id}
      currentMember={ctx.currentMember}
      members={ctx.members}
      initialGoals={(goals ?? []) as GoalWithBalance[]}
      initialArchivedGoals={(archivedGoals ?? []) as never[]}
      initialMatrix={(matrix ?? []) as never[]}
      accounts={accountList}
      categories={(cats ?? []) as CategoryItem[]}
      goldGramsByGoalAccount={goldGramsByGoalAccount}
    />
  );
}
