"use client";

import * as React from "react";
import {
  dismissRemindersForToday,
  getDueReminders,
  getTodayDayOfMonth,
  getTodayLocalKey,
  readDismissedKey,
  REMINDERS_DISMISS_EVENT,
  resetDismissedToday,
} from "@/lib/reminders";
import type { ReminderItem } from "@/types/database";

interface ReminderContextValue {
  householdId: string;
  hydrated: boolean;
  tableReady: boolean;
  reminders: ReminderItem[];
  setReminders: React.Dispatch<React.SetStateAction<ReminderItem[]>>;
  dueToday: ReminderItem[];
  todayDay: number;
  isDismissedToday: boolean;
  manualOpen: boolean;
  openPopup: () => void;
  closePopup: () => void;
  dismissToday: () => void;
  resetDismissed: () => void;
}

const ReminderContext = React.createContext<ReminderContextValue | null>(null);

function subscribeDismiss(callback: () => void) {
  window.addEventListener(REMINDERS_DISMISS_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(REMINDERS_DISMISS_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

export function ReminderProvider({
  householdId,
  initialReminders,
  tableReady,
  children,
}: {
  householdId: string;
  initialReminders: ReminderItem[];
  tableReady: boolean;
  children: React.ReactNode;
}) {
  const [reminders, setReminders] = React.useState<ReminderItem[]>(initialReminders);
  const [manualOpen, setManualOpen] = React.useState(false);

  const dismissedDate = React.useSyncExternalStore(
    subscribeDismiss,
    () => readDismissedKey(householdId),
    () => "__SSR__"
  );

  const hydrated = dismissedDate !== "__SSR__";
  const todayDay = hydrated ? getTodayDayOfMonth() : 0;
  const todayKey = hydrated ? getTodayLocalKey() : "";

  const dueToday = React.useMemo(
    () => (hydrated ? getDueReminders(reminders, todayDay) : []),
    [hydrated, reminders, todayDay]
  );

  const isDismissedToday = hydrated && dismissedDate === todayKey;

  const value = React.useMemo<ReminderContextValue>(
    () => ({
      householdId,
      hydrated,
      tableReady,
      reminders,
      setReminders,
      dueToday,
      todayDay,
      isDismissedToday,
      manualOpen,
      openPopup: () => setManualOpen(true),
      closePopup: () => setManualOpen(false),
      dismissToday: () => {
        setManualOpen(false);
        dismissRemindersForToday(householdId);
      },
      resetDismissed: () => {
        resetDismissedToday(householdId);
        setManualOpen(true);
      },
    }),
    [
      householdId,
      hydrated,
      tableReady,
      reminders,
      dueToday,
      todayDay,
      isDismissedToday,
      manualOpen,
    ]
  );

  return (
    <ReminderContext.Provider value={value}>
      {children}
    </ReminderContext.Provider>
  );
}

export function useReminders(): ReminderContextValue {
  const ctx = React.useContext(ReminderContext);
  if (!ctx) {
    throw new Error("useReminders must be used within ReminderProvider");
  }
  return ctx;
}
