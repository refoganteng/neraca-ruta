"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  PiggyBank,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { markLedgerMutated } from "@/lib/mutation-sync";
import { useHouseholdCrypto } from "@/components/crypto/crypto-provider";
import { isEncryptedText } from "@/lib/crypto";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/primitives";
import { CurrencyInput } from "@/components/ui/currency-input";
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
import {
  cn,
  FAMILY_ROLE_LABELS,
  formatIDR,
  getJakartaTodayISO,
  TX_TYPE_LABELS,
} from "@/lib/utils";
import type {
  AccountWithBalance,
  CategoryItem,
  GoalWithBalance,
  HouseholdMember,
  SavingUsageStatus,
  TransactionRow,
} from "@/types/database";

export type QuickAddTab = "expense" | "income" | "saving" | "move";

const SPECIAL_TX_TYPES = new Set([
  "opening_balance",
  "balance_adjustment",
  "investment_return",
]);

function extractGoldFromNotes(rawNotes: string | null | undefined): {
  grams: string;
  cleanNotes: string;
} {
  if (!rawNotes) return { grams: "", cleanNotes: "" };
  const match = rawNotes.match(/^\[gram:([0-9.,]+)\]\s*/i);
  if (!match) return { grams: "", cleanNotes: rawNotes };
  return {
    grams: match[1],
    cleanNotes: rawNotes.slice(match[0].length),
  };
}

interface QuickAddModalProps {
  open: boolean;
  onClose: () => void;
  defaultTab?: QuickAddTab;
  initialTransaction?: TransactionRow | null;
  householdId: string;
  currentMember: HouseholdMember | null;
  members: HouseholdMember[];
  accounts: AccountWithBalance[];
  goals: GoalWithBalance[];
  categories: CategoryItem[];
  onSaved: () => void;
}

export function QuickAddModal(props: QuickAddModalProps) {
  if (!props.open) return null;
  return (
    <QuickAddModalInner
      key={`${props.initialTransaction?.id ?? "new"}-${props.defaultTab ?? "expense"}-open`}
      {...props}
    />
  );
}

