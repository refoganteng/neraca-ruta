import * as React from "react";
import { redirect } from "next/navigation";
import { getHouseholdContext, isSupabaseConfigured } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/app-shell";
import AppLoading from "@/app/(app)/loading";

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

  return (
    <AppShell
      household={ctx.household}
      currentMember={ctx.currentMember}
      userEmail={ctx.user.email}
      userAvatar={ctx.user.avatarUrl}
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
