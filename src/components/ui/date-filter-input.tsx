"use client";

import * as React from "react";
import { MdCalendarToday } from "react-icons/md";
import { cn } from "@/lib/utils";

interface DateFilterInputProps {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  ariaLabel: string;
  className?: string;
}

function formatDisplayDDMMYYYY(isoDate: string): string {
  if (!isoDate) return "";
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function DateFilterInput({
  value,
  onChange,
  placeholder = "dd/mm/yyyy",
  ariaLabel,
  className,
}: DateFilterInputProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);

  const handleOpenPicker = () => {
    const el = inputRef.current;
    if (!el) return;
    el.focus();
    if (typeof el.showPicker === "function") {
      try {
        el.showPicker();
      } catch {
        // Ignore if browser blocks programmatic showPicker
      }
    }
  };

  return (
    <div
      onClick={handleOpenPicker}
      className={cn(
        "relative flex h-10 w-full items-center justify-between rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-sm transition-colors hover:border-[var(--text-muted)] focus-within:border-[var(--accent-fill)] focus-within:ring-2 focus-within:ring-[var(--accent-fill)]/20 cursor-pointer",
        className
      )}
    >
      {/* Visual formatted dd/mm/yyyy or placeholder */}
      <span
        aria-hidden="true"
        className={cn(
          "truncate tabular-nums pointer-events-none select-none",
          value ? "text-[var(--text-primary)]" : "text-[var(--text-muted)]"
        )}
      >
        {value ? formatDisplayDDMMYYYY(value) : placeholder}
      </span>

      <MdCalendarToday
        className="h-4 w-4 text-[var(--text-muted)] shrink-0 pointer-events-none"
        aria-hidden="true"
      />

      {/* Transparent native date input covering the box so tap/click opens native picker cleanly on iOS/Android/Desktop without browser arrow */}
      <input
        ref={inputRef}
        type="date"
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="absolute inset-0 h-full w-full opacity-0 cursor-pointer"
      />
    </div>
  );
}
