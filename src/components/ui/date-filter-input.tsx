"use client";

import * as React from "react";
import { DatePicker } from "@/components/ui/date-picker";

interface DateFilterInputProps {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  ariaLabel: string;
  className?: string;
}

export function DateFilterInput({
  value,
  onChange,
  placeholder = "dd/mm/yyyy",
  ariaLabel,
  className,
}: DateFilterInputProps) {
  return (
    <DatePicker
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      ariaLabel={ariaLabel}
      clearable
      className={className}
    />
  );
}
