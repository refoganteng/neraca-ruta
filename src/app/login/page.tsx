"use client";

import * as React from "react";
import Link from "next/link";
import {
  MdDarkMode,
  MdDescription,
  MdHome,
  MdLightMode,
  MdOpenInNew,
  MdVerifiedUser,
} from "react-icons/md";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/primitives";
import { Checkbox } from "@/components/ui/checkbox";
import { Modal } from "@/components/ui/modal";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTheme } from "@/components/theme-provider";
import { CreatorFooter } from "@/components/layout/creator-footer";
import { DownloadGuideButton } from "@/components/guide/download-guide-button";

export default function LoginPage() {
  const [loading, setLoading] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [householdCount, setHouseholdCount] = React.useState<number | null>(null);
  const [consentOpen, setConsentOpen] = React.useState(false);
  const [consentAgreed, setConsentAgreed] = React.useState(false);
  const [consentTab, setConsentTab] = React.useState<"terms" | "privacy">("terms");
  const { theme, toggleTheme } = useTheme();
  const configured = isSupabaseConfigured();

  React.useEffect(() => {
    if (!configured) return;
    let active = true;
    fetch("/api/public-stats")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { householdCount?: number | null } | null) => {
        if (active && typeof data?.householdCount === "number") {
          setHouseholdCount(data.householdCount);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [configured]);

  const handleOpenConsent = () => {
    if (!configured) {
      setErrorMsg(
        "Supabase belum dihubungkan. Isi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY di .env.local."
      );
      return;
    }
    setErrorMsg(null);
    setConsentAgreed(false);
    setConsentTab("terms");
    setConsentOpen(true);
  };

  const handleConfirmAndGoogleLogin = async () => {
    if (!consentAgreed) return;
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
        setConsentOpen(false);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal memulai login Google.");
      setLoading(false);
      setConsentOpen(false);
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
              <MdLightMode className="h-4 w-4" aria-hidden="true" />
            ) : (
              <MdDarkMode className="h-4 w-4" aria-hidden="true" />
            )}
          </Button>
        </div>

        {/* Hero Split */}
        <div className="p-7 sm:p-10 lg:p-12 grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-10 items-center">
          {/* Left: Hero Logo & Concise Explanation */}
          <section className="md:col-span-7 flex flex-col items-center md:items-start text-center md:text-left space-y-4">
            <h1 className="sr-only">NERUTA - Neraca Rumah Tangga</h1>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-hero-login.webp"
              alt="NERUTA - Neraca Rumah Tangga"
              width={220}
              height={228}
              className="w-44 sm:w-52 h-auto object-contain select-none"
            />

            <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed max-w-md">
              Catat arus kas rumah tangga dengan prinsip neraca seimbang. Pisahkan
              Freespace siap belanja dari tabungan berjangka, pantau saldo nyata
              tiap rekening/akun.
            </p>

            {householdCount !== null && householdCount > 0 ? (
              <Badge
                variant="income"
                className="gap-1.5 px-3 py-1 text-xs font-medium"
              >
                <MdHome className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Digunakan oleh{" "}
                  <strong className="font-bold tabular-nums privacy-keep">
                    {householdCount.toLocaleString("id-ID")}
                  </strong>{" "}
                  rumah tangga
                </span>
              </Badge>
            ) : null}
          </section>

          {/* Right: Login Button */}
          <section className="md:col-span-5 md:border-l md:border-[var(--border-default)] md:pl-8 space-y-4">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                Masuk dengan Akun Google
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Buka neraca rumah tangga Anda atau terima undangan rumah tangga.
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
              onClick={handleOpenConsent}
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

            <DownloadGuideButton
              variant="outline"
              size="default"
              label="Download Panduan Pengguna (PDF)"
              className="w-full h-10 text-xs font-semibold rounded-xl"
            />

            <p className="text-[11px] text-[var(--text-muted)] leading-relaxed text-center md:text-left">
              Dengan masuk, Anda menyetujui{" "}
              <Link
                href="/terms"
                className="text-[var(--text-secondary)] underline underline-offset-2 hover:text-[var(--text-primary)]"
              >
                Ketentuan Layanan
              </Link>{" "}
              dan{" "}
              <Link
                href="/privacy"
                className="text-[var(--text-secondary)] underline underline-offset-2 hover:text-[var(--text-primary)]"
              >
                Kebijakan Privasi
              </Link>{" "}
              NERUTA.
            </p>
          </section>
        </div>

        {/* Footer inside Login Modal */}
        <div className="border-t border-[var(--border-default)]/70 px-7 sm:px-10 lg:px-12 py-3.5">
          <CreatorFooter />
        </div>
      </div>

      {/* Mandatory Terms & Privacy Consent Modal before Google OAuth */}
      <Modal
        open={consentOpen}
        onClose={() => {
          if (!loading) setConsentOpen(false);
        }}
        title="Ketentuan Layanan & Kebijakan Privasi"
        description="Harap baca dan setujui ketentuan berikut sebelum masuk ke NERUTA."
        centered
        className="sm:max-w-lg"
      >
        <div className="space-y-4">
          <Tabs
            value={consentTab}
            onValueChange={(v) => setConsentTab(v as "terms" | "privacy")}
          >
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="terms" className="gap-1.5 text-xs">
                <MdDescription className="h-3.5 w-3.5" aria-hidden="true" />
                Ketentuan Layanan
              </TabsTrigger>
              <TabsTrigger value="privacy" className="gap-1.5 text-xs">
                <MdVerifiedUser className="h-3.5 w-3.5" aria-hidden="true" />
                Kebijakan Privasi
              </TabsTrigger>
            </TabsList>

            <TabsContent value="terms" className="mt-3">
              <div className="max-h-52 overflow-y-auto rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)]/70 p-3.5 space-y-2.5 text-xs text-[var(--text-secondary)] leading-relaxed">
                <p>
                  <strong className="text-[var(--text-primary)]">1. Alat Pencatatan Pribadi:</strong>{" "}
                  NERUTA adalah aplikasi pencatatan arus kas dan neraca rumah tangga, bukan lembaga keuangan, bank, atau penasihat investasi.
                </p>
                <p>
                  <strong className="text-[var(--text-primary)]">2. Akses & Keamanan Akun:</strong>{" "}
                  Masuk menggunakan Google OAuth. Pendaftar baru dapat memerlukan verifikasi akses sebelum membuat rumah tangga baru.
                </p>
                <p>
                  <strong className="text-[var(--text-primary)]">3. Sandi Rumah Tangga (Zero-Knowledge):</strong>{" "}
                  Nominal, deskripsi, dan catatan transaksi dienkripsi AES-256-GCM di browser Anda. Anda bertanggung jawab menyimpan Sandi Rumah Tangga; jika lupa, data terenkripsi tidak dapat dipulihkan oleh pengelola server.
                </p>
                <p>
                  <strong className="text-[var(--text-primary)]">4. Cadangan Data:</strong>{" "}
                  Layanan disediakan sebagaimana adanya. Disarankan mengekspor laporan (PDF/Excel) secara berkala sebagai arsip pribadi.
                </p>
              </div>
              <div className="mt-2 flex justify-end">
                <Link
                  href="/terms"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:underline"
                >
                  Baca Ketentuan Layanan lengkap
                  <MdOpenInNew className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </TabsContent>

            <TabsContent value="privacy" className="mt-3">
              <div className="max-h-52 overflow-y-auto rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)]/70 p-3.5 space-y-2.5 text-xs text-[var(--text-secondary)] leading-relaxed">
                <p>
                  <strong className="text-[var(--text-primary)]">1. Data Minimum Google OAuth:</strong>{" "}
                  NERUTA hanya membaca email, nama, dan foto profil Google untuk login serta undangan anggota rumah tangga. Tidak mengakses Gmail, Drive, atau Kontak.
                </p>
                <p>
                  <strong className="text-[var(--text-primary)]">2. Isolasi RLS & Enkripsi Penuh:</strong>{" "}
                  Data rumah tangga dipisahkan dengan Row Level Security (RLS). Nominal, deskripsi, dan catatan transaksi dienkripsi langsung di browser Anda sebelum disimpan ke database.
                </p>
                <p>
                  <strong className="text-[var(--text-primary)]">3. Tanpa Iklan & Pelacakan:</strong>{" "}
                  Data keuangan Anda tidak pernah dijual, disewakan, atau dibagikan ke pihak ketiga untuk keperluan iklan.
                </p>
                <p>
                  <strong className="text-[var(--text-primary)]">4. Kunci Lokal:</strong>{" "}
                  Sandi Rumah Tangga hanya disimpan di browser perangkat Anda dan tidak pernah dikirim ke server.
                </p>
              </div>
              <div className="mt-2 flex justify-end">
                <Link
                  href="/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:underline"
                >
                  Baca Kebijakan Privasi lengkap
                  <MdOpenInNew className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </TabsContent>
          </Tabs>

          <label className="flex items-start gap-2.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/60 p-3 cursor-pointer select-none">
            <Checkbox
              checked={consentAgreed}
              onCheckedChange={(checked) => setConsentAgreed(checked === true)}
              className="mt-0.5"
            />
            <span className="text-xs text-[var(--text-primary)] leading-relaxed">
              Saya telah membaca dan menyetujui{" "}
              <Link
                href="/terms"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[var(--accent-text)] underline underline-offset-2"
                onClick={(e) => e.stopPropagation()}
              >
                Ketentuan Layanan
              </Link>{" "}
              serta{" "}
              <Link
                href="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[var(--accent-text)] underline underline-offset-2"
                onClick={(e) => e.stopPropagation()}
              >
                Kebijakan Privasi
              </Link>{" "}
              NERUTA.
            </span>
          </label>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConsentOpen(false)}
              disabled={loading}
              className="w-full sm:w-auto"
            >
              Batal
            </Button>
            <Button
              type="button"
              onClick={handleConfirmAndGoogleLogin}
              disabled={!consentAgreed || loading}
              className="w-full sm:w-auto"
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
              {loading ? "Mengarahkan ke Google..." : "Setuju & Lanjut ke Google"}
            </Button>
          </div>
        </div>
      </Modal>
    </main>
  );
}
