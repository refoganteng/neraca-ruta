"use client";

import * as React from "react";
import { MdChevronLeft, MdChevronRight } from "react-icons/md";
import { cn, getJakartaDateParts, getJakartaTodayISO, MONTHS_ID } from "@/lib/utils";

const DAY_HEADERS = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"] as const;
const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

function parseISO(iso?: string): { year: number; month: number; day: number } | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return null;
  return { year: y, month: m, day: d };
}

function toISO(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export interface CalendarProps {
  selected?: string;
  onSelect: (isoDate: string) => void;
  minDate?: string;
  maxDate?: string;
  onClear?: () => void;
  className?: string;
}

export function Calendar({
  selected,
  onSelect,
  minDate,
  maxDate,
  onClear,
  className,
}: CalendarProps) {
  const todayISO = getJakartaTodayISO();
  const initial = parseISO(selected) ?? getJakartaDateParts();

  const [viewYear, setViewYear] = React.useState(initial.year);
  const [viewMonth, setViewMonth] = React.useState(initial.month); // 1..12
  const [pickerView, setPickerView] = React.useState<"days" | "months" | "years">("days");

  const [prevSelected, setPrevSelected] = React.useState(selected);
  if (prevSelected !== selected) {
    setPrevSelected(selected);
    const parsed = parseISO(selected);
    if (parsed) {
      setViewYear(parsed.year);
      setViewMonth(parsed.month);
    }
  }

  const isDisabled = React.useCallback(
    (iso: string) => {
      if (minDate && iso < minDate) return true;
      if (maxDate && iso > maxDate) return true;
      return false;
    },
    [minDate, maxDate]
  );

  const goPrev = () => {
    if (pickerView === "years") {
      setViewYear((y) => y - 12);
      return;
    }
    if (pickerView === "months") {
      setViewYear((y) => y - 1);
      return;
    }
    if (viewMonth === 1) {
      setViewMonth(12);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNext = () => {
    if (pickerView === "years") {
      setViewYear((y) => y + 12);
      return;
    }
    if (pickerView === "months") {
      setViewYear((y) => y + 1);
      return;
    }
    if (viewMonth === 12) {
      setViewMonth(1);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  // Build calendar cells for current viewYear / viewMonth (Sunday start)
  const dayCells = React.useMemo(() => {
    const firstWeekday = new Date(Date.UTC(viewYear, viewMonth - 1, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate();
    const prevMonthYear = viewMonth === 1 ? viewYear - 1 : viewYear;
    const prevMonthNum = viewMonth === 1 ? 12 : viewMonth - 1;
    const daysInPrevMonth = new Date(
      Date.UTC(prevMonthYear, prevMonthNum, 0)
    ).getUTCDate();

    const cells: { iso: string; day: number; outside: boolean }[] = [];

    for (let i = firstWeekday - 1; i >= 0; i -= 1) {
      const d = daysInPrevMonth - i;
      cells.push({
        iso: toISO(prevMonthYear, prevMonthNum, d),
        day: d,
        outside: true,
      });
    }

    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push({
        iso: toISO(viewYear, viewMonth, d),
        day: d,
        outside: false,
      });
    }

    const nextMonthYear = viewMonth === 12 ? viewYear + 1 : viewYear;
    const nextMonthNum = viewMonth === 12 ? 1 : viewMonth + 1;
    const totalCells = cells.length <= 35 ? 35 : 42;
    for (let d = 1; cells.length < totalCells; d += 1) {
      cells.push({
        iso: toISO(nextMonthYear, nextMonthNum, d),
        day: d,
        outside: true,
      });
    }

    return cells;
  }, [viewYear, viewMonth]);

  const yearBlockStart = Math.floor(viewYear / 12) * 12;
  const yearGrid = Array.from({ length: 12 }, (_, idx) => yearBlockStart + idx);
  const todayDisabled = isDisabled(todayISO);

  return (
    <div
      data-slot="calendar"
      className={cn("w-[280px] select-none p-3 space-y-2.5", className)}
    >
      {/* Header Navigation */}
      <div className="flex items-center justify-between gap-1">
        <button
          type="button"
          onClick={goPrev}
          aria-label="Sebelumnya"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] transition-colors"
        >
          <MdChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-1">
          {pickerView === "days" ? (
            <>
              <button
                type="button"
                onClick={() => setPickerView("months")}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
              >
                {MONTHS_ID[viewMonth - 1]}
              </button>
              <button
                type="button"
                onClick={() => setPickerView("years")}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors tabular-nums privacy-keep"
              >
                {viewYear}
              </button>
            </>
          ) : pickerView === "months" ? (
            <button
              type="button"
              onClick={() => setPickerView("years")}
              className="rounded-lg px-2 py-1 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors tabular-nums privacy-keep"
            >
              {viewYear}
            </button>
          ) : (
            <span className="px-2 py-1 text-xs font-semibold text-[var(--text-primary)] tabular-nums privacy-keep">
              {yearBlockStart} - {yearBlockStart + 11}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={goNext}
          aria-label="Berikutnya"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] transition-colors"
        >
          <MdChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* Days Grid */}
      {pickerView === "days" ? (
        <div className="space-y-1">
          <div className="grid grid-cols-7 text-center">
            {DAY_HEADERS.map((d) => (
              <span
                key={d}
                className="py-1 text-[11px] font-medium text-[var(--text-muted)]"
              >
                {d}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-0.5">
            {dayCells.map((cell) => {
              const isSelected = selected === cell.iso;
              const isToday = todayISO === cell.iso;
              const disabled = isDisabled(cell.iso);

              return (
                <button
                  key={cell.iso}
                  type="button"
                  disabled={disabled}
                  onClick={() => onSelect(cell.iso)}
                  aria-pressed={isSelected}
                  className={cn(
                    "inline-flex h-8 w-full items-center justify-center rounded-lg text-xs transition-colors tabular-nums privacy-keep",
                    isSelected
                      ? "bg-[var(--accent-solid)] font-semibold text-white shadow-2xs"
                      : isToday
                        ? "border border-[var(--accent-solid)]/60 bg-[var(--accent-tint)]/60 font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-tint)]"
                        : cell.outside
                          ? "text-[var(--text-muted)]/45 hover:bg-[var(--bg-subtle)]/60"
                          : "text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]",
                    disabled && "opacity-30 pointer-events-none"
                  )}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>
        </div>
      ) : pickerView === "months" ? (
        <div className="grid grid-cols-3 gap-1.5 py-1">
          {SHORT_MONTHS.map((mLabel, idx) => {
            const monthNum = idx + 1;
            const active = monthNum === viewMonth;
            return (
              <button
                key={mLabel}
                type="button"
                onClick={() => {
                  setViewMonth(monthNum);
                  setPickerView("days");
                }}
                className={cn(
                  "rounded-lg py-2 text-xs font-medium transition-colors",
                  active
                    ? "bg-[var(--accent-solid)] text-white font-semibold"
                    : "text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                )}
              >
                {mLabel}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-1.5 py-1">
          {yearGrid.map((yr) => {
            const active = yr === viewYear;
            return (
              <button
                key={yr}
                type="button"
                onClick={() => {
                  setViewYear(yr);
                  setPickerView("months");
                }}
                className={cn(
                  "rounded-lg py-2 text-xs font-medium transition-colors tabular-nums privacy-keep",
                  active
                    ? "bg-[var(--accent-solid)] text-white font-semibold"
                    : "text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                )}
              >
                {yr}
              </button>
            );
          })}
        </div>
      )}

      {/* Footer Quick Actions */}
      <div className="flex items-center justify-between border-t border-[var(--border-default)] pt-2">
        <button
          type="button"
          disabled={todayDisabled}
          onClick={() => {
            const t = getJakartaDateParts();
            setViewYear(t.year);
            setViewMonth(t.month);
            setPickerView("days");
            onSelect(todayISO);
          }}
          className="rounded-lg px-2 py-1 text-xs font-medium text-[var(--accent-text)] hover:bg-[var(--accent-tint)] transition-colors disabled:opacity-40 disabled:pointer-events-none"
        >
          Hari Ini
        </button>

        {onClear && selected ? (
          <button
            type="button"
            onClick={onClear}
            className="rounded-lg px-2 py-1 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] transition-colors"
          >
            Hapus
          </button>
        ) : null}
      </div>
    </div>
  );
}
