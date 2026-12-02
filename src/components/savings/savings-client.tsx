"use client";

import * as React from "react";
import {
  Archive,
  ArrowLeftRight,
  CheckCircle2,
  Circle,
  Pencil,
  PiggyBank,
  Plus,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { markLedgerMutated, markPageSynced, needsLedgerSync } from "@/lib/mutation-sync";
import { estimateMonthsRemaining, formatGrams, formatIDR } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, Input, Label } from "@/components/ui/primitives";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Modal } from "@/components/ui/modal";
import {
  QuickAddModal,
  type QuickAddTab,
} from "@/components/transactions/quick-add-modal";
import type {
  AccountWithBalance,
  CategoryItem,
  GoalWithBalance,
  HouseholdMember,
} from "@/types/database";

interface MatrixRow {
  goal_id: string;
  goal_name: string;
  account_id: string;
  account_name: string;
  amount: number;
}

interface SavingsClientProps {
  householdId: string;
  currentMember: HouseholdMember | null;
  members: HouseholdMember[];
  initialGoals: GoalWithBalance[];
  initialMatrix: MatrixRow[];
  accounts: AccountWithBalance[];
  categories: CategoryItem[];
  goldGramsByGoalAccount?: Record<string, number>;
}

export function SavingsClient({
  householdId,
  currentMember,
  members,
  initialGoals,
  initialMatrix,
  accounts,
  categories,
  goldGramsByGoalAccount = {},
}: SavingsClientProps) {
  const [goals, setGoals] = React.useState<GoalWithBalance[]>(initialGoals);
  const [matrix, setMatrix] = React.useState<MatrixRow[]>(initialMatrix);
  const [goalModalOpen, setGoalModalOpen] = React.useState(false);
  const [editingGoal, setEditingGoal] = React.useState<GoalWithBalance | null>(null);
  const [quickOpen, setQuickOpen] = React.useState(false);
  const [quickTab, setQuickTab] = React.useState<QuickAddTab>("saving");

  const [goalName, setGoalName] = React.useState("");
  const [targetAmount, setTargetAmount] = React.useState("");
  const [monthlyTarget, setMonthlyTarget] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const reloadAll = React.useCallback(async () => {
    const supabase = createClient();
    const [{ data: g }, { data: m }] = await Promise.all([
      supabase.rpc("get_goal_balances", { p_household_id: householdId }),
      supabase.rpc("get_goal_account_matrix", { p_household_id: householdId }),
    ]);
    markPageSynced("tabungan");
    if (g) setGoals(g as GoalWithBalance[]);
    if (m) setMatrix(m as MatrixRow[]);
  }, [householdId]);

  const [prevInitialGoals, setPrevInitialGoals] = React.useState(initialGoals);
  const [prevInitialMatrix, setPrevInitialMatrix] = React.useState(initialMatrix);
  if (prevInitialGoals !== initialGoals || prevInitialMatrix !== initialMatrix) {
    setPrevInitialGoals(initialGoals);
    setPrevInitialMatrix(initialMatrix);
    setGoals(initialGoals);
    setMatrix(initialMatrix);
  }

  const prevSyncedGoalsRef = React.useRef(initialGoals);
  const prevSyncedMatrixRef = React.useRef(initialMatrix);
  React.useEffect(() => {
    if (
      prevSyncedGoalsRef.current === initialGoals &&
      prevSyncedMatrixRef.current === initialMatrix
    ) {
      return;
    }
    prevSyncedGoalsRef.current = initialGoals;
    prevSyncedMatrixRef.current = initialMatrix;
    markPageSynced("tabungan");
  }, [initialGoals, initialMatrix]);

  React.useEffect(() => {
    if (!needsLedgerSync("tabungan")) return;
    markPageSynced("tabungan");
    void Promise.resolve().then(() => {
      void reloadAll();
    });
  }, [reloadAll]);

  const openCreateModal = () => {
    setEditingGoal(null);
    setGoalName("");
    setTargetAmount("");
    setMonthlyTarget("");
    setGoalModalOpen(true);
  };

  const openEditModal = (g: GoalWithBalance) => {
    setEditingGoal(g);
    setGoalName(g.name);
    setTargetAmount(String(g.target_amount));
    setMonthlyTarget(String(g.monthly_target));
    setGoalModalOpen(true);
  };

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalName.trim()) return;
    setSaving(true);
    const supabase = createClient();
    const payload = {
      name: goalName.trim(),
      target_amount: Math.max(0, parseInt(targetAmount || "0", 10) || 0),
      monthly_target: Math.max(0, parseInt(monthlyTarget || "0", 10) || 0),
    };

    const { error } = editingGoal
      ? await supabase
          .from("saving_goals")
          .update(payload)
          .eq("id", editingGoal.id)
      : await supabase
          .from("saving_goals")
          .insert({ household_id: householdId, ...payload });

    setSaving(false);
    if (!error) {
      setGoalModalOpen(false);
      setEditingGoal(null);
      markLedgerMutated();
      reloadAll();
    }
  };

  const handleArchiveGoal = async (g: GoalWithBalance) => {
    const warn =
      g.current_amount > 0
        ? `Alokasi "${g.name}" masih memiliki saldo ${formatIDR(g.current_amount)}. Arsipkan alokasi ini?`
        : `Arsipkan alokasi "${g.name}"? (Riwayat transaksi lama tetap tersimpan)`;
    if (!window.confirm(warn)) return;
    setSaving(true);
    const supabase = createClient();
    await supabase.from("saving_goals").update({ is_archived: true }).eq("id", g.id);
    setSaving(false);
    setGoalModalOpen(false);
    setEditingGoal(null);
    markLedgerMutated();
    reloadAll();
  };

  const totalGoalSaved = goals.reduce((s, g) => s + g.current_amount, 0);
  const totalGoalTarget = goals.reduce((s, g) => s + g.target_amount, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Tabungan & Alokasi Target
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Pantau dan ubah target tabungan, ceklis nabung bulanan, serta posisi wadah penyimpanan.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setQuickTab("move");
              setQuickOpen(true);
            }}
          >
            <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
            Tukar Alokasi
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setQuickTab("saving");
              setQuickOpen(true);
            }}
          >
            <PiggyBank className="h-4 w-4" aria-hidden="true" />
            Setor Tabungan
          </Button>
          <Button type="button" size="sm" onClick={openCreateModal}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Tambah Alokasi
          </Button>
        </div>
      </div>

      {/* Compact Table / List View */}
      <Card>
        <CardHeader className="py-3.5 px-4 sm:px-5 flex-row items-center justify-between gap-2 space-y-0 border-b border-[var(--border-default)]">
          <CardTitle>Daftar Alokasi ({goals.length})</CardTitle>
          <div className="text-xs text-[var(--text-muted)] tabular-nums">
            Total:{" "}
            <strong className="font-display text-sm text-[var(--saving-text)]">
              {formatIDR(totalGoalSaved)}
            </strong>
            {totalGoalTarget > 0 ? ` / ${formatIDR(totalGoalTarget, true)}` : ""}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {goals.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                Belum ada alokasi tabungan
              </p>
              <Button type="button" size="sm" onClick={openCreateModal}>
                Tambah Alokasi Pertama
              </Button>
            </div>
          ) : (
            <>
              {/* Desktop & iPad Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border-default)] bg-[var(--bg-subtle)]/50 text-xs font-medium text-[var(--text-secondary)]">
                      <th className="py-2.5 px-4">Alokasi & Lokasi Wadah</th>
                      <th className="py-2.5 px-4">Progress Target</th>
                      <th className="py-2.5 px-4 text-right">Terkumpul</th>
                      <th className="py-2.5 px-4 text-right">Target / Bln</th>
                      <th className="py-2.5 px-4">Status Bln Ini</th>
                      <th className="py-2.5 px-4 text-right">Ubah</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-default)] text-xs">
                    {goals.map((g) => {
                      const pct =
                        g.target_amount > 0
                          ? Math.min(100, Math.round((g.current_amount / g.target_amount) * 100))
                          : 0;
                      const locations = matrix.filter((m) => m.goal_id === g.id);

                      return (
                        <tr
                          key={g.id}
                          className="hover:bg-[var(--bg-subtle)]/35 transition-colors align-top"
                        >
                          <td className="py-3 px-4">
                            <p className="font-semibold text-sm text-[var(--text-primary)] privacy-blur">
                              {g.name}
                            </p>
                            {locations.length > 0 ? (
                              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[var(--text-muted)]">
                                {locations.map((loc) => {
                                  const grams =
                                    goldGramsByGoalAccount[
                                      `${loc.goal_id}:${loc.account_id}`
                                    ] ?? 0;
                                  return (
                                    <span
                                      key={`${loc.goal_id}-${loc.account_id}`}
                                      className="inline-flex items-center gap-1 tabular-nums"
                                    >
                                      <span>{loc.account_name}:</span>
                                      <strong className="text-[var(--text-secondary)]">
                                        {formatIDR(loc.amount, true)}
                                      </strong>
                                      {grams > 0 ? (
                                        <Badge variant="saving" className="text-[10px] py-0">
                                          {formatGrams(grams)}
                                        </Badge>
                                      ) : null}
                                    </span>
                                  );
                                })}
                              </div>
                            ) : null}
                          </td>
                          <td className="py-3 px-4 min-w-[170px]">
                            <div className="flex items-center justify-between mb-1 tabular-nums">
                              <span className="font-medium text-[var(--accent-text)]">
                                {pct}%
                              </span>
                              <span className="text-[11px] text-[var(--text-muted)]">
                                {estimateMonthsRemaining(
                                  g.current_amount,
                                  g.target_amount,
                                  g.monthly_target
                                )}
                              </span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[var(--accent-fill)]"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <p className="mt-1 text-[11px] text-[var(--text-muted)] tabular-nums">
                              Target {formatIDR(g.target_amount)}
                            </p>
                          </td>
                          <td className="py-3 px-4 text-right font-display text-sm font-bold text-[var(--text-primary)] tabular-nums whitespace-nowrap">
                            {formatIDR(g.current_amount)}
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
                            <p className="font-medium text-[var(--text-primary)]">
                              {formatIDR(g.monthly_target)}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              Masuk: {formatIDR(g.saved_this_month, true)}
                            </p>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            {g.is_saved_this_month ? (
                              <Badge variant="income" className="gap-1">
                                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                Sudah nabung
                              </Badge>
                            ) : (
                              <Badge variant="neutral" className="gap-1">
                                <Circle className="h-3 w-3" aria-hidden="true" />
                                Belum target
                              </Badge>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => openEditModal(g)}
                              aria-label={`Ubah alokasi ${g.name}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Compact List */}
              <div className="md:hidden divide-y divide-[var(--border-default)]">
                {goals.map((g) => {
                  const pct =
                    g.target_amount > 0
                      ? Math.min(100, Math.round((g.current_amount / g.target_amount) * 100))
                      : 0;
                  const locations = matrix.filter((m) => m.goal_id === g.id);
                  return (
                    <div key={g.id} className="p-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-sm text-[var(--text-primary)] privacy-blur">
                              {g.name}
                            </span>
                            {g.is_saved_this_month ? (
                              <Badge variant="income" className="text-[10px]">
                                Sudah nabung
                              </Badge>
                            ) : null}
                          </div>
                          <p className="font-display text-base font-bold text-[var(--text-primary)] tabular-nums mt-0.5">
                            {formatIDR(g.current_amount)}{" "}
                            <span className="text-xs font-normal text-[var(--text-muted)]">
                              / {formatIDR(g.target_amount, true)} ({pct}%)
                            </span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openEditModal(g)}
                          aria-label={`Ubah alokasi ${g.name}`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="h-2 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--accent-fill)]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      {locations.length > 0 ? (
                        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[var(--text-muted)]">
                          {locations.map((loc) => {
                            const grams =
                              goldGramsByGoalAccount[`${loc.goal_id}:${loc.account_id}`] ?? 0;
                            return (
                              <span
                                key={`${loc.goal_id}-${loc.account_id}`}
                                className="inline-flex items-center gap-1 tabular-nums"
                              >
                                {loc.account_name}: {formatIDR(loc.amount, true)}
                                {grams > 0 ? ` (${formatGrams(grams)})` : ""}
                              </span>
                            );
                          })}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Modal
        open={goalModalOpen}
        onClose={() => setGoalModalOpen(false)}
        title={editingGoal ? `Ubah Alokasi: ${editingGoal.name}` : "Tambah Alokasi Tabungan"}
        description="Semua anggota rumah tangga dapat menyesuaikan nama, target akhir, dan target bulanan."
      >
        <form onSubmit={handleSaveGoal} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="g-name">Nama Alokasi</Label>
            <Input
              id="g-name"
              required
              placeholder="Contoh: Dana Pendidikan / Haji / Mobil"
              value={goalName}
              onChange={(e) => setGoalName(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="g-target">Target Akhir</Label>
              <CurrencyInput
                id="g-target"
                placeholder="50.000.000"
                value={targetAmount}
                onValueChange={setTargetAmount}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="g-monthly">Target Nabung/Bulan</Label>
              <CurrencyInput
                id="g-monthly"
                placeholder="1.000.000"
                value={monthlyTarget}
                onValueChange={setMonthlyTarget}
              />
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 pt-2">
            {editingGoal ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => handleArchiveGoal(editingGoal)}
                className="text-[var(--danger-text)] hover:bg-[var(--danger-tint)]"
              >
                <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                Arsipkan
              </Button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setGoalModalOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Menyimpan..." : editingGoal ? "Simpan Perubahan" : "Simpan Alokasi"}
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      <QuickAddModal
        open={quickOpen}
        onClose={() => setQuickOpen(false)}
        defaultTab={quickTab}
        householdId={householdId}
        currentMember={currentMember}
        members={members}
        accounts={accounts}
        goals={goals}
        categories={categories}
        onSaved={reloadAll}
      />
    </div>
  );
}
