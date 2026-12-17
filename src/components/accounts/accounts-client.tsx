"use client";

import * as React from "react";
import {
  MdAccountBalanceWallet,
  MdAdd,
  MdArchive,
  MdBalance,
  MdCheckCircle,
  MdEdit,
  MdRestore,
} from "react-icons/md";
import { createClient } from "@/lib/supabase/client";
import { markLedgerMutated, markPageSynced, needsLedgerSync } from "@/lib/mutation-sync";
import { formatGrams, formatIDR, getJakartaTodayISO } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, Input, Label } from "@/components/ui/primitives";
import { CurrencyInput } from "@/components/ui/currency-input";
import {
  ShadcnSelect,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Modal } from "@/components/ui/modal";
import { useHouseholdCrypto } from "@/components/crypto/crypto-provider";
import { useE2eeLedger } from "@/components/crypto/e2ee-ledger-provider";
import type {
  AccountType,
  AccountWithBalance,
  GoalWithBalance,
  HouseholdMember,
  InstitutionType,
} from "@/types/database";

interface ArchivedAccountItem {
  id: string;
  name: string;
  type: AccountType;
  institution_type: InstitutionType;
  color: string;
  is_archived: boolean;
}

const INSTITUTION_LABELS: Record<InstitutionType, string> = {
  bank: "Bank",
  cash: "Tunai / Dompet",
  ewallet: "E-Wallet",
  investment: "Investasi / Reksa Dana",
  gold: "Emas",
};

interface AccountsClientProps {
  householdId: string;
  currentMember: HouseholdMember | null;
  initialAccounts: AccountWithBalance[];
  initialArchivedAccounts?: ArchivedAccountItem[];
  goals: GoalWithBalance[];
  balancerCategoryId: string | null;
  goldGramsByAccount?: Record<string, number>;
}

