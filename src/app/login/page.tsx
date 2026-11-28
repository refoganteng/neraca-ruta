"use client";

import * as React from "react";
import { Moon, Scale, Sun } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/components/theme-provider";
import { CreatorFooter } from "@/components/layout/creator-footer";

export default function LoginPage() {
  const [loading, setLoading] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const { theme, toggleTheme } = useTheme();
  const configured = isSupabaseConfigured();

  const handleGoogleLogin = async () => {
    if (!configured) {
      setErrorMsg(
        "Supabase belum dihubungkan. Isi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY di .env.local."
      );
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
          queryParams: {
            access_type: "offline",
            prompt: "select_account",
          },
        },
      });
      if (error) {
        setErrorMsg(error.message);
        setLoading(false);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal memulai login Google.");
      setLoading(false);
    }
  };

  return (
    <main className="relative min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden flex items-center justify-center p-4 sm:p-6">
      {/* Subtle ledger-paper grid background (user-directed identity motif) */}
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

      {/* Centered Modal Container with subtle border & corner theme switch */}
      <div className="relative z-10 w-full max-w-4xl rounded-2xl border border-[var(--border-default)]/80 bg-[var(--bg-surface)]/95 backdrop-blur-xs shadow-sm">
        {/* Top-right theme switch inside modal */}
        <div className="absolute top-4 right-4">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            aria-label={
              theme === "dark" ? "Aktifkan mode terang" : "Aktifkan mode gelap"
            }
            title={theme === "dark" ? "Mode Terang" : "Mode Gelap"}
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </Button>
        </div>

        {/* Hero Split */}
        <div className="p-7 sm:p-10 lg:p-12 grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-10 items-center">
          {/* Left: App Name & Concise Explanation */}
          <section className="md:col-span-7 space-y-4">
            <div className="inline-flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-[var(--accent-solid)] text-white flex items-center justify-center">
                <Scale className="h-5 w-5" aria-hidden="true" />
              </div>
              <span className="text-xs font-semibold tracking-widest uppercase text-[var(--accent-text)]">
                Neraca Rumah Tangga
              </span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-[var(--text-primary)] leading-none">
              NERUTA
            </h1>

            <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed max-w-md">
              Catat arus kas keluarga dengan prinsip neraca seimbang. Pisahkan
              Freespace siap belanja dari tabungan berjangka, pantau saldo nyata
              tiap rekening dan emas, lalu kelola bersama anggota rumah tangga.
            </p>
          </section>

          {/* Right: Login Button */}
          <section className="md:col-span-5 md:border-l md:border-[var(--border-default)] md:pl-8 space-y-4">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                Masuk dengan Akun Google
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Buka neraca rumah tangga Anda atau terima undangan keluarga.
              </p>
            </div>

            {!configured ? (
              <div className="rounded-xl border border-[var(--saving-fill)]/40 bg-[var(--saving-tint)] p-3 text-xs text-[var(--saving-text)]">
                Menunggu konfigurasi <code className="font-mono">.env.local</code>.
              </div>
            ) : null}

            {errorMsg ? (
              <div
                role="alert"
                className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-tint)] p-3 text-xs text-[var(--danger-text)]"
              >
                {errorMsg}
              </div>
            ) : null}

            <Button
              type="button"
              size="lg"
              className="w-full h-11 text-sm font-semibold rounded-xl"
              onClick={handleGoogleLogin}
              disabled={loading}
            >
              <svg
                className="h-4 w-4 shrink-0"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.18v2.92h5.27c-.23 1.48-1.71 4.35-5.27 4.35-3.17 0-5.76-2.63-5.76-5.87s2.59-5.87 5.76-5.87c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.1 14.69 3.2 12.17 3.2 7.19 3.2 3.17 7.22 3.17 12.2s4.02 9 9 9c5.19 0 8.63-3.65 8.63-8.79 0-.59-.06-1.04-.15-1.31z"
                />
              </svg>
              {loading ? "Mengarahkan ke Google..." : "Masuk dengan Google"}
            </Button>
          </section>
        </div>

        {/* Footer inside Login Modal */}
        <div className="border-t border-[var(--border-default)]/70 px-7 sm:px-10 lg:px-12 py-3.5">
          <CreatorFooter />
        </div>
      </div>
    </main>
  );
}
