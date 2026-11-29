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
          "w-full sm:max-w-lg max-h-[90vh] overflow-y-auto border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xl",
          centered ? "rounded-2xl max-w-md" : "rounded-t-2xl sm:rounded-2xl",
          className
        )}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-[var(--border-default)] bg-[var(--bg-surface)] px-6 py-4">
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
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>,
    document.body
  );
}
