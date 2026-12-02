import type { Metadata } from "next";
import Link from "next/link";
import { MdArrowBack, MdDescription } from "react-icons/md";
import { CreatorFooter } from "@/components/layout/creator-footer";

export const metadata: Metadata = {
  title: "Ketentuan Layanan | NERUTA",
  description:
    "Ketentuan Layanan penggunaan aplikasi pencatatan keuangan rumah tangga NERUTA (Neraca Rumah Tangga).",
};

export default function TermsOfServicePage() {
  return (
    <main className="relative min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] py-10 px-4 sm:px-6">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          backgroundImage:
            "linear-gradient(to right, var(--border-default) 1px, transparent 1px), linear-gradient(to bottom, var(--border-default) 1px, transparent 1px)",
          backgroundSize: "44px 44px",
          maskImage:
            "radial-gradient(ellipse 80% 75% at 50% 40%, #000 50%, transparent 100%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 80% 75% at 50% 40%, #000 50%, transparent 100%)",
          opacity: 0.6,
        }}
      />

      <div className="relative z-10 mx-auto max-w-3xl rounded-2xl border border-[var(--border-default)]/80 bg-[var(--bg-surface)]/95 backdrop-blur-xs shadow-sm overflow-hidden">
        {/* Header */}
        <div className="px-6 sm:px-10 py-6 border-b border-[var(--border-default)]/70 flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 hover:opacity-85 transition-opacity"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-aplikasi-sidebar.webp"
              alt="NERUTA"
              width={132}
              height={48}
              className="h-9 w-auto object-contain"
            />
          </Link>

          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <MdArrowBack className="h-3.5 w-3.5" aria-hidden="true" />
            Kembali ke Halaman Masuk
          </Link>
        </div>

        {/* Content */}
        <article className="px-6 sm:px-10 py-8 space-y-6 text-sm text-[var(--text-secondary)] leading-relaxed">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-tint)] px-3 py-1 text-xs font-semibold text-[var(--accent-text)]">
              <MdDescription className="h-3.5 w-3.5" aria-hidden="true" />
              Ketentuan Layanan
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
              Ketentuan Layanan NERUTA
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Terakhir diperbarui: 29 November 2026
            </p>
          </div>

          <section className="space-y-2">
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
              1. Ruang Lingkup Layanan
            </h2>
            <p>
              NERUTA (Neraca Rumah Tangga) adalah aplikasi web pencatatan arus
              kas dan neraca keuangan rumah tangga. NERUTA berfungsi sebagai alat
              bantu pencatatan pribadi dan bukan merupakan lembaga keuangan,
              bank, dompet digital, maupun penasihat investasi.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
              2. Akun & Persetujuan Akses
            </h2>
            <p>
              Akses masuk menggunakan akun Google (OAuth). Pengelola instansi
              aplikasi berhak menerapkan verifikasi atau persetujuan bagi akun
              baru sebelum dapat membuat rumah tangga baru. Anda bertanggung
              jawab menjaga keamanan akun Google yang digunakan untuk masuk ke
              NERUTA.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
              3. Tanggung Jawab Data & Penggunaan Wajar
            </h2>
            <p>
              Seluruh angka transaksi, saldo wadah, dan target tabungan yang
              dicatat merupakan tanggung jawab pengguna. Pengguna dilarang
              menyalahgunakan layanan, mencoba mengakses data rumah tangga lain,
              atau mengganggu ketersediaan sistem.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
              4. Ketersediaan & Batasan Tanggung Jawab
            </h2>
            <p>
              Layanan NERUTA disediakan sebagaimana adanya (&ldquo;as is&rdquo;)
              tanpa jaminan ketersediaan tanpa henti. Kami menyarankan Anda
              secara berkala mengekspor catatan transaksi (CSV) sebagai cadangan
              pribadi. Pengelola tidak bertanggung jawab atas kerugian finansial
              yang timbul dari keputusan keuangan pengguna.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
              5. Perubahan Ketentuan
            </h2>
            <p>
              Ketentuan Layanan ini dapat diperbarui sewaktu-waktu seiring
              pengembangan fitur NERUTA. Tanggal pembaruan terbaru akan selalu
              dicantumkan di bagian atas halaman ini.
            </p>
          </section>

          <div className="pt-2 flex flex-wrap items-center gap-4 text-xs">
            <Link
              href="/privacy"
              className="font-semibold text-[var(--accent-text)] hover:underline"
            >
              Baca Kebijakan Privasi
            </Link>
            <Link
              href="/login"
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:underline"
            >
              Masuk ke NERUTA
            </Link>
          </div>
        </article>

        <div className="border-t border-[var(--border-default)]/70 px-6 sm:px-10 py-3.5">
          <CreatorFooter />
        </div>
      </div>
    </main>
  );
}
