"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  MdLogout,
  MdVerifiedUser,
  MdVisibility,
  MdVisibilityOff,
  MdVpnKey,
} from "react-icons/md";
import { createClient } from "@/lib/supabase/client";
import { useHouseholdCrypto } from "@/components/crypto/crypto-provider";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/primitives";

function emptySubscribe() {
  return () => {};
}

export function FamilyKeyPromptModal({
  householdName,
}: {
  householdName: string;
}) {
  const router = useRouter();
  const { householdId, isSuperAdmin, hasKey, setPassphrase } =
    useHouseholdCrypto();
  const [input, setInput] = React.useState("");
  const [showKey, setShowKey] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [signingOut, setSigningOut] = React.useState(false);

  const hydrated = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const open = hydrated && !isSuperAdmin && Boolean(householdId) && !hasKey;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (trimmed.length < 4) {
      setError("Sandi Rumah Tangga minimal 4 karakter.");
      return;
    }
    setPassphrase(trimmed);
    setInput("");
    setError(null);
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.push("/login");
      router.refresh();
    } catch {
      setSigningOut(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {}}
      dismissible={false}
      title="Masukkan Sandi Rumah Tangga"
      description={`Wajib diisi sekali di browser ini untuk membuka data ${householdName}`}
      centered
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-xl border border-[var(--accent-solid)]/30 bg-[var(--accent-tint)]/60 p-3.5 text-xs text-[var(--text-secondary)] leading-relaxed flex items-start gap-2.5">
          <MdVerifiedUser
            className="h-4 w-4 text-[var(--accent-text)] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <p className="font-semibold text-[var(--text-primary)]">
              Enkripsi End-to-End (Zero-Knowledge)
            </p>
            <p>
              Sandi Rumah Tangga dipakai untuk membaca dan mengenkripsi nominal,
              deskripsi, serta catatan transaksi rumah tangga Anda (zero-knowledge).
              Jika belum tahu, tanyakan kepada Admin Ruta (pembuat akun rumah
              tangga). Cukup dimasukkan sekali di browser ini.
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="family-key-first-login">Sandi Rumah Tangga</Label>
          <div className="relative">
            <Input
              id="family-key-first-login"
              type={showKey ? "text" : "password"}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Masukkan Sandi Rumah Tangga..."
              autoComplete="off"
              autoFocus
              required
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
                <MdVisibilityOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <MdVisibility className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          <p className="text-[11px] text-[var(--text-muted)]">
            Minimal 4 karakter. Bisa diubah kapan saja di menu Pengaturan.
          </p>
        </div>

        {error ? (
          <p className="text-xs font-medium text-[var(--danger-text)]">
            {error}
          </p>
        ) : null}

        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 pt-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleSignOut}
            disabled={signingOut}
            className="w-full sm:w-auto text-[var(--text-muted)] hover:text-[var(--danger-text)]"
          >
            <MdLogout className="h-3.5 w-3.5" aria-hidden="true" />
            {signingOut ? "Keluar..." : "Keluar Akun"}
          </Button>
          <Button
            type="submit"
            disabled={signingOut || input.trim().length < 4}
            className="w-full sm:w-auto"
          >
            <MdVpnKey className="h-4 w-4" aria-hidden="true" />
            Simpan & Buka NERUTA
          </Button>
        </div>
      </form>
    </Modal>
  );
}
