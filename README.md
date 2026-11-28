# NERUTA (Neraca Rumah Tangga)

Aplikasi web pencatatan keuangan rumah tangga berbasis prinsip neraca seimbang (*zero-freespace accounting*) yang mendukung multi-anggota keluarga, pelacakan saldo per wadah dan alokasi tabungan, serta siap di-install sebagai PWA di HP.

## Fitur Utama

- **Zero-Freespace Accounting:** Memisahkan uang siap belanja (*Freespace*) dari tabungan berjangka (*Tabungan*) sehingga kekayaan bersih (*Balance*) selalu jelas dan terukur.
- **Multi Akun Google per Rumah Tangga:** Kepala Ruta/Admin dapat mendaftarkan email Google anggota keluarga (`Suami`, `Istri`, `Anak`, `Kepala Ruta`) untuk mencatat bersama dalam satu neraca yang terisolasi ketat oleh Row Level Security (RLS) Supabase.
- **Belanja dari Tabungan dalam 1 Langkah:** Pengeluaran yang bersumber dari tabungan otomatis tercatat di laporan pengeluaran sekaligus memotong saldo wadah dan alokasi terkait.
- **Pindah Wadah & Tukar Alokasi:** Pindahkan dana antar bank/dompet atau geser jatah antar tujuan tabungan tanpa mengotori laporan Pendapatan dan Pengeluaran.
- **Pelacakan Satuan Gram Emas:** Wadah bertipe Emas otomatis menghitung akumulasi berat (gram) per wadah dan per alokasi.
- **Dashboard Analitik (Chart.js) & Hemat Egress:** Agregasi langsung di PostgreSQL RPC, menampilkan 5 KPI, grafik arus kas 6B/12B, batas pengeluaran dengan cutoff 100%, kumulatif tabungan per bulan, tren pengeluaran per kategori, dan filter **Setahun Penuh**.
- **PWA Catat Cepat (`/cepat`):** Dapat di-install ke layar utama HP/Desktop dengan tombol **Install App** untuk langsung membuka form transaksi cepat.
- **Mode Terang & Gelap:** Otomatis mengikuti tema perangkat dengan tombol switch manual.

## Tech Stack

- **Framework:** Next.js 16 (App Router, TypeScript)
- **Database & Auth:** Supabase (PostgreSQL, Row Level Security, Google OAuth)
- **UI & Styling:** Tailwind CSS v4, shadcn/ui (`@radix-ui/react-select`), Lucide Icons
- **Grafik:** Chart.js (`react-chartjs-2`)
- **Tipografi:** DM Sans & Manrope (`next/font/google`)

## Panduan Self-Host (Lokal & Vercel)

### 1. Clone & Install Dependensi
```bash
git clone https://github.com/refoganteng/neraca-ruta.git
cd neraca-ruta
npm install
```

### 2. Setup Database Supabase
1. Buat proyek baru di [supabase.com](https://supabase.com).
2. Buka **SQL Editor -> New query**, salin seluruh isi `supabase/migrations/20261128000001_initial_schema.sql`, lalu klik **Run**.

### 3. Konfigurasi Google OAuth
1. Di **Supabase -> Authentication -> Providers -> Google**, salin **Callback URL** (`https://<project-ref>.supabase.co/auth/v1/callback`).
2. Buat OAuth 2.0 Client ID (Web application) di [Google Cloud Console](https://console.cloud.google.com) dan masukkan Callback URL tersebut ke **Authorized redirect URIs**.
3. Masukkan **Client ID** & **Client Secret** ke provider Google di Supabase lalu aktifkan.
4. Di **Supabase -> Authentication -> URL Configuration**, tambahkan Redirect URL:
   - `http://localhost:3000/auth/callback` (lokal)
   - `https://<domain-vercel-anda>.vercel.app/auth/callback` (produksi)

### 4. Jalankan Lokal atau Deploy ke Vercel
Salin `.env.example` menjadi `.env.local` dan isi kredensial publik Supabase Anda:
```env
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<publishable-atau-anon-key>
```

Jalankan server pengembangan:
```bash
npm run dev
```

Untuk produksi, import repository ini ke [Vercel](https://vercel.com) dan masukkan kedua environment variable di atas.

---

Dibuat oleh **Revo Nando** ([revonando.my.id](https://revonando.my.id) • [GitHub](https://github.com/refoganteng)).