export function AccountsClient({
  householdId,
  currentMember,
  initialAccounts,
  initialArchivedAccounts = [],
  goals,
  balancerCategoryId,
  goldGramsByAccount = {},
}: AccountsClientProps) {
  const { encryptField, encryptAmount } = useHouseholdCrypto();
  const ledger = useE2eeLedger();
  const useClientLedger = Boolean(ledger?.enabled && ledger.ready);
  const [serverAccounts, setAccounts] = React.useState<AccountWithBalance[]>(initialAccounts);
  const accounts = useClientLedger ? ledger!.accounts : serverAccounts;
  const [archivedAccounts, setArchivedAccounts] = React.useState<ArchivedAccountItem[]>(
    initialArchivedAccounts
  );
  const [realInputs, setRealInputs] = React.useState<Record<string, string>>({});
  const [addOpen, setAddOpen] = React.useState(false);
  const [archiveOpen, setArchiveOpen] = React.useState(false);
  const [restoringId, setRestoringId] = React.useState<string | null>(null);
  const [editingAccount, setEditingAccount] = React.useState<AccountWithBalance | null>(null);

  const [newName, setNewName] = React.useState("");
  const [newType, setNewType] = React.useState<AccountType>("freespace");
  const [newInst, setNewInst] = React.useState<InstitutionType>("bank");
  const [saving, setSaving] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  const reloadAccounts = React.useCallback(async () => {
    const supabase = createClient();
    const [{ data }, { data: archivedData }] = await Promise.all([
      supabase.rpc("get_account_balances", {
        p_household_id: householdId,
      }),
      supabase
        .from("accounts")
        .select("id, name, type, institution_type, color, is_archived")
        .eq("household_id", householdId)
        .eq("is_archived", true)
        .order("name", { ascending: true }),
    ]);
    markPageSynced("wadah");
    if (data) setAccounts(data as AccountWithBalance[]);
    if (archivedData) setArchivedAccounts(archivedData as ArchivedAccountItem[]);
  }, [householdId]);

  const [prevInitialAccounts, setPrevInitialAccounts] =
    React.useState(initialAccounts);
  if (prevInitialAccounts !== initialAccounts) {
    setPrevInitialAccounts(initialAccounts);
    setAccounts(initialAccounts);
  }

  const [prevInitialArchived, setPrevInitialArchived] = React.useState(
    initialArchivedAccounts
  );
  if (prevInitialArchived !== initialArchivedAccounts) {
    setPrevInitialArchived(initialArchivedAccounts);
    setArchivedAccounts(initialArchivedAccounts);
  }

  const prevSyncedAccountsRef = React.useRef(initialAccounts);
  React.useEffect(() => {
    if (prevSyncedAccountsRef.current === initialAccounts) return;
    prevSyncedAccountsRef.current = initialAccounts;
    markPageSynced("wadah");
  }, [initialAccounts]);

  React.useEffect(() => {
    if (!needsLedgerSync("wadah")) return;
    markPageSynced("wadah");
    void Promise.resolve().then(() => {
      void reloadAccounts();
    });
  }, [reloadAccounts]);

  const openCreateModal = () => {
    setEditingAccount(null);
    setNewName("");
    setNewType("freespace");
    setNewInst("bank");
    setAddOpen(true);
  };

  const openEditModal = (acc: AccountWithBalance) => {
    setEditingAccount(acc);
    setNewName(acc.name);
    setNewType(acc.type);
    setNewInst(acc.institution_type);
    setAddOpen(true);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setSaving(true);
    const supabase = createClient();
    const payload = {
      name: newName.trim(),
      type: newType,
      institution_type: newInst,
      color: newType === "freespace" ? "#3F6212" : "#A16207",
    };

    const { error } = editingAccount
      ? await supabase
          .from("accounts")
          .update(payload)
          .eq("id", editingAccount.id)
      : await supabase
          .from("accounts")
          .insert({ household_id: householdId, ...payload });

    setSaving(false);
    if (!error) {
      setNewName("");
      setEditingAccount(null);
      setAddOpen(false);
      markLedgerMutated();
      reloadAccounts();
    }
  };

  const handleArchiveAccount = async (acc: AccountWithBalance) => {
    const warn =
      acc.balance !== 0
        ? `Wadah "${acc.name}" masih memiliki saldo ${formatIDR(acc.balance)}. Arsipkan wadah ini? (Riwayat transaksi tetap aman)`
        : `Arsipkan wadah "${acc.name}"? (Riwayat transaksi lama tetap tersimpan)`;
    if (!window.confirm(warn)) return;
    setSaving(true);
    const supabase = createClient();
    await supabase.from("accounts").update({ is_archived: true }).eq("id", acc.id);
    setSaving(false);
    setAddOpen(false);
    setEditingAccount(null);
    markLedgerMutated();
    reloadAccounts();
  };

  const handleRestoreAccount = async (acc: ArchivedAccountItem) => {
    setRestoringId(acc.id);
    const supabase = createClient();
    await supabase.from("accounts").update({ is_archived: false }).eq("id", acc.id);
    setRestoringId(null);
    setFeedback(`Wadah "${acc.name}" berhasil diaktifkan kembali.`);
    markLedgerMutated();
    reloadAccounts();
  };

  const handleBalanceAccount = async (acc: AccountWithBalance) => {
    const raw = realInputs[acc.id];
    if (raw === undefined || raw === "") return;
    const realBalance = parseInt(raw.replace(/[^\d-]/g, ""), 10);
    if (Number.isNaN(realBalance)) return;

    const diff = acc.balance - realBalance;
    setSaving(true);
    setFeedback(null);

    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const today = getJakartaTodayISO();

      let balancerTxId: string | null = null;

      if (diff !== 0) {
        const encAmt = await encryptAmount(Math.abs(diff));
        if (acc.type === "freespace" && diff > 0) {
          const encDesc = await encryptField(`Monthly Balancer (${acc.name})`);
          const encNotes = await encryptField(
            `Rekonsiliasi saldo buku ${formatIDR(acc.balance)} -> real ${formatIDR(realBalance)}`
          );
          const { data: tx } = await supabase
            .from("transactions")
            .insert({
              household_id: householdId,
              date: today,
              type: "expense",
              amount: encAmt.amount,
              amount_enc: encAmt.amount_enc,
              category_id: balancerCategoryId,
              source_account_id: acc.id,
              actor_member_id: currentMember?.id ?? null,
              actor: currentMember?.display_name ?? "Bersama",
              created_by: user?.id ?? null,
              description: encDesc,
              notes: encNotes,
            })
            .select("id")
            .single();
          balancerTxId = tx?.id ?? null;
        } else if (acc.type === "saving" && diff < 0) {
          const encDesc = await encryptField(`Penyesuaian Imbal Hasil (${acc.name})`);
          const encNotes = await encryptField(
            `Rekonsiliasi nilai investasi/emas real ${formatIDR(realBalance)}`
          );
          const { data: tx } = await supabase
            .from("transactions")
            .insert({
              household_id: householdId,
              date: today,
              type: "investment_return",
              amount: encAmt.amount,
              amount_enc: encAmt.amount_enc,
              target_account_id: acc.id,
              target_goal_id: goals[0]?.id ?? null,
              actor_member_id: currentMember?.id ?? null,
              actor: currentMember?.display_name ?? "Bersama",
              created_by: user?.id ?? null,
              description: encDesc,
              notes: encNotes,
            })
            .select("id")
            .single();
          balancerTxId = tx?.id ?? null;
        } else {
          const encDesc = await encryptField(`Penyesuaian Saldo (${acc.name})`);
          const encNotes = await encryptField(
            `Rekonsiliasi buku ${formatIDR(acc.balance)} -> real ${formatIDR(realBalance)}`
          );
          const { data: tx } = await supabase
            .from("transactions")
            .insert({
              household_id: householdId,
              date: today,
              type: "balance_adjustment",
              amount: encAmt.amount,
              amount_enc: encAmt.amount_enc,
              source_account_id: diff > 0 ? acc.id : null,
              target_account_id: diff < 0 ? acc.id : null,
              actor_member_id: currentMember?.id ?? null,
              actor: currentMember?.display_name ?? "Bersama",
              created_by: user?.id ?? null,
              description: encDesc,
              notes: encNotes,
            })
            .select("id")
            .single();
          balancerTxId = tx?.id ?? null;
        }
      }

      await supabase.from("reconciliations").insert({
        household_id: householdId,
        account_id: acc.id,
        book_balance: acc.balance,
        real_balance: realBalance,
        difference: diff,
        balancer_transaction_id: balancerTxId,
      });

      setRealInputs((prev) => ({ ...prev, [acc.id]: "" }));
      setFeedback(`Wadah "${acc.name}" berhasil direkonsiliasi ke ${formatIDR(realBalance)}.`);
      markLedgerMutated();
      await reloadAccounts();
    } finally {
      setSaving(false);
    }
  };

  const freespaceAccs = accounts.filter((a) => a.type === "freespace");
  const savingAccs = accounts.filter((a) => a.type === "saving");
  const totalFS = freespaceAccs.reduce((s, a) => s + a.balance, 0);
  const totalSV = savingAccs.reduce((s, a) => s + a.balance, 0);

  const renderCompactGroup = (
    title: string,
    desc: string,
    list: AccountWithBalance[],
    subtotal: number
  ) => (
    <Card>
      <CardHeader className="py-3.5 px-4 sm:px-5 flex-row items-center justify-between gap-2 space-y-0 border-b border-[var(--border-default)]">
        <div className="min-w-0">
          <CardTitle>{title}</CardTitle>
          <CardDescription className="truncate">{desc}</CardDescription>
        </div>
        <span className="font-display text-sm sm:text-base font-bold text-[var(--text-primary)] tabular-nums shrink-0">
          {formatIDR(subtotal)}
        </span>
      </CardHeader>
      <CardContent className="p-0">
        {list.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] p-5 text-center">
            Belum ada wadah di kategori ini.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-default)]">
            {list.map((acc) => {
              const rawReal = realInputs[acc.id] ?? "";
              const parsedReal = rawReal !== "" ? parseInt(rawReal, 10) : null;
              const diff =
                parsedReal !== null && !Number.isNaN(parsedReal)
                  ? acc.balance - parsedReal
                  : null;
              return (
                <div
                  key={acc.id}
                  className="px-4 sm:px-5 py-3 flex flex-col md:flex-row md:items-center justify-between gap-2.5 hover:bg-[var(--bg-subtle)]/35 transition-colors"
                >
                  <div className="flex items-center justify-between md:justify-start gap-3 min-w-0 flex-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <MdAccountBalanceWallet
                        className="h-4 w-4 text-[var(--accent-text)] shrink-0"
                        aria-hidden="true"
                      />
                      <span className="font-medium text-sm text-[var(--text-primary)] truncate privacy-blur">
                        {acc.name}
                      </span>
                      <Badge
                        variant={acc.type === "freespace" ? "income" : "saving"}
                        className="hidden sm:inline-flex"
                      >
                        {acc.institution_type}
                      </Badge>
                      {acc.institution_type === "gold" &&
                      (goldGramsByAccount[acc.id] ?? 0) > 0 ? (
                        <Badge variant="saving" className="tabular-nums font-semibold">
                          {formatGrams(goldGramsByAccount[acc.id])}
                        </Badge>
                      ) : null}
                    </div>
                    <span className="font-display text-sm sm:text-base font-bold text-[var(--text-primary)] tabular-nums shrink-0 md:ml-auto md:pr-4">
                      {formatIDR(acc.balance)}
                    </span>
                  </div>

                  {/* Compact inline reconciliation */}
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                    {diff !== null ? (
                      <span className="text-xs whitespace-nowrap">
                        {diff === 0 ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-[var(--accent-text)]">
                            <MdCheckCircle className="h-3.5 w-3.5" aria-hidden="true" /> BALANCE
                          </span>
                        ) : (
                          <span className="font-semibold text-[var(--expense-text)] tabular-nums">
                            {formatIDR(diff)}
                          </span>
                        )}
                      </span>
                    ) : null}
                    <CurrencyInput
                      aria-label={`Saldo real ${acc.name}`}
                      placeholder="Cek saldo real"
                      value={rawReal}
                      onValueChange={(val) =>
                        setRealInputs((prev) => ({ ...prev, [acc.id]: val }))
                      }
                      className="h-9 w-full sm:w-40 text-xs"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={saving || rawReal === ""}
                      onClick={() => handleBalanceAccount(acc)}
                      className="shrink-0"
                    >
                      <MdBalance className="h-3.5 w-3.5" aria-hidden="true" />
                      {diff === 0 ? "Catat" : "Balance"}
                    </Button>
                    <button
                      type="button"
                      onClick={() => openEditModal(acc)}
                      aria-label={`Ubah wadah ${acc.name}`}
                      title="Ubah / Arsipkan wadah"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] shrink-0"
                    >
                      <MdEdit className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Wadah & Rekonsiliasi Saldo
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Pantau posisi uang per rekening/dompet dan cocokkan saldo buku dengan saldo asli.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setArchiveOpen(true)}
          >
            <MdArchive className="h-4 w-4" aria-hidden="true" />
            Arsip
            {archivedAccounts.length > 0 ? (
              <span className="ml-0.5 rounded-full bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-bold tabular-nums privacy-keep">
                {archivedAccounts.length}
              </span>
            ) : null}
          </Button>
          <Button type="button" size="sm" onClick={openCreateModal}>
            <MdAdd className="h-4 w-4" aria-hidden="true" />
            Tambah Wadah
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card>
          <CardContent className="p-3.5 flex items-center justify-between sm:block">
            <p className="text-xs text-[var(--text-muted)]">Total Freespace</p>
            <p className="font-display text-lg sm:text-xl font-bold text-[var(--accent-text)] tabular-nums sm:mt-0.5">
              {formatIDR(totalFS)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5 flex items-center justify-between sm:block">
            <p className="text-xs text-[var(--text-muted)]">Total Tabungan</p>
            <p className="font-display text-lg sm:text-xl font-bold text-[var(--saving-text)] tabular-nums sm:mt-0.5">
              {formatIDR(totalSV)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5 flex items-center justify-between sm:block">
            <p className="text-xs text-[var(--text-muted)]">Total Kekayaan Bersih</p>
            <p className="font-display text-lg sm:text-xl font-bold text-[var(--text-primary)] tabular-nums sm:mt-0.5">
              {formatIDR(totalFS + totalSV)}
            </p>
          </CardContent>
        </Card>
      </div>

      {feedback ? (
        <div className="rounded-xl border border-[var(--accent-fill)]/40 bg-[var(--accent-tint)] p-3 text-xs text-[var(--accent-text)] font-medium">
          {feedback}
        </div>
      ) : null}

      {renderCompactGroup(
        "Wadah Freespace (Belanja)",
        "Uang siap pakai harian.",
        freespaceAccs,
        totalFS
      )}

      {renderCompactGroup(
        "Wadah Tabungan & Investasi",
        "Rekening tabungan, reksa dana, dan emas.",
        savingAccs,
        totalSV
      )}

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={editingAccount ? `Ubah Wadah: ${editingAccount.name}` : "Tambah Wadah Uang"}
        description="Kelola wadah untuk Freespace belanja atau Tabungan/Investasi."
      >
        <form onSubmit={handleSaveAccount} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="new-acc-name">Nama Wadah</Label>
            <Input
              id="new-acc-name"
              required
              placeholder="Contoh: SeaBank / GoPay / Bibit"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Kelompok</Label>
              <ShadcnSelect
                value={newType}
                onValueChange={(v) => setNewType(v as AccountType)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="freespace">Freespace (Belanja)</SelectItem>
                  <SelectItem value="saving">Tabungan</SelectItem>
                </SelectContent>
              </ShadcnSelect>
            </div>
            <div className="space-y-1.5">
              <Label>Tipe Instrumen</Label>
              <ShadcnSelect
                value={newInst}
                onValueChange={(v) => setNewInst(v as InstitutionType)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="bank">Bank</SelectItem>
                  <SelectItem value="cash">Tunai / Dompet</SelectItem>
                  <SelectItem value="ewallet">E-Wallet</SelectItem>
                  <SelectItem value="investment">Investasi / Reksa Dana</SelectItem>
                  <SelectItem value="gold">Emas</SelectItem>
                </SelectContent>
              </ShadcnSelect>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 pt-2">
            {editingAccount ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => handleArchiveAccount(editingAccount)}
                className="text-[var(--danger-text)] hover:bg-[var(--danger-tint)]"
              >
                <MdArchive className="h-3.5 w-3.5" aria-hidden="true" />
                Arsipkan
              </Button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={saving}>
                {saving
                  ? "Menyimpan..."
                  : editingAccount
                    ? "Simpan Perubahan"
                    : "Simpan Wadah"}
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      <Modal
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        centered
        title="Arsip Wadah & Saldo"
        description="Wadah yang diarsipkan disembunyikan dari daftar aktif dan form transaksi, namun riwayat transaksi lamanya tetap tersimpan."
        className="sm:max-w-lg"
      >
        {archivedAccounts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-default)] p-6 text-center text-xs text-[var(--text-muted)]">
            Belum ada wadah yang diarsipkan.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-default)] rounded-xl border border-[var(--border-default)] overflow-hidden">
            {archivedAccounts.map((acc) => (
              <div
                key={acc.id}
                className="flex items-center justify-between gap-3 px-3.5 py-3 bg-[var(--bg-surface)]"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-medium text-[var(--text-primary)] truncate privacy-blur">
                      {acc.name}
                    </span>
                    <Badge variant={acc.type === "freespace" ? "income" : "saving"}>
                      {acc.type === "freespace" ? "Freespace" : "Tabungan"}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {INSTITUTION_LABELS[acc.institution_type] ?? acc.institution_type}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={restoringId === acc.id}
                  onClick={() => handleRestoreAccount(acc)}
                  className="shrink-0"
                >
                  <MdRestore className="h-3.5 w-3.5" aria-hidden="true" />
                  {restoringId === acc.id ? "Memulihkan..." : "Aktifkan Lagi"}
                </Button>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
