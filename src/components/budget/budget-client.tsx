"use client";

import * as React from "react";
import {
  MdAdd,
  MdArchive,
  MdEdit,
  MdRestore,
  MdSave,
} from "react-icons/md";
import { createClient } from "@/lib/supabase/client";
import {
  markLedgerMutated,
  markPageSynced,
  needsLedgerSync,
  subscribeLedgerMutations,
} from "@/lib/mutation-sync";
import { cn, formatIDR, MONTHS_ID } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, Input, Label } from "@/components/ui/primitives";
import { Progress } from "@/components/ui/progress";
import { CurrencyInput } from "@/components/ui/currency-input";
import {
  ShadcnSelect,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Modal } from "@/components/ui/modal";
import { useE2eeLedger } from "@/components/crypto/e2ee-ledger-provider";
import type { CategoryItem, CategoryType } from "@/types/database";

interface BudgetClientProps {
  householdId: string;
  initialCategories: CategoryItem[];
  initialArchivedCategories?: CategoryItem[];
  initialYear: number;
  initialMonth: number;
}

export function BudgetClient({
  householdId,
  initialCategories,
  initialArchivedCategories = [],
  initialYear,
  initialMonth,
}: BudgetClientProps) {
  const ledger = useE2eeLedger();
  const useClientLedger = Boolean(ledger?.enabled && ledger.ready);
  const [year, setYear] = React.useState(initialYear);
  const [month, setMonth] = React.useState(initialMonth);
  const [serverCategories, setCategories] = React.useState<CategoryItem[]>(initialCategories);
  const categories = React.useMemo(
    () =>
      useClientLedger && ledger
        ? ledger.getCategoriesForMonth(year, month)
        : serverCategories,
    [useClientLedger, ledger, serverCategories, year, month]
  );
  const [archivedCategories, setArchivedCategories] = React.useState<CategoryItem[]>(
    initialArchivedCategories
  );
  const [draftBudgets, setDraftBudgets] = React.useState<Record<string, string>>({});
  const [addOpen, setAddOpen] = React.useState(false);
  const [archiveOpen, setArchiveOpen] = React.useState(false);
  const [editingCat, setEditingCat] = React.useState<CategoryItem | null>(null);

  const [newName, setNewName] = React.useState("");
  const [newType, setNewType] = React.useState<CategoryType>("expense");
  const [newBudget, setNewBudget] = React.useState("0");
  const [savingId, setSavingId] = React.useState<string | null>(null);

  const reload = React.useCallback(
    async (y = year, m = month) => {
      const supabase = createClient();
      const [{ data }, { data: archivedData }] = await Promise.all([
        supabase.rpc("get_category_budget_summary", {
          p_household_id: householdId,
          p_year: y,
          p_month: m,
        }),
        supabase
          .from("categories")
          .select("id, name, type, monthly_budget, is_system")
          .eq("household_id", householdId)
          .eq("is_archived", true)
          .order("name", { ascending: true }),
      ]);
      markPageSynced("budget");
      if (data) setCategories(data as CategoryItem[]);
      if (archivedData) setArchivedCategories(archivedData as CategoryItem[]);
    },
    [householdId, year, month]
  );

  const [prevInitialCategories, setPrevInitialCategories] =
    React.useState(initialCategories);
  if (prevInitialCategories !== initialCategories) {
    setPrevInitialCategories(initialCategories);
    if (year === initialYear && month === initialMonth) {
      setCategories(initialCategories);
    }
  }

  const [prevInitialArchived, setPrevInitialArchived] = React.useState(
    initialArchivedCategories
  );
  if (prevInitialArchived !== initialArchivedCategories) {
    setPrevInitialArchived(initialArchivedCategories);
    setArchivedCategories(initialArchivedCategories);
  }

  const prevSyncedCategoriesRef = React.useRef(initialCategories);
  React.useEffect(() => {
    if (prevSyncedCategoriesRef.current === initialCategories) return;
    prevSyncedCategoriesRef.current = initialCategories;
    if (year === initialYear && month === initialMonth) {
      markPageSynced("budget");
    }
  }, [year, month, initialYear, initialMonth, initialCategories]);

  React.useEffect(() => {
    if (!needsLedgerSync("budget")) return;
    markPageSynced("budget");
    void Promise.resolve().then(() => {
      void reload();
    });
  }, [reload]);

  React.useEffect(() => {
    return subscribeLedgerMutations(() => {
      if (year !== initialYear || month !== initialMonth) {
        void reload(year, month);
      }
    });
  }, [reload, year, month, initialYear, initialMonth]);

  const handleSaveBudget = async (cat: CategoryItem) => {
    const raw = draftBudgets[cat.id];
    if (raw === undefined) return;
    const val = Math.max(0, parseInt(raw || "0", 10) || 0);
    setSavingId(cat.id);
    const supabase = createClient();
    await supabase
      .from("categories")
      .update({ monthly_budget: val })
      .eq("id", cat.id);
    setSavingId(null);
    setDraftBudgets((prev) => {
      const next = { ...prev };
      delete next[cat.id];
      return next;
    });
    markLedgerMutated();
    reload();
  };

  const openCreateModal = () => {
    setEditingCat(null);
    setNewName("");
    setNewType("expense");
    setNewBudget("0");
    setAddOpen(true);
  };

  const openEditModal = (cat: CategoryItem) => {
    setEditingCat(cat);
    setNewName(cat.name);
    setNewType(cat.type);
    setNewBudget(String(cat.monthly_budget));
    setAddOpen(true);
  };

  const handleSaveCategoryModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setSavingId("modal");
    const supabase = createClient();
    const payload = {
      name: newName.trim(),
      type: newType,
      monthly_budget:
        newType === "expense" ? Math.max(0, parseInt(newBudget || "0", 10) || 0) : 0,
    };

    if (editingCat) {
      await supabase.from("categories").update(payload).eq("id", editingCat.id);
    } else {
      await supabase.from("categories").insert({ household_id: householdId, ...payload });
    }
    setSavingId(null);
    setEditingCat(null);
    setNewName("");
    setNewBudget("0");
    setAddOpen(false);
    markLedgerMutated();
    reload();
  };

  const handleArchiveCategory = async (cat: CategoryItem) => {
    if (cat.is_system) return;
    if (!window.confirm(`Arsipkan kategori "${cat.name}"? (Riwayat transaksi lama tetap aman)`)) {
      return;
    }
    setSavingId(cat.id);
    const supabase = createClient();
    await supabase.from("categories").update({ is_archived: true }).eq("id", cat.id);
    setSavingId(null);
    setAddOpen(false);
    setEditingCat(null);
    markLedgerMutated();
    reload();
  };

  const handleRestoreCategory = async (cat: CategoryItem) => {
    setSavingId(cat.id);
    const supabase = createClient();
    await supabase.from("categories").update({ is_archived: false }).eq("id", cat.id);
    setSavingId(null);
    markLedgerMutated();
    reload();
  };

  const expenseCats = categories.filter((c) => c.type === "expense");
  const incomeCats = categories.filter((c) => c.type === "income");
  const totalBudget = expenseCats.reduce((s, c) => s + c.monthly_budget, 0);
  const totalSpent = expenseCats.reduce((s, c) => s + (c.spent ?? 0), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Budget & Kategori
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Atur batas pengeluaran bulanan per kategori untuk {MONTHS_ID[month - 1]} {year}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ShadcnSelect
            value={String(month)}
            onValueChange={(v) => {
              const m = Number(v);
              setMonth(m);
              reload(year, m);
            }}
          >
            <SelectTrigger aria-label="Pilih bulan budget" className="w-[128px] h-9 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MONTHS_ID.map((mName, idx) => (
                <SelectItem key={mName} value={String(idx + 1)}>
                  {mName}
                </SelectItem>
              ))}
            </SelectContent>
          </ShadcnSelect>
          <ShadcnSelect
            value={String(year)}
            onValueChange={(v) => {
              const y = Number(v);
              setYear(y);
              reload(y, month);
            }}
          >
            <SelectTrigger aria-label="Pilih tahun budget" className="w-[90px] h-9 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[2024, 2025, 2026, 2027].map((y) => (
                <SelectItem key={y} value={String(y)}>
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </ShadcnSelect>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setArchiveOpen(true)}
          >
            <MdArchive className="h-4 w-4" aria-hidden="true" />
            Arsip
            {archivedCategories.length > 0 ? (
              <span className="ml-0.5 rounded-full bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-bold tabular-nums privacy-keep">
                {archivedCategories.length}
              </span>
            ) : null}
          </Button>
          <Button type="button" size="sm" onClick={openCreateModal}>
            <MdAdd className="h-4 w-4" aria-hidden="true" />
            Tambah Kategori
          </Button>
        </div>
      </div>

      {/* Compact Expense Budget Table */}
      <Card>
        <CardHeader className="py-3.5 px-4 sm:px-5 flex-row items-center justify-between gap-2 space-y-0 border-b border-[var(--border-default)]">
          <div>
            <CardTitle>Kategori Pengeluaran ({expenseCats.length})</CardTitle>
            <CardDescription>
              Terpakai {formatIDR(totalSpent)} dari budget {formatIDR(totalBudget)}
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="divide-y divide-[var(--border-default)]">
            {expenseCats.map((cat) => {
              const spent = cat.spent ?? 0;
              const budget = cat.monthly_budget;
              const remaining = budget - spent;
              const pct = budget > 0 ? Math.min(100, Math.round((spent / budget) * 100)) : 0;
              const isOver = budget > 0 && spent > budget;
              const editedVal = draftBudgets[cat.id];
              const isDirty = editedVal !== undefined && Number(editedVal) !== budget;

              return (
                <div
                  key={cat.id}
                  className="px-4 sm:px-5 py-2.5 flex flex-col md:flex-row md:items-center justify-between gap-2.5 hover:bg-[var(--bg-subtle)]/35 transition-colors"
                >
                  <div className="min-w-0 flex-1 grid grid-cols-1 md:grid-cols-12 gap-2 md:items-center">
                    <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                      <span className="font-medium text-xs sm:text-sm text-[var(--text-primary)] truncate privacy-blur">
                        {cat.name}
                      </span>
                      {isOver ? (
                        <Badge variant="danger" className="text-[10px] shrink-0">
                          Over
                        </Badge>
                      ) : null}
                    </div>

                    <div className="md:col-span-5 space-y-1">
                      <Progress
                        value={pct}
                        className="h-1.5"
                        indicatorClassName={cn(
                          isOver
                            ? "bg-[var(--danger-fill)]"
                            : pct >= 80
                              ? "bg-[var(--saving-fill)]"
                              : "bg-[var(--accent-fill)]"
                        )}
                      />
                      <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
                        <span>Terpakai {formatIDR(spent)}</span>
                        <span className={cn(isOver && "text-[var(--danger-text)] font-medium")}>
                          {budget > 0
                            ? isOver
                              ? `Over ${formatIDR(Math.abs(remaining))}`
                              : `Sisa ${formatIDR(remaining)}`
                            : "Non-rutin"}
                        </span>
                      </div>
                    </div>

                    <div className="md:col-span-3 flex items-center justify-end gap-1.5">
                      <CurrencyInput
                        aria-label={`Budget bulanan ${cat.name}`}
                        value={editedVal ?? String(budget)}
                        onValueChange={(val) =>
                          setDraftBudgets((prev) => ({
                            ...prev,
                            [cat.id]: val,
                          }))
                        }
                        className="h-8 w-full md:w-36 text-xs"
                      />
                      {isDirty ? (
                        <Button
                          type="button"
                          size="sm"
                          disabled={savingId === cat.id}
                          onClick={() => handleSaveBudget(cat)}
                          className="h-8 px-2.5 shrink-0"
                        >
                          <MdSave className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      ) : null}
                      {!cat.is_system ? (
                        <button
                          type="button"
                          onClick={() => openEditModal(cat)}
                          aria-label={`Ubah kategori ${cat.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] shrink-0"
                        >
                          <MdEdit className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Compact Income Categories */}
      <Card>
        <CardHeader className="py-3.5 px-4 sm:px-5 border-b border-[var(--border-default)]">
          <CardTitle>Kategori Pendapatan ({incomeCats.length})</CardTitle>
          <CardDescription>
            Realisasi pemasukan {MONTHS_ID[month - 1]} {year}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {incomeCats.map((cat) => (
            <div
              key={cat.id}
              className="rounded-xl border border-[var(--border-default)] px-3 py-2 flex items-center justify-between gap-2"
            >
              <span className="text-xs font-medium text-[var(--text-primary)] truncate privacy-blur">
                {cat.name}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-xs font-semibold text-[var(--accent-text)] tabular-nums">
                  {formatIDR(cat.spent ?? 0)}
                </span>
                {!cat.is_system ? (
                  <button
                    type="button"
                    onClick={() => openEditModal(cat)}
                    aria-label={`Ubah kategori ${cat.name}`}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                  >
                    <MdEdit className="h-3 w-3" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={editingCat ? `Ubah Kategori: ${editingCat.name}` : "Tambah Kategori"}
      >
        <form onSubmit={handleSaveCategoryModal} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="cat-name">Nama Kategori</Label>
            <Input
              id="cat-name"
              required
              placeholder="Contoh: Olahraga / Bonus Proyek"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Jenis</Label>
              <ShadcnSelect
                value={newType}
                onValueChange={(v) => setNewType(v as CategoryType)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="expense">Pengeluaran</SelectItem>
                  <SelectItem value="income">Pendapatan</SelectItem>
                </SelectContent>
              </ShadcnSelect>
            </div>
            {newType === "expense" ? (
              <div className="space-y-1.5">
                <Label htmlFor="cat-budget">Budget Bulanan</Label>
                <CurrencyInput
                  id="cat-budget"
                  value={newBudget}
                  onValueChange={setNewBudget}
                />
              </div>
            ) : null}
          </div>
          <div className="flex items-center justify-between gap-2 pt-2">
            {editingCat && !editingCat.is_system ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => handleArchiveCategory(editingCat)}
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
              <Button type="submit" disabled={savingId === "modal"}>
                {editingCat ? "Simpan Perubahan" : "Simpan Kategori"}
              </Button>
            </div>
          </div>
        </form>
      </Modal>  

      <Modal
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        centered
        title="Arsip Kategori & Budget"
        description="Kategori yang diarsipkan tidak muncul di form pencatatan baru, namun riwayat transaksi lamanya tetap aman. Anda bisa mengaktifkannya kembali kapan saja."
        className="sm:max-w-lg"
      >
        {archivedCategories.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-default)] p-6 text-center text-xs text-[var(--text-muted)]">
            Belum ada kategori yang diarsipkan.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-default)] rounded-xl border border-[var(--border-default)] overflow-hidden">
            {archivedCategories.map((cat) => (
              <div
                key={cat.id}
                className="flex items-center justify-between gap-3 px-3.5 py-3 bg-[var(--bg-surface)]"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-medium text-[var(--text-primary)] truncate privacy-blur">
                      {cat.name}
                    </span>
                    <Badge variant={cat.type === "income" ? "income" : "expense"}>
                      {cat.type === "income" ? "Pendapatan" : "Pengeluaran"}
                    </Badge>
                  </div>
                  {cat.type === "expense" ? (
                    <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                      Budget terakhir:{" "}
                      {cat.monthly_budget > 0
                        ? formatIDR(cat.monthly_budget)
                        : "Non-rutin (Rp 0)"}
                    </p>
                  ) : null}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={savingId === cat.id}
                  onClick={() => handleRestoreCategory(cat)}
                  className="shrink-0"
                >
                  <MdRestore className="h-3.5 w-3.5" aria-hidden="true" />
                  {savingId === cat.id ? "Memulihkan..." : "Aktifkan Lagi"}
                </Button>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
