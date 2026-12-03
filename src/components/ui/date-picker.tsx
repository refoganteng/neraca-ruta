"use client";

import * as React from "react";
import { MdCalendarToday, MdClose } from "react-icons/md";
import { cn } from "@/lib/utils";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export interface DatePickerProps {
  id?: string;
  value: string;
  onChange: (nextIso: string) => void;
  placeholder?: string;
  min?: string;
  max?: string;
  disabled?: boolean;
  clearable?: boolean;
  ariaLabel?: string;
  className?: string;
}

function formatDisplayDDMMYYYY(isoDate: string): string {
  if (!isoDate) return "";
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function DatePicker({
  id,
  value,
  onChange,
  placeholder = "dd/mm/yyyy",
  min,
  max,
  disabled = false,
  clearable = false,
  ariaLabel,
  className,
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false);

  const handleSelect = (iso: string) => {
    onChange(iso);
    setOpen(false);
  };

  const handleClear = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    onChange("");
    setOpen(false);
  };

  return (
    <Popover
      open={disabled ? false : open}
      onOpenChange={(next) => {
        if (!disabled) setOpen(next);
      }}
      modal={false}
    >
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          disabled={disabled}
          aria-label={ariaLabel}
          data-slot="date-picker-trigger"
          className={cn(
            "flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-sm transition-colors hover:border-[var(--text-muted)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-fill)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg-surface)] disabled:cursor-not-allowed disabled:opacity-50",
            className
          )}
        >
          <span
            className={cn(
              "truncate text-left tabular-nums privacy-keep",
              value ? "text-[var(--text-primary)]" : "text-[var(--text-muted)]"
            )}
          >
            {value ? formatDisplayDDMMYYYY(value) : placeholder}
          </span>

          <span className="flex items-center gap-1 shrink-0">
            {clearable && value && !disabled ? (
              <span
                role="button"
                tabIndex={-1}
                aria-label="Hapus tanggal"
                onClick={handleClear}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleClear();
                  }
                }}
                className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
              >
                <MdClose className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            ) : null}
            <MdCalendarToday
              className="h-4 w-4 text-[var(--text-muted)]"
              aria-hidden="true"
            />
          </span>
        </button>
      </PopoverTrigger>

      <PopoverContent align="start" className="w-auto p-0">
        <Calendar
          selected={value}
          onSelect={handleSelect}
          minDate={min}
          maxDate={max}
          onClear={clearable ? () => handleClear() : undefined}
        />
      </PopoverContent>
    </Popover>
  );
}
