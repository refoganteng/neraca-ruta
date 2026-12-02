"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  MdAccessTime,
  MdChatBubbleOutline,
  MdDarkMode,
  MdGppMaybe,
  MdLightMode,
  MdLogout,
  MdRefresh,
} from "react-icons/md";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/primitives";
import { useTheme } from "@/components/theme-provider";
import { CreatorFooter } from "@/components/layout/creator-footer";

export default function MenungguPersetujuanPage() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [email, setEmail] = React.useState<string>("");
  const [status, setStatus] = React.useState<"pending" | "rejected">("pending");
  const [checking, setChecking] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);

  const checkAccess = React.useCallback(
    async (manual = false) => {
      if (manual) setChecking(true);
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) {
          router.replace("/login");
          return;
        }
        setEmail(user.email ?? "");

        // Re-check invite claim first in case an admin invited this email
        const { data: claimedHouseholdId } = await supabase.rpc(
          "claim_household_invite"
        );
        if (claimedHouseholdId) {
          router.replace("/");
          router.refresh();
          return;
        }

        const { data: accessStatus, error } = await supabase.rpc(
          "check_or_request_app_access"
        );

        if (!error) {
          if (accessStatus === "approved") {
            router.replace("/onboarding");
            router.refresh();
            return;
          }
          if (accessStatus === "rejected") {
            setStatus("rejected");
          } else {
            setStatus("pending");
          }
        }
      } finally {
        if (manual) setChecking(false);
      }
    },
    [router]
  );

  React.useEffect(() => {
    void Promise.resolve().then(() => {
      void checkAccess(false);
    });
  }, [checkAccess]);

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

  const waNumber =
    process.env.NEXT_PUBLIC_ADMIN_WHATSAPP || "6285172326292";
  const accountLabel = email || "(email Google saya)";
  const waMessage =
    status === "rejected"
      ? `Halo Admin NERUTA, akun Google saya (${accountLabel}) sebelumnya belum disetujui. Saya ingin meminta konfirmasi izin akses untuk menggunakan aplikasi NERUTA. Terima kasih!`
      : `Halo Admin NERUTA, saya ingin meminta izin akses untuk menggunakan aplikasi NERUTA dengan akun Google: ${accountLabel}. Terima kasih!`;
  const waHref = `https://wa.me/${waNumber}?text=${encodeURIComponent(waMessage)}`;

  return (
    <main className="relative min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden flex items-center justify-center p-4 sm:p-6">
      {/* Subtle ledger-paper grid background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "linear-gradient(to right, var(--border-default) 1px, transparent 1px), linear-gradient(to bottom, var(--border-default) 1px, transparent 1px)",
          backgroundSize: "44px 44px",
          maskImage:
            "radial-gradient(ellipse 80% 75% at 50% 50%, #000 55%, transparent 100%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 80% 75% at 50% 50%, #000 55%, transparent 100%)",
          opacity: 0.7,
        }}
      />

      <div className="relative z-10 w-full max-w-lg rounded-2xl border border-[var(--border-default)]/80 bg-[var(--bg-surface)]/95 backdrop-blur-xs shadow-sm">
        <div className="absolute top-4 right-4">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            aria-label={
              theme === "dark" ? "Aktifkan mode terang" : "Aktifkan mode gelap"
            }
          >
            {theme === "dark" ? (
              <MdLightMode className="h-4 w-4" aria-hidden="true" />
            ) : (
              <MdDarkMode className="h-4 w-4" aria-hidden="true" />
            )}
          </Button>
        </div>

        <div className="p-7 sm:p-9 text-center space-y-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo-aplikasi-sidebar.webp"
            alt="NERUTA"
            width={160}
            height={58}
            className="h-12 w-auto object-contain mx-auto"
          />

          <div className="flex justify-center">
            {status === "rejected" ? (
              <Badge variant="danger" className="gap-1.5 px-3 py-1">
                <MdGppMaybe className="h-3.5 w-3.5" aria-hidden="true" />
                Permintaan Akses Ditolak
              </Badge>
            ) : (
              <Badge variant="saving" className="gap-1.5 px-3 py-1">
                <MdAccessTime className="h-3.5 w-3.5" aria-hidden="true" />
                Menunggu Konfirmasi Admin
              </Badge>
            )}
          </div>

          <div className="space-y-2">
            <h1 className="font-display text-xl font-bold text-[var(--text-primary)]">
              {status === "rejected"
                ? "Akses Akun Belum Disetujui"
                : "Permintaan Akses Terkirim"}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              {status === "rejected"
                ? "Maaf, akun Google ini belum diizinkan menggunakan aplikasi NERUTA ini. Hubungi admin apabila ini merupakan kekeliruan."
                : "Akun Google Anda sudah tercatat dan sedang menunggu konfirmasi dari Super Admin sebelum bisa membuat atau mengakses neraca rumah tangga."}
            </p>
            {email ? (
              <p className="text-xs font-medium text-[var(--text-muted)] pt-1">
                Akun: <span className="text-[var(--text-primary)]">{email}</span>
              </p>
            ) : null}
          </div>

          <div className="space-y-2.5 pt-2">
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#16A34A] px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#15803D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16A34A] focus-visible:ring-offset-2"
            >
              <MdChatBubbleOutline className="h-4 w-4" aria-hidden="true" />
              Minta Izin Admin via WhatsApp
            </a>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={() => void checkAccess(true)}
                disabled={checking || signingOut}
                className="w-full sm:flex-1"
              >
                <MdRefresh
                  className={`h-4 w-4 ${checking ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                {checking ? "Memeriksa..." : "Cek Status Persetujuan"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handleSignOut}
                disabled={signingOut || checking}
                className="w-full sm:flex-1 text-[var(--danger-text)] border-[var(--danger-border)] hover:bg-[var(--danger-tint)]"
              >
                <MdLogout className="h-4 w-4" aria-hidden="true" />
                {signingOut ? "Keluar..." : "Keluar / Ganti Akun"}
              </Button>
            </div>
          </div>
        </div>

        <div className="border-t border-[var(--border-default)]/70 px-7 py-3.5">
          <CreatorFooter />
        </div>
      </div>
    </main>
  );
}
