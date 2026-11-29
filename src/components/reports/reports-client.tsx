"use client";

import * as React from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarRange,
  FileDown,
  FileSpreadsheet,
  FileText,
  PiggyBank,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  cn,
  formatDateID,
  formatIDR,
  getJakartaDateParts,
  getJakartaTodayISO,
  MONTHS_ID,
  TX_TYPE_LABELS,
} from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Skeleton } from "@/components/ui/primitives";
import { useHouseholdCrypto } from "@/components/crypto/crypto-provider";
import { isEncryptedText } from "@/lib/crypto";
import type {
  AccountWithBalance,
  GoalWithBalance,
  TransactionRow,
} from "@/types/database";

type PeriodPreset = "month" | "3m" | "1y" | "custom";

interface ReportsClientProps {
  householdId: string;
  householdName: string;
  accounts: AccountWithBalance[];
  goals: GoalWithBalance[];
}

function getPresetRange(preset: Exclude<PeriodPreset, "custom">): {
  start: string;
  end: string;
  label: string;
} {
  const { year, month, day } = getJakartaDateParts();
  const todayISO = getJakartaTodayISO();

  if (preset === "month") {
    const start = `${year}-${String(month).padStart(2, "0")}-01`;
    return {
      start,
      end: todayISO,
      label: `${MONTHS_ID[month - 1]} ${year}`,
    };
  }

  const d = new Date(Date.UTC(year, month - 1, day));
  if (preset === "3m") {
    d.setUTCMonth(d.getUTCMonth() - 3);
    return {
      start: d.toISOString().slice(0, 10),
      end: todayISO,
      label: "3 Bulan Terakhir",
    };
  }

  d.setUTCFullYear(d.getUTCFullYear() - 1);
  return {
    start: d.toISOString().slice(0, 10),
    end: todayISO,
    label: "1 Tahun Terakhir",
  };
}

