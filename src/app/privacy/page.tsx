import type { Metadata } from "next";
import Link from "next/link";
import { MdArrowBack, MdVerifiedUser } from "react-icons/md";
import { CreatorFooter } from "@/components/layout/creator-footer";

export const metadata: Metadata = {
  title: "Kebijakan Privasi | NERUTA",
  description:
    "Kebijakan Privasi aplikasi NERUTA (Neraca Rumah Tangga) terkait penggunaan akun Google dan penyimpanan data keuangan rumah tangga.",
};

export default function PrivacyPolicyPage() {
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
              <MdVerifiedUser className="h-3.5 w-3.5" aria-hidden="true" />
              Kebijakan Privasi
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
              Kebijakan Privasi NERUTA
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Terakhir diperbarui: 29 November 2026
            </p>
          </div>

          <section className="space-y-2">
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
              1. Informasi yang Kami Kumpulkan
            </h2>
            <p>
              NERUTA (Neraca Rumah Tangga) hanya mengumpulkan informasi minimum
              yang diperlukan agar aplikasi pencatatan keuangan rumah tangga
              dapat berfungsi:
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>Data Akun Google (OAuth):</strong> alamat email, nama
                lengkap, dan foto profil Google untuk autentikasi serta
                identifikasi anggota rumah tangga.
              </li>
              <li>
                <strong>Data Keuangan yang Anda Input:</strong> nama rumah
                tangga, wadah/rekening, alokasi tabungan, kategori, catatan
                transaksi, pengingat (reminder), dan jadwal transaksi yang Anda
                masukkan untuk pencatatan neraca rumah tangga.
              </li>
              <li>
                <strong>Preferensi Perangkat:</strong> pilihan tema
                (terang/gelap), mode privasi tampilan nominal, dan status
                pengingat harian disimpan secara lokal di browser
                (<code className="font-mono text-xs">localStorage</code>).
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
              2. Penggunaan Data & Pembatasan Google OAuth
            </h2>
            <p>
              Data akun Google Anda digunakan semata-mata untuk proses masuk
              (login), verifikasi akses pendaftar baru, dan mencocokkan undangan
              anggota dalam rumah tangga yang sama. NERUTA tidak mengakses
              Gmail, Google Drive, Kontak, atau data Google lainnya di luar
              profil dasar OAuth.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
              3. Penyimpanan, Keamanan & Enkripsi End-to-End (E2EE)
            </h2>
            <p>
              Seluruh data transaksi dan konfigurasi rumah tangga disimpan di
              database PostgreSQL pada infrastruktur Supabase dengan perlindungan{" "}
              <strong>Row Level Security (RLS)</strong>. Setiap anggota hanya
              dapat mengakses data milik rumah tangganya sendiri dan tidak dapat
              melihat data rumah tangga lain.
            </p>
            <p>
              Selain isolasi RLS, NERUTA menyediakan fitur{" "}
              <strong>Kunci Privasi Rumah Tangga (Enkripsi AES-256-GCM)</strong> di
              halaman Pengaturan. Ketika diaktifkan, nominal, deskripsi, dan catatan
              transaksi maupun transaksi terjadwal dienkripsi langsung di browser
              perangkat Anda sebelum dikirim ke database. Kunci privasi tersebut
              hanya tersimpan di perangkat anggota rumah tangga Anda dan tidak pernah
              dikirim ke server, sehingga{" "}
              <strong>
                developer maupun pengelola database tidak dapat melihat atau
                membaca nominal, deskripsi, maupun catatan transaksi yang telah
                dienkripsi
              </strong>{" "}
              (<em>zero-knowledge</em>).
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
              4. Pembagian Data ke Pihak Ketiga
            </h2>
            <p>
              Kami tidak menjual, menyewakan, atau membagikan data pribadi
              maupun catatan keuangan Anda kepada pihak ketiga untuk keperluan
              iklan atau pelacakan komersial.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
              5. Hak Pengguna & Penghapusan Data
            </h2>
            <p>
              Anda dapat mengekspor data transaksi ke CSV, mengedit, atau
              menghapus catatan kapan saja langsung dari dalam aplikasi. Untuk
              permintaan penghapusan akun beserta seluruh data rumah tangga
              secara permanen, silakan hubungi pengelola melalui tautan profil
              pembuat di bagian bawah halaman ini.
            </p>
          </section>

          <div className="pt-2 flex flex-wrap items-center gap-4 text-xs">
            <Link
              href="/terms"
              className="font-semibold text-[var(--accent-text)] hover:underline"
            >
              Baca Ketentuan Layanan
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
