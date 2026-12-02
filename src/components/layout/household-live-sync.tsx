"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  markLedgerMutated,
  subscribeLedgerMutations,
} from "@/lib/mutation-sync";

const VISIBILITY_REFRESH_COOLDOWN_MS = 10_000;
const ROUTE_DEDUPE_MS = 800;

export function HouseholdLiveSync() {
  const router = useRouter();
  const pathname = usePathname();
  const refreshTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const hiddenAtRef = React.useRef<number | null>(null);
  const lastVisibilitySyncRef = React.useRef<number>(0);
  const lastRouterRefreshRef = React.useRef<number>(0);
  const prevPathnameRef = React.useRef<string>(pathname);

  const scheduleRouterRefresh = React.useCallback(
    (delayMs = 120) => {
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
      }
      refreshTimerRef.current = setTimeout(() => {
        refreshTimerRef.current = null;
        lastRouterRefreshRef.current = Date.now();
        router.refresh();
      }, delayMs);
    },
    [router]
  );

  // 1. Refresh AppShell & active Server Components whenever any mutation happens
  //    (local submit, global + FAB, or another tab on the same browser via BroadcastChannel)
  React.useEffect(() => {
    const unsubscribe = subscribeLedgerMutations(() => {
      scheduleRouterRefresh(120);
    });
    return () => {
      unsubscribe();
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
      }
    };
  }, [scheduleRouterRefresh]);

  // 2. Refresh on every menu navigation so clicking any sidebar/bottom-bar route
  //    always reflects the latest transactions & balances (even from another device)
  //    without requiring a manual browser refresh.
  React.useEffect(() => {
    if (prevPathnameRef.current === pathname) return;
    prevPathnameRef.current = pathname;

    const now = Date.now();
    if (now - lastRouterRefreshRef.current < ROUTE_DEDUPE_MS) return;
    scheduleRouterRefresh(80);
  }, [pathname, scheduleRouterRefresh]);

  // 3. 7-day Supabase Auth session keepalive + silent resync when returning to tab/PWA
  React.useEffect(() => {
    const supabase = createClient();
    supabase.auth.startAutoRefresh();

    const {
      data: { subscription: authSub },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        router.push("/login");
        router.refresh();
      }
    });

    const syncOnResume = async () => {
      const now = Date.now();
      try {
        await supabase.auth.getSession();
      } catch {
        // ignore transient network errors
      }
      if (now - lastVisibilitySyncRef.current < VISIBILITY_REFRESH_COOLDOWN_MS) {
        return;
      }
      lastVisibilitySyncRef.current = now;
      markLedgerMutated({ source: "visibility", broadcast: false });
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        hiddenAtRef.current = Date.now();
        supabase.auth.stopAutoRefresh();
      } else {
        supabase.auth.startAutoRefresh();
        const hiddenDuration =
          hiddenAtRef.current !== null ? Date.now() - hiddenAtRef.current : 0;
        hiddenAtRef.current = null;
        if (hiddenDuration >= VISIBILITY_REFRESH_COOLDOWN_MS) {
          void syncOnResume();
        }
      }
    };

    const handleOnline = () => {
      supabase.auth.startAutoRefresh();
      void syncOnResume();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("online", handleOnline);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("online", handleOnline);
      authSub.unsubscribe();
      supabase.auth.stopAutoRefresh();
    };
  }, [router]);

  return null;
}