export function ReportsClient({
  householdId,
  householdName,
  accounts,
  goals,
}: ReportsClientProps) {
  const { passphrase, decryptField } = useHouseholdCrypto();
  const [preset, setPreset] = React.useState<PeriodPreset>("month");
  const initialMonth = React.useMemo(() => getPresetRange("month"), []);
  const [customStart, setCustomStart] = React.useState(initialMonth.start);
  const [customEnd, setCustomEnd] = React.useState(initialMonth.end);

  const [rows, setRows] = React.useState<TransactionRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [exportingPdf, setExportingPdf] = React.useState(false);
  const [exportingXlsx, setExportingXlsx] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const activeRange = React.useMemo(() => {
    if (preset === "custom") {
      return {
        start: customStart,
        end: customEnd,
        label:
          customStart && customEnd
            ? `${formatDateID(customStart)} s.d. ${formatDateID(customEnd)}`
            : "Rentang Manual",
      };
    }
    return getPresetRange(preset);
  }, [preset, customStart, customEnd]);

  React.useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!activeRange.start || !activeRange.end || activeRange.start > activeRange.end) {
        setRows([]);
        setLoading(false);
        return;
      }

      setLoading(true);
      setErrorMsg(null);
      try {
        const supabase = createClient();
        const allRows: TransactionRow[] = [];
        const batchSize = 1000;
        let offset = 0;

        while (true) {
          const { data, error } = await supabase
            .from("transactions")
            .select(
              `id, date, type, amount, description, notes, actor, saving_usage_status,
               category:categories(name),
               source_account:accounts!transactions_source_account_id_fkey(name),
               target_account:accounts!transactions_target_account_id_fkey(name),
               source_goal:saving_goals!transactions_source_goal_id_fkey(name),
               target_goal:saving_goals!transactions_target_goal_id_fkey(name),
               actor_member:household_members(display_name, family_role)`
            )
            .eq("household_id", householdId)
            .gte("date", activeRange.start)
            .lte("date", activeRange.end)
            .order("date", { ascending: false })
            .order("created_at", { ascending: false })
            .range(offset, offset + batchSize - 1);

          if (cancelled) return;
          if (error) throw new Error(error.message);

          const chunk = (data ?? []) as unknown as TransactionRow[];
          allRows.push(...chunk);
          if (chunk.length < batchSize) break;
          offset += batchSize;
        }

        if (!cancelled) {
          const decryptedRows = await Promise.all(
            allRows.map(async (r) => {
              const desc = isEncryptedText(r.description)
                ? await decryptField(r.description)
                : r.description;
              const note = isEncryptedText(r.notes)
                ? await decryptField(r.notes)
                : r.notes;
              return { ...r, description: desc, notes: note };
            })
          );
          if (!cancelled) {
            setRows(decryptedRows);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error ? err.message : "Gagal memuat data laporan."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [householdId, activeRange.start, activeRange.end, passphrase, decryptField]);

  const metrics = React.useMemo(() => {
    const incomeRows = rows.filter((r) => r.type === "income");
    const expenseRows = rows.filter(
      (r) => r.type === "expense" || r.type === "expense_from_saving"
    );
    const savingRows = rows.filter(
      (r) =>
        r.type === "saving_deposit" ||
        r.type === "reallocate" ||
        r.type === "investment_return"
    );

    const totalIncome = incomeRows.reduce((s, r) => s + Number(r.amount || 0), 0);
    const totalExpense = expenseRows.reduce((s, r) => s + Number(r.amount || 0), 0);
    const totalSaving = rows
      .filter((r) => r.type === "saving_deposit")
      .reduce((s, r) => s + Number(r.amount || 0), 0);

    const catMap = new Map<string, number>();
    for (const r of expenseRows) {
      const catName = r.category?.name || "Tanpa Kategori";
      catMap.set(catName, (catMap.get(catName) ?? 0) + Number(r.amount || 0));
    }
    const expenseByCategory = Array.from(catMap.entries())
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount);

    const totalFreespace = accounts
      .filter((a) => a.type === "freespace")
      .reduce((s, a) => s + Number(a.balance || 0), 0);
    const totalSavingBalance = accounts
      .filter((a) => a.type === "saving")
      .reduce((s, a) => s + Number(a.balance || 0), 0);

    return {
      incomeRows,
      expenseRows,
      savingRows,
      totalIncome,
      totalExpense,
      totalSaving,
      netCashflow: totalIncome - totalExpense - totalSaving,
      expenseByCategory,
      totalFreespace,
      totalSavingBalance,
      totalNetWorth: totalFreespace + totalSavingBalance,
    };
  }, [rows, accounts]);

  const fileSlug = `${activeRange.start}_sd_${activeRange.end}`;

  const handleDownloadPdf = async () => {
    setExportingPdf(true);
    try {
      const { default: jsPDF } = await import("jspdf");
      const { default: autoTable } = await import("jspdf-autotable");

      const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      const printedAt = formatDateID(getJakartaTodayISO());

      // Header Banner
      doc.setFillColor(63, 98, 18); // NERUTA Olive Green
      doc.rect(0, 0, 210, 28, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(16);
      doc.text("NERUTA - Laporan Keuangan Rumah Tangga", 14, 13);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      doc.text(
        `${householdName}  |  Periode: ${activeRange.label}  |  Dicetak: ${printedAt}`,
        14,
        21
      );

      // 1. Ringkasan Arus Kas & Neraca
      doc.setTextColor(31, 27, 22);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text("1. Ringkasan Arus Kas & Neraca", 14, 38);

      autoTable(doc, {
        startY: 42,
        head: [["Indikator", "Nominal"]],
        body: [
          ["Total Pendapatan (Periode Ini)", formatIDR(metrics.totalIncome)],
          ["Total Pengeluaran (Periode Ini)", formatIDR(metrics.totalExpense)],
          ["Total Setoran Tabungan (Periode Ini)", formatIDR(metrics.totalSaving)],
          ["Sisa Arus Kas Periode Ini", formatIDR(metrics.netCashflow)],
          ["Saldo Freespace Saat Ini", formatIDR(metrics.totalFreespace)],
          ["Total Tabungan Saat Ini", formatIDR(metrics.totalSavingBalance)],
          ["Total Kekayaan Bersih Saat Ini", formatIDR(metrics.totalNetWorth)],
        ],
        theme: "grid",
        headStyles: { fillColor: [63, 98, 18], textColor: 255, fontSize: 9 },
        bodyStyles: { fontSize: 9 },
        columnStyles: { 1: { halign: "right", fontStyle: "bold" } },
      });

      const afterSummaryY =
        (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
          ?.finalY ?? 105;

      // 2. Pengeluaran per Kategori
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text("2. Ringkasan Pengeluaran per Kategori", 14, afterSummaryY + 10);

      autoTable(doc, {
        startY: afterSummaryY + 14,
        head: [["No", "Kategori Pengeluaran", "Nominal", "Porsi"]],
        body:
          metrics.expenseByCategory.length > 0
            ? metrics.expenseByCategory.map((c, idx) => {
                const pct =
                  metrics.totalExpense > 0
                    ? `${Math.round((c.amount / metrics.totalExpense) * 1000) / 10}%`
                    : "0%";
                return [String(idx + 1), c.name, formatIDR(c.amount), pct];
              })
            : [["-", "Belum ada pengeluaran pada periode ini", "Rp 0", "0%"]],
        theme: "striped",
        headStyles: { fillColor: [154, 52, 18], textColor: 255, fontSize: 9 },
        bodyStyles: { fontSize: 8.5 },
        columnStyles: {
          0: { halign: "center", cellWidth: 12 },
          2: { halign: "right" },
          3: { halign: "right", cellWidth: 20 },
        },
      });

      const afterCatY =
        (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
          ?.finalY ?? 160;

      // 3. Saldo Wadah & Progres Alokasi Tabungan
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text("3. Posisi Saldo Wadah Saat Ini", 14, afterCatY + 10);

      autoTable(doc, {
        startY: afterCatY + 14,
        head: [["Nama Wadah", "Jenis", "Saldo Saat Ini"]],
        body: accounts.map((a) => [
          a.name,
          a.type === "freespace" ? "Freespace" : "Tabungan",
          formatIDR(a.balance),
        ]),
        theme: "striped",
        headStyles: { fillColor: [30, 64, 175], textColor: 255, fontSize: 9 },
        bodyStyles: { fontSize: 8.5 },
        columnStyles: { 2: { halign: "right", fontStyle: "bold" } },
      });

      const afterAccY =
        (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
          ?.finalY ?? 210;

      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text("4. Progres Alokasi Tabungan", 14, afterAccY + 10);

      autoTable(doc, {
        startY: afterAccY + 14,
        head: [["Alokasi", "Terkumpul", "Target Akhir", "Progres"]],
        body:
          goals.length > 0
            ? goals.map((g) => {
                const pct =
                  g.target_amount > 0
                    ? `${Math.round((g.current_amount / g.target_amount) * 100)}%`
                    : "-";
                return [
                  g.name,
                  formatIDR(g.current_amount),
                  formatIDR(g.target_amount),
                  pct,
                ];
              })
            : [["Belum ada alokasi tabungan", "-", "-", "-"]],
        theme: "striped",
        headStyles: { fillColor: [133, 77, 14], textColor: 255, fontSize: 9 },
        bodyStyles: { fontSize: 8.5 },
        columnStyles: {
          1: { halign: "right" },
          2: { halign: "right" },
          3: { halign: "right", cellWidth: 22 },
        },
      });

      doc.save(`NERUTA-Laporan-${fileSlug}.pdf`);
    } finally {
      setExportingPdf(false);
    }
  };

  const handleDownloadRawExcel = async () => {
    setExportingXlsx(true);
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.utils.book_new();

      // Sheet 1: Ringkasan
      const ringkasanRows = [
        { Bagian: "Info", Keterangan: "Rumah Tangga", Nilai: householdName },
        { Bagian: "Info", Keterangan: "Periode", Nilai: activeRange.label },
        {
          Bagian: "Info",
          Keterangan: "Rentang Tanggal",
          Nilai: `${activeRange.start} s.d. ${activeRange.end}`,
        },
        { Bagian: "", Keterangan: "", Nilai: "" },
        {
          Bagian: "Arus Kas Periode",
          Keterangan: "Total Pendapatan",
          Nilai: metrics.totalIncome,
        },
        {
          Bagian: "Arus Kas Periode",
          Keterangan: "Total Pengeluaran",
          Nilai: metrics.totalExpense,
        },
        {
          Bagian: "Arus Kas Periode",
          Keterangan: "Total Setoran Tabungan",
          Nilai: metrics.totalSaving,
        },
        {
          Bagian: "Arus Kas Periode",
          Keterangan: "Sisa Arus Kas",
          Nilai: metrics.netCashflow,
        },
        { Bagian: "", Keterangan: "", Nilai: "" },
        {
          Bagian: "Neraca Saat Ini",
          Keterangan: "Total Freespace",
          Nilai: metrics.totalFreespace,
        },
        {
          Bagian: "Neraca Saat Ini",
          Keterangan: "Total Tabungan",
          Nilai: metrics.totalSavingBalance,
        },
        {
          Bagian: "Neraca Saat Ini",
          Keterangan: "Total Kekayaan Bersih",
          Nilai: metrics.totalNetWorth,
        },
        { Bagian: "", Keterangan: "", Nilai: "" },
        ...accounts.map((a) => ({
          Bagian: `Wadah (${a.type === "freespace" ? "Freespace" : "Tabungan"})`,
          Keterangan: a.name,
          Nilai: a.balance,
        })),
        { Bagian: "", Keterangan: "", Nilai: "" },
        ...goals.map((g) => ({
          Bagian: "Alokasi Tabungan",
          Keterangan: `${g.name} (Target ${formatIDR(g.target_amount)})`,
          Nilai: g.current_amount,
        })),
      ];
      const wsRingkasan = XLSX.utils.json_to_sheet(ringkasanRows);
      XLSX.utils.book_append_sheet(wb, wsRingkasan, "Ringkasan");

      // Sheet 2: Pendapatan
      const pendapatanRows = metrics.incomeRows.map((r) => ({
        Tanggal: r.date,
        Deskripsi: r.description,
        Kategori: r.category?.name ?? "",
        "Wadah Tujuan": r.target_account?.name ?? "",
        Pelaku: r.actor_member?.display_name ?? r.actor ?? "Bersama",
        Nominal: r.amount,
        Catatan: r.notes ?? "",
      }));
      const wsPendapatan = XLSX.utils.json_to_sheet(
        pendapatanRows.length > 0
          ? pendapatanRows
          : [{ Tanggal: "", Deskripsi: "Tidak ada data pendapatan", Nominal: 0 }]
      );
      XLSX.utils.book_append_sheet(wb, wsPendapatan, "Pendapatan");

      // Sheet 3: Pengeluaran
      const pengeluaranRows = metrics.expenseRows.map((r) => ({
        Tanggal: r.date,
        Jenis: TX_TYPE_LABELS[r.type] ?? r.type,
        Deskripsi: r.description,
        Kategori: r.category?.name ?? "",
        "Sumber Wadah": r.source_account?.name ?? "",
        "Alokasi (Jika dr Tabungan)": r.source_goal?.name ?? "",
        Pelaku: r.actor_member?.display_name ?? r.actor ?? "Bersama",
        Nominal: r.amount,
        Catatan: r.notes ?? "",
      }));
      const wsPengeluaran = XLSX.utils.json_to_sheet(
        pengeluaranRows.length > 0
          ? pengeluaranRows
          : [{ Tanggal: "", Deskripsi: "Tidak ada data pengeluaran", Nominal: 0 }]
      );
      XLSX.utils.book_append_sheet(wb, wsPengeluaran, "Pengeluaran");

      // Sheet 4: Tabungan
      const tabunganRows = metrics.savingRows.map((r) => ({
        Tanggal: r.date,
        Jenis: TX_TYPE_LABELS[r.type] ?? r.type,
        Deskripsi: r.description,
        "Dari Wadah": r.source_account?.name ?? "",
        "Ke Wadah": r.target_account?.name ?? "",
        "Alokasi Asal": r.source_goal?.name ?? "",
        "Alokasi Tujuan": r.target_goal?.name ?? "",
        Pelaku: r.actor_member?.display_name ?? r.actor ?? "Bersama",
        Nominal: r.amount,
        Catatan: r.notes ?? "",
      }));
      const wsTabungan = XLSX.utils.json_to_sheet(
        tabunganRows.length > 0
          ? tabunganRows
          : [{ Tanggal: "", Deskripsi: "Tidak ada data tabungan", Nominal: 0 }]
      );
      XLSX.utils.book_append_sheet(wb, wsTabungan, "Tabungan");

      XLSX.writeFile(wb, `NERUTA-RawData-${fileSlug}.xlsx`);
    } finally {
      setExportingXlsx(false);
    }
  };

  const currentMonthName = MONTHS_ID[getJakartaDateParts().month - 1];
  const presetItems: { id: PeriodPreset; label: string }[] = [
    { id: "month", label: currentMonthName },
    { id: "3m", label: "3 Bulan Terakhir" },
    { id: "1y", label: "1 Tahun Terakhir" },
    { id: "custom", label: "Pilih Rentang Manual" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Laporan & Unduh Data
        </h1>
        <p className="text-xs text-[var(--text-muted)]">
          Unduh ringkasan laporan PDF atau raw data Excel multi-sheet langsung ke perangkat Anda (tidak disimpan di server web).
        </p>
      </div>

      {/* Period Selector Card */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarRange className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
            Pilih Periode Laporan
          </CardTitle>
          <CardDescription>
            Periode aktif: <strong className="text-[var(--text-primary)]">{activeRange.label}</strong> ({rows.length} transaksi)
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {presetItems.map((item) => {
              const active = preset === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPreset(item.id)}
                  className={cn(
                    "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
                    active
                      ? "border-[var(--accent-solid)] bg-[var(--accent-tint)] text-[var(--accent-text)]"
                      : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {preset === "custom" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md pt-1">
              <div className="space-y-1">
                <Label htmlFor="rep-start">Dari Tanggal</Label>
                <Input
                  id="rep-start"
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="rep-end">Sampai Tanggal</Label>
                <Input
                  id="rep-end"
                  type="date"
                  min={customStart}
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                />
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-tint)] p-3.5 text-xs text-[var(--danger-text)]"
        >
          {errorMsg}
        </div>
      ) : null}

      {/* 3-Grid Summary Preview */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border p-4 space-y-1.5 bg-[#A7F3D0] dark:bg-[#0F3D2B] border-[#34D399] dark:border-[#1E825A]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#065F46] dark:text-[#6EE7B7]">
                Total Pendapatan
              </span>
              <ArrowDownLeft className="h-4 w-4 text-[#065F46] dark:text-[#6EE7B7]" aria-hidden="true" />
            </div>
            <p className="font-display text-xl font-bold text-[#161916] dark:text-[#F2F5F0] tabular-nums">
              {formatIDR(metrics.totalIncome)}
            </p>
            <p className="text-[11px] text-[#065F46] dark:text-[#A7F3D0]">
              {metrics.incomeRows.length} transaksi masuk
            </p>
          </div>

          <div className="rounded-2xl border p-4 space-y-1.5 bg-[#FDBA9E] dark:bg-[#472213] border-[#F08A55] dark:border-[#9E4520]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#9A3412] dark:text-[#FDBA74]">
                Total Pengeluaran
              </span>
              <ArrowUpRight className="h-4 w-4 text-[#9A3412] dark:text-[#FDBA74]" aria-hidden="true" />
            </div>
            <p className="font-display text-xl font-bold text-[#161916] dark:text-[#F2F5F0] tabular-nums">
              {formatIDR(metrics.totalExpense)}
            </p>
            <p className="text-[11px] text-[#9A3412] dark:text-[#FED7AA]">
              {metrics.expenseRows.length} transaksi keluar
            </p>
          </div>

          <div className="rounded-2xl border p-4 space-y-1.5 bg-[#BFDBFE] dark:bg-[#152E52] border-[#60A5FA] dark:border-[#2E5FA3]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#1E40AF] dark:text-[#93C5FD]">
                Total Tabungan
              </span>
              <PiggyBank className="h-4 w-4 text-[#1E40AF] dark:text-[#93C5FD]" aria-hidden="true" />
            </div>
            <p className="font-display text-xl font-bold text-[#161916] dark:text-[#F2F5F0] tabular-nums">
              {formatIDR(metrics.totalSaving)}
            </p>
            <p className="text-[11px] text-[#1E40AF] dark:text-[#BFDBFE]">
              {metrics.savingRows.length} catatan tabungan
            </p>
          </div>
        </div>
      )}

      {/* Download Cards: PDF Summary & Multi-Sheet Raw Excel */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <Card className="flex flex-col justify-between">
          <CardHeader>
            <div className="h-10 w-10 rounded-xl bg-[var(--expense-tint)] text-[var(--expense-text)] flex items-center justify-center mb-2">
              <FileText className="h-5 w-5" aria-hidden="true" />
            </div>
            <CardTitle>Download Laporan Ringkasan (PDF)</CardTitle>
            <CardDescription>
              Dokumen ringkas siap cetak berisi Ringkasan Arus Kas & Neraca, Pengeluaran per Kategori, Saldo Wadah, dan Progres Alokasi Tabungan.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-0">
            <Button
              type="button"
              onClick={() => void handleDownloadPdf()}
              disabled={loading || exportingPdf}
              className="w-full"
            >
              <FileDown className="h-4 w-4" aria-hidden="true" />
              {exportingPdf ? "Membuat PDF..." : "Download Laporan PDF"}
            </Button>
          </CardContent>
        </Card>

        <Card className="flex flex-col justify-between">
          <CardHeader>
            <div className="h-10 w-10 rounded-xl bg-[var(--accent-tint)] text-[var(--accent-text)] flex items-center justify-center mb-2">
              <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
            </div>
            <CardTitle>Download Raw Data (Excel .xlsx)</CardTitle>
            <CardDescription>
              Spreadsheet lengkap berisi 4 sheet terpisah: <strong>Ringkasan</strong>,{" "}
              <strong>Pendapatan</strong>, <strong>Pengeluaran</strong>, dan{" "}
              <strong>Tabungan</strong> sesuai periode yang dipilih.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleDownloadRawExcel()}
              disabled={loading || exportingXlsx}
              className="w-full"
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              {exportingXlsx ? "Membuat Excel..." : "Download Raw Data (.xlsx)"}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
