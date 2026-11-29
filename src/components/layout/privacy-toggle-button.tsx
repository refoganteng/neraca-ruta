"use client";

import * as React from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

const PRIVACY_KEY = "neruta-privacy-mode";
const PRIVACY_EVENT = "neruta:privacy-changed";

function subscribePrivacy(cb: () => void) {
  window.addEventListener(PRIVACY_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(PRIVACY_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

function getPrivacySnapshot(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const val = window.localStorage.getItem(PRIVACY_KEY);
    // Default hidden ("1") so amounts aren't exposed immediately upon login
    return val !== "0";
  } catch {
    return true;
  }
}

export function PrivacyToggleButton() {
  const isHidden = React.useSyncExternalStore(
    subscribePrivacy,
    getPrivacySnapshot,
    () => true
  );

  React.useEffect(() => {
    document.documentElement.classList.toggle("privacy-hidden", isHidden);
  }, [isHidden]);

  const toggle = () => {
    const nextHidden = !isHidden;
    try {
      window.localStorage.setItem(PRIVACY_KEY, nextHidden ? "1" : "0");
    } catch {
      // ignore storage errors
    }
    document.documentElement.classList.toggle("privacy-hidden", nextHidden);
    window.dispatchEvent(new Event(PRIVACY_EVENT));
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={isHidden}
      aria-label={isHidden ? "Tampilkan nominal" : "Sembunyikan nominal"}
      title={
        isHidden
          ? "Nominal disembunyikan. Klik untuk menampilkan."
          : "Nominal tampil. Klik untuk menyembunyikan."
      }
      className={cn(
        "inline-flex items-center gap-1.5 rounded-xl border px-2.5 sm:px-3 h-9 text-xs font-medium transition-colors shrink-0",
        isHidden
          ? "border-[var(--accent-solid)]/45 bg-[var(--accent-tint)] text-[var(--accent-text)] hover:border-[var(--accent-solid)]"
          : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
      )}
    >
      {isHidden ? (
        <>
          <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="hidden md:inline whitespace-nowrap">Tampilkan</span>
        </>
      ) : (
        <>
          <EyeOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="hidden md:inline whitespace-nowrap">Sembunyikan</span>
        </>
      )}
    </button>
  );
}
