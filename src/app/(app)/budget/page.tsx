import { createClient, getHouseholdContext } from "@/lib/supabase/server";
import { BudgetClient } from "@/components/budget/budget-client";
import type { CategoryItem } from "@/types/database";

export default async function BudgetPage() {
  const ctx = await getHouseholdContext();
  if (!ctx?.household) return null;

  const supabase = await createClient();
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;

  const { data } = await supabase.rpc("get_category_budget_summary", {
    p_household_id: ctx.household.id,
    p_year: year,
    p_month: month,
  });

  return (
    <BudgetClient
      householdId={ctx.household.id}
      initialCategories={(data ?? []) as CategoryItem[]}
      initialYear={year}
      initialMonth={month}
    />
  );
}
