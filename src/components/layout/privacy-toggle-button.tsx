"use client";

import * as React from "react";
import { MdVisibility, MdVisibilityOff } from "react-icons/md";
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
      aria-label={isHidden ? "Tampilkan data sensitif" : "Sembunyikan data sensitif"}
      title={
        isHidden
          ? "Nominal, wadah, alokasi, kategori & deskripsi disembunyikan. Klik untuk menampilkan."
          : "Data sensitif tampil. Klik untuk menyembunyikan."
      }
      className={cn(
        "inline-flex items-center justify-center rounded-xl border h-9 w-9 transition-colors shrink-0",
        isHidden
          ? "border-[var(--accent-solid)]/45 bg-[var(--accent-tint)] text-[var(--accent-text)] hover:border-[var(--accent-solid)]"
          : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
      )}
    >
      {isHidden ? (
        <MdVisibility className="h-4 w-4 shrink-0" aria-hidden="true" />
      ) : (
        <MdVisibilityOff className="h-4 w-4 shrink-0" aria-hidden="true" />
      )}
    </button>
  );
}
