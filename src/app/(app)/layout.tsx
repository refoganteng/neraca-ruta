import * as React from "react";
import { redirect } from "next/navigation";
import {
  createClient,
  getHouseholdContext,
  isSupabaseConfigured,
} from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/app-shell";
import AppLoading from "@/app/(app)/loading";
import { makeDefaultReminder } from "@/lib/reminders";
import type { AccountWithBalance, ReminderItem } from "@/types/database";

async function AuthenticatedShell({ children }: { children: React.ReactNode }) {
  if (!isSupabaseConfigured()) {
    redirect("/login");
  }

  const ctx = await getHouseholdContext();
  if (!ctx) {
    redirect("/login");
  }

  if (!ctx.household) {
    redirect("/onboarding");
  }

  // Fetch shared household reminders + Freespace balances in parallel (tiny payload)
  let initialReminders: ReminderItem[] = [makeDefaultReminder(ctx.household.id)];
  let remindersTableReady = false;
  let freespaceAccounts: AccountWithBalance[] = [];

  try {
    const supabase = await createClient();
    const [remRes, accRes] = await Promise.all([
      supabase
        .from("reminders")
        .select(
          "id, household_id, title, description, days, action_path, action_label, is_enabled, is_default, created_at"
        )
        .eq("household_id", ctx.household.id)
        .order("created_at", { ascending: true }),
      supabase.rpc("get_account_balances", {
        p_household_id: ctx.household.id,
      }),
    ]);

    if (!remRes.error && remRes.data) {
      remindersTableReady = true;
      initialReminders = remRes.data as ReminderItem[];
    }
    if (!accRes.error && Array.isArray(accRes.data)) {
      freespaceAccounts = (accRes.data as AccountWithBalance[]).filter(
        (a) => a.type === "freespace"
      );
    }
  } catch {
    // Graceful fallback if query fails
  }

  return (
    <AppShell
      household={ctx.household}
      currentMember={ctx.currentMember}
      userEmail={ctx.user.email}
      userAvatar={ctx.user.avatarUrl}
      initialReminders={initialReminders}
      remindersTableReady={remindersTableReady}
      freespaceAccounts={freespaceAccounts}
    >
      {children}
    </AppShell>
  );
}

export default function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-screen bg-[var(--bg-canvas)] p-4 lg:p-6 max-w-[1400px] mx-auto">
          <AppLoading />
        </div>
      }
    >
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </React.Suspense>
  );
}
