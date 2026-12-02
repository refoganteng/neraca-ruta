"use client";

import * as React from "react";
import { MdDownload } from "react-icons/md";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function subscribeStandalone(cb: () => void) {
  const mq = window.matchMedia("(display-mode: standalone)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getStandaloneSnapshot() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function InstallPwaButton({ iconOnly = false }: { iconOnly?: boolean }) {
  const isStandalone = React.useSyncExternalStore(
    subscribeStandalone,
    getStandaloneSnapshot,
    () => false
  );
  const [deferredPrompt, setDeferredPrompt] =
    React.useState<BeforeInstallPromptEvent | null>(null);
  const [installedNow, setInstalledNow] = React.useState(false);
  const [helpOpen, setHelpOpen] = React.useState(false);

  React.useEffect(() => {
    if (typeof window === "undefined" || isStandalone) return;

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setInstalledNow(true);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, [isStandalone]);

  if (isStandalone || installedNow) return null;

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setDeferredPrompt(null);
        setInstalledNow(true);
      }
      return;
    }
    setHelpOpen(true);
  };

  return (
    <>
      <Button
        type="button"
        variant={iconOnly ? "ghost" : "outline"}
        size={iconOnly ? "icon" : "sm"}
        onClick={handleInstallClick}
        aria-label="Install aplikasi NERUTA"
        className={
          iconOnly
            ? "h-9 w-9 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            : "h-9 rounded-xl px-2.5 sm:px-3 gap-1.5 text-xs"
        }
        title="Install NERUTA sebagai aplikasi shortcut di HP/Desktop"
      >
        <MdDownload className={iconOnly ? "h-4 w-4" : "h-3.5 w-3.5"} aria-hidden="true" />
        {!iconOnly ? <span>Install App</span> : null}
      </Button>

      <Modal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        centered
        title="Install NERUTA di Perangkat Anda"
        description="Shortcut langsung membuka halaman Catat Cepat (/cepat)."
      >
        <div className="space-y-3 text-sm text-[var(--text-secondary)]">
          <div className="rounded-xl border border-[var(--border-default)] p-3.5 space-y-1">
            <p className="font-semibold text-xs text-[var(--text-primary)]">
              iPhone / iPad (Safari)
            </p>
            <p className="text-xs leading-relaxed">
              1. Ketuk tombol <strong>Share</strong> (ikon kotak dengan panah ke atas) di bagian bawah Safari.
              <br />
              2. Pilih <strong>Add to Home Screen</strong> (Tambah ke Layar Utama), lalu ketuk <strong>Add</strong>.
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border-default)] p-3.5 space-y-1">
            <p className="font-semibold text-xs text-[var(--text-primary)]">
              Android (Chrome) / Desktop
            </p>
            <p className="text-xs leading-relaxed">
              Buka menu titik tiga di pojok kanan atas browser lalu pilih{" "}
              <strong>Install app</strong> atau <strong>Add to Home screen</strong>.
            </p>
          </div>
          <div className="flex justify-end pt-1">
            <Button type="button" size="sm" onClick={() => setHelpOpen(false)}>
              Mengerti
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