function QuickAddModalInner({
  open,
  onClose,
  defaultTab = "expense",
  initialTransaction = null,
  householdId,
  currentMember,
  members,
  accounts,
  goals,
  categories,
  onSaved,
}: QuickAddModalProps) {
  const router = useRouter();
  const { encryptField, decryptField } = useHouseholdCrypto();
  const isEdit = Boolean(initialTransaction);
  const isSpecialEdit = Boolean(
    initialTransaction && SPECIAL_TX_TYPES.has(initialTransaction.type)
  );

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

  const derivedInitialTab: QuickAddTab = React.useMemo(() => {
    if (!initialTransaction) return defaultTab;
    if (initialTransaction.type === "income") return "income";
    if (initialTransaction.type === "saving_deposit") return "saving";
    if (
      initialTransaction.type === "transfer" ||
      initialTransaction.type === "reallocate"
    ) {
      return "move";
    }
    return "expense";
  }, [initialTransaction, defaultTab]);

  const derivedInitialMoveMode = React.useMemo<
    "transfer_fs" | "transfer_sv" | "withdraw_sv"
  >(() => {
    if (!initialTransaction) return "transfer_fs";
    if (initialTransaction.type === "reallocate") return "transfer_sv";
    if (initialTransaction.type === "transfer") {
      const src = accounts.find((a) => a.id === initialTransaction.source_account_id);
      const tgt = accounts.find((a) => a.id === initialTransaction.target_account_id);
      if (src?.type === "saving" && tgt?.type === "freespace") return "withdraw_sv";
      if (src?.type === "saving") return "transfer_sv";
    }
    return "transfer_fs";
  }, [initialTransaction, accounts]);

  const parsedNotes = React.useMemo(
    () => extractGoldFromNotes(initialTransaction?.notes),
    [initialTransaction]
  );

  const [tab, setTab] = React.useState<QuickAddTab>(derivedInitialTab);
  const [moveMode, setMoveMode] = React.useState<
    "transfer_fs" | "transfer_sv" | "withdraw_sv"
  >(derivedInitialMoveMode);

  const [date, setDate] = React.useState(
    () => initialTransaction?.date ?? getJakartaTodayISO()
  );
  const [amount, setAmount] = React.useState(
    () => (initialTransaction ? String(Math.abs(initialTransaction.amount)) : "")
  );
  const [description, setDescription] = React.useState(
    () => initialTransaction?.description ?? ""
  );
  const [notes, setNotes] = React.useState(() => parsedNotes.cleanNotes);
  const [goldGrams, setGoldGrams] = React.useState(() => parsedNotes.grams);
  const [categoryId, setCategoryId] = React.useState(() => {
    if (initialTransaction?.category_id) return initialTransaction.category_id;
    return derivedInitialTab === "income"
      ? incomeCategories[0]?.id ?? ""
      : expenseCategories[0]?.id ?? "";
  });
  const [sourceAccountId, setSourceAccountId] = React.useState(() => {
    if (initialTransaction?.source_account_id) return initialTransaction.source_account_id;
    return freespaceAccounts[0]?.id ?? accounts[0]?.id ?? "";
  });
  const [targetAccountId, setTargetAccountId] = React.useState(() => {
    if (initialTransaction?.target_account_id) return initialTransaction.target_account_id;
    return derivedInitialTab === "saving"
      ? savingAccounts[0]?.id ?? ""
      : freespaceAccounts[0]?.id ?? "";
  });
  const [sourceGoalId, setSourceGoalId] = React.useState(
    () => initialTransaction?.source_goal_id ?? goals[0]?.id ?? ""
  );
  const [targetGoalId, setTargetGoalId] = React.useState(
    () => initialTransaction?.target_goal_id ?? goals[0]?.id ?? ""
  );
  const [usageStatus, setUsageStatus] = React.useState<SavingUsageStatus>(
    () => initialTransaction?.saving_usage_status ?? "habis_pakai"
  );
  const [actorValue, setActorValue] = React.useState<string>(() => {
    if (initialTransaction) {
      if (initialTransaction.actor_member_id) return initialTransaction.actor_member_id;
      if (initialTransaction.actor) {
        const matched = members.find(
          (m) => m.display_name.toLowerCase() === initialTransaction.actor?.toLowerCase()
        );
        if (matched) return matched.id;
      }
      return "bersama";
    }
    return currentMember?.id ?? "bersama";
  });

  const [saving, setSaving] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  // Decrypt initial description & notes if editing an encrypted transaction
  React.useEffect(() => {
    if (!initialTransaction) return;
    let active = true;
    async function hydrateDecrypted() {
      if (isEncryptedText(initialTransaction?.description)) {
        const plainDesc = await decryptField(initialTransaction?.description);
        if (active) setDescription(plainDesc);
      }
      if (isEncryptedText(parsedNotes.cleanNotes)) {
        const plainNote = await decryptField(parsedNotes.cleanNotes);
        if (active) setNotes(plainNote);
      }
    }
    void hydrateDecrypted();
    return () => {
      active = false;
    };
  }, [initialTransaction, parsedNotes.cleanNotes, decryptField]);

  const selectedSourceAccount = React.useMemo(
    () => accounts.find((a) => a.id === sourceAccountId),
    [accounts, sourceAccountId]
  );
  const selectedTargetAccount = React.useMemo(
    () => accounts.find((a) => a.id === targetAccountId),
    [accounts, targetAccountId]
  );
  const isExpenseFromSaving =
    !isSpecialEdit && tab === "expense" && selectedSourceAccount?.type === "saving";
  const isGoldTransaction =
    (isSpecialEdit &&
      (selectedTargetAccount?.institution_type === "gold" ||
        selectedSourceAccount?.institution_type === "gold")) ||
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
    !isSpecialEdit &&
    (tab === "expense" || tab === "saving" || tab === "move");
  const needsSourceGoalBalanceCheck =
    !isSpecialEdit &&
    (isExpenseFromSaving ||
      (tab === "move" &&
        (moveMode === "transfer_sv" || moveMode === "withdraw_sv")));

  const availableSourceBalance = React.useMemo(() => {
    if (!selectedSourceAccount) return 0;
    let avail = Number(selectedSourceAccount.balance ?? 0);
    // When editing a transaction that already deducted from this same account, restore its previous amount
    if (
      isEdit &&
      initialTransaction &&
      initialTransaction.source_account_id === selectedSourceAccount.id &&
      (initialTransaction.type === "expense" ||
        initialTransaction.type === "expense_from_saving" ||
        initialTransaction.type === "saving_deposit" ||
        initialTransaction.type === "transfer")
    ) {
      avail += Math.abs(Number(initialTransaction.amount ?? 0));
    }
    return avail;
  }, [selectedSourceAccount, isEdit, initialTransaction]);

  const availableSourceGoalBalance = React.useMemo(() => {
    if (!selectedSourceGoal) return 0;
    let avail = Number(selectedSourceGoal.current_amount ?? 0);
    if (
      isEdit &&
      initialTransaction &&
      initialTransaction.source_goal_id === selectedSourceGoal.id &&
      (initialTransaction.type === "expense_from_saving" ||
        initialTransaction.type === "reallocate" ||
        initialTransaction.type === "transfer")
    ) {
      avail += Math.abs(Number(initialTransaction.amount ?? 0));
    }
    return avail;
  }, [selectedSourceGoal, isEdit, initialTransaction]);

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

  const applyDefaultsForTab = (
    nextTab: QuickAddTab,
    nextMoveMode: "transfer_fs" | "transfer_sv" | "withdraw_sv" = moveMode
  ) => {
    if (nextTab === "expense") {
      setSourceAccountId(freespaceAccounts[0]?.id ?? accounts[0]?.id ?? "");
      setCategoryId(expenseCategories[0]?.id ?? "");
      setSourceGoalId(goals[0]?.id ?? "");
    } else if (nextTab === "income") {
      setTargetAccountId(freespaceAccounts[0]?.id ?? "");
      setCategoryId(incomeCategories[0]?.id ?? "");
    } else if (nextTab === "saving") {
      setSourceAccountId(freespaceAccounts[0]?.id ?? "");
      setTargetAccountId(savingAccounts[0]?.id ?? "");
      setTargetGoalId(goals[0]?.id ?? "");
    } else if (nextTab === "move") {
      if (nextMoveMode === "transfer_fs") {
        setSourceAccountId(freespaceAccounts[0]?.id ?? "");
        setTargetAccountId(freespaceAccounts[1]?.id ?? freespaceAccounts[0]?.id ?? "");
      } else if (nextMoveMode === "transfer_sv") {
        setSourceAccountId(savingAccounts[0]?.id ?? "");
        setTargetAccountId(savingAccounts[1]?.id ?? savingAccounts[0]?.id ?? "");
        setSourceGoalId(goals[0]?.id ?? "");
        setTargetGoalId(goals[0]?.id ?? "");
      } else {
        setSourceAccountId(savingAccounts[0]?.id ?? "");
        setSourceGoalId(goals[0]?.id ?? "");
        setTargetAccountId(freespaceAccounts[0]?.id ?? "");
      }
    }
  };

  const handleTabChange = (nextTab: QuickAddTab) => {
    setTab(nextTab);
    applyDefaultsForTab(nextTab, moveMode);
  };

  const handleMoveModeChange = (
    nextMode: "transfer_fs" | "transfer_sv" | "withdraw_sv"
  ) => {
    setMoveMode(nextMode);
    applyDefaultsForTab("move", nextMode);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = parseInt(amount.replace(/[^\d]/g, ""), 10);
    if (!numericAmount || numericAmount <= 0) {
      setErrorMsg("Masukkan nominal lebih dari Rp 0.");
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
    if (!description.trim()) {
      setErrorMsg("Deskripsi transaksi wajib diisi.");
      return;
    }

    setSaving(true);
    setErrorMsg(null);

    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const chosenMember = members.find((m) => m.id === actorValue) ?? null;
      const actorMemberId = chosenMember ? chosenMember.id : null;
      const actorName = chosenMember ? chosenMember.display_name : "Bersama";

      const gramNum = parseFloat(goldGrams.replace(",", "."));
      const encryptedDesc = await encryptField(description.trim());
      const trimmedNotes = notes.trim();
      const encryptedNotes = trimmedNotes ? await encryptField(trimmedNotes) : "";
      const formattedNotes =
        isGoldTransaction && gramNum > 0
          ? `[gram:${gramNum}] ${encryptedNotes}`.trim()
          : encryptedNotes || null;

      const effectiveAmount =
        isSpecialEdit && initialTransaction && initialTransaction.amount < 0
          ? -numericAmount
          : numericAmount;

      let payload: Record<string, unknown> = {
        household_id: householdId,
        date,
        amount: effectiveAmount,
        actor_member_id: actorMemberId,
        actor: actorName,
        description: encryptedDesc,
        notes: formattedNotes,
        category_id: null,
        source_account_id: null,
        target_account_id: null,
        source_goal_id: null,
        target_goal_id: null,
        saving_usage_status: null,
      };

      if (!isEdit) {
        payload.created_by = user?.id ?? null;
      }

      if (isSpecialEdit && initialTransaction) {
        payload = {
          ...payload,
          type: initialTransaction.type,
          source_account_id: initialTransaction.source_account_id
            ? sourceAccountId || null
            : null,
          target_account_id:
            initialTransaction.target_account_id || !initialTransaction.source_account_id
              ? targetAccountId || null
              : null,
          source_goal_id: initialTransaction.source_goal_id
            ? sourceGoalId || null
            : null,
          target_goal_id: initialTransaction.target_goal_id
            ? targetGoalId || null
            : null,
        };
      } else if (tab === "expense") {
        if (!sourceAccountId) throw new Error("Pilih sumber dana terlebih dahulu.");
        if (isExpenseFromSaving) {
          if (!sourceGoalId) throw new Error("Pilih alokasi tabungan yang digunakan.");
          payload = {
            ...payload,
            type: "expense_from_saving",
            category_id: categoryId || null,
            source_account_id: sourceAccountId,
            source_goal_id: sourceGoalId,
            saving_usage_status: usageStatus,
          };
        } else {
          payload = {
            ...payload,
            type: "expense",
            category_id: categoryId || null,
            source_account_id: sourceAccountId,
          };
        }
      } else if (tab === "income") {
        if (!targetAccountId) throw new Error("Pilih wadah Freespace tujuan.");
        payload = {
          ...payload,
          type: "income",
          category_id: categoryId || null,
          target_account_id: targetAccountId,
        };
      } else if (tab === "saving") {
        if (!sourceAccountId || !targetAccountId || !targetGoalId) {
          throw new Error("Lengkapi wadah asal, wadah tabungan, dan alokasi.");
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
          // withdraw_sv: Tabungan -> Freespace (Ambil Tabungan)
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

      const { error } =
        isEdit && initialTransaction
          ? await supabase
              .from("transactions")
              .update(payload)
              .eq("id", initialTransaction.id)
          : await supabase.from("transactions").insert(payload);
      if (error) throw new Error(error.message);

      markLedgerMutated();
      onSaved();
      router.refresh();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menyimpan transaksi.");
    } finally {
      setSaving(false);
    }
  };

  const tabItems: { id: QuickAddTab; label: string; icon: React.ElementType }[] = [
    { id: "expense", label: "Keluar", icon: ArrowUpRight },
    { id: "income", label: "Masuk", icon: ArrowDownLeft },
    { id: "saving", label: "Nabung", icon: PiggyBank },
    { id: "move", label: "Pindah", icon: ArrowLeftRight },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? "Edit Transaksi" : "Catat Transaksi"}
      description="Setiap perubahan langsung memperbarui saldo wadah dan alokasi secara otomatis."
      className="sm:max-w-2xl"
    >
      {isSpecialEdit && initialTransaction ? (
        <div className="mb-5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
          Jenis transaksi:{" "}
          <span className="font-semibold text-[var(--text-primary)]">
            {TX_TYPE_LABELS[initialTransaction.type] ?? initialTransaction.type}
          </span>
        </div>
      ) : (
        <div
          role="tablist"
          aria-label="Jenis transaksi"
          className="grid grid-cols-4 gap-1 rounded-xl bg-[var(--bg-subtle)] p-1 mb-5"
        >
          {tabItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleTabChange(item.id)}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-medium transition-colors",
                  active
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {!isSpecialEdit && tab === "move" ? (
          <div className="space-y-1.5">
            <Label>Jenis Pindah</Label>
            <ShadcnSelect
              value={moveMode}
              onValueChange={(v) =>
                handleMoveModeChange(v as "transfer_fs" | "transfer_sv" | "withdraw_sv")
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="Pilih jenis pindah" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="transfer_fs">
                  Pindah Antar Freespace (mis. Bank ke Tunai)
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="tx-date">Tanggal</Label>
            <Input
              id="tx-date"
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tx-amount">Nominal</Label>
            <CurrencyInput
              id="tx-amount"
              required
              placeholder="150.000"
              value={amount}
              onValueChange={setAmount}
            />
          </div>
        </div>

        {/* SPECIAL EDIT FIELDS (opening_balance / balance_adjustment / investment_return) */}
        {isSpecialEdit && initialTransaction ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <Label>Wadah</Label>
              <ShadcnSelect
                value={
                  initialTransaction.source_account_id
                    ? sourceAccountId
                    : targetAccountId
                }
                onValueChange={(v) => {
                  if (initialTransaction.source_account_id) setSourceAccountId(v);
                  else setTargetAccountId(v);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pilih wadah" />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.name} ({a.type === "freespace" ? "Freespace" : "Tabungan"})
                    </SelectItem>
                  ))}
                </SelectContent>
              </ShadcnSelect>
            </div>
            {initialTransaction.target_goal_id || initialTransaction.source_goal_id ? (
              <div className="space-y-1.5">
                <Label>Alokasi Tabungan</Label>
                <ShadcnSelect
                  value={
                    initialTransaction.source_goal_id ? sourceGoalId : targetGoalId
                  }
                  onValueChange={(v) => {
                    if (initialTransaction.source_goal_id) setSourceGoalId(v);
                    else setTargetGoalId(v);
                  }}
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
            ) : null}
          </div>
        ) : null}

        {/* EXPENSE FIELDS */}
        {!isSpecialEdit && tab === "expense" ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <Label>Sumber Dana (Freespace / Tabungan)</Label>
                <ShadcnSelect
                  value={sourceAccountId}
                  onValueChange={setSourceAccountId}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih sumber dana" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectLabel>Wadah Freespace (Belanja)</SelectLabel>
                      {freespaceAccounts.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                    <SelectGroup>
                      <SelectLabel>Wadah Tabungan (Otomatis potong tabungan)</SelectLabel>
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
                  searchPlaceholder="Cari kategori pengeluaran..."
                  ariaLabel="Kategori Pengeluaran"
                />
              </div>
            </div>

            {isExpenseFromSaving ? (
              <div className="rounded-xl border border-[var(--saving-fill)]/40 bg-[var(--saving-tint)] p-3.5 space-y-2.5">
                <p className="text-xs font-medium text-[var(--saving-text)]">
                  Belanja dari Tabungan: otomatis tercatat sebagai pengeluaran sekaligus memotong alokasi tabungan.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Alokasi yang Dipakai</Label>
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
              </div>
            ) : null}
          </>
        ) : null}

        {/* INCOME FIELDS */}
        {!isSpecialEdit && tab === "income" ? (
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
                searchPlaceholder="Cari kategori pendapatan..."
                ariaLabel="Kategori Pendapatan"
              />
            </div>
          </div>
        ) : null}

        {/* SAVING DEPOSIT FIELDS */}
        {!isSpecialEdit && tab === "saving" ? (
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

        {/* MOVE FIELDS: 3 Modes with live source/target balances */}
        {!isSpecialEdit && tab === "move" ? (
          moveMode === "transfer_fs" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/40 p-3 space-y-2">
                <Label>Sumber (Wadah Freespace)</Label>
                <ShadcnSelect
                  value={sourceAccountId}
                  onValueChange={setSourceAccountId}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih wadah asal" />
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

              <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/40 p-3 space-y-2">
                <Label>Tujuan (Wadah Freespace)</Label>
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Sumber Tabungan */}
              <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/40 p-3.5 space-y-3">
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  Sumber Tabungan
                </p>
                <div className="space-y-1.5">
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
                <div className="space-y-1.5">
                  <Label>Alokasi Tabungan Asal</Label>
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

              {/* Tujuan Tabungan */}
              <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/40 p-3.5 space-y-3">
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  Tujuan Tabungan
                </p>
                <div className="space-y-1.5">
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
                <div className="space-y-1.5">
                  <Label>Alokasi Tabungan Tujuan</Label>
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
            /* withdraw_sv: Tabungan ke Freespace (Ambil Tabungan) */
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/40 p-3.5 space-y-3">
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  Sumber Tabungan
                </p>
                <div className="space-y-1.5">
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
                <div className="space-y-1.5">
                  <Label>Alokasi Tabungan Asal</Label>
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

              <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/40 p-3.5 space-y-3">
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  Tujuan Freespace
                </p>
                <div className="space-y-1.5">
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
                <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                  Dana akan dipindahkan dari tabungan ke Freespace siap pakai
                  tanpa dihitung sebagai pendapatan atau pengeluaran.
                </p>
              </div>
            </div>
          )
        ) : null}

        {/* Description & Pelaku */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
          <div className="sm:col-span-7 space-y-1.5">
            <Label htmlFor="tx-desc">Deskripsi</Label>
            <Input
              id="tx-desc"
              required
              placeholder="Contoh: Belanja sayur mingguan"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="sm:col-span-5 space-y-1.5">
            <Label>Pelaku Transaksi</Label>
            <ShadcnSelect value={actorValue} onValueChange={setActorValue}>
              <SelectTrigger>
                <SelectValue placeholder="Pilih pelaku" />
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
          <div className="space-y-1.5">
            <Label htmlFor="tx-gold-grams">Berat Emas (gram)</Label>
            <Input
              id="tx-gold-grams"
              type="number"
              step="0.01"
              min={0}
              placeholder="Contoh: 1 atau 0.5"
              value={goldGrams}
              onChange={(e) => setGoldGrams(e.target.value)}
              className="tabular-nums"
            />
          </div>
        ) : null}

        <div className="space-y-1.5">
          <Label htmlFor="tx-notes">Catatan (Opsional)</Label>
          <Input
            id="tx-notes"
            placeholder="Keterangan tambahan jika perlu"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        {isInsufficientBalance ? (
          <div
            role="alert"
            className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-tint)] p-3 text-xs text-[var(--danger-text)] flex items-start gap-2"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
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

        <div className="pt-2 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" disabled={saving || isInsufficientBalance}>
            {saving
              ? "Menyimpan..."
              : isEdit
                ? "Simpan Perubahan"
                : "Simpan Transaksi"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
