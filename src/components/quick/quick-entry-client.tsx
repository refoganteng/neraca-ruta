"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  MdAutoAwesome,
  MdCheckCircle,
  MdEdit,
  MdNorthEast,
  MdSavings,
  MdSouthWest,
  MdSwapHoriz,
  MdWarningAmber,
} from "react-icons/md";
import { createClient } from "@/lib/supabase/client";
import { markLedgerMutated } from "@/lib/mutation-sync";
import { useHouseholdCrypto } from "@/components/crypto/crypto-provider";
import { useE2eeLedger } from "@/components/crypto/e2ee-ledger-provider";
import { BulkAiClient } from "@/components/transactions/bulk-ai-client";
import {
  FAMILY_ROLE_LABELS,
  formatIDR,
  getJakartaTodayISO,
  MONTHS_ID,
} from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/primitives";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CurrencyInput } from "@/components/ui/currency-input";
import { DatePicker } from "@/components/ui/date-picker";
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
import type {
  AccountWithBalance,
  CategoryItem,
  GoalWithBalance,
  HouseholdMember,
  SavingUsageStatus,
} from "@/types/database";

type QuickTab = "expense" | "income" | "saving" | "move";

interface QuickEntryClientProps {
  householdId: string;
  currentMember: HouseholdMember | null;
  members: HouseholdMember[];
  accounts: AccountWithBalance[];
  goals: GoalWithBalance[];
  categories: CategoryItem[];
  initialStats: {
    month_income: number;
    month_expense: number;
    month_saving: number;
    total_freespace: number;
  };
  year: number;
  month: number;
  initialHasGeminiKey?: boolean;
  aiTableReady?: boolean;
}

