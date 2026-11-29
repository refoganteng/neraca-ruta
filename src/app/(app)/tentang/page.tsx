import Link from "next/link";
import {
  ArrowUpRight,
  Code2,
  FileText,
  Globe,
  ShieldCheck,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

export default function TentangPage() {
  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Tentang NERUTA
        </h1>
        <p className="text-xs text-[var(--text-muted)]">
          Informasi aplikasi, prinsip pencatatan, kebijakan privasi, dan ketentuan layanan.
        </p>
      </div>

      {/* Main Brand & Description Card */}
      <Card>
        <CardContent className="p-6 sm:p-8 flex flex-col sm:flex-row items-center sm:items-start gap-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo-hero-login.webp"
            alt="NERUTA - Neraca Rumah Tangga"
            width={180}
            height={186}
            className="w-36 sm:w-44 h-auto object-contain shrink-0 select-none"
          />

          <div className="space-y-3 text-center sm:text-left">
            <div>
              <h2 className="font-display text-xl font-extrabold text-[var(--text-primary)]">
                NERUTA (Neraca Rumah Tangga)
              </h2>
              <p className="text-xs font-medium text-[var(--accent-text)] mt-0.5">
                Aplikasi Pencatatan Keuangan Keluarga Open-Source
              </p>
            </div>

            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              NERUTA membantu keluarga mencatat arus kas dengan prinsip{" "}
              <strong className="text-[var(--text-primary)]">
                Zero-Freespace Accounting
              </strong>
              : memisahkan dana siap belanja (Freespace) dari dana tabungan
              berjangka, memantau saldo nyata tiap wadah rekening maupun emas,
              mengatur budget kategori, pengingat rutin, transaksi terjadwal,
              hingga ekspor laporan PDF & Excel secara lokal.
            </p>

            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 pt-1 text-xs">
              <a
                href="https://revonando.my.id"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-[var(--accent-text)] hover:underline"
              >
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                revonando.my.id
              </a>
              <span className="text-[var(--text-muted)]">•</span>
              <a
                href="https://github.com/refoganteng/neraca-ruta"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
              >
                <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                GitHub Open-Source
              </a>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Legal Links: Privacy Policy & Terms of Service */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Link href="/privacy" className="group block">
          <Card className="h-full transition-colors group-hover:border-[var(--accent-solid)]/50">
            <CardContent className="p-5 flex items-start justify-between gap-3">
              <div className="space-y-1.5">
                <div className="h-9 w-9 rounded-xl bg-[var(--accent-tint)] text-[var(--accent-text)] flex items-center justify-center">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                </div>
                <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                  Kebijakan Privasi
                </h3>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  Penjelasan mengenai penggunaan akun Google OAuth, isolasi data
                  RLS, dan enkripsi privasi keluarga.
                </p>
              </div>
              <ArrowUpRight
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
                  <FileText className="h-4 w-4" aria-hidden="true" />
                </div>
                <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                  Ketentuan Layanan
                </h3>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  Aturan penggunaan aplikasi, persetujuan akses akun, dan
                  batasan tanggung jawab layanan NERUTA.
                </p>
              </div>
              <ArrowUpRight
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
