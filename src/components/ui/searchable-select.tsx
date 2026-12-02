"use client";

import * as React from "react";
import { MdCheck, MdClose, MdKeyboardArrowDown, MdSearch } from "react-icons/md";
import { cn } from "@/lib/utils";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export interface SearchableSelectOption {
  value: string;
  label: string;
  group?: string;
}

interface SearchableSelectProps {
  value: string;
  onValueChange: (value: string) => void;
  options: SearchableSelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  className?: string;
  ariaLabel?: string;
  disabled?: boolean;
}

export function SearchableSelect({
  value,
  onValueChange,
  options,
  placeholder = "Pilih opsi...",
  searchPlaceholder = "Cari kategori...",
  emptyText = "Tidak ditemukan.",
  className,
  ariaLabel,
  disabled = false,
}: SearchableSelectProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const selectedOption = React.useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value]
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.group && o.group.toLowerCase().includes(q))
    );
  }, [options, query]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (disabled && nextOpen) return;
    setOpen(nextOpen);
    if (nextOpen) {
      setQuery("");
      setActiveIndex(0);
    }
  };

  const handleSelect = (val: string) => {
    onValueChange(val);
    setOpen(false);
    setQuery("");
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) =>
        filtered.length > 0 ? (prev + 1) % filtered.length : 0
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = filtered[Math.min(activeIndex, filtered.length - 1)];
      if (target) handleSelect(target.value);
    }
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange} modal={false}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label={ariaLabel}
          aria-haspopup="listbox"
          aria-expanded={open}
          className={cn(
            "flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-fill)] focus:ring-offset-1 focus:ring-offset-[var(--bg-surface)] disabled:cursor-not-allowed disabled:opacity-50",
            className
          )}
        >
          <span
            className={cn(
              "truncate text-left",
              !selectedOption && "text-[var(--text-muted)]"
            )}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          <MdKeyboardArrowDown
            className={cn(
              "h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform",
              open && "rotate-180"
            )}
            aria-hidden="true"
          />
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          inputRef.current?.focus();
        }}
        className="w-[var(--radix-popover-trigger-width)] min-w-[220px] p-0 overflow-hidden"
      >
        <div className="flex items-center gap-2 border-b border-[var(--border-default)] px-2.5 py-2">
          <MdSearch
            className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder={searchPlaceholder}
            className="w-full bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setActiveIndex(0);
                inputRef.current?.focus();
              }}
              aria-label="Hapus pencarian"
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <MdClose className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div role="listbox" className="max-h-60 overflow-y-auto p-1">
          {filtered.length === 0 ? (
            <p className="py-5 text-center text-xs text-[var(--text-muted)]">
              {emptyText}
            </p>
          ) : (
            filtered.map((opt, idx) => {
              const prevGroup = idx > 0 ? filtered[idx - 1].group : undefined;
              const showGroupHeader = Boolean(opt.group && opt.group !== prevGroup);
              const isSelected = opt.value === value;
              const isHighlighted = idx === activeIndex;

              return (
                <React.Fragment key={`${opt.group ?? ""}-${opt.value}`}>
                  {showGroupHeader ? (
                    <div className="px-2.5 pt-2 pb-1 text-[11px] font-semibold text-[var(--text-muted)]">
                      {opt.group}
                    </div>
                  ) : null}
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => handleSelect(opt.value)}
                    className={cn(
                      "relative flex w-full cursor-pointer select-none items-center rounded-lg py-2 pl-8 pr-3 text-left text-xs sm:text-sm transition-colors",
                      isHighlighted
                        ? "bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                        : "text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                    )}
                  >
                    <span className="absolute left-2.5 flex h-3.5 w-3.5 items-center justify-center">
                      {isSelected ? (
                        <MdCheck
                          className="h-3.5 w-3.5 text-[var(--accent-text)]"
                          aria-hidden="true"
                        />
                      ) : null}
                    </span>
                    <span className="truncate">{opt.label}</span>
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
