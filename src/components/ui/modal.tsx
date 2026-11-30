"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
  centered?: boolean;
  dismissible?: boolean;
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  className,
  centered = false,
  dismissible = true,
}: ModalProps) {
  React.useEffect(() => {
    if (!open || !dismissible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, dismissible, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      className={cn(
        "fixed inset-0 z-[100] flex justify-center bg-black/50 backdrop-blur-[1px]",
        centered ? "items-center p-4" : "items-end sm:items-center p-0 sm:p-4"
      )}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onMouseDown={(e) => {
        if (dismissible && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={cn(
          "w-full sm:max-w-lg max-h-[90dvh] overflow-y-auto border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xl",
          centered
            ? "rounded-2xl max-w-md animate-[fadeIn_160ms_ease-out]"
            : "rounded-t-3xl sm:rounded-2xl animate-[sheetUp_220ms_cubic-bezier(0.16,1,0.3,1)] sm:animate-none",
          className
        )}
      >
        {!centered ? (
          <div className="sm:hidden flex justify-center pt-2.5 pb-0.5 bg-[var(--bg-surface)]">
            <span
              aria-hidden="true"
              className="h-1 w-10 rounded-full bg-[var(--border-default)]"
            />
          </div>
        ) : null}
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-[var(--border-default)] bg-[var(--bg-surface)] px-5 sm:px-6 py-3.5 sm:py-4">
          <div>
            <h2
              id="modal-title"
              className="font-display text-base font-semibold text-[var(--text-primary)]"
            >
              {title}
            </h2>
            {description ? (
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">{description}</p>
            ) : null}
          </div>
          {dismissible ? (
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup dialog"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] active:scale-95 transition-transform"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
        <div
          className={cn(
            "p-5 sm:p-6",
            !centered && "pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:pb-6"
          )}
        >
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}
