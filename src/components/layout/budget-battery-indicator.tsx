"use client";

import * as React from "react";
import Link from "next/link";
import { MdArrowForward } from "react-icons/md";
import { cn, formatIDR } from "@/lib/utils";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";

interface BudgetBatteryIndicatorProps {
  monthExpense: number;
  monthlyBudget: number;
  monthLabel: string;
}

export function BudgetBatteryIndicator({
  monthExpense,
  monthlyBudget,
  monthLabel,
}: BudgetBatteryIndicatorProps) {
  const [open, setOpen] = React.useState(false);

  const hasBudget = monthlyBudget > 0;
  const usedPct = hasBudget
    ? Math.round((monthExpense / monthlyBudget) * 100)
    : 0;
  const remainingPct = hasBudget ? Math.max(0, 100 - usedPct) : 0;
  const remainingAmount = monthlyBudget - monthExpense;

  // Battery fill represents remaining budget (100% full = belum terpakai, 0% = habis/melebihi batas)
  const batteryFillPct = !hasBudget
    ? 0
    : usedPct >= 100
      ? 12
      : Math.max(8, remainingPct);

  const batteryColorClass = !hasBudget
    ? "bg-[var(--text-muted)]/40"
    : usedPct > 100
      ? "bg-[#DC2626]"
      : usedPct >= 90
        ? "bg-[#E07A47]"
        : usedPct >= 70
          ? "bg-[#EAB308]"
          : "bg-[#7CB518]";

  const batteryBorderClass =
    hasBudget && usedPct > 100
      ? "border-[#DC2626]/70 bg-[var(--danger-tint)]/70"
      : "border-[var(--border-default)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)]";

  // Modal bar scales 0%..125% (100% cutoff at 80% track width)
  const modalBarWidth = hasBudget ? Math.min(100, (usedPct / 125) * 100) : 0;

  const tooltip = !hasBudget
    ? `Batas Pengeluaran Bulanan (${monthLabel}): Belum diatur`
    : usedPct > 100
      ? `Batas Pengeluaran Bulanan (${monthLabel}): Melebihi batas (${usedPct}%)`
      : `Batas Pengeluaran Bulanan (${monthLabel}): Sisa ${remainingPct}% (Terpakai ${usedPct}%)`;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={tooltip}
        title={tooltip}
        className={cn(
          "relative inline-flex items-center justify-center rounded-xl border h-9 px-2 transition-colors shrink-0",
          batteryBorderClass
        )}
      >
        <span className="inline-flex items-center" aria-hidden="true">
          <span
            className={cn(
              "relative inline-flex h-[15px] w-[26px] items-center rounded-[4px] border-[1.5px] p-[1.5px] overflow-hidden",
              hasBudget && usedPct > 100
                ? "border-[#DC2626]"
                : "border-[var(--text-secondary)]"
            )}
          >
            <span
              className={cn(
                "h-full rounded-[2px] transition-all duration-300",
                batteryColorClass
              )}
              style={{ width: `${batteryFillPct}%` }}
            />
          </span>
          <span
            className={cn(
              "h-[7px] w-[2.5px] rounded-r-[1.5px] ml-[1px]",
              hasBudget && usedPct > 100
                ? "bg-[#DC2626]"
                : "bg-[var(--text-secondary)]"
            )}
          />
        </span>
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        centered
        title="Batas Pengeluaran Bulanan"
        description={`Periode ${monthLabel} (realisasi vs total budget kategori)`}
      >
        <div className="space-y-4">
          {!hasBudget ? (
            <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/50 p-4 text-xs text-[var(--text-secondary)] leading-relaxed">
              Belum ada budget bulanan yang diatur pada kategori pengeluaran.
              Atur budget tiap kategori agar indikator baterai ini memantau
              sisa batas pengeluaran rumah tangga Anda secara otomatis.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/40 p-3">
                  <p className="text-[11px] text-[var(--text-muted)]">Terpakai</p>
                  <p className="mt-0.5 text-xs sm:text-sm font-bold tabular-nums text-[var(--text-primary)]">
                    {formatIDR(monthExpense, true)}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/40 p-3">
                  <p className="text-[11px] text-[var(--text-muted)]">Batas 100%</p>
                  <p className="mt-0.5 text-xs sm:text-sm font-bold tabular-nums text-[var(--text-primary)]">
                    {formatIDR(monthlyBudget, true)}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/40 p-3">
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {remainingAmount >= 0 ? "Sisa Budget" : "Melebihi"}
                  </p>
                  <p
                    className={cn(
                      "mt-0.5 text-xs sm:text-sm font-bold tabular-nums",
                      remainingAmount >= 0
                        ? "text-[var(--accent-text)]"
                        : "text-[var(--danger-text)]"
                    )}
                  >
                    {formatIDR(Math.abs(remainingAmount), true)}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <div
                  className="relative pt-4 pb-1"
                  aria-label={`Pemakaian budget ${usedPct}%`}
                >
                  <span
                    className="absolute top-0 -translate-x-1/2 text-[10px] font-semibold text-[var(--text-muted)]"
                    style={{ left: "80%" }}
                  >
                    100%
                  </span>
                  <div className="relative h-3.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all",
                        batteryColorClass
                      )}
                      style={{ width: `${modalBarWidth}%` }}
                    />
                  </div>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-3.5 bottom-0.5 w-0.5 bg-[var(--text-primary)]/70"
                    style={{ left: "80%" }}
                  />
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                    Terpakai {usedPct}%
                  </span>
                  <span className="text-[var(--text-muted)] tabular-nums">
                    {remainingAmount >= 0
                      ? `Baterai tersisa ${remainingPct}%`
                      : `Over budget ${usedPct - 100}%`}
                  </span>
                </div>
              </div>
            </>
          )}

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
              href="/budget"
              onClick={() => setOpen(false)}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-4 text-xs font-semibold text-white hover:opacity-90 transition-opacity w-full sm:w-auto"
            >
              <span>Atur Budget &amp; Kategori</span>
              <MdArrowForward className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </Modal>
    </>
  );
}
