import { redirect } from "next/navigation";
import { getHouseholdContext } from "@/lib/supabase/server";
import { RemindersClient } from "@/components/reminders/reminders-client";

export default async function ReminderPage() {
  const ctx = await getHouseholdContext();
  if (!ctx?.household) redirect("/login");

  return <RemindersClient householdId={ctx.household.id} />;
}
