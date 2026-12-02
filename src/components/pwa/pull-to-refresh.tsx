"use client";

import * as React from "react";
import { MdRefresh } from "react-icons/md";
import { cn } from "@/lib/utils";

const THRESHOLD = 58;
const MAX_PULL = 86;

function isInsideScrolledContainer(target: EventTarget | null): boolean {
  let el = target instanceof HTMLElement ? target : null;
  while (el && el !== document.body && el !== document.documentElement) {
    if (el.scrollTop > 0) {
      const style = window.getComputedStyle(el);
      if (
        style.overflowY === "auto" ||
        style.overflowY === "scroll" ||
        style.overflow === "auto" ||
        style.overflow === "scroll"
      ) {
        return true;
      }
    }
    el = el.parentElement;
  }
  return false;
}

export function PullToRefresh() {
  const [pullY, setPullY] = React.useState(0);
  const [refreshing, setRefreshing] = React.useState(false);

  const startYRef = React.useRef<number | null>(null);
  const pullingRef = React.useRef(false);
  const pullYRef = React.useRef(0);
  const refreshingRef = React.useRef(false);

  React.useEffect(() => {
    const onTouchStart = (e: TouchEvent) => {
      if (refreshingRef.current) return;
      if (e.touches.length !== 1) return;
      if (window.scrollY > 1) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (isInsideScrolledContainer(e.target)) return;

      startYRef.current = e.touches[0].clientY;
      pullingRef.current = false;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (refreshingRef.current || startYRef.current === null) return;
      if (window.scrollY > 1) {
        startYRef.current = null;
        if (pullingRef.current) {
          pullingRef.current = false;
          pullYRef.current = 0;
          setPullY(0);
        }
        return;
      }

      const delta = e.touches[0].clientY - startYRef.current;
      if (delta <= 6) {
        if (pullingRef.current) {
          pullingRef.current = false;
          pullYRef.current = 0;
          setPullY(0);
        }
        return;
      }

      pullingRef.current = true;
      // Rubber-band damped distance
      const damped = Math.min(MAX_PULL, Math.round(delta * 0.45));
      pullYRef.current = damped;
      setPullY(damped);

      if (e.cancelable) {
        e.preventDefault();
      }
    };

    const finishTouch = () => {
      if (refreshingRef.current) return;
      const dist = pullYRef.current;
      startYRef.current = null;
      pullingRef.current = false;

      if (dist >= THRESHOLD) {
        refreshingRef.current = true;
        setRefreshing(true);
        setPullY(THRESHOLD);
        window.setTimeout(() => {
          window.location.reload();
        }, 180);
      } else if (dist > 0) {
        pullYRef.current = 0;
        setPullY(0);
      }
    };

    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("touchend", finishTouch, { passive: true });
    window.addEventListener("touchcancel", finishTouch, { passive: true });

    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", finishTouch);
      window.removeEventListener("touchcancel", finishTouch);
    };
  }, []);

  const visible = pullY > 4 || refreshing;
  if (!visible) return null;

  const ready = pullY >= THRESHOLD;
  const progress = Math.min(1, pullY / THRESHOLD);

  return (
    <div
      aria-live="polite"
      className="lg:hidden pointer-events-none fixed left-1/2 z-50 -translate-x-1/2 transition-transform duration-150 ease-out"
      style={{
        top: "calc(3.5rem + env(safe-area-inset-top) + 0.35rem)",
        transform: `translate(-50%, ${Math.max(0, pullY - 22)}px)`,
        opacity: Math.min(1, progress * 1.25),
      }}
    >
      <div
        className={cn(
          "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold shadow-md backdrop-blur-md transition-colors",
          ready || refreshing
            ? "border-[var(--accent-solid)]/50 bg-[var(--accent-tint)]/95 text-[var(--accent-text)]"
            : "border-[var(--border-default)] bg-[var(--bg-surface)]/95 text-[var(--text-secondary)]"
        )}
      >
        <MdRefresh
          className={cn("h-3.5 w-3.5 shrink-0", refreshing && "animate-spin")}
          style={
            !refreshing
              ? { transform: `rotate(${Math.round(progress * 220)}deg)` }
              : undefined
          }
          aria-hidden="true"
        />
        <span>
          {refreshing
            ? "Memuat ulang..."
            : ready
              ? "Lepaskan untuk refresh"
              : "Tarik untuk refresh"}
        </span>
      </div>
    </div>
  );
}
