"use client";

import * as React from "react";
import { decryptText, encryptText, isEncryptedText } from "@/lib/crypto";

const STORAGE_PREFIX = "neruta-e2ee-pass:";
const CRYPTO_EVENT = "neruta:crypto-changed";

function getStorageKey(householdId: string) {
  return `${STORAGE_PREFIX}${householdId}`;
}

function subscribeCrypto(cb: () => void) {
  window.addEventListener(CRYPTO_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(CRYPTO_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

function readPassphrase(householdId: string): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(getStorageKey(householdId)) ?? "";
  } catch {
    return "";
  }
}

interface CryptoContextValue {
  householdId: string;
  isSuperAdmin: boolean;
  passphrase: string;
  hasKey: boolean;
  setPassphrase: (pass: string) => void;
  clearPassphrase: () => void;
  encryptField: (plain: string) => Promise<string>;
  decryptField: (value: string | null | undefined) => Promise<string>;
}

const CryptoContext = React.createContext<CryptoContextValue | null>(null);

export function CryptoProvider({
  householdId,
  isSuperAdmin,
  children,
}: {
  householdId: string;
  isSuperAdmin: boolean;
  children: React.ReactNode;
}) {
  const passphrase = React.useSyncExternalStore(
    subscribeCrypto,
    () => (isSuperAdmin ? "" : readPassphrase(householdId)),
    () => ""
  );

  const hasKey = !isSuperAdmin && passphrase.length > 0;

  const setPassphrase = React.useCallback(
    (pass: string) => {
      if (isSuperAdmin || typeof window === "undefined") return;
      const clean = pass.trim();
      try {
        if (clean) {
          window.localStorage.setItem(getStorageKey(householdId), clean);
        } else {
          window.localStorage.removeItem(getStorageKey(householdId));
        }
        window.dispatchEvent(new Event(CRYPTO_EVENT));
      } catch {
        // ignore storage quota errors
      }
    },
    [householdId, isSuperAdmin]
  );

  const clearPassphrase = React.useCallback(() => {
    setPassphrase("");
  }, [setPassphrase]);

  const encryptField = React.useCallback(
    async (plain: string): Promise<string> => {
      if (isSuperAdmin || !passphrase || !plain) return plain;
      return encryptText(plain, passphrase, householdId);
    },
    [householdId, isSuperAdmin, passphrase]
  );

  const decryptField = React.useCallback(
    async (value: string | null | undefined): Promise<string> => {
      if (!value) return "";
      if (!isEncryptedText(value)) return value;
      return decryptText(value, passphrase, householdId);
    },
    [householdId, passphrase]
  );

  const value = React.useMemo<CryptoContextValue>(
    () => ({
      householdId,
      isSuperAdmin,
      passphrase,
      hasKey,
      setPassphrase,
      clearPassphrase,
      encryptField,
      decryptField,
    }),
    [
      householdId,
      isSuperAdmin,
      passphrase,
      hasKey,
      setPassphrase,
      clearPassphrase,
      encryptField,
      decryptField,
    ]
  );

  return (
    <CryptoContext.Provider value={value}>{children}</CryptoContext.Provider>
  );
}

export function useHouseholdCrypto(): CryptoContextValue {
  const ctx = React.useContext(CryptoContext);
  if (!ctx) {
    return {
      householdId: "",
      isSuperAdmin: true,
      passphrase: "",
      hasKey: false,
      setPassphrase: () => {},
      clearPassphrase: () => {},
      encryptField: async (p) => p,
      decryptField: async (v) => v ?? "",
    };
  }
  return ctx;
}

/**
 * Inline component that transparently decrypts `enc:v1:...` strings in React UI.
 * For unencrypted strings (including Super Admin data), renders synchronously with zero overhead.
 */
export function DecryptedText({
  value,
  fallback = "",
}: {
  value: string | null | undefined;
  fallback?: string;
}) {
  const { passphrase, decryptField } = useHouseholdCrypto();
  const encrypted = isEncryptedText(value);
  const [plain, setPlain] = React.useState<string>(() =>
    encrypted ? "..." : value || fallback
  );

  React.useEffect(() => {
    if (!encrypted) return;
    let active = true;
    void decryptField(value).then((res) => {
      if (active) setPlain(res || fallback);
    });
    return () => {
      active = false;
    };
  }, [encrypted, value, passphrase, decryptField, fallback]);

  if (!encrypted) {
    return <span className="privacy-blur">{value || fallback}</span>;
  }
  return <span className="privacy-blur">{plain}</span>;
}
