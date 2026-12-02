import Link from "next/link";
import {
  MdDescription,
  MdMenuBook,
  MdNorthEast,
  MdPublic,
  MdVerifiedUser,
} from "react-icons/md";
import { Card, CardContent } from "@/components/ui/card";
import { DownloadGuideButton } from "@/components/guide/download-guide-button";

export default function TentangPage() {
  return (
    <div className="w-full space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Tentang NERUTA
        </h1>
        <p className="text-xs text-[var(--text-muted)]">
          Informasi aplikasi, panduan pengguna lengkap, kebijakan privasi, dan
          ketentuan layanan.
        </p>
      </div>

      {/* Main Brand & Description Card (Full Width) */}
      <Card>
        <CardContent className="p-6 sm:p-8 flex flex-col md:flex-row items-center md:items-start gap-6 lg:gap-8">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo-hero-login.webp"
            alt="NERUTA - Neraca Rumah Tangga"
            width={180}
            height={186}
            className="w-36 sm:w-44 h-auto object-contain shrink-0 select-none"
          />

          <div className="flex-1 space-y-3.5 text-center md:text-left">
            <div>
              <h2 className="font-display text-xl font-extrabold text-[var(--text-primary)]">
                NERUTA (Neraca Rumah Tangga)
              </h2>
              <p className="text-xs font-medium text-[var(--accent-text)] mt-0.5">
                Aplikasi Pencatatan Keuangan Rumah Tangga oleh Revo Nando
              </p>
            </div>

            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              NERUTA membantu rumah tangga mencatat arus kas dengan prinsip{" "}
              <strong className="text-[var(--text-primary)]">
                Zero-Freespace Accounting
              </strong>
              : memisahkan dana siap belanja (Freespace) dari dana tabungan
              berjangka, memantau saldo nyata tiap wadah rekening maupun emas,
              mengatur budget kategori, pengingat rutin, transaksi terjadwal,
              enkripsi privasi rumah tangga (E2EE), hingga ekspor laporan PDF
              &amp; Excel secara lokal.
            </p>

            <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-3 gap-y-2 pt-1 text-xs">
              <a
                href="https://revonando.my.id"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-[var(--accent-text)] hover:underline"
              >
                <MdPublic className="h-3.5 w-3.5" aria-hidden="true" />
                revonando.my.id
              </a>
              <span className="text-[var(--text-muted)]">•</span>
              <a
                href="https://github.com/refoganteng"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
              >
                <svg
                  className="h-3.5 w-3.5"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
                </svg>
                Refonando
              </a>
              <span className="text-[var(--text-muted)]">•</span>
              <a
                href="https://www.linkedin.com/search/results/all/?keywords=Revo%20Nando"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
              >
                <svg
                  className="h-3.5 w-3.5"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
                </svg>
                Revo Nando
              </a>
              <span className="text-[var(--text-muted)]">•</span>
              <a
                href="https://www.instagram.com/refonnddd"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
              >
                <svg
                  className="h-3.5 w-3.5"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M7.8 2h8.4C19.4 2 22 4.6 22 7.8v8.4a5.8 5.8 0 0 1-5.8 5.8H7.8C4.6 22 2 19.4 2 16.2V7.8A5.8 5.8 0 0 1 7.8 2m-.2 2A3.6 3.6 0 0 0 4 7.6v8.8C4 18.39 5.61 20 7.6 20h8.8a3.6 3.6 0 0 0 3.6-3.6V7.6C20 5.61 18.39 4 16.4 4H7.6m9.65 1.5a1.25 1.25 0 0 1 1.25 1.25A1.25 1.25 0 0 1 17.25 8 1.25 1.25 0 0 1 16 6.75a1.25 1.25 0 0 1 1.25-1.25M12 7a5 5 0 0 1 5 5 5 5 0 0 1-5 5 5 5 0 0 1-5-5 5 5 0 0 1 5-5m0 2a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3Z" />
                </svg>
                @refonnddd
              </a>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Guide (Green Card) + Legal Cards (3-column full width) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="h-full bg-[#CFE8AE] dark:bg-[#1E3814] border-[#8CC34B] dark:border-[#4D7C0F]">
          <CardContent className="p-5 h-full flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <div className="h-9 w-9 rounded-xl bg-[#365314] dark:bg-[#84CC16] text-white dark:text-[#161916] flex items-center justify-center">
                <MdMenuBook className="h-4 w-4" aria-hidden="true" />
              </div>
              <h3 className="font-display text-sm font-bold text-[#161916] dark:text-[#F2F5F0]">
                Panduan Pengguna Lengkap (PDF)
              </h3>
              <p className="text-xs text-[#365314] dark:text-[#C5D8B8] leading-relaxed">
                Pelajari seluruh fitur NERUTA: onboarding, Sandi Rumah Tangga
                E2EE, transaksi 3 mode pindah, jadwal otomatis, balancing,
                tabungan, reminder, hingga laporan PDF/Excel.
              </p>
            </div>
            <DownloadGuideButton
              variant="default"
              size="sm"
              label="Download Panduan (PDF)"
              className="w-full rounded-xl bg-[#365314] hover:bg-[#29400F] text-white dark:bg-[#65A30D] dark:hover:bg-[#4D7C0F] dark:text-[#0E110E] font-semibold"
            />
          </CardContent>
        </Card>

        <Link href="/privacy" className="group block">
          <Card className="h-full transition-colors group-hover:border-[var(--accent-solid)]/50">
            <CardContent className="p-5 flex items-start justify-between gap-3">
              <div className="space-y-1.5">
                <div className="h-9 w-9 rounded-xl bg-[var(--accent-tint)] text-[var(--accent-text)] flex items-center justify-center">
                  <MdVerifiedUser className="h-4 w-4" aria-hidden="true" />
                </div>
                <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                  Kebijakan Privasi
                </h3>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  Penjelasan mengenai penggunaan akun Google OAuth, isolasi data
                  RLS, dan enkripsi End-to-End (E2EE) privasi rumah tangga.
                </p>
              </div>
              <MdNorthEast
                className="h-4 w-4 text-[var(--text-muted)] group-hover:text-[var(--accent-text)] shrink-0 mt-1 transition-colors"
                aria-hidden="true"
              />
            </CardContent>
          </Card>
        </Link>

        <Link href="/terms" className="group block">
          <Card className="h-full transition-colors group-hover:border-[var(--accent-solid)]/50">
            <CardContent className="p-5 flex items-start justify-between gap-3">
              <div className="space-y-1.5">
                <div className="h-9 w-9 rounded-xl bg-[var(--saving-tint)] text-[var(--saving-text)] flex items-center justify-center">
                  <MdDescription className="h-4 w-4" aria-hidden="true" />
                </div>
                <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                  Ketentuan Layanan
                </h3>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  Aturan penggunaan aplikasi, persetujuan akses akun, dan
                  batasan tanggung jawab layanan NERUTA.
                </p>
              </div>
              <MdNorthEast
                className="h-4 w-4 text-[var(--text-muted)] group-hover:text-[var(--accent-text)] shrink-0 mt-1 transition-colors"
                aria-hidden="true"
              />
            </CardContent>
          </Card>
        </Link>
      </div>
    </div>
  );
}
