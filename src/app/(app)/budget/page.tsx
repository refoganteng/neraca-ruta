import { createClient, getHouseholdContext } from "@/lib/supabase/server";
import { BudgetClient } from "@/components/budget/budget-client";
import { getJakartaDateParts } from "@/lib/utils";
import type { CategoryItem } from "@/types/database";

export default async function BudgetPage() {
  const ctx = await getHouseholdContext();
  if (!ctx?.household) return null;

  const supabase = await createClient();
  const { year, month } = getJakartaDateParts();

  const [{ data }, { data: archivedData }] = await Promise.all([
    supabase.rpc("get_category_budget_summary", {
      p_household_id: ctx.household.id,
      p_year: year,
      p_month: month,
    }),
    supabase
      .from("categories")
      .select("id, name, type, monthly_budget, is_system")
      .eq("household_id", ctx.household.id)
      .eq("is_archived", true)
      .order("name", { ascending: true }),
  ]);

  return (
    <BudgetClient
      householdId={ctx.household.id}
      initialCategories={(data ?? []) as CategoryItem[]}
      initialArchivedCategories={(archivedData ?? []) as CategoryItem[]}
      initialYear={year}
      initialMonth={month}
    />
  );
}
