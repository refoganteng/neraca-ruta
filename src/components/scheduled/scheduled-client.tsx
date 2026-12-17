"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  MdAccountBalanceWallet,
  MdAdd,
  MdDeleteOutline,
  MdEdit,
  MdEventRepeat,
  MdLocalOffer,
  MdNorthEast,
  MdPause,
  MdPerson,
  MdPlayArrow,
  MdRepeat,
  MdSavings,
  MdSouthWest,
  MdSwapHoriz,
  MdTrackChanges,
} from "react-icons/md";
import { createClient } from "@/lib/supabase/client";
import { markLedgerMutated } from "@/lib/mutation-sync";
import {
  cn,
  FAMILY_ROLE_LABELS,
  formatDateID,
  formatIDR,
  getJakartaDateParts,
  getJakartaTodayISO,
  MONTHS_ID,
  TX_TYPE_LABELS,
} from "@/lib/utils";
import {
  buildCurrentMonthQueue,
  SCHEDULE_FREQUENCY_LABELS,
} from "@/lib/scheduled";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge, Input, Label } from "@/components/ui/primitives";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CurrencyInput } from "@/components/ui/currency-input";
import { DatePicker } from "@/components/ui/date-picker";
import { Modal } from "@/components/ui/modal";
import {
  ShadcnSelect,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { DecryptedText, useHouseholdCrypto } from "@/components/crypto/crypto-provider";
import { useE2eeLedger } from "@/components/crypto/e2ee-ledger-provider";
import { isEncryptedText } from "@/lib/crypto";
import type {
  AccountWithBalance,
  CategoryItem,
  GoalWithBalance,
  HouseholdMember,
  SavingUsageStatus,
  ScheduledTransactionItem,
  ScheduledTxType,
  ScheduleFrequency,
} from "@/types/database";

type FormTab = "expense" | "income" | "saving" | "move";

interface ScheduledClientProps {
  householdId: string;
  currentMember: HouseholdMember | null;
  members: HouseholdMember[];
  accounts: AccountWithBalance[];
  goals: GoalWithBalance[];
  categories: CategoryItem[];
  initialSchedules: ScheduledTransactionItem[];
  tableReady: boolean;
}

export function ScheduledClient({
  householdId,
  currentMember,
  members,
  accounts: initialAccounts,
  goals: initialGoals,
  categories,
  initialSchedules,
  tableReady,
}: ScheduledClientProps) {
  const router = useRouter();
  const { encryptField, decryptField, encryptAmount, decryptAmount } = useHouseholdCrypto();
  const ledger = useE2eeLedger();
  const useClientLedger = Boolean(ledger?.enabled && ledger.ready);
  const accounts = useClientLedger ? ledger!.accounts : initialAccounts;
  const goals = useClientLedger ? ledger!.goals : initialGoals;
  const [serverSchedules, setSchedules] =
    React.useState<ScheduledTransactionItem[]>(initialSchedules);
  const [prevInitialSchedules, setPrevInitialSchedules] =
    React.useState(initialSchedules);
  if (prevInitialSchedules !== initialSchedules) {
    setPrevInitialSchedules(initialSchedules);
    setSchedules(initialSchedules);
  }
  const schedules = useClientLedger ? ledger!.schedules : serverSchedules;
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ScheduledTransactionItem | null>(
    null
  );
  const [pageError, setPageError] = React.useState<string | null>(null);

  const freespaceAccounts = React.useMemo(
    () => accounts.filter((a) => a.type === "freespace"),
    [accounts]
  );
  const savingAccounts = React.useMemo(
    () => accounts.filter((a) => a.type === "saving"),
    [accounts]
  );
  const incomeCategories = React.useMemo(
    () => categories.filter((c) => c.type === "income"),
    [categories]
  );
  const expenseCategories = React.useMemo(
    () => categories.filter((c) => c.type === "expense"),
    [categories]
  );

  const accountMap = React.useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );
  const goalMap = React.useMemo(
    () => new Map(goals.map((g) => [g.id, g])),
    [goals]
  );
  const categoryMap = React.useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  // Form state
  const [tab, setTab] = React.useState<FormTab>("expense");
  const [moveMode, setMoveMode] = React.useState<
    "transfer_fs" | "transfer_sv" | "reallocate"
  >("transfer_fs");
  const [amount, setAmount] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [categoryId, setCategoryId] = React.useState("");
  const [sourceAccountId, setSourceAccountId] = React.useState("");
  const [targetAccountId, setTargetAccountId] = React.useState("");
  const [sourceGoalId, setSourceGoalId] = React.useState("");
  const [targetGoalId, setTargetGoalId] = React.useState("");
  const [usageStatus, setUsageStatus] =
    React.useState<SavingUsageStatus>("habis_pakai");
  const [actorValue, setActorValue] = React.useState(
    currentMember?.id ?? "bersama"
  );
  const [frequency, setFrequency] = React.useState<ScheduleFrequency>("monthly");
  const [startDate, setStartDate] = React.useState(() => getJakartaTodayISO());
  const [endDate, setEndDate] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  const selectedSourceAccount = accountMap.get(sourceAccountId);
  const isExpenseFromSaving =
    tab === "expense" && selectedSourceAccount?.type === "saving";

  const descriptionPlaceholder = React.useMemo(() => {
    if (tab === "income") {
      return "Contoh: Gaji bulanan rutin, uang proyek";
    }
    if (tab === "saving") {
      return "Contoh: Nabung rutin dana darurat / pendidikan";
    }
    if (tab === "move") {
      if (moveMode === "transfer_fs") {
        return "Contoh: Pindah dana rutin BCA ke dompet belanja";
      }
      if (moveMode === "transfer_sv") {
        return "Contoh: Pindah tabungan antar wadah penyimpanan";
      }
      return "Contoh: Pindah alokasi dana liburan ke dana pendidikan";
    }
    if (isExpenseFromSaving) {
      return "Contoh: Cicilan / biaya rutin dari tabungan";
    }
    return "Contoh: Bayar WiFi, listrik, iuran bulanan";
  }, [tab, moveMode, isExpenseFromSaving]);

  const applyDefaultsForTab = () => {
    setSourceAccountId("");
    setTargetAccountId("");
    setCategoryId("");
    setSourceGoalId("");
    setTargetGoalId("");
  };

  const openCreateModal = () => {
    setEditing(null);
    setTab("expense");
    setMoveMode("transfer_fs");
    setAmount("");
    setDescription("");
    setNotes("");
    setSourceAccountId("");
    setTargetAccountId("");
    setCategoryId("");
    setSourceGoalId("");
    setTargetGoalId("");
    setUsageStatus("habis_pakai");
    setActorValue(currentMember?.id ?? "bersama");
    setFrequency("monthly");
    setStartDate(getJakartaTodayISO());
    setEndDate("");
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (item: ScheduledTransactionItem) => {
    setEditing(item);
    let nextTab: FormTab = "expense";
    let nextMove: "transfer_fs" | "transfer_sv" | "reallocate" = "transfer_fs";
    if (item.tx_type === "income") nextTab = "income";
    else if (item.tx_type === "saving_deposit") nextTab = "saving";
    else if (item.tx_type === "reallocate") {
      nextTab = "move";
      nextMove = "reallocate";
    } else if (item.tx_type === "transfer") {
      nextTab = "move";
      const src = item.source_account_id
        ? accountMap.get(item.source_account_id)
        : null;
      nextMove = src?.type === "saving" ? "transfer_sv" : "transfer_fs";
    }

    setTab(nextTab);
    setMoveMode(nextMove);
    setAmount(String(item.amount));
    setDescription(item.description);
    setNotes(item.notes ?? "");
    setCategoryId(
      item.category_id ??
        (nextTab === "income"
          ? incomeCategories[0]?.id ?? ""
          : expenseCategories[0]?.id ?? "")
    );
    setSourceAccountId(
      item.source_account_id ?? freespaceAccounts[0]?.id ?? accounts[0]?.id ?? ""
    );
    setTargetAccountId(
      item.target_account_id ??
        (nextTab === "saving"
          ? savingAccounts[0]?.id ?? ""
          : freespaceAccounts[0]?.id ?? "")
    );
    setSourceGoalId(item.source_goal_id ?? goals[0]?.id ?? "");
    setTargetGoalId(item.target_goal_id ?? goals[0]?.id ?? "");
    setUsageStatus(item.saving_usage_status ?? "habis_pakai");
    setActorValue(item.actor_member_id ?? "bersama");
    setFrequency(item.frequency);
    setStartDate(item.start_date);
    setEndDate(item.end_date ?? "");
    setFormError(null);
    setModalOpen(true);

    if (isEncryptedText(item.description)) {
      void decryptField(item.description).then((plain) => setDescription(plain));
    }
    if (isEncryptedText(item.notes)) {
      void decryptField(item.notes).then((plain) => setNotes(plain));
    }
  };

  const reloadSchedules = async () => {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("scheduled_transactions")
      .select("*")
      .eq("household_id", householdId)
      .order("is_active", { ascending: false })
      .order("next_run_date", { ascending: true });
    if (!error && data) {
      const decrypted = await Promise.all(
        (data as ScheduledTransactionItem[]).map(async (item) => ({
          ...item,
          amount: await decryptAmount(item.amount, item.amount_enc),
        }))
      );
      setSchedules(decrypted);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = parseInt(amount.replace(/[^\d]/g, ""), 10);
    if (!numericAmount || numericAmount <= 0) {
      setFormError("Masukkan nominal lebih dari Rp 0.");
      return;
    }
    if (!description.trim()) {
      setFormError("Deskripsi transaksi wajib diisi.");
      return;
    }
    if (!startDate) {
      setFormError("Tanggal mulai wajib diisi.");
      return;
    }
    const todayISO = getJakartaTodayISO();
    if (!editing && startDate < todayISO) {
      setFormError(
        `Tanggal mulai tidak boleh di masa lalu (minimal hari ini, ${formatDateID(todayISO)}).`
      );
      return;
    }
    const effectiveEndDate = frequency === "once" ? null : endDate || null;
    if (effectiveEndDate && effectiveEndDate < startDate) {
      setFormError("Tanggal selesai tidak boleh lebih awal dari tanggal mulai.");
      return;
    }

    setSaving(true);
    setFormError(null);

    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const chosenMember = members.find((m) => m.id === actorValue) ?? null;
      const actorMemberId = chosenMember ? chosenMember.id : null;
      const actorName = chosenMember ? chosenMember.display_name : "Bersama";

      let txType: ScheduledTxType = "expense";
      let catId: string | null = null;
      let srcAccId: string | null = null;
      let tgtAccId: string | null = null;
      let srcGoalId: string | null = null;
      let tgtGoalId: string | null = null;
      let usage: SavingUsageStatus | null = null;

      if (tab === "expense") {
        if (!sourceAccountId) throw new Error("Pilih sumber dana terlebih dahulu.");
        if (!categoryId) throw new Error("Pilih kategori pengeluaran terlebih dahulu.");
        srcAccId = sourceAccountId;
        catId = categoryId;
        if (isExpenseFromSaving) {
          if (!sourceGoalId) throw new Error("Pilih alokasi tabungan yang digunakan.");
          txType = "expense_from_saving";
          srcGoalId = sourceGoalId;
          usage = usageStatus;
        } else {
          txType = "expense";
        }
      } else if (tab === "income") {
        if (!targetAccountId) throw new Error("Pilih wadah Freespace tujuan.");
        if (!categoryId) throw new Error("Pilih kategori pendapatan terlebih dahulu.");
        txType = "income";
        tgtAccId = targetAccountId;
        catId = categoryId;
      } else if (tab === "saving") {
        if (!sourceAccountId || !targetAccountId || !targetGoalId) {
          throw new Error("Lengkapi wadah asal, wadah tabungan, dan alokasi.");
        }
        txType = "saving_deposit";
        srcAccId = sourceAccountId;
        tgtAccId = targetAccountId;
        tgtGoalId = targetGoalId;
      } else if (tab === "move") {
        if (moveMode === "reallocate") {
          if (!sourceGoalId || !targetGoalId || sourceGoalId === targetGoalId) {
            throw new Error("Pilih dua alokasi tabungan yang berbeda.");
          }
          txType = "reallocate";
          srcAccId = sourceAccountId || null;
          tgtAccId = targetAccountId || sourceAccountId || null;
          srcGoalId = sourceGoalId;
          tgtGoalId = targetGoalId;
        } else {
          if (
            !sourceAccountId ||
            !targetAccountId ||
            sourceAccountId === targetAccountId
          ) {
            throw new Error("Pilih dua wadah yang berbeda.");
          }
          txType = "transfer";
          srcAccId = sourceAccountId;
          tgtAccId = targetAccountId;
          if (moveMode === "transfer_sv") {
            srcGoalId = sourceGoalId || null;
            tgtGoalId = sourceGoalId || null;
          }
        }
      }

      const nextRunDate =
        editing && editing.start_date === startDate
          ? editing.next_run_date
          : startDate;

      const encryptedDesc = await encryptField(description.trim());
      const trimmedNotes = notes.trim();
      const encryptedNotes = trimmedNotes ? await encryptField(trimmedNotes) : null;
      const encAmt = await encryptAmount(numericAmount);

      const payload = {
        household_id: householdId,
        tx_type: txType,
        amount: encAmt.amount,
        amount_enc: encAmt.amount_enc,
        category_id: catId,
        source_account_id: srcAccId,
        target_account_id: tgtAccId,
        source_goal_id: srcGoalId,
        target_goal_id: tgtGoalId,
        saving_usage_status: usage,
        actor_member_id: actorMemberId,
        actor: actorName,
        description: encryptedDesc,
        notes: encryptedNotes,
        frequency,
        start_date: startDate,
        end_date: effectiveEndDate,
        next_run_date: nextRunDate,
        is_active: true,
      };

      const { error } = editing
        ? await supabase
            .from("scheduled_transactions")
            .update(payload)
            .eq("id", editing.id)
        : await supabase.from("scheduled_transactions").insert({
            ...payload,
            created_by: user?.id ?? null,
          });

      if (error) throw new Error(error.message);

      setModalOpen(false);
      markLedgerMutated();
      await reloadSchedules();
      router.refresh();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Gagal menyimpan jadwal transaksi."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item: ScheduledTransactionItem) => {
    setPageError(null);
    const supabase = createClient();
    const { error } = await supabase
      .from("scheduled_transactions")
      .update({ is_active: !item.is_active })
      .eq("id", item.id);
    if (error) {
      setPageError(error.message);
      return;
    }
    markLedgerMutated();
    await reloadSchedules();
    router.refresh();
  };

  const handleDelete = async (item: ScheduledTransactionItem) => {
    if (
      !window.confirm(
        `Hapus jadwal "${item.description}"? Transaksi yang sudah terlanjur tercatat sebelumnya tidak akan terhapus.`
      )
    ) {
      return;
    }
    setPageError(null);
    const supabase = createClient();
    const { error } = await supabase
      .from("scheduled_transactions")
      .delete()
      .eq("id", item.id);
    if (error) {
      setPageError(error.message);
      return;
    }
    markLedgerMutated();
    await reloadSchedules();
    router.refresh();
  };

  const activeCount = schedules.filter((s) => s.is_active).length;
  const inactiveCount = schedules.length - activeCount;
  const monthQueue = React.useMemo(
    () => buildCurrentMonthQueue(schedules),
    [schedules]
  );
  const monthQueueTotal = monthQueue.reduce((sum, q) => sum + q.amount, 0);
  const { month: curMonth, year: curYear } = getJakartaDateParts();
  const todayISO = getJakartaTodayISO();

  const tabItems: { id: FormTab; label: string; icon: React.ElementType }[] = [
    { id: "expense", label: "Keluar", icon: MdNorthEast },
    { id: "income", label: "Masuk", icon: MdSouthWest },
    { id: "saving", label: "Nabung", icon: MdSavings },
    { id: "move", label: "Pindah", icon: MdSwapHoriz },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Transaksi Terjadwal
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Jadwalkan transaksi sekali, mingguan, atau bulanan. Transaksi otomatis masuk saat aplikasi pertama kali dibuka pada tanggal jadwalnya.
          </p>
        </div>

        <Button
          type="button"
          onClick={openCreateModal}
          disabled={!tableReady}
        >
          <MdAdd className="h-4 w-4" aria-hidden="true" />
          Tambah Jadwal
        </Button>
      </div>

      {!tableReady ? (
        <div
          role="alert"
          className="rounded-xl border border-[var(--saving-fill)]/40 bg-[var(--saving-tint)] p-4 text-xs text-[var(--saving-text)] space-y-1"
        >
          <p className="font-semibold">
            Tabel <code className="font-mono">public.scheduled_transactions</code> belum dibuat di Supabase.
          </p>
          <p className="text-[var(--text-secondary)]">
            Jalankan file migrasi{" "}
            <code className="font-mono">
              supabase/migrations/20261129000003_scheduled_transactions.sql
            </code>{" "}
            di Supabase SQL Editor untuk mengaktifkan fitur Transaksi Terjadwal.
          </p>
        </div>
      ) : null}

      {pageError ? (
        <div
          role="alert"
          className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-tint)] p-3.5 text-xs text-[var(--danger-text)]"
        >
          {pageError}
        </div>
      ) : null}

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4 space-y-1">
            <span className="text-xs font-medium text-[var(--text-muted)]">
              Jadwal Aktif
            </span>
            <p className="font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
              {activeCount}
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">
              Otomatis berjalan sesuai tanggal jadwal
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 space-y-1">
            <span className="text-xs font-medium text-[var(--text-muted)]">
              Antrean {MONTHS_ID[curMonth - 1]} {curYear}
            </span>
            <p className="font-display text-2xl font-bold tabular-nums text-[var(--accent-text)]">
              {monthQueue.length} transaksi
            </p>
            <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
              Total estimasi: {formatIDR(monthQueueTotal)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 space-y-1">
            <span className="text-xs font-medium text-[var(--text-muted)]">
              Dijeda / Selesai
            </span>
            <p className="font-display text-2xl font-bold tabular-nums text-[var(--text-secondary)]">
              {inactiveCount}
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">
              Tidak akan dieksekusi otomatis
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 3-Column Grouped Schedules Grid: Pendapatan, Pengeluaran, Tabungan */}
      {schedules.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center space-y-3">
            <div className="mx-auto h-11 w-11 rounded-2xl bg-[var(--bg-subtle)] text-[var(--text-muted)] flex items-center justify-center">
              <MdEventRepeat className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="text-sm font-medium text-[var(--text-primary)]">
              Belum ada transaksi terjadwal
            </p>
            <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
              Buat jadwal rutin seperti gaji bulanan, bayar internet/listrik, cicilan, atau setor tabungan otomatis.
            </p>
            <Button
              type="button"
              size="sm"
              onClick={openCreateModal}
              disabled={!tableReady}
            >
              <MdAdd className="h-4 w-4" aria-hidden="true" />
              Tambah Jadwal Pertama
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
          {(
            [
              {
                key: "income",
                title: "Pendapatan",
                icon: MdSouthWest,
                headerClass:
                  "bg-[#A7F3D0] dark:bg-[#0F3D2B] border-[#34D399] dark:border-[#1E825A] text-[#064E3B] dark:text-[#6EE7B7]",
                emptyText: "Belum ada jadwal pendapatan.",
                items: schedules.filter((s) => s.tx_type === "income"),
              },
              {
                key: "expense",
                title: "Pengeluaran",
                icon: MdNorthEast,
                headerClass:
                  "bg-[#FDBA9E] dark:bg-[#472213] border-[#F08A55] dark:border-[#9E4520] text-[#7C2D12] dark:text-[#FDBA74]",
                emptyText: "Belum ada jadwal pengeluaran.",
                items: schedules.filter(
                  (s) =>
                    s.tx_type === "expense" || s.tx_type === "expense_from_saving"
                ),
              },
              {
                key: "saving",
                title: "Tabungan & Pindah",
                icon: MdSavings,
                headerClass:
                  "bg-[#BFDBFE] dark:bg-[#152E52] border-[#60A5FA] dark:border-[#2E5FA3] text-[#1E3A8A] dark:text-[#93C5FD]",
                emptyText: "Belum ada jadwal tabungan.",
                items: schedules.filter(
                  (s) =>
                    s.tx_type === "saving_deposit" ||
                    s.tx_type === "transfer" ||
                    s.tx_type === "reallocate"
                ),
              },
            ] as const
          ).map((col) => {
            const ColIcon = col.icon;
            const colActiveTotal = col.items
              .filter((x) => x.is_active)
              .reduce((sum, x) => sum + x.amount, 0);

            return (
              <div key={col.key} className="space-y-3">
                {/* Column Header */}
                <div
                  className={cn(
                    "rounded-2xl border px-4 py-3 flex items-center justify-between gap-2",
                    col.headerClass
                  )}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <ColIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="font-display text-sm font-bold truncate">
                      {col.title}
                    </span>
                    <span className="text-[11px] font-semibold opacity-80 tabular-nums">
                      ({col.items.length})
                    </span>
                  </div>
                  <span className="text-xs font-bold tabular-nums shrink-0">
                    {formatIDR(colActiveTotal, true)}
                  </span>
                </div>

                {/* Column Cards */}
                {col.items.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--border-default)] p-6 text-center text-xs text-[var(--text-muted)]">
                    {col.emptyText}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {col.items.map((s) => {
                      const isPositive = s.tx_type === "income";
                      const isExpense =
                        s.tx_type === "expense" ||
                        s.tx_type === "expense_from_saving";
                      const srcAcc = s.source_account_id
                        ? accountMap.get(s.source_account_id)
                        : null;
                      const tgtAcc = s.target_account_id
                        ? accountMap.get(s.target_account_id)
                        : null;
                      const srcGoal = s.source_goal_id
                        ? goalMap.get(s.source_goal_id)
                        : null;
                      const tgtGoal = s.target_goal_id
                        ? goalMap.get(s.target_goal_id)
                        : null;
                      const cat = s.category_id
                        ? categoryMap.get(s.category_id)
                        : null;

                      return (
                        <Card
                          key={s.id}
                          className={cn(
                            "transition-opacity",
                            !s.is_active && "opacity-60"
                          )}
                        >
                          <CardContent className="p-4 space-y-3">
                            {/* Top: Frequency & Status + Quick Actions */}
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge variant="neutral">
                                  <MdRepeat
                                    className="h-3 w-3 mr-1 inline"
                                    aria-hidden="true"
                                  />
                                  {SCHEDULE_FREQUENCY_LABELS[s.frequency]}
                                </Badge>
                                {s.tx_type === "expense_from_saving" ||
                                s.tx_type === "transfer" ||
                                s.tx_type === "reallocate" ? (
                                  <Badge
                                    variant={isExpense ? "expense" : "saving"}
                                  >
                                    {TX_TYPE_LABELS[s.tx_type]}
                                  </Badge>
                                ) : null}
                                {s.is_active && s.next_run_date <= todayISO ? (
                                  <Badge variant="saving">Menunggu Saldo</Badge>
                                ) : null}
                                {!s.is_active ? (
                                  <Badge variant="neutral">Jeda / Selesai</Badge>
                                ) : null}
                              </div>

                              <div className="flex items-center gap-0.5 shrink-0">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7"
                                  onClick={() => handleToggleActive(s)}
                                  aria-label={
                                    s.is_active
                                      ? "Jeda jadwal"
                                      : "Aktifkan jadwal"
                                  }
                                  title={
                                    s.is_active
                                      ? "Jeda jadwal"
                                      : "Aktifkan jadwal"
                                  }
                                >
                                  {s.is_active ? (
                                    <MdPause
                                      className="h-3.5 w-3.5"
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    <MdPlayArrow
                                      className="h-3.5 w-3.5"
                                      aria-hidden="true"
                                    />
                                  )}
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7"
                                  onClick={() => openEditModal(s)}
                                  aria-label={`Edit jadwal ${s.description}`}
                                >
                                  <MdEdit
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 hover:bg-[var(--danger-tint)] hover:text-[var(--danger-text)]"
                                  onClick={() => handleDelete(s)}
                                  aria-label={`Hapus jadwal ${s.description}`}
                                >
                                  <MdDeleteOutline
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                </Button>
                              </div>
                            </div>

                            {/* Title & Amount */}
                            <div className="space-y-0.5">
                              <h2 className="text-sm font-semibold text-[var(--text-primary)] truncate">
                                <DecryptedText value={s.description} />
                              </h2>
                              <p
                                className={cn(
                                  "font-display text-lg font-bold tabular-nums",
                                  isPositive
                                    ? "text-[var(--accent-text)]"
                                    : isExpense
                                      ? "text-[var(--expense-text)]"
                                      : "text-[var(--saving-text)]"
                                )}
                              >
                                {isPositive ? "+" : isExpense ? "-" : ""}
                                {formatIDR(s.amount)}
                              </p>
                            </div>

                            {/* Icon-based Meta Details */}
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[var(--text-secondary)]">
                              {cat ? (
                                <span
                                  className="inline-flex items-center gap-1 min-w-0"
                                  title={`Kategori: ${cat.name}`}
                                >
                                  <MdLocalOffer
                                    className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span className="truncate privacy-blur">{cat.name}</span>
                                </span>
                              ) : null}
                              {srcAcc || tgtAcc ? (
                                <span
                                  className="inline-flex items-center gap-1 min-w-0"
                                  title="Wadah"
                                >
                                  <MdAccountBalanceWallet
                                    className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span className="truncate privacy-blur">
                                    {srcAcc && tgtAcc
                                      ? `${srcAcc.name} -> ${tgtAcc.name}`
                                      : srcAcc?.name ?? tgtAcc?.name}
                                  </span>
                                </span>
                              ) : null}
                              {srcGoal || tgtGoal ? (
                                <span
                                  className="inline-flex items-center gap-1 min-w-0 text-[var(--saving-text)]"
                                  title="Alokasi Tabungan"
                                >
                                  <MdTrackChanges
                                    className="h-3.5 w-3.5 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span className="truncate privacy-blur">
                                    {srcGoal && tgtGoal
                                      ? `${srcGoal.name} -> ${tgtGoal.name}`
                                      : tgtGoal?.name ?? srcGoal?.name}
                                  </span>
                                </span>
                              ) : null}
                              <span
                                className="inline-flex items-center gap-1 text-[var(--text-muted)]"
                                title={`Pelaku: ${s.actor}`}
                              >
                                <MdPerson
                                  className="h-3.5 w-3.5 shrink-0"
                                  aria-hidden="true"
                                />
                                <span>{s.actor}</span>
                              </span>
                            </div>

                            {/* Schedule Footer */}
                            <div className="pt-2.5 border-t border-[var(--border-default)] flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                              <span className="inline-flex items-center gap-1 font-semibold text-[var(--accent-text)]">
                                <MdEventRepeat
                                  className="h-3.5 w-3.5 shrink-0"
                                  aria-hidden="true"
                                />
                                {s.is_active
                                  ? formatDateID(s.next_run_date)
                                  : "Selesai / Jeda"}
                              </span>
                              <span className="truncate">
                                {s.end_date
                                  ? `s.d. ${formatDateID(s.end_date)}`
                                  : s.frequency === "once"
                                    ? "Sekali"
                                    : "Tanpa batas"}
                              </span>
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Scheduled Transaction Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Transaksi Terjadwal" : "Tambah Transaksi Terjadwal"}
        description="Transaksi akan tercatat otomatis saat aplikasi pertama kali dibuka pada tanggal jadwalnya."
        className="sm:max-w-2xl"
      >
        <Tabs
          value={tab}
          onValueChange={(v) => {
            const next = v as FormTab;
            setTab(next);
            applyDefaultsForTab();
          }}
          className="mb-5"
        >
          <TabsList
            aria-label="Jenis transaksi terjadwal"
            className="grid w-full grid-cols-4 gap-1"
          >
            {tabItems.map((item) => {
              const Icon = item.icon;
              return (
                <TabsTrigger key={item.id} value={item.id} className="py-2">
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {item.label}
                </TabsTrigger>
              );
            })}
          </TabsList>
        </Tabs>

        <form onSubmit={handleSave} className="space-y-4">
          {/* Schedule Configuration Box */}
          <div className="rounded-xl border border-[var(--accent-solid)]/30 bg-[var(--accent-tint)]/45 p-3.5 space-y-3">
            <p className="text-xs font-semibold text-[var(--accent-text)] flex items-center gap-1.5">
              <MdEventRepeat className="h-3.5 w-3.5" aria-hidden="true" />
              Pengaturan Jadwal
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>Frekuensi</Label>
                <ShadcnSelect
                  value={frequency}
                  onValueChange={(v) => setFrequency(v as ScheduleFrequency)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="once">Sekali</SelectItem>
                    <SelectItem value="weekly">Mingguan</SelectItem>
                    <SelectItem value="monthly">Bulanan</SelectItem>
                  </SelectContent>
                </ShadcnSelect>
              </div>
              <div className="space-y-1">
                <Label htmlFor="sched-start">Tanggal Mulai</Label>
                <DatePicker
                  id="sched-start"
                  min={!editing ? getJakartaTodayISO() : undefined}
                  value={startDate}
                  onChange={setStartDate}
                  ariaLabel="Tanggal mulai jadwal"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sched-end">
                  Tanggal Selesai {frequency === "once" ? "(Otomatis)" : "(Opsional)"}
                </Label>
                <DatePicker
                  id="sched-end"
                  disabled={frequency === "once"}
                  min={startDate}
                  value={frequency === "once" ? "" : endDate}
                  onChange={setEndDate}
                  placeholder={frequency === "once" ? "Otomatis" : "Tanpa batas"}
                  clearable
                  ariaLabel="Tanggal selesai jadwal"
                />
              </div>
            </div>
            {!editing && startDate === getJakartaTodayISO() ? (
              <p className="text-[11px] text-[var(--saving-text)]">
                Catatan: karena tanggal mulai adalah hari ini, transaksi akan langsung dijalankan setelah jadwal disimpan. Pilih tanggal besok atau setelahnya jika ingin berjalan di masa depan.
              </p>
            ) : null}
          </div>

          {tab === "move" ? (
            <div className="space-y-1.5">
              <Label>Jenis Mutasi Internal</Label>
              <ShadcnSelect
                value={moveMode}
                onValueChange={(v) => {
                  const m = v as "transfer_fs" | "transfer_sv" | "reallocate";
                  setMoveMode(m);
                  applyDefaultsForTab();
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="transfer_fs">Pindah Wadah Freespace</SelectItem>
                  <SelectItem value="transfer_sv">Pindah Wadah Tabungan</SelectItem>
                  <SelectItem value="reallocate">Tukar Alokasi Tabungan</SelectItem>
                </SelectContent>
              </ShadcnSelect>
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="sched-amount">Nominal</Label>
              <CurrencyInput
                id="sched-amount"
                required
                placeholder=""
                value={amount}
                onValueChange={setAmount}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sched-desc">Deskripsi</Label>
              <Input
                id="sched-desc"
                required
                placeholder={descriptionPlaceholder}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>

          {tab === "expense" ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label>Sumber Dana</Label>
                  <ShadcnSelect
                    value={sourceAccountId}
                    onValueChange={setSourceAccountId}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Pilih sumber dana" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectLabel>Wadah Freespace</SelectLabel>
                        {freespaceAccounts.map((a) => (
                          <SelectItem key={a.id} value={a.id}>
                            {a.name}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                      <SelectGroup>
                        <SelectLabel>Wadah Tabungan</SelectLabel>
                        {savingAccounts.map((a) => (
                          <SelectItem key={a.id} value={a.id}>
                            [Tabungan] {a.name}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </ShadcnSelect>
                </div>
                <div className="space-y-1.5">
                  <Label>Kategori Pengeluaran</Label>
                  <SearchableSelect
                    value={categoryId}
                    onValueChange={setCategoryId}
                    options={expenseCategories.map((c) => ({
                      value: c.id,
                      label: c.name,
                    }))}
                    placeholder="Pilih kategori"
                    searchPlaceholder="Cari kategori..."
                    ariaLabel="Kategori Pengeluaran"
                  />
                </div>
              </div>

              {isExpenseFromSaving ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-[var(--saving-fill)]/40 bg-[var(--saving-tint)] p-3">
                  <div className="space-y-1">
                    <Label>Alokasi Tabungan</Label>
                    <ShadcnSelect
                      value={sourceGoalId}
                      onValueChange={setSourceGoalId}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Pilih alokasi" />
                      </SelectTrigger>
                      <SelectContent>
                        {goals.map((g) => (
                          <SelectItem key={g.id} value={g.id}>
                            {g.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </ShadcnSelect>
                  </div>
                  <div className="space-y-1">
                    <Label>Status Pemakaian</Label>
                    <ShadcnSelect
                      value={usageStatus}
                      onValueChange={(v) => setUsageStatus(v as SavingUsageStatus)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="habis_pakai">Habis Pakai</SelectItem>
                        <SelectItem value="pinjam_sementara">
                          Pinjam Sementara
                        </SelectItem>
                      </SelectContent>
                    </ShadcnSelect>
                  </div>
                </div>
              ) : null}
            </>
          ) : null}

          {tab === "income" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <Label>Masuk ke Wadah Freespace</Label>
                <ShadcnSelect
                  value={targetAccountId}
                  onValueChange={setTargetAccountId}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih wadah tujuan" />
                  </SelectTrigger>
                  <SelectContent>
                    {freespaceAccounts.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </ShadcnSelect>
              </div>
              <div className="space-y-1.5">
                <Label>Kategori Pendapatan</Label>
                <SearchableSelect
                  value={categoryId}
                  onValueChange={setCategoryId}
                  options={incomeCategories.map((c) => ({
                    value: c.id,
                    label: c.name,
                  }))}
                  placeholder="Pilih kategori"
                  searchPlaceholder="Cari kategori..."
                  ariaLabel="Kategori Pendapatan"
                />
              </div>
            </div>
          ) : null}

          {tab === "saving" ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Dari Freespace</Label>
                <ShadcnSelect
                  value={sourceAccountId}
                  onValueChange={setSourceAccountId}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih asal" />
                  </SelectTrigger>
                  <SelectContent>
                    {freespaceAccounts.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </ShadcnSelect>
              </div>
              <div className="space-y-1.5">
                <Label>Ke Wadah Tabungan</Label>
                <ShadcnSelect
                  value={targetAccountId}
                  onValueChange={setTargetAccountId}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih wadah" />
                  </SelectTrigger>
                  <SelectContent>
                    {savingAccounts.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </ShadcnSelect>
              </div>
              <div className="space-y-1.5">
                <Label>Alokasi Tujuan</Label>
                <ShadcnSelect
                  value={targetGoalId}
                  onValueChange={setTargetGoalId}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih alokasi" />
                  </SelectTrigger>
                  <SelectContent>
                    {goals.map((g) => (
                      <SelectItem key={g.id} value={g.id}>
                        {g.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </ShadcnSelect>
              </div>
            </div>
          ) : null}

          {tab === "move" ? (
            moveMode === "reallocate" ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label>Dari Alokasi</Label>
                  <ShadcnSelect
                    value={sourceGoalId}
                    onValueChange={setSourceGoalId}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Pilih alokasi asal" />
                    </SelectTrigger>
                    <SelectContent>
                      {goals.map((g) => (
                        <SelectItem key={g.id} value={g.id}>
                          {g.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </ShadcnSelect>
                </div>
                <div className="space-y-1.5">
                  <Label>Ke Alokasi</Label>
                  <ShadcnSelect
                    value={targetGoalId}
                    onValueChange={setTargetGoalId}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Pilih alokasi tujuan" />
                    </SelectTrigger>
                    <SelectContent>
                      {goals.map((g) => (
                        <SelectItem key={g.id} value={g.id}>
                          {g.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </ShadcnSelect>
                </div>
                <div className="space-y-1.5">
                  <Label>Wadah Tabungan</Label>
                  <ShadcnSelect
                    value={sourceAccountId}
                    onValueChange={(v) => {
                      setSourceAccountId(v);
                      setTargetAccountId(v);
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Pilih wadah tabungan" />
                    </SelectTrigger>
                    <SelectContent>
                      {savingAccounts.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </ShadcnSelect>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label>Dari Wadah</Label>
                  <ShadcnSelect
                    value={sourceAccountId}
                    onValueChange={setSourceAccountId}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Pilih wadah asal" />
                    </SelectTrigger>
                    <SelectContent>
                      {(moveMode === "transfer_fs"
                        ? freespaceAccounts
                        : savingAccounts
                      ).map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </ShadcnSelect>
                </div>
                <div className="space-y-1.5">
                  <Label>Ke Wadah</Label>
                  <ShadcnSelect
                    value={targetAccountId}
                    onValueChange={setTargetAccountId}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Pilih wadah tujuan" />
                    </SelectTrigger>
                    <SelectContent>
                      {(moveMode === "transfer_fs"
                        ? freespaceAccounts
                        : savingAccounts
                      ).map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </ShadcnSelect>
                </div>
              </div>
            )
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <Label>Pelaku Transaksi</Label>
              <ShadcnSelect value={actorValue} onValueChange={setActorValue}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {members.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.display_name} (
                      {FAMILY_ROLE_LABELS[m.family_role] ?? m.family_role})
                    </SelectItem>
                  ))}
                  <SelectItem value="bersama">Bersama</SelectItem>
                </SelectContent>
              </ShadcnSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sched-notes">Catatan (Opsional)</Label>
              <Input
                id="sched-notes"
                placeholder="Keterangan tambahan"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>

          {formError ? (
            <div
              role="alert"
              className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-tint)] p-3 text-xs text-[var(--danger-text)]"
            >
              {formError}
            </div>
          ) : null}

          <div className="pt-2 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" disabled={saving}>
              {saving
                ? "Menyimpan..."
                : editing
                  ? "Simpan Perubahan"
                  : "Simpan Jadwal"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
