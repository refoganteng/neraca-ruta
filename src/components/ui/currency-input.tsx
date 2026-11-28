"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface CurrencyInputProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    "type" | "value" | "onChange"
  > {
  value: string;
  onValueChange: (rawDigits: string) => void;
  showPrefix?: boolean;
}

function formatThousandsID(digits: string): string {
  const clean = digits.replace(/[^\d]/g, "");
  if (!clean) return "";
  return clean.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export const CurrencyInput = React.forwardRef<HTMLInputElement, CurrencyInputProps>(
  ({ className, value, onValueChange, showPrefix = true, placeholder = "0", ...props }, ref) => {
    const formatted = formatThousandsID(value);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value.replace(/[^\d]/g, "");
      onValueChange(raw);
    };

    return (
      <div className="relative flex items-center w-full">
        {showPrefix ? (
          <span className="pointer-events-none select-none absolute left-3 text-xs font-medium text-[var(--text-muted)]">
            Rp
          </span>
        ) : null}
        <input
          ref={ref}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={formatted}
          onChange={handleChange}
          placeholder={placeholder}
          className={cn(
            "flex h-10 w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] py-2 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] tabular-nums font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-fill)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg-surface)] disabled:opacity-50",
            showPrefix ? "pl-9" : "pl-3",
            className
          )}
          {...props}
        />
      </div>
    );
  }
);
CurrencyInput.displayName = "CurrencyInput";
