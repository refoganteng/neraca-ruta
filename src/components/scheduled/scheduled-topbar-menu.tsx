"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, CalendarClock, CheckCircle2 } from "lucide-react";
import {
  cn,
  formatDateID,
  formatIDR,
  getJakartaDateParts,
  MONTHS_ID,
} from "@/lib/utils";
import {
  buildCurrentMonthQueue,
  SCHEDULE_FREQUENCY_LABELS,
} from "@/lib/scheduled";
import type {
  ExecutedScheduleNotice,
  ScheduledTransactionItem,
} from "@/types/database";

interface ScheduledTopbarMenuProps {
  schedules: ScheduledTransactionItem[];
  justExecuted: ExecutedScheduleNotice[];
}

export function ScheduledTopbarMenu({
  schedules,
  justExecuted,
}: ScheduledTopbarMenuProps) {
  const [open, setOpen] = React.useState(false);
  const [dismissedNotice, setDismissedNotice] = React.useState(false);

  const queue = React.useMemo(
    () => buildCurrentMonthQueue(schedules),
    [schedules]
  );

  const { month, year } = getJakartaDateParts();
  const hasNewExecuted = !dismissedNotice && justExecuted.length > 0;
  const badgeCount = hasNewExecuted ? justExecuted.length : queue.length;

  return (
    <div
      className="relative"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <Link
        href="/terjadwal"
        onClick={() => {
          if (hasNewExecuted) setDismissedNotice(true);
        }}
        className={cn(
          "inline-flex items-center gap-2 rounded-xl border px-2.5 sm:px-3 h-9 text-xs font-medium transition-colors",
          hasNewExecuted
            ? "border-[var(--accent-solid)]/50 bg-[var(--accent-tint)] text-[var(--accent-text)]"
            : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
        )}
        title="Lihat antrean & kelola transaksi terjadwal"
      >
        <CalendarClock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="hidden md:inline whitespace-nowrap">
          {hasNewExecuted
            ? `${justExecuted.length} Terjadwal Dijalankan`
            : "Transaksi Terjadwal"}
        </span>
        {badgeCount > 0 ? (
          <span
            className={cn(
              "inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold tabular-nums",
              hasNewExecuted
                ? "bg-[var(--accent-solid)] text-white"
                : "bg-[var(--bg-muted)] text-[var(--text-primary)]"
            )}
          >
            {badgeCount}
          </span>
        ) : null}
      </Link>

      {/* Hover Popover showing current month's queue */}
      {open ? (
        <div className="absolute right-0 top-full pt-2 z-50 w-[300px] sm:w-[340px]">
          <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border-default)] flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  Antrean {MONTHS_ID[month - 1]} {year}
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {queue.length > 0
                    ? `${queue.length} jadwal tersisa bulan ini`
                    : "Tidak ada antrean tersisa bulan ini"}
                </p>
              </div>
              <CalendarClock
                className="h-4 w-4 text-[var(--text-muted)] shrink-0"
                aria-hidden="true"
              />
            </div>

            {hasNewExecuted ? (
              <div className="px-4 py-2.5 bg-[var(--accent-tint)] border-b border-[var(--accent-solid)]/25 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--accent-text)]">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Baru dijalankan otomatis hari ini
                  </span>
                  <button
                    type="button"
                    onClick={() => setDismissedNotice(true)}
                    className="text-[10px] text-[var(--accent-text)] underline"
                  >
                    Tutup
                  </button>
                </div>
                {justExecuted.map((ex, i) => (
                  <div
                    key={`${ex.id}-${i}`}
                    className="flex items-center justify-between gap-2 text-[11px]"
                  >
                    <span className="text-[var(--text-primary)] truncate">
                      {ex.description}
                    </span>
                    <span className="font-semibold tabular-nums text-[var(--accent-text)] shrink-0">
                      {formatIDR(ex.amount, true)}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}

            <div className="max-h-64 overflow-y-auto divide-y divide-[var(--border-default)]">
              {queue.length === 0 ? (
                <p className="px-4 py-6 text-center text-xs text-[var(--text-muted)]">
                  Belum ada antrean transaksi terjadwal tersisa di bulan ini.
                </p>
              ) : (
                queue.map((item, idx) => {
                  const isPositive = item.tx_type === "income";
                  const isExpense =
                    item.tx_type === "expense" ||
                    item.tx_type === "expense_from_saving";
                  return (
                    <div
                      key={`${item.scheduleId}-${item.date}-${idx}`}
                      className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-[var(--bg-subtle)]/50"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                          {item.description}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {formatDateID(item.date)} •{" "}
                          {SCHEDULE_FREQUENCY_LABELS[item.frequency]}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "text-xs font-semibold tabular-nums shrink-0",
                          isPositive
                            ? "text-[var(--accent-text)]"
                            : isExpense
                              ? "text-[var(--expense-text)]"
                              : "text-[var(--saving-text)]"
                        )}
                      >
                        {isPositive ? "+" : isExpense ? "-" : ""}
                        {formatIDR(item.amount, true)}
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            <div className="px-4 py-2.5 border-t border-[var(--border-default)] bg-[var(--bg-subtle)]/40">
              <Link
                href="/terjadwal"
                onClick={() => setOpen(false)}
                className="inline-flex items-center justify-between w-full text-xs font-semibold text-[var(--accent-text)] hover:underline"
              >
                <span>Kelola Transaksi Terjadwal</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
