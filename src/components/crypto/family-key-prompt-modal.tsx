"use client";

import * as React from "react";
import { Eye, EyeOff, KeyRound, ShieldCheck } from "lucide-react";
import { useHouseholdCrypto } from "@/components/crypto/crypto-provider";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/primitives";

const DISMISS_PREFIX = "neruta-e2ee-prompt-dismissed:";
const DISMISS_EVENT = "neruta:e2ee-prompt-dismissed";

function emptySubscribe() {
  return () => {};
}

function subscribeDismiss(cb: () => void) {
  window.addEventListener(DISMISS_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(DISMISS_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

function readDismissed(householdId: string): boolean {
  if (typeof window === "undefined" || !householdId) return true;
  try {
    return window.localStorage.getItem(`${DISMISS_PREFIX}${householdId}`) === "1";
  } catch {
    return false;
  }
}

export function FamilyKeyPromptModal({
  householdName,
}: {
  householdName: string;
}) {
  const { householdId, isSuperAdmin, hasKey, setPassphrase } =
    useHouseholdCrypto();
  const [input, setInput] = React.useState("");
  const [showKey, setShowKey] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const hydrated = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const dismissed = React.useSyncExternalStore(
    subscribeDismiss,
    () => readDismissed(householdId),
    () => true
  );

  const open =
    hydrated && !isSuperAdmin && Boolean(householdId) && !hasKey && !dismissed;

  const handleDismiss = React.useCallback(() => {
    if (typeof window !== "undefined" && householdId) {
      try {
        window.localStorage.setItem(`${DISMISS_PREFIX}${householdId}`, "1");
        window.dispatchEvent(new Event(DISMISS_EVENT));
      } catch {
        // ignore storage errors
      }
    }
    setError(null);
  }, [householdId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (trimmed.length < 4) {
      setError("Sandi Keluarga minimal 4 karakter.");
      return;
    }
    setPassphrase(trimmed);
    setInput("");
    setError(null);
  };

  return (
    <Modal
      open={open}
      onClose={handleDismiss}
      title="Masukkan Sandi Keluarga"
      description={`Buka catatan transaksi terenkripsi untuk ${householdName}`}
      centered
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-xl border border-[var(--accent-solid)]/30 bg-[var(--accent-tint)]/60 p-3.5 text-xs text-[var(--text-secondary)] leading-relaxed flex items-start gap-2.5">
          <ShieldCheck
            className="h-4 w-4 text-[var(--accent-text)] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <p className="font-semibold text-[var(--text-primary)]">
              Cukup dimasukkan sekali di perangkat ini
            </p>
            <p>
              Sandi Keluarga digunakan untuk membaca dan mengenkripsi deskripsi
              serta catatan transaksi rumah tangga Anda. Jika belum tahu,
              tanyakan kepada Kepala Keluarga (Admin Ruta).
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="family-key-first-login">Sandi Keluarga</Label>
          <div className="relative">
            <Input
              id="family-key-first-login"
              type={showKey ? "text" : "password"}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Masukkan Sandi Keluarga..."
              autoComplete="off"
              autoFocus
              className="h-10 pr-10"
            />
            <button
              type="button"
              onClick={() => setShowKey((prev) => !prev)}
              aria-label={showKey ? "Sembunyikan sandi" : "Tampilkan sandi"}
              title={showKey ? "Sembunyikan sandi" : "Tampilkan sandi"}
              className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] transition-colors"
            >
              {showKey ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          <p className="text-[11px] text-[var(--text-muted)]">
            Minimal 4 karakter. Bisa diubah atau diisi ulang kapan saja di menu
            Pengaturan.
          </p>
        </div>

        {error ? (
          <p className="text-xs font-medium text-[var(--danger-text)]">
            {error}
          </p>
        ) : null}

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            onClick={handleDismiss}
            className="w-full sm:w-auto"
          >
            Nanti Saja
          </Button>
          <Button type="submit" className="w-full sm:w-auto">
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            Simpan Sandi Keluarga
          </Button>
        </div>
      </form>
    </Modal>
  );
}
