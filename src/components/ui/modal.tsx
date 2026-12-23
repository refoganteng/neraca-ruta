"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { MdClose } from "react-icons/md";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
} from "@/components/ui/dialog";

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
  // Guard against a known Radix UI Dialog + stacked/rapid-transition bug where
  // `document.body.style.pointerEvents` gets stuck at `"none"` after closing.
  React.useEffect(() => {
    if (open) return;
    const restoreBodyInteraction = () => {
      if (typeof document === "undefined") return;
      const hasOpenDialog = Boolean(
        document.querySelector('[role="dialog"][data-state="open"]')
      );
      if (!hasOpenDialog && document.body.style.pointerEvents === "none") {
        document.body.style.pointerEvents = "";
      }
    };
    const raf = window.requestAnimationFrame(restoreBodyInteraction);
    const timer = window.setTimeout(restoreBodyInteraction, 150);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [open]);

  React.useEffect(() => {
    return () => {
      if (typeof document === "undefined") return;
      window.requestAnimationFrame(() => {
        const hasOpenDialog = Boolean(
          document.querySelector('[role="dialog"][data-state="open"]')
        );
        if (!hasOpenDialog && document.body.style.pointerEvents === "none") {
          document.body.style.pointerEvents = "";
        }
      });
    };
  }, []);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && dismissible) {
          onClose();
        }
      }}
    >
      <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Content
          onEscapeKeyDown={(e) => {
            if (!dismissible) e.preventDefault();
          }}
          onPointerDownOutside={(e) => {
            if (!dismissible) e.preventDefault();
          }}
          onInteractOutside={(e) => {
            if (!dismissible) e.preventDefault();
          }}
          className={cn(
            "fixed z-[110] w-full max-h-[90dvh] overflow-y-auto border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xl focus:outline-none",
            centered
              ? "left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-2xl max-w-[calc(100%-2rem)] sm:max-w-lg animate-[fadeIn_160ms_ease-out]"
              : "bottom-0 left-0 right-0 rounded-t-3xl animate-[sheetUp_220ms_cubic-bezier(0.16,1,0.3,1)] sm:bottom-auto sm:right-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:max-w-lg sm:rounded-2xl sm:animate-none",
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
              <DialogTitle>{title}</DialogTitle>
              {description ? (
                <DialogDescription className="mt-1">{description}</DialogDescription>
              ) : (
                <DialogDescription className="sr-only">{title}</DialogDescription>
              )}
            </div>
            {dismissible ? (
              <DialogPrimitive.Close
                type="button"
                aria-label="Tutup dialog"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] active:scale-95 transition-transform focus:outline-none focus:ring-2 focus:ring-[var(--accent-fill)]"
              >
                <MdClose className="h-4 w-4" aria-hidden="true" />
              </DialogPrimitive.Close>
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
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}
