import { createClient, getHouseholdContext } from "@/lib/supabase/server";
import { AccountsClient } from "@/components/accounts/accounts-client";
import { parseGoldGrams } from "@/lib/utils";
import type { AccountWithBalance, GoalWithBalance } from "@/types/database";

export default async function WadahPage() {
  const ctx = await getHouseholdContext();
  if (!ctx?.household) return null;

  const supabase = await createClient();
  const [{ data: accs }, { data: archivedAccs }, { data: goals }, { data: balancerCat }] =
    await Promise.all([
      supabase.rpc("get_account_balances", { p_household_id: ctx.household.id }),
      supabase
        .from("accounts")
        .select("id, name, type, institution_type, color, is_archived")
        .eq("household_id", ctx.household.id)
        .eq("is_archived", true)
        .order("name", { ascending: true }),
      supabase.rpc("get_goal_balances", { p_household_id: ctx.household.id }),
      supabase
        .from("categories")
        .select("id")
        .eq("household_id", ctx.household.id)
        .eq("is_system", true)
        .limit(1)
        .maybeSingle(),
    ]);

  const accountList = (accs ?? []) as AccountWithBalance[];
  const goldIds = accountList
    .filter((a) => a.institution_type === "gold")
    .map((a) => a.id);

  const goldGramsByAccount: Record<string, number> = {};
  if (goldIds.length > 0) {
    const { data: goldTxs } = await supabase
      .from("transactions")
      .select("type, target_account_id, source_account_id, description, notes")
      .eq("household_id", ctx.household.id)
      .or(
        `target_account_id.in.(${goldIds.join(",")}),source_account_id.in.(${goldIds.join(",")})`
      );
    for (const tx of goldTxs ?? []) {
      const g = parseGoldGrams(tx.notes, tx.description);
      if (g <= 0) continue;
      if (tx.target_account_id && goldIds.includes(tx.target_account_id)) {
        goldGramsByAccount[tx.target_account_id] =
          (goldGramsByAccount[tx.target_account_id] ?? 0) + g;
      }
      if (
        tx.source_account_id &&
        goldIds.includes(tx.source_account_id) &&
        tx.source_account_id !== tx.target_account_id
      ) {
        goldGramsByAccount[tx.source_account_id] =
          (goldGramsByAccount[tx.source_account_id] ?? 0) - g;
      }
    }
  }

  return (
    <AccountsClient
      householdId={ctx.household.id}
      currentMember={ctx.currentMember}
      initialAccounts={accountList}
      initialArchivedAccounts={(archivedAccs ?? []) as never[]}
      goals={(goals ?? []) as GoalWithBalance[]}
      balancerCategoryId={balancerCat?.id ?? null}
      goldGramsByAccount={goldGramsByAccount}
    />
  );
}
