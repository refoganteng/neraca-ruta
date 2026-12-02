"use client";

import * as React from "react";
import Link from "next/link";
import { MdAccessTime, MdArrowForward, MdCheckCircle, MdEventRepeat } from "react-icons/md";
import { cn, formatDateID, formatIDR } from "@/lib/utils";
import {
  buildRollingWindowQueue,
  SCHEDULE_FREQUENCY_LABELS,
} from "@/lib/scheduled";
import { DecryptedText } from "@/components/crypto/crypto-provider";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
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
    () => buildRollingWindowQueue(schedules, 10, 20),
    [schedules]
  );

  const upcomingOrPendingCount = React.useMemo(
    () => queue.filter((q) => q.status !== "executed").length,
    [queue]
  );

  const hasNewExecuted = !dismissedNotice && justExecuted.length > 0;
  const badgeCount = hasNewExecuted
    ? justExecuted.length
    : upcomingOrPendingCount;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={
          hasNewExecuted
            ? `${justExecuted.length} transaksi terjadwal baru dijalankan`
            : "Lihat antrean transaksi terjadwal"
        }
        title={
          hasNewExecuted
            ? `${justExecuted.length} transaksi terjadwal baru dijalankan hari ini`
            : upcomingOrPendingCount > 0
              ? `Transaksi Terjadwal (${upcomingOrPendingCount} antrean)`
              : "Transaksi Terjadwal"
        }
        className={cn(
          "relative inline-flex items-center justify-center rounded-xl border h-9 w-9 transition-colors shrink-0",
          hasNewExecuted
            ? "border-[var(--accent-solid)]/50 bg-[var(--accent-tint)] text-[var(--accent-text)]"
            : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
        )}
      >
        <MdEventRepeat className="h-4 w-4 shrink-0" aria-hidden="true" />
        {badgeCount > 0 ? (
          <span
            className={cn(
              "absolute -top-1 -right-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold tabular-nums privacy-keep ring-2 ring-[var(--bg-surface)]",
              hasNewExecuted
                ? "bg-[var(--accent-solid)] text-white"
                : "bg-[var(--saving-fill)] text-[#1F1B16]"
            )}
          >
            {badgeCount > 99 ? "99+" : badgeCount}
          </span>
        ) : null}
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        centered
        title="Antrean Transaksi Terjadwal"
        description={
          upcomingOrPendingCount > 0
            ? `${upcomingOrPendingCount} jadwal akan datang atau menunggu saldo (-10 hr s.d. +20 hr)`
            : "Pantauan jadwal otomatis -10 hari s.d. +20 hari dari hari ini"
        }
        className="sm:max-w-lg"
      >
        <div className="space-y-4">
          {hasNewExecuted ? (
            <div className="rounded-xl border border-[var(--accent-solid)]/30 bg-[var(--accent-tint)] p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-text)]">
                  <MdCheckCircle className="h-4 w-4" aria-hidden="true" />
                  Baru dijalankan otomatis hari ini
                </span>
                <button
                  type="button"
                  onClick={() => setDismissedNotice(true)}
                  className="text-[11px] font-medium text-[var(--accent-text)] hover:underline"
                >
                  Tandai dibaca
                </button>
              </div>
              <div className="space-y-1.5">
                {justExecuted.map((ex, i) => (
                  <div
                    key={`${ex.id}-${i}`}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="text-[var(--text-primary)] truncate">
                      <DecryptedText value={ex.description} />
                    </span>
                    <span className="font-semibold tabular-nums text-[var(--accent-text)] shrink-0">
                      {formatIDR(ex.amount, true)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <div className="rounded-xl border border-[var(--border-default)] overflow-hidden">
            <div className="max-h-80 overflow-y-auto divide-y divide-[var(--border-default)]">
              {queue.length === 0 ? (
                <p className="px-4 py-8 text-center text-xs text-[var(--text-muted)]">
                  Belum ada transaksi terjadwal dalam 10 hari terakhir maupun 20
                  hari ke depan.
                </p>
              ) : (
                queue.map((item, idx) => {
                  const isPositive = item.tx_type === "income";
                  const isExpense =
                    item.tx_type === "expense" ||
                    item.tx_type === "expense_from_saving";
                  const isExecuted = item.status === "executed";
                  const isPending = item.status === "pending";

                  return (
                    <div
                      key={`${item.scheduleId}-${item.date}-${item.status}-${idx}`}
                      className={cn(
                        "px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--bg-subtle)]/50",
                        isExecuted && "opacity-65"
                      )}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {isExecuted ? (
                            <MdCheckCircle
                              className="h-3.5 w-3.5 text-[var(--accent-text)] shrink-0"
                              aria-label="Sudah dijalankan"
                            />
                          ) : isPending ? (
                            <MdAccessTime
                              className="h-3.5 w-3.5 text-[var(--saving-text)] shrink-0"
                              aria-label="Menunggu saldo"
                            />
                          ) : null}
                          <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                            <DecryptedText value={item.description} />
                          </p>
                        </div>
                        <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                          {formatDateID(item.date)} •{" "}
                          {isExecuted
                            ? "Sudah jalan"
                            : isPending
                              ? "Menunggu saldo"
                              : SCHEDULE_FREQUENCY_LABELS[item.frequency]}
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
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setOpen(false)}
              className="w-full sm:w-auto"
            >
              Tutup
            </Button>
            <Link
              href="/terjadwal"
              onClick={() => {
                if (hasNewExecuted) setDismissedNotice(true);
                setOpen(false);
              }}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-4 text-xs font-semibold text-white hover:opacity-90 transition-opacity w-full sm:w-auto"
            >
              <span>Kelola Transaksi Terjadwal</span>
              <MdArrowForward className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </Modal>
    </>
  );
}
