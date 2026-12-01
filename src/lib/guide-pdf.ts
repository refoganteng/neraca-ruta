export async function downloadNerutaGuidePdf(): Promise<void> {
  const [{ jsPDF }, autoTableModule] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const autoTable = autoTableModule.default;

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 15;
  const contentWidth = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 18;

  const COLOR_OLIVE: [number, number, number] = [63, 98, 18];
  const COLOR_DARK: [number, number, number] = [31, 27, 22];
  const COLOR_MUTED: [number, number, number] = [100, 96, 89];
  const COLOR_CREAM: [number, number, number] = [245, 239, 228];
  const COLOR_BORDER: [number, number, number] = [218, 211, 198];
  const COLOR_AMBER: [number, number, number] = [161, 98, 7];

  let y = 16;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage();
      y = 18;
    }
  };

  const addSectionTitle = (num: string, title: string) => {
    ensureSpace(16);
    y += 3;
    doc.setFillColor(...COLOR_OLIVE);
    doc.roundedRect(marginX, y - 4.5, 8, 6.5, 1.5, 1.5, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(255, 255, 255);
    doc.text(num, marginX + 4, y, { align: "center" });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(...COLOR_DARK);
    doc.text(title, marginX + 11, y);

    doc.setDrawColor(...COLOR_BORDER);
    doc.setLineWidth(0.3);
    doc.line(marginX, y + 2.5, pageWidth - marginX, y + 2.5);
    y += 7.5;
  };

  const addParagraph = (text: string, indent = 0) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(...COLOR_DARK);
    const lines = doc.splitTextToSize(text, contentWidth - indent) as string[];
    const blockHeight = lines.length * 4.5 + 2;
    ensureSpace(blockHeight);
    doc.text(lines, marginX + indent, y);
    y += blockHeight;
  };

  const addBullet = (lead: string, detail: string) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.2);
    const fullText = `${lead}: ${detail}`;
    const lines = doc.splitTextToSize(fullText, contentWidth - 5) as string[];
    const blockHeight = lines.length * 4.4 + 1.5;
    ensureSpace(blockHeight);

    doc.setFillColor(...COLOR_OLIVE);
    doc.circle(marginX + 1.8, y - 1.2, 0.9, "F");

    // Draw bold lead + normal detail smoothly
    doc.setTextColor(...COLOR_DARK);
    if (lines.length === 1) {
      doc.setFont("helvetica", "bold");
      const leadWidth = doc.getTextWidth(`${lead}: `);
      doc.text(`${lead}: `, marginX + 5, y);
      doc.setFont("helvetica", "normal");
      doc.text(detail, marginX + 5 + leadWidth, y);
    } else {
      doc.setFont("helvetica", "bold");
      doc.text(`${lead}:`, marginX + 5, y);
      y += 4.2;
      doc.setFont("helvetica", "normal");
      const detailLines = doc.splitTextToSize(
        detail,
        contentWidth - 5
      ) as string[];
      doc.text(detailLines, marginX + 5, y);
      y += detailLines.length * 4.3 + 1.5;
      return;
    }
    y += blockHeight;
  };

  const addCallout = (title: string, body: string) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    const bodyLines = doc.splitTextToSize(body, contentWidth - 8) as string[];
    const boxH = 8 + bodyLines.length * 4.2 + 3;
    ensureSpace(boxH + 3);

    doc.setFillColor(...COLOR_CREAM);
    doc.setDrawColor(...COLOR_BORDER);
    doc.roundedRect(marginX, y, contentWidth, boxH, 2.5, 2.5, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(...COLOR_OLIVE);
    doc.text(title, marginX + 4, y + 5.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.8);
    doc.setTextColor(...COLOR_DARK);
    doc.text(bodyLines, marginX + 4, y + 10.5);

    y += boxH + 4;
  };

  const getLastTableY = (fallback: number) =>
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? fallback;

  // =========================================================================
  // COVER HEADER BANNER
  // =========================================================================
  doc.setFillColor(...COLOR_OLIVE);
  doc.roundedRect(marginX, y, contentWidth, 34, 3.5, 3.5, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.setTextColor(255, 255, 255);
  doc.text("PANDUAN PENGGUNA NERUTA", marginX + 7, y + 12.5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.setTextColor(236, 245, 224);
  doc.text(
    "Neraca Rumah Tangga: Pencatatan Arus Kas & Tabungan Rumah Tangga Berbasis Neraca Seimbang",
    marginX + 7,
    y + 20
  );

  doc.setFontSize(8);
  doc.setTextColor(220, 234, 200);
  doc.text(
    "https://neruta.my.id  |  Revo Nando (revonando.my.id)  |  LinkedIn: Revo Nando  |  IG: @refonnddd",
    marginX + 7,
    y + 28
  );

  y += 41;

  // Quick Table of Contents Summary Table
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [["Bab", "Topik Panduan", "Menu / Halaman"]],
    body: [
      ["01", "Prinsip Zero-Freespace Accounting", "Konsep Dasar"],
      ["02", "Pendaftaran, Persetujuan Akses & Onboarding 4 Langkah", "/login, /onboarding"],
      ["03", "Privasi, Keamanan & Sandi Rumah Tangga (Enkripsi E2EE)", "/pengaturan, Topbar"],
      ["04", "Dashboard, Navigasi Topbar & Burger Menu Mobile", "/ (Dashboard)"],
      ["05", "Mencatat Transaksi (Keluar, Masuk, Nabung, Pindah 3 Mode)", "/transaksi, /cepat"],
      ["06", "Transaksi Terjadwal Otomatis & Antrean Topbar", "/terjadwal"],
      ["07", "Wadah & Saldo, Balancing Saldo Nyata & Imbal Hasil", "/wadah"],
      ["08", "Tabungan, Target Alokasi & Pencatatan Emas", "/tabungan"],
      ["09", "Budget Bulanan & Pengelolaan Kategori", "/budget"],
      ["10", "Reminder Rutin & Popup Pengingat", "/reminder"],
      ["11", "Laporan Keuangan PDF & Raw Data Excel (4 Sheet)", "/laporan"],
      ["12", "Pengaturan Ruta, Multi-Anggota Google & Install PWA", "/pengaturan, /tentang"],
    ],
    theme: "striped",
    headStyles: { fillColor: COLOR_OLIVE, textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.2, textColor: COLOR_DARK, cellPadding: 2 },
    columnStyles: {
      0: { cellWidth: 12, halign: "center", fontStyle: "bold" },
      2: { cellWidth: 42, textColor: COLOR_MUTED },
    },
  });
  y = getLastTableY(y + 60) + 6;

  // =========================================================================
  // BAB 1: PRINSIP ZERO-FREESPACE ACCOUNTING
  // =========================================================================
  addSectionTitle("01", "Pengenalan & Prinsip Zero-Freespace Accounting");
  addParagraph(
    "NERUTA (Neraca Rumah Tangga) dirancang agar rumah tangga selalu tahu dua hal penting secara real-time: berapa uang yang benar-benar siap dibelanjakan hari ini, dan berapa dana yang aman tersimpan di pos tabungan."
  );
  addBullet(
    "Freespace (Dana Siap Belanja)",
    "Seluruh rekening bank harian, e-wallet (GoPay/OVO/ShopeePay/DANA), dan uang tunai yang dipakai untuk kebutuhan operasional bulanan. Setiap pendapatan masuk ke sini, dan setiap belanja rutin keluar dari sini."
  );
  addBullet(
    "Tabungan (Wadah + Alokasi)",
    "Dana jangka menengah/panjang yang dipisahkan dari Freespace. NERUTA memisahkan antara Wadah Tabungan (tempat fisiknya: Bank Tabungan, Bibit, Reksa Dana, Deposito, Emas) dan Alokasi Tabungan (tujuannya: Dana Darurat, Pendidikan Anak, Qurban, Rumah, dll.)."
  );
  addBullet(
    "Saldo Nyata & Neraca Seimbang",
    "Total kekayaan bersih selalu sama dengan Total Freespace + Total Tabungan. Setiap transaksi langsung memperbarui saldo wadah terkait sehingga tidak ada dana yang 'hilang' tanpa jejak."
  );

  // =========================================================================
  // BAB 2: PENDAFTARAN, PERSETUJUAN AKSES & ONBOARDING
  // =========================================================================
  addSectionTitle("02", "Pendaftaran, Persetujuan Akses & Onboarding 4 Langkah");
  addBullet(
    "Masuk dengan Akun Google",
    "Buka halaman /login lalu klik 'Masuk dengan Google'. Tidak perlu membuat username/password baru."
  );
  addBullet(
    "Persetujuan Akses Admin",
    "Untuk pendaftaran rumah tangga baru, akun Google Anda akan masuk ke halaman Menunggu Persetujuan. Klik tombol hijau 'Minta Izin Admin via WhatsApp' untuk mengirim pesan konfirmasi otomatis beserta alamat email Anda ke Admin, lalu klik 'Cek Status Persetujuan' setelah disetujui. (Jika email Anda sudah didaftarkan sebagai anggota oleh rumah tangga yang sudah aktif, Anda langsung masuk ke rumah tangga tersebut tanpa menunggu.)"
  );
  addBullet(
    "Siapa Pun Bisa Jadi Admin Ruta",
    "Baik Kepala Ruta, Suami, Istri, maupun anggota lain yang pertama kali membuat rumah tangga otomatis menjadi Admin Ruta dan berhak mengundang seluruh anggota rumah tangga lainnya di Pengaturan."
  );
  addParagraph("Setelah disetujui, lengkapi Onboarding 4 Langkah berikut:");
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [["Langkah", "Yang Diisi", "Keterangan"]],
    body: [
      [
        "1. Identitas",
        "Nama Rumah Tangga, Nama Panggilan, Peran di Rumah Tangga",
        "Peran bisa Kepala Ruta, Suami, Istri, Anak, atau Lainnya.",
      ],
      [
        "2. Wadah & Tabungan",
        "Daftar Wadah Freespace, Wadah Tabungan, Saldo Awal & Alokasi",
        "Saldo awal otomatis tercatat sebagai transaksi Saldo Awal.",
      ],
      [
        "3. Kategori & Budget",
        "Kategori Pendapatan, Kategori Pengeluaran & Budget Bulanan",
        "Bisa isi sendiri atau klik 'Isi Contoh Umum' untuk memulai cepat.",
      ],
      [
        "4. Sandi Rumah Tangga",
        "PIN / Frasa Sandi Enkripsi Rumah Tangga (min. 4 karakter)",
        "Digunakan untuk enkripsi End-to-End (E2EE) deskripsi & catatan.",
      ],
    ],
    theme: "grid",
    headStyles: { fillColor: COLOR_OLIVE, textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.2, textColor: COLOR_DARK, cellPadding: 2.2 },
    columnStyles: { 0: { cellWidth: 34, fontStyle: "bold" } },
  });
  y = getLastTableY(y + 40) + 6;

  // =========================================================================
  // BAB 3: PRIVASI, KEAMANAN & SANDI RUMAH TANGGA (E2EE)
  // =========================================================================
  addSectionTitle("03", "Privasi, Keamanan & Sandi Rumah Tangga (Enkripsi E2EE)");
  addBullet(
    "Isolasi Data (Row Level Security)",
    "Setiap rumah tangga terisolasi penuh di level database. Anggota rumah tangga A secara teknis tidak bisa melihat data rumah tangga B."
  );
  addBullet(
    "Enkripsi End-to-End (AES-256-GCM Zero-Knowledge)",
    "Deskripsi dan catatan transaksi dienkripsi langsung di browser perangkat Anda menggunakan Sandi Rumah Tangga sebelum dikirim ke database. Sandi Rumah Tangga tidak pernah dikirim atau disimpan di server, sehingga pengembang maupun pengelola database sekalipun tidak dapat membaca isi catatan transaksi Anda."
  );
  addBullet(
    "Login Anggota di Perangkat / Browser Baru",
    "Saat pasangan atau anak pertama kali membuka NERUTA di HP/browser baru, aplikasi akan menampilkan dialog wajib 'Masukkan Sandi Rumah Tangga'. Tanyakan Sandi Rumah Tangga kepada Admin Ruta, masukkan sekali saja (tersedia ikon mata untuk memastikan ketikan benar), dan seluruh catatan transaksi otomatis terbaca. Anda juga dapat mengganti Sandi Rumah Tangga kapan saja melalui menu Pengaturan."
  );
  addBullet(
    "Mode Privasi Layar (Ikon Mata di Topbar)",
    "Secara bawaan saat login, seluruh angka nominal dan grafik disamarkan (blur) agar aman saat membuka NERUTA di tempat umum. Klik ikon Mata di pojok kanan atas untuk menampilkan atau menyembunyikan nominal kapan saja."
  );
  addCallout(
    "Penting: Simpan Sandi Rumah Tangga Bersama Pasangan",
    "Karena bersifat zero-knowledge, Admin server tidak dapat mereset atau memulihkan Sandi Rumah Tangga yang terlupa. Pastikan anggota rumah tangga mencatat Sandi Rumah Tangga di tempat yang aman."
  );

  // =========================================================================
  // BAB 4: DASHBOARD & NAVIGASI
  // =========================================================================
  addSectionTitle("04", "Dashboard, Topbar & Navigasi Mobile");
  addBullet(
    "5 Kartu KPI Utama & Aksi Header",
    "Menampilkan Total Freespace, Total Tabungan, Pendapatan, Pengeluaran, dan Nabung Periode Ini lengkap dengan perbandingan terhadap bulan sebelumnya, serta tombol cepat 'Cek Balance' di sebelah 'Catat Transaksi'."
  );
  addBullet(
    "Grafik Arus Kas & Transaksi Terakhir Ringkas",
    "Grafik perbandingan Pendapatan, Pengeluaran, dan Tabungan bulanan berdampingan dengan daftar ringkas Transaksi Terakhir (Deskripsi, Jenis Transaksi, dan Nominal)."
  );
  addBullet(
    "Indikator Baterai Batas Pengeluaran Bulanan (Topbar)",
    "Ikon Baterai di Topbar memantau sisa budget bulanan secara real-time (Hijau = aman, Kuning = menipis, Merah = melebihi batas). Klik ikon baterai untuk melihat rincian terpakai, batas 100%, dan sisa budget."
  );
  addBullet(
    "Bagian Tabungan & Pengeluaran",
    "Menampilkan komposisi wadah tabungan (Doughnut Chart), Checklist Target Nabung Bulanan (urut Tercapai -> Pending), Grafik Akumulasi Tabungan, Progres Target Akhir tiap alokasi, daftar pengeluaran seluruh kategori, serta Grafik Tren Pengeluaran 12 Bulan per kategori."
  );
  addBullet(
    "Topbar Minimalis (Icon-Only)",
    "Pojok kanan atas berisi tombol ikon ringkas: Baterai (Batas Pengeluaran Bulanan), Mata (Mode Privasi), Kalender (klik untuk membuka modal antrean Transaksi Terjadwal), Download (Install App PWA), dan Matahari/Bulan (Tema Terang/Gelap)."
  );
  addBullet(
    "Tampilan Mobile (HP)",
    "Dilengkapi Topbar bersih (tombol Burger Menu, Logo NERUTA / Judul Halaman, Baterai, Mata, Tema, Avatar Akun), Burger Drawer berisi seluruh menu lengkap beserta ringkasan Freespace, dan Bottom Navigation dengan tombol '+' di tengah yang langsung membuka drawer Catat Transaksi secara instan di halaman mana pun."
  );

  // =========================================================================
  // BAB 5: MENCATAT TRANSAKSI & CATAT CEPAT
  // =========================================================================
  addSectionTitle("05", "Mencatat Transaksi & Halaman Catat Cepat (/cepat)");
  addParagraph(
    "Transaksi dapat dicatat dari tombol '+ Catat Transaksi' di Dashboard/Transaksi, tombol '+' di bottom bar mobile, maupun halaman khusus /cepat (otomatis terbuka saat membuka aplikasi PWA dari layar utama HP). Setiap sumber dana divalidasi otomatis agar tidak melebihi saldo yang tersedia."
  );
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [["Tab Transaksi", "Alur Dana", "Detail & Fitur Khusus"]],
    body: [
      [
        "Keluar",
        "Wadah Freespace atau Tabungan -> Pengeluaran",
        "Jika sumbernya Wadah Tabungan, pilih Alokasi asal dan status penggunaan: Habis Pakai, Pinjam Sementara, atau Sudah Kembali.",
      ],
      [
        "Masuk",
        "Pendapatan -> Wadah Freespace",
        "Pilih kategori pendapatan (Gaji, Bonus, dll.) dan wadah Freespace penerima.",
      ],
      [
        "Nabung",
        "Wadah Freespace -> Wadah Tabungan + Alokasi",
        "Memisahkan uang dari Freespace ke Tabungan. Jika wadah bertipe Emas, tersedia kolom Berat Emas (gram).",
      ],
      [
        "Pindah (3 Mode)",
        "1. Antar Freespace\n2. Antar Tabungan\n3. Tabungan -> Freespace",
        "Setiap pilihan menampilkan Saldo Sumber (Wadah & Alokasi). Mode 2 bisa pindah wadah, pindah alokasi, atau keduanya. Mode 3 (Ambil Tabungan) memindahkan dana ke Freespace tanpa terhitung pendapatan/pengeluaran.",
      ],
    ],
    theme: "grid",
    headStyles: { fillColor: COLOR_OLIVE, textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.1, textColor: COLOR_DARK, cellPadding: 2.4 },
    columnStyles: {
      0: { cellWidth: 27, fontStyle: "bold" },
      1: { cellWidth: 44 },
    },
  });
  y = getLastTableY(y + 48) + 5;
  addBullet(
    "Riwayat & Filter Transaksi (/transaksi)",
    "Menampilkan 3 kartu ringkasan (Pendapatan, Pengeluaran, Tabungan), chip periode cepat (Bulan Ini, 3 Bulan Terakhir, 1 Tahun Terakhir, Semua), filter pencarian kategori, wadah, alokasi, pelaku, serta tombol Edit dan Hapus di setiap baris."
  );

  // =========================================================================
  // BAB 6: TRANSAKSI TERJADWAL OTOMATIS
  // =========================================================================
  addSectionTitle("06", "Transaksi Terjadwal Otomatis (/terjadwal)");
  addBullet(
    "Jadwal Rutin Fleksibel",
    "Dikelompokkan rapi menjadi 3 kolom: Pendapatan, Pengeluaran, dan Tabungan & Pindah. Mendukung frekuensi Sekali, Mingguan, dan Bulanan dengan tanggal mulai dan tanggal berakhir opsional."
  );
  addBullet(
    "Eksekusi Otomatis Aman Saldo",
    "Saat hari jatuh tempo tiba dan aplikasi dibuka, NERUTA otomatis mengeksekusi jadwal Pendapatan terlebih dahulu, lalu Pengeluaran dan Tabungan. Jika saldo wadah sumber tidak mencukupi, transaksi ditahan dengan status 'Menunggu Saldo' agar saldo tidak minus, dan otomatis berjalan begitu saldo mencukupi."
  );
  addBullet(
    "Modal Antrean Cepat di Topbar",
    "Klik ikon Kalender di Topbar untuk membuka modal antrean transaksi terjadwal (-10 hari terakhir hingga +20 hari ke depan) beserta notifikasi jadwal yang baru saja dijalankan hari ini."
  );

  // =========================================================================
  // BAB 7: WADAH, BALANCING & IMBAL HASIL
  // =========================================================================
  addSectionTitle("07", "Wadah & Saldo, Balancing & Imbal Hasil (/wadah)");
  addBullet(
    "Kelola Wadah Keuangan",
    "Tambahkan atau ubah wadah Freespace maupun Tabungan sesuai jenisnya: Bank, Tunai, E-Wallet, Investasi, atau Emas. Wadah yang sudah tidak dipakai dapat diarsipkan."
  );
  addBullet(
    "Balancing / Rekonsiliasi Saldo Nyata",
    "Masukkan saldo asli yang tertera di aplikasi m-Banking atau dompet Anda. Jika ada selisih kecil yang lupa dicatat, NERUTA otomatis mencatat penyesuaian saldo (Monthly Balancer) sehingga catatan selalu sinkron dengan uang fisik."
  );
  addBullet(
    "Imbal Hasil Investasi / Return",
    "Catat bunga deposito, dividen, keuntungan reksa dana, atau kenaikan nilai emas ke wadah dan alokasi tabungan terkait tanpa mencampurkannya dengan gaji bulanan."
  );

  // =========================================================================
  // BAB 8: TABUNGAN & TARGET ALOKASI
  // =========================================================================
  addSectionTitle("08", "Tabungan & Target Alokasi (/tabungan)");
  addBullet(
    "Target Akhir & Target Nabung Bulanan",
    "Setiap alokasi tujuan (mis. Dana Darurat, Haji/Umrah, Pendidikan) memiliki Target Akhir dan Target Bulanan untuk memantau persentase progres serta checklist rutin bulanan di Dashboard."
  );
  addBullet(
    "Matriks Sebaran Wadah & Emas",
    "Lihat secara transparan di wadah mana saja dana suatu alokasi tersimpan (termasuk total akumulasi gram untuk wadah bertipe Emas)."
  );

  // =========================================================================
  // BAB 9: BUDGET & KATEGORI
  // =========================================================================
  addSectionTitle("09", "Budget Bulanan & Pengelolaan Kategori (/budget)");
  addBullet(
    "Atur Kategori & Batas Budget",
    "Kelola daftar kategori Pendapatan dan Pengeluaran sesuai gaya hidup rumah tangga Anda. Tetapkan nominal budget bulanan per kategori pengeluaran untuk memantau kategori mana yang masih aman, mendekati batas, atau melebihi budget."
  );

  // =========================================================================
  // BAB 10: REMINDER RUTIN
  // =========================================================================
  addSectionTitle("10", "Reminder Rutin & Popup Pengingat (/reminder)");
  addBullet(
    "Pengingat Tanggal Kustom",
    "Secara default tersedia pengingat 'Cek Balancing Freespace' setiap tanggal 1, 14, dan 28. Anda dapat membuat reminder baru (mis. Bayar Listrik, Cicilan, Iuran Sekolah) dengan memilih bebas tanggal 1 sampai 31 setiap bulannya."
  );
  addBullet(
    "Popup Otomatis & Aksi Cepat",
    "Pada tanggal yang dijadwalkan, popup pengingat muncul otomatis dengan tombol pintas ke halaman terkait dan opsi 'Tutup untuk Hari Ini' per perangkat. Anda juga dapat membuka popup kapan saja lewat ikon lonceng kecil di samping tombol Reminder."
  );

  // =========================================================================
  // BAB 11: LAPORAN PDF & RAW DATA EXCEL
  // =========================================================================
  addSectionTitle("11", "Laporan Keuangan PDF & Excel Raw Data (/laporan)");
  addBullet(
    "Pilihan Periode Fleksibel",
    "Pilih periode Bulan Ini, 3 Bulan Terakhir, 1 Tahun Terakhir, atau Pilih Rentang Tanggal Manual sesuai kebutuhan evaluasi bulanan maupun tahunan rumah tangga."
  );
  addBullet(
    "Ringkasan Laporan (PDF)",
    "Berisi ringkasan arus kas, pengeluaran per kategori, posisi saldo wadah saat ini, dan progres alokasi tabungan dalam format siap cetak/bagikan ke pasangan."
  );
  addBullet(
    "Raw Data Excel (.xlsx - 4 Sheet)",
    "Unduh seluruh data mentah terstruktur dalam 4 lembar kerja terpisah: Ringkasan, Pendapatan, Pengeluaran, dan Tabungan. Semua file PDF dan Excel dibuat 100% langsung di perangkat Anda tanpa disimpan di server."
  );

  // =========================================================================
  // BAB 12: PENGATURAN, MULTI-ANGGOTA & INSTALL PWA
  // =========================================================================
  addSectionTitle("12", "Pengaturan Rumah Tangga, Anggota & Install PWA");
  addBullet(
    "Undang Multi-Akun Google Anggota Rumah Tangga",
    "Di menu /pengaturan, Admin Ruta dapat menambahkan email Google anggota rumah tangga (Kepala Ruta, Suami, Istri, Anak, Lainnya) beserta hak aksesnya (Admin atau Anggota). Setiap transaksi otomatis mencatat siapa pelakunya."
  );
  addBullet(
    "Install Aplikasi (PWA) di HP & Desktop",
    "Klik ikon Download di Topbar atau tombol 'Install App' di Pengaturan / Burger Menu Mobile. Di Android/Chrome pilih 'Install app'; di iPhone/Safari ketuk tombol Share lalu pilih 'Add to Home Screen'. Ikon NERUTA di layar utama HP akan langsung membuka halaman Catat Cepat (/cepat)."
  );
  addBullet(
    "Tentang NERUTA & Dokumen Legal (/tentang)",
    "Akses panduan pengguna ini, tautan Kebijakan Privasi (/privacy), Ketentuan Layanan (/terms), serta profil pembuat NERUTA kapan saja dari bagian bawah sidebar."
  );

  addCallout(
    "Tentang Pembuat NERUTA",
    "Aplikasi NERUTA (https://neruta.my.id) dirancang dan dikembangkan oleh Revo Nando. Website: revonando.my.id  |  LinkedIn: Revo Nando  |  Instagram: @refonnddd  |  GitHub: Refonando."
  );

  // =========================================================================
  // FOOTER & PAGE NUMBERS ON ALL PAGES
  // =========================================================================
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...COLOR_BORDER);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 12, pageWidth - marginX, pageHeight - 12);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...COLOR_MUTED);
    doc.text(
      "neruta.my.id | Revo Nando | revonando.my.id | LinkedIn: Revo Nando | IG: @refonnddd",
      marginX,
      pageHeight - 7.5
    );
    doc.setTextColor(...COLOR_AMBER);
    doc.setFont("helvetica", "bold");
    doc.text(
      `Halaman ${p} dari ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 7.5,
      { align: "right" }
    );
  }

  doc.save("Panduan-Pengguna-NERUTA.pdf");
}
