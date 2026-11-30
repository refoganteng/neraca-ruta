import * as React from "react";
import { redirect } from "next/navigation";
import { createClient as createSupabaseAdminClient } from "@supabase/supabase-js";
import {
  createClient,
  getHouseholdContext,
  isSupabaseConfigured,
} from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/app-shell";
import { DinoLoader } from "@/components/ui/dino-loader";
import { makeDefaultReminder } from "@/lib/reminders";
import { getJakartaDateParts, getJakartaTodayISO, MONTHS_ID } from "@/lib/utils";
import type {
  AccountWithBalance,
  CategoryItem,
  ExecutedScheduleNotice,
  GoalWithBalance,
  ReminderItem,
  ScheduledTransactionItem,
} from "@/types/database";

async function AuthenticatedShell({ children }: { children: React.ReactNode }) {
  if (!isSupabaseConfigured()) {
    redirect("/login");
  }

  const ctx = await getHouseholdContext();
  if (!ctx) {
    redirect("/login");
  }

  if (!ctx.household) {
    try {
      const supabase = await createClient();
      const { data: accessStatus, error: accessErr } = await supabase.rpc(
        "check_or_request_app_access"
      );
      if (!accessErr && (accessStatus === "pending" || accessStatus === "rejected")) {
        redirect("/menunggu-persetujuan");
      }
    } catch {
      // Fallback if approval table not yet migrated
    }
    redirect("/onboarding");
  }

  // Fetch shared reminders, Freespace balances, and scheduled transactions in parallel
  let initialReminders: ReminderItem[] = [makeDefaultReminder(ctx.household.id)];
  let remindersTableReady = false;
  let allAccounts: AccountWithBalance[] = [];
  let freespaceAccounts: AccountWithBalance[] = [];
  let allGoals: GoalWithBalance[] = [];
  let allCategories: CategoryItem[] = [];
  let initialSchedules: ScheduledTransactionItem[] = [];
  let justExecutedSchedules: ExecutedScheduleNotice[] = [];
  let isSuperAdmin = false;
  let e2eeExempt = false;
  let pendingAccessCount = 0;
  let currentMonthExpense = 0;
  let currentMonthlyBudget = 0;
  const { year: curYear, month: curMonth } = getJakartaDateParts();
  const currentMonthLabel = `${MONTHS_ID[curMonth - 1]} ${curYear}`;

  try {
    const supabase = await createClient();
    const todayISO = getJakartaTodayISO();

    const [remRes, accRes, schedRes, superRes, superHhRes, budgetRes, goalsRes] =
      await Promise.all([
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
        supabase
          .from("scheduled_transactions")
          .select("*")
          .eq("household_id", ctx.household.id)
          .order("next_run_date", { ascending: true }),
        supabase.rpc("is_super_admin"),
        supabase.rpc("is_super_admin_household", {
          p_household_id: ctx.household.id,
        }),
        supabase.rpc("get_category_budget_summary", {
          p_household_id: ctx.household.id,
          p_year: curYear,
          p_month: curMonth,
        }),
        supabase.rpc("get_goal_balances", {
          p_household_id: ctx.household.id,
          p_year: curYear,
          p_month: curMonth,
        }),
      ]);

    if (!goalsRes.error && Array.isArray(goalsRes.data)) {
      allGoals = goalsRes.data as GoalWithBalance[];
    }

    if (!budgetRes.error && Array.isArray(budgetRes.data)) {
      allCategories = budgetRes.data as CategoryItem[];
      const expCats = allCategories.filter((c) => c.type === "expense");
      currentMonthlyBudget = expCats.reduce(
        (sum, c) => sum + Number(c.monthly_budget || 0),
        0
      );
      currentMonthExpense = expCats.reduce(
        (sum, c) => sum + Number(c.spent || 0),
        0
      );
    }

    if (!superRes.error && superRes.data === true) {
      isSuperAdmin = true;
      e2eeExempt = true;
      const { count } = await supabase
        .from("app_access_requests")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending");
      if (typeof count === "number") {
        pendingAccessCount = count;
      }
    } else if (!superHhRes.error && superHhRes.data === true) {
      e2eeExempt = true;
    } else if (
      superHhRes.error &&
      process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.SUPABASE_SERVICE_ROLE_KEY
    ) {
      // Fallback before migration 006 is applied: check if any household member email is a super admin
      const memberEmails = ctx.members
        .map((m) => m.email?.toLowerCase())
        .filter((e): e is string => Boolean(e));
      if (memberEmails.length > 0) {
        const adminClient = createSupabaseAdminClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL,
          process.env.SUPABASE_SERVICE_ROLE_KEY,
          { auth: { persistSession: false, autoRefreshToken: false } }
        );
        const { data: saRows } = await adminClient
          .from("app_super_admins")
          .select("email");
        if (
          Array.isArray(saRows) &&
          saRows.some((r) =>
            memberEmails.includes(String(r.email || "").toLowerCase())
          )
        ) {
          e2eeExempt = true;
        }
      }
    }

    if (!remRes.error && remRes.data) {
      remindersTableReady = true;
      initialReminders = remRes.data as ReminderItem[];
    }
    if (!accRes.error && Array.isArray(accRes.data)) {
      allAccounts = accRes.data as AccountWithBalance[];
      freespaceAccounts = allAccounts.filter((a) => a.type === "freespace");
    }
    if (!schedRes.error && Array.isArray(schedRes.data)) {
      initialSchedules = schedRes.data as ScheduledTransactionItem[];

      // Only invoke atomic runner RPC if at least 1 active schedule is due today (0 extra RPCs otherwise)
      const hasDue = initialSchedules.some(
        (s) => s.is_active && s.next_run_date <= todayISO
      );
      if (hasDue) {
        const { data: execData, error: execErr } = await supabase.rpc(
          "run_due_scheduled_transactions",
          {
            p_household_id: ctx.household.id,
            p_today: todayISO,
          }
        );

        if (!execErr && Array.isArray(execData) && execData.length > 0) {
          justExecutedSchedules = execData as ExecutedScheduleNotice[];
          // Refresh sidebar Freespace & remaining schedules so UI reflects executed transactions immediately
          const [refreshedAcc, refreshedSched] = await Promise.all([
            supabase.rpc("get_account_balances", {
              p_household_id: ctx.household.id,
            }),
            supabase
              .from("scheduled_transactions")
              .select("*")
              .eq("household_id", ctx.household.id)
              .eq("is_active", true)
              .order("next_run_date", { ascending: true }),
          ]);
          if (!refreshedAcc.error && Array.isArray(refreshedAcc.data)) {
            allAccounts = refreshedAcc.data as AccountWithBalance[];
            freespaceAccounts = allAccounts.filter((a) => a.type === "freespace");
          }
          if (!refreshedSched.error && Array.isArray(refreshedSched.data)) {
            initialSchedules = refreshedSched.data as ScheduledTransactionItem[];
          }
        }
      }
    }
  } catch {
    // Graceful fallback if query fails
  }

  return (
    <AppShell
      household={ctx.household}
      currentMember={ctx.currentMember}
      members={ctx.members}
      userEmail={ctx.user.email}
      userAvatar={ctx.user.avatarUrl}
      initialReminders={initialReminders}
      remindersTableReady={remindersTableReady}
      allAccounts={allAccounts}
      freespaceAccounts={freespaceAccounts}
      goals={allGoals}
      categories={allCategories}
      initialSchedules={initialSchedules}
      justExecutedSchedules={justExecutedSchedules}
      isSuperAdmin={isSuperAdmin}
      e2eeExempt={e2eeExempt}
      pendingAccessCount={pendingAccessCount}
      monthExpense={currentMonthExpense}
      monthlyBudget={currentMonthlyBudget}
      monthLabel={currentMonthLabel}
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
        <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center p-4 lg:p-6">
          <DinoLoader />
        </div>
      }
    >
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </React.Suspense>
  );
}
