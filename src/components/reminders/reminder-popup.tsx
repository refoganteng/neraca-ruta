"use client";

import * as React from "react";
import Link from "next/link";
import { MdArrowForward, MdCheckCircle, MdEventRepeat, MdNotificationsActive } from "react-icons/md";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { formatDaysSummary } from "@/lib/reminders";
import { useReminders } from "@/components/reminders/reminder-provider";

export function ReminderPopup() {
  const {
    hydrated,
    reminders,
    dueToday,
    todayDay,
    isDismissedToday,
    manualOpen,
    closePopup,
    dismissToday,
  } = useReminders();

  const autoOpen = hydrated && dueToday.length > 0 && !isDismissedToday;
  const shouldOpen = manualOpen || autoOpen;

  if (!shouldOpen) return null;

  const activeReminders = reminders.filter((r) => r.is_enabled);
  const itemsToShow = dueToday.length > 0 ? dueToday : activeReminders;
  const isDueMode = dueToday.length > 0;

  const handleClose = () => {
    if (autoOpen) dismissToday();
    else closePopup();
  };

  return (
    <Modal
      open={shouldOpen}
      onClose={handleClose}
      centered
      title={isDueMode ? "Pengingat Hari Ini" : "Daftar Pengingat Aktif"}
      description={
        isDueMode
          ? `Tanggal ${todayDay} bulan ini memiliki ${dueToday.length} pengingat aktif.`
          : `Tidak ada pengingat khusus tanggal ${todayDay}. Berikut pengingat rutin yang aktif.`
      }
      className="sm:max-w-md"
    >
      <div className="space-y-4">
        {itemsToShow.length === 0 ? (
          <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)] p-4 text-center text-xs text-[var(--text-muted)]">
            Belum ada pengingat aktif. Tambahkan pengingat baru di halaman Reminder.
          </div>
        ) : (
          <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-0.5">
            {itemsToShow.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-[var(--saving-fill)]/35 bg-[var(--saving-tint)]/70 p-3.5 space-y-2"
              >
                <div className="flex items-start gap-2.5">
                  <div className="h-8 w-8 rounded-lg bg-[var(--saving-fill)]/20 text-[var(--saving-text)] flex items-center justify-center shrink-0 mt-0.5">
                    <MdNotificationsActive className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      {item.title}
                    </p>
                    {item.description ? (
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                        {item.description}
                      </p>
                    ) : null}
                    <p className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] mt-1.5">
                      <MdEventRepeat className="h-3 w-3" aria-hidden="true" />
                      {formatDaysSummary(item.days)}
                    </p>
                  </div>
                </div>

                {item.action_path ? (
                  <div className="pt-1">
                    <Link
                      href={item.action_path}
                      onClick={handleClose}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-solid)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 transition-opacity"
                    >
                      {item.action_label || "Buka Halaman"}
                      <MdArrowForward className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-default)]">
          <Link
            href="/reminder"
            onClick={handleClose}
            className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
          >
            Atur Reminder
          </Link>
          <Button type="button" variant="outline" size="sm" onClick={handleClose}>
            <MdCheckCircle className="h-3.5 w-3.5" aria-hidden="true" />
            {isDueMode ? "Sudah Dicek Hari Ini" : "Tutup"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