export function QuickEntryClient({
  householdId,
  currentMember,
  members,
  accounts: initialAccounts,
  goals: initialGoals,
  categories,
  initialStats,
  year,
  month,
  initialHasGeminiKey = false,
  aiTableReady = true,
}: QuickEntryClientProps) {
  const ledger = useE2eeLedger();
  const useClientLedger = Boolean(ledger?.enabled && ledger.ready);
  const accounts = useClientLedger ? ledger!.accounts : initialAccounts;
  const goals = useClientLedger ? ledger!.goals : initialGoals;
  const [entryMode, setEntryMode] = React.useState<"manual" | "ai">("manual");
  const [serverStats, setStats] = React.useState(initialStats);
  const [prevInitialStats, setPrevInitialStats] = React.useState(initialStats);
  if (prevInitialStats !== initialStats) {
    setPrevInitialStats(initialStats);
    setStats(initialStats);
  }

  const stats = React.useMemo(() => {
    if (!useClientLedger || !ledger) return serverStats;
    const sum = ledger.getDashboardSummary(year, month, 1);
    return {
      month_income: sum.month_income,
      month_expense: sum.month_expense,
      month_saving: sum.month_saving,
      total_freespace: sum.total_freespace,
    };
  }, [useClientLedger, ledger, serverStats, year, month]);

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

  const [tab, setTab] = React.useState<QuickTab>("expense");
  const [moveMode, setMoveMode] = React.useState<
    "transfer_fs" | "transfer_sv" | "withdraw_sv"
  >("transfer_fs");
  const [date, setDate] = React.useState(() => getJakartaTodayISO());
  const [amount, setAmount] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [goldGrams, setGoldGrams] = React.useState("");
  const [categoryId, setCategoryId] = React.useState("");
  const [sourceAccountId, setSourceAccountId] = React.useState("");
  const [targetAccountId, setTargetAccountId] = React.useState("");
  const [sourceGoalId, setSourceGoalId] = React.useState("");
  const [targetGoalId, setTargetGoalId] = React.useState("");
  const [usageStatus, setUsageStatus] = React.useState<SavingUsageStatus>("habis_pakai");
  const [actorValue, setActorValue] = React.useState<string>(
    currentMember?.id ?? "bersama"
  );

  const [saving, setSaving] = React.useState(false);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const selectedSourceAccount = React.useMemo(
    () => accounts.find((a) => a.id === sourceAccountId),
    [accounts, sourceAccountId]
  );
  const selectedTargetAccount = React.useMemo(
    () => accounts.find((a) => a.id === targetAccountId),
    [accounts, targetAccountId]
  );
  const router = useRouter();
  const { encryptField, encryptAmount } = useHouseholdCrypto();
  const isExpenseFromSaving =
    tab === "expense" && selectedSourceAccount?.type === "saving";
  const isGoldTransaction =
    (tab === "saving" && selectedTargetAccount?.institution_type === "gold") ||
    (tab === "expense" && selectedSourceAccount?.institution_type === "gold");

  const selectedSourceGoal = React.useMemo(
    () => goals.find((g) => g.id === sourceGoalId),
    [goals, sourceGoalId]
  );
  const selectedTargetGoal = React.useMemo(
    () => goals.find((g) => g.id === targetGoalId),
    [goals, targetGoalId]
  );

  const parsedNumericAmount = parseInt(amount.replace(/[^\d]/g, ""), 10) || 0;
  const needsSourceBalanceCheck =
    tab === "expense" || tab === "saving" || tab === "move";
  const needsSourceGoalBalanceCheck =
    isExpenseFromSaving ||
    (tab === "move" &&
      (moveMode === "transfer_sv" || moveMode === "withdraw_sv"));
  const availableSourceBalance = Number(selectedSourceAccount?.balance ?? 0);
  const availableSourceGoalBalance = Number(
    selectedSourceGoal?.current_amount ?? 0
  );
  const isInsufficientAccountBalance =
    needsSourceBalanceCheck &&
    Boolean(selectedSourceAccount) &&
    parsedNumericAmount > 0 &&
    parsedNumericAmount > availableSourceBalance;
  const isInsufficientGoalBalance =
    needsSourceGoalBalanceCheck &&
    Boolean(selectedSourceGoal) &&
    parsedNumericAmount > 0 &&
    parsedNumericAmount > availableSourceGoalBalance;
  const isInsufficientBalance =
    isInsufficientAccountBalance || isInsufficientGoalBalance;
  const balanceShortfall = isInsufficientAccountBalance
    ? parsedNumericAmount - availableSourceBalance
    : isInsufficientGoalBalance
      ? parsedNumericAmount - availableSourceGoalBalance
      : 0;

  const descriptionPlaceholder = React.useMemo(() => {
    if (tab === "income") {
      return "Contoh: Gaji bulanan, bonus proyek, hasil usaha";
    }
    if (tab === "saving") {
      return "Contoh: Nabung dana darurat, beli emas, investasi";
    }
    if (tab === "move") {
      if (moveMode === "transfer_fs") {
        return "Contoh: Pindah dana BCA ke GoPay / tarik tunai";
      }
      if (moveMode === "transfer_sv") {
        return "Contoh: Pindah tabungan ke Bibit / alokasi pendidikan";
      }
      return "Contoh: Ambil tabungan dana darurat ke Freespace";
    }
    if (isExpenseFromSaving) {
      return "Contoh: Biaya servis mobil, DP rumah, biaya berobat";
    }
    return "Contoh: Belanja sayur, bayar listrik, makan siang";
  }, [tab, moveMode, isExpenseFromSaving]);

  const applyDefaults = () => {
    setSourceAccountId("");
    setTargetAccountId("");
    setCategoryId("");
    setSourceGoalId("");
    setTargetGoalId("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = parseInt(amount.replace(/[^\d]/g, ""), 10);
    if (!numericAmount || numericAmount <= 0) {
      setErrorMsg("Masukkan nominal lebih dari Rp 0.");
      return;
    }
    if (!description.trim()) {
      setErrorMsg("Deskripsi transaksi wajib diisi.");
      return;
    }

    if (isInsufficientAccountBalance && selectedSourceAccount) {
      setErrorMsg(
        `Saldo wadah "${selectedSourceAccount.name}" tidak mencukupi (tersedia ${formatIDR(availableSourceBalance)}).`
      );
      return;
    }
    if (isInsufficientGoalBalance && selectedSourceGoal) {
      setErrorMsg(
        `Saldo alokasi "${selectedSourceGoal.name}" tidak mencukupi (tersedia ${formatIDR(availableSourceGoalBalance)}).`
      );
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const chosenMember = members.find((m) => m.id === actorValue) ?? null;
      const gramNum = parseFloat(goldGrams.replace(",", "."));
      const notes =
        isGoldTransaction && gramNum > 0 ? `[gram:${gramNum}]` : null;
      const encryptedDesc = await encryptField(description.trim());
      const encAmt = await encryptAmount(numericAmount);

      let payload: Record<string, unknown> = {
        household_id: householdId,
        date,
        amount: encAmt.amount,
        amount_enc: encAmt.amount_enc,
        actor_member_id: chosenMember ? chosenMember.id : null,
        actor: chosenMember ? chosenMember.display_name : "Bersama",
        created_by: user?.id ?? null,
        description: encryptedDesc,
        notes,
      };

      if (tab === "expense") {
        if (!sourceAccountId) throw new Error("Pilih sumber dana terlebih dahulu.");
        if (!categoryId) throw new Error("Pilih kategori pengeluaran terlebih dahulu.");
        if (isExpenseFromSaving) {
          if (!sourceGoalId) throw new Error("Pilih alokasi tabungan yang digunakan.");
          payload = {
            ...payload,
            type: "expense_from_saving",
            category_id: categoryId,
            source_account_id: sourceAccountId,
            source_goal_id: sourceGoalId,
            saving_usage_status: usageStatus,
          };
        } else {
          payload = {
            ...payload,
            type: "expense",
            category_id: categoryId,
            source_account_id: sourceAccountId,
          };
        }
      } else if (tab === "income") {
        if (!targetAccountId) throw new Error("Pilih wadah Freespace tujuan.");
        if (!categoryId) throw new Error("Pilih kategori pendapatan terlebih dahulu.");
        payload = {
          ...payload,
          type: "income",
          category_id: categoryId,
          target_account_id: targetAccountId,
        };
      } else if (tab === "saving") {
        if (!sourceAccountId || !targetAccountId || !targetGoalId) {
          throw new Error("Lengkapi sumber dana, wadah tabungan, dan alokasi.");
        }
        payload = {
          ...payload,
          type: "saving_deposit",
          source_account_id: sourceAccountId,
          target_account_id: targetAccountId,
          target_goal_id: targetGoalId,
        };
      } else if (tab === "move") {
        if (moveMode === "transfer_fs") {
          if (!sourceAccountId || !targetAccountId || sourceAccountId === targetAccountId) {
            throw new Error("Pilih dua wadah Freespace yang berbeda.");
          }
          payload = {
            ...payload,
            type: "transfer",
            source_account_id: sourceAccountId,
            target_account_id: targetAccountId,
            source_goal_id: null,
            target_goal_id: null,
          };
        } else if (moveMode === "transfer_sv") {
          if (!sourceAccountId || !targetAccountId || !sourceGoalId || !targetGoalId) {
            throw new Error(
              "Lengkapi wadah dan alokasi tabungan untuk sumber maupun tujuan."
            );
          }
          if (sourceAccountId === targetAccountId && sourceGoalId === targetGoalId) {
            throw new Error(
              "Sumber dan tujuan tabungan harus berbeda (wadah atau alokasinya)."
            );
          }
          payload = {
            ...payload,
            type: "transfer",
            source_account_id: sourceAccountId,
            target_account_id: targetAccountId,
            source_goal_id: sourceGoalId,
            target_goal_id: targetGoalId,
          };
        } else {
          if (!sourceAccountId || !sourceGoalId || !targetAccountId) {
            throw new Error(
              "Pilih wadah tabungan asal, alokasi asal, dan wadah Freespace tujuan."
            );
          }
          payload = {
            ...payload,
            type: "transfer",
            source_account_id: sourceAccountId,
            target_account_id: targetAccountId,
            source_goal_id: sourceGoalId,
            target_goal_id: null,
          };
        }
      }

      const { error } = await supabase.from("transactions").insert(payload);
      if (error) throw new Error(error.message);
      markLedgerMutated();
      router.refresh();

      // Update local monthly summary immediately
      setStats((prev) => ({
        month_income:
          tab === "income" ? prev.month_income + numericAmount : prev.month_income,
        month_expense:
          tab === "expense" ? prev.month_expense + numericAmount : prev.month_expense,
        month_saving:
          tab === "saving" ? prev.month_saving + numericAmount : prev.month_saving,
        total_freespace:
          tab === "income"
            ? prev.total_freespace + numericAmount
            : tab === "saving" || (tab === "expense" && !isExpenseFromSaving)
              ? prev.total_freespace - numericAmount
              : prev.total_freespace,
      }));

      setAmount("");
      setDescription("");
      setGoldGrams("");
      setSourceAccountId("");
      setTargetAccountId("");
      setCategoryId("");
      setSourceGoalId("");
      setTargetGoalId("");
      setSuccessMsg(`Tersimpan: ${description.trim()} (${formatIDR(numericAmount)})`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menyimpan transaksi.");
    } finally {
      setSaving(false);
    }
  };

  const tabs: { id: QuickTab; label: string; icon: React.ElementType }[] = [
    { id: "expense", label: "Keluar", icon: MdNorthEast },
    { id: "income", label: "Masuk", icon: MdSouthWest },
    { id: "saving", label: "Nabung", icon: MdSavings },
    { id: "move", label: "Pindah", icon: MdSwapHoriz },
  ];

  return (
    <div className="w-full space-y-4">
      {/* Compact Monthly Summary: Pendapatan, Pengeluaran, Tabungan */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h1 className="font-display text-lg font-bold text-[var(--text-primary)]">
            {MONTHS_ID[month - 1]} {year}
          </h1>
          <span className="text-xs text-[var(--text-muted)] tabular-nums">
            Freespace:{" "}
            <strong className="text-[var(--accent-text)]">
              {formatIDR(stats.total_freespace)}
            </strong>
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <Card>
            <CardContent className="p-3">
              <p className="text-[11px] text-[var(--text-muted)]">Pendapatan</p>
              <p className="font-display text-sm sm:text-base font-bold text-[var(--accent-text)] tabular-nums mt-0.5 truncate">
                {formatIDR(stats.month_income, true)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3">
              <p className="text-[11px] text-[var(--text-muted)]">Pengeluaran</p>
              <p className="font-display text-sm sm:text-base font-bold text-[var(--expense-text)] tabular-nums mt-0.5 truncate">
                {formatIDR(stats.month_expense, true)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3">
              <p className="text-[11px] text-[var(--text-muted)]">Tabungan</p>
              <p className="font-display text-sm sm:text-base font-bold text-[var(--saving-text)] tabular-nums mt-0.5 truncate">
                {formatIDR(stats.month_saving, true)}
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Full-Width Mode Tabs: Manual vs Catat AI */}
      <Tabs
        value={entryMode}
        onValueChange={(v) => setEntryMode(v as "manual" | "ai")}
        className="w-full"
      >
        <TabsList
          aria-label="Mode pencatatan cepat"
          className="grid w-full grid-cols-2 gap-1 h-11"
        >
          <TabsTrigger value="manual" className="text-xs sm:text-sm py-2">
            <MdEdit className="h-4 w-4" aria-hidden="true" />
            Manual
          </TabsTrigger>
          <TabsTrigger value="ai" className="text-xs sm:text-sm py-2">
            <MdAutoAwesome className="h-4 w-4" aria-hidden="true" />
            Catat AI
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {entryMode === "ai" ? (
        <BulkAiClient
          householdId={householdId}
          currentMember={currentMember}
          members={members}
          accounts={accounts}
          goals={goals}
          categories={categories}
          initialHasGeminiKey={initialHasGeminiKey}
          aiTableReady={aiTableReady}
          embedded
        />
      ) : (
        /* Inline Quick Manual Transaction Form */
        <Card>
        <CardContent className="p-4 sm:p-5 space-y-4">
          <Tabs
            value={tab}
            onValueChange={(v) => {
              const next = v as QuickTab;
              setTab(next);
              applyDefaults();
              setSuccessMsg(null);
            }}
          >
            <TabsList
              aria-label="Jenis transaksi cepat"
              className="grid w-full grid-cols-4 gap-1"
            >
              {tabs.map((item) => {
                const Icon = item.icon;
                return (
                  <TabsTrigger key={item.id} value={item.id} className="gap-1 py-2">
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    {item.label}
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </Tabs>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {tab === "move" ? (
              <div className="space-y-1">
                <Label>Jenis Pindah</Label>
                <ShadcnSelect
                  value={moveMode}
                  onValueChange={(v) => {
                    const next = v as "transfer_fs" | "transfer_sv" | "withdraw_sv";
                    setMoveMode(next);
                    applyDefaults();
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="transfer_fs">
                      Pindah Antar Freespace
                    </SelectItem>
                    <SelectItem value="transfer_sv">
                      Pindah Antar Tabungan (Wadah &amp; Alokasi)
                    </SelectItem>
                    <SelectItem value="withdraw_sv">
                      Tabungan ke Freespace (Ambil Tabungan)
                    </SelectItem>
                  </SelectContent>
                </ShadcnSelect>
              </div>
            ) : null}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="q-amount">Nominal</Label>
                <CurrencyInput
                  id="q-amount"
                  required
                  placeholder=""
                  value={amount}
                  onValueChange={setAmount}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="q-date">Tanggal</Label>
                <DatePicker
                  id="q-date"
                  value={date}
                  onChange={setDate}
                  ariaLabel="Tanggal transaksi"
                />
              </div>
            </div>

            {tab === "expense" ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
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
                          <SelectLabel>Freespace</SelectLabel>
                          {freespaceAccounts.map((a) => (
                            <SelectItem key={a.id} value={a.id}>
                              {a.name}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                        <SelectGroup>
                          <SelectLabel>Tabungan</SelectLabel>
                          {savingAccounts.map((a) => (
                            <SelectItem key={a.id} value={a.id}>
                              [Tabungan] {a.name}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </ShadcnSelect>
                  </div>
                  <div className="space-y-1">
                    <Label>Kategori</Label>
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
                  <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-[var(--saving-fill)]/40 bg-[var(--saving-tint)] p-3">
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
                      <Label>Status</Label>
                      <ShadcnSelect
                        value={usageStatus}
                        onValueChange={(v) => setUsageStatus(v as SavingUsageStatus)}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="habis_pakai">Habis Pakai</SelectItem>
                          <SelectItem value="pinjam_sementara">Pinjam Sementara</SelectItem>
                        </SelectContent>
                      </ShadcnSelect>
                    </div>
                  </div>
                ) : null}
              </>
            ) : null}

            {tab === "income" ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Masuk ke Wadah</Label>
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
                <div className="space-y-1">
                  <Label>Kategori</Label>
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
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <Label>Dari Freespace</Label>
                  <ShadcnSelect
                    value={sourceAccountId}
                    onValueChange={setSourceAccountId}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Pilih sumber dana" />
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
                <div className="space-y-1">
                  <Label>Ke Tabungan</Label>
                  <ShadcnSelect
                    value={targetAccountId}
                    onValueChange={setTargetAccountId}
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
                <div className="space-y-1">
                  <Label>Alokasi</Label>
                  <ShadcnSelect value={targetGoalId} onValueChange={setTargetGoalId}>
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
              moveMode === "transfer_fs" ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/40 p-3 space-y-1.5">
                    <Label>Sumber (Freespace)</Label>
                    <ShadcnSelect
                      value={sourceAccountId}
                      onValueChange={setSourceAccountId}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Pilih sumber dana" />
                      </SelectTrigger>
                      <SelectContent>
                        {freespaceAccounts.map((a) => (
                          <SelectItem key={a.id} value={a.id}>
                            {a.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </ShadcnSelect>
                    {selectedSourceAccount ? (
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        Saldo sumber:{" "}
                        <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                          {formatIDR(availableSourceBalance)}
                        </span>
                      </p>
                    ) : null}
                  </div>
                  <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/40 p-3 space-y-1.5">
                    <Label>Tujuan (Freespace)</Label>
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
                    {selectedTargetAccount ? (
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Saldo saat ini:{" "}
                        <span className="font-medium tabular-nums text-[var(--text-secondary)]">
                          {formatIDR(selectedTargetAccount.balance)}
                        </span>
                      </p>
                    ) : null}
                  </div>
                </div>
              ) : moveMode === "transfer_sv" ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/40 p-3 space-y-2.5">
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      Sumber Tabungan
                    </p>
                    <div className="space-y-1">
                      <Label>Wadah Tabungan Asal</Label>
                      <ShadcnSelect
                        value={sourceAccountId}
                        onValueChange={setSourceAccountId}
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
                      {selectedSourceAccount ? (
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          Saldo wadah:{" "}
                          <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                            {formatIDR(availableSourceBalance)}
                          </span>
                        </p>
                      ) : null}
                    </div>
                    <div className="space-y-1">
                      <Label>Alokasi Asal</Label>
                      <ShadcnSelect value={sourceGoalId} onValueChange={setSourceGoalId}>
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
                      {selectedSourceGoal ? (
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          Saldo alokasi:{" "}
                          <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                            {formatIDR(availableSourceGoalBalance)}
                          </span>
                        </p>
                      ) : null}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/40 p-3 space-y-2.5">
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      Tujuan Tabungan
                    </p>
                    <div className="space-y-1">
                      <Label>Wadah Tabungan Tujuan</Label>
                      <ShadcnSelect
                        value={targetAccountId}
                        onValueChange={setTargetAccountId}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Pilih wadah tujuan" />
                        </SelectTrigger>
                        <SelectContent>
                          {savingAccounts.map((a) => (
                            <SelectItem key={a.id} value={a.id}>
                              {a.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </ShadcnSelect>
                      {selectedTargetAccount ? (
                        <p className="text-[11px] text-[var(--text-muted)]">
                          Saldo saat ini:{" "}
                          <span className="font-medium tabular-nums text-[var(--text-secondary)]">
                            {formatIDR(selectedTargetAccount.balance)}
                          </span>
                        </p>
                      ) : null}
                    </div>
                    <div className="space-y-1">
                      <Label>Alokasi Tujuan</Label>
                      <ShadcnSelect value={targetGoalId} onValueChange={setTargetGoalId}>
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
                      {selectedTargetGoal ? (
                        <p className="text-[11px] text-[var(--text-muted)]">
                          Saldo saat ini:{" "}
                          <span className="font-medium tabular-nums text-[var(--text-secondary)]">
                            {formatIDR(selectedTargetGoal.current_amount)}
                          </span>
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/40 p-3 space-y-2.5">
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      Sumber Tabungan
                    </p>
                    <div className="space-y-1">
                      <Label>Wadah Tabungan Asal</Label>
                      <ShadcnSelect
                        value={sourceAccountId}
                        onValueChange={setSourceAccountId}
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
                      {selectedSourceAccount ? (
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          Saldo wadah:{" "}
                          <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                            {formatIDR(availableSourceBalance)}
                          </span>
                        </p>
                      ) : null}
                    </div>
                    <div className="space-y-1">
                      <Label>Alokasi Asal</Label>
                      <ShadcnSelect value={sourceGoalId} onValueChange={setSourceGoalId}>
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
                      {selectedSourceGoal ? (
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          Saldo alokasi:{" "}
                          <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                            {formatIDR(availableSourceGoalBalance)}
                          </span>
                        </p>
                      ) : null}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/40 p-3 space-y-2.5">
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      Tujuan Freespace
                    </p>
                    <div className="space-y-1">
                      <Label>Wadah Freespace Tujuan</Label>
                      <ShadcnSelect
                        value={targetAccountId}
                        onValueChange={setTargetAccountId}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Pilih wadah Freespace" />
                        </SelectTrigger>
                        <SelectContent>
                          {freespaceAccounts.map((a) => (
                            <SelectItem key={a.id} value={a.id}>
                              {a.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </ShadcnSelect>
                      {selectedTargetAccount ? (
                        <p className="text-[11px] text-[var(--text-muted)]">
                          Saldo saat ini:{" "}
                          <span className="font-medium tabular-nums text-[var(--text-secondary)]">
                            {formatIDR(selectedTargetAccount.balance)}
                          </span>
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>
              )
            ) : null}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-7 space-y-1">
                <Label htmlFor="q-desc">Deskripsi</Label>
                <Input
                  id="q-desc"
                  required
                  placeholder={descriptionPlaceholder}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
              <div className="sm:col-span-5 space-y-1">
                <Label>Pelaku</Label>
                <ShadcnSelect value={actorValue} onValueChange={setActorValue}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {members.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.display_name} ({FAMILY_ROLE_LABELS[m.family_role] ?? m.family_role})
                      </SelectItem>
                    ))}
                    <SelectItem value="bersama">Bersama</SelectItem>
                  </SelectContent>
                </ShadcnSelect>
              </div>
            </div>

            {isGoldTransaction ? (
              <div className="space-y-1">
                <Label htmlFor="q-gold">Berat Emas (gram)</Label>
                <Input
                  id="q-gold"
                  type="number"
                  step="0.01"
                  min={0}
                  placeholder="Contoh: 1"
                  value={goldGrams}
                  onChange={(e) => setGoldGrams(e.target.value)}
                />
              </div>
            ) : null}

            {successMsg ? (
              <div className="rounded-xl border border-[var(--accent-fill)]/40 bg-[var(--accent-tint)] p-3 text-xs text-[var(--accent-text)] font-medium flex items-center gap-2">
                <MdCheckCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{successMsg}</span>
              </div>
            ) : null}

            {isInsufficientBalance ? (
              <div
                role="alert"
                className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-tint)] p-3 text-xs text-[var(--danger-text)] flex items-start gap-2"
              >
                <MdWarningAmber className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  {isInsufficientAccountBalance && selectedSourceAccount ? (
                    <>
                      Saldo wadah <strong>{selectedSourceAccount.name}</strong> tidak
                      mencukupi. Tersedia{" "}
                      <strong className="tabular-nums">
                        {formatIDR(availableSourceBalance)}
                      </strong>{" "}
                      (kurang{" "}
                      <strong className="tabular-nums">
                        {formatIDR(balanceShortfall)}
                      </strong>
                      ).
                    </>
                  ) : selectedSourceGoal ? (
                    <>
                      Saldo alokasi <strong>{selectedSourceGoal.name}</strong> tidak
                      mencukupi. Tersedia{" "}
                      <strong className="tabular-nums">
                        {formatIDR(availableSourceGoalBalance)}
                      </strong>{" "}
                      (kurang{" "}
                      <strong className="tabular-nums">
                        {formatIDR(balanceShortfall)}
                      </strong>
                      ).
                    </>
                  ) : null}
                </span>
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
              type="submit"
              size="lg"
              className="w-full"
              disabled={saving || isInsufficientBalance}
            >
              {saving ? "Menyimpan..." : "Simpan Transaksi"}
            </Button>
          </form>
        </CardContent>
      </Card>
      )}
    </div>
  );
}
