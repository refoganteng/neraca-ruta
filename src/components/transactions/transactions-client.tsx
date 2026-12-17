"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  MdAdd,
  MdAutoAwesome,
  MdChevronLeft,
  MdChevronRight,
  MdDeleteOutline,
  MdEdit,
  MdNorthEast,
  MdSavings,
  MdSearch,
  MdSouthWest,
} from "react-icons/md";
import { createClient } from "@/lib/supabase/client";
import {
  markLedgerMutated,
  subscribeLedgerMutations,
} from "@/lib/mutation-sync";
import {
  cn,
  formatDateID,
  formatIDR,
  getJakartaDateParts,
  MONTHS_ID,
  TX_TYPE_LABELS,
} from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge, Input, Skeleton } from "@/components/ui/primitives";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DateFilterInput } from "@/components/ui/date-filter-input";
import {
  ShadcnSelect,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { QuickAddModal } from "@/components/transactions/quick-add-modal";
import {
  DecryptedText,
  useHouseholdCrypto,
} from "@/components/crypto/crypto-provider";
import { useE2eeLedger } from "@/components/crypto/e2ee-ledger-provider";
import type {
  AccountWithBalance,
  CategoryItem,
  GoalWithBalance,
  HouseholdMember,
  TransactionRow,
} from "@/types/database";

const PAGE_SIZES = [10, 20, 50, 100] as const;

type CategoryTab = "all" | "income" | "expense" | "saving" | "move";
type RangeChip = "1m" | "3m" | "1y" | "all";

function computeRangeStart(chip: RangeChip): string | null {
  if (chip === "all") return null;
  const { year, month, day } = getJakartaDateParts();
  if (chip === "1m") {
    return `${year}-${String(month).padStart(2, "0")}-01`;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  if (chip === "3m") d.setUTCMonth(d.getUTCMonth() - 3);
  else if (chip === "1y") d.setUTCFullYear(d.getUTCFullYear() - 1);
  return d.toISOString().slice(0, 10);
}

interface TransactionsClientProps {
  householdId: string;
  currentMember: HouseholdMember | null;
  members: HouseholdMember[];
  accounts: AccountWithBalance[];
  goals: GoalWithBalance[];
  categories: CategoryItem[];
  openAddInitially?: boolean;
}

export function TransactionsClient({
  householdId,
  currentMember,
  members,
  accounts,
  goals,
  categories,
  openAddInitially = false,
}: TransactionsClientProps) {
  const router = useRouter();
  const { passphrase, decryptAmount } = useHouseholdCrypto();
  const ledger = useE2eeLedger();
  const liveAccounts = ledger?.enabled && ledger.ready ? ledger.accounts : accounts;
  const liveGoals = ledger?.enabled && ledger.ready ? ledger.goals : goals;
  const [rows, setRows] = React.useState<TransactionRow[]>([]);
  const [totalCount, setTotalCount] = React.useState(0);
  const [totals, setTotals] = React.useState({
    income: 0,
    incomeCount: 0,
    expense: 0,
    expenseCount: 0,
    saving: 0,
    savingCount: 0,
  });
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState<number>(20);

  const [activeTab, setActiveTab] = React.useState<CategoryTab>("all");
  const [rangeChip, setRangeChip] = React.useState<RangeChip>("1m");

  const [search, setSearch] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [accountFilter, setAccountFilter] = React.useState("all");
  const [categoryFilter, setCategoryFilter] = React.useState("all");
  const [goalFilter, setGoalFilter] = React.useState("all");
  const [actorFilter, setActorFilter] = React.useState("all");
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");

  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [quickOpen, setQuickOpen] = React.useState(openAddInitially);
  const [editingTx, setEditingTx] = React.useState<TransactionRow | null>(null);
  const [reloadTick, setReloadTick] = React.useState(0);

  React.useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [search]);

  React.useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const supabase = createClient();
        const from = (page - 1) * pageSize;
        const to = from + pageSize - 1;

        let query = supabase
          .from("transactions")
          .select(
            `id, date, type, amount, amount_enc, description, notes, actor, actor_member_id,
             category_id, source_account_id, target_account_id, source_goal_id, target_goal_id, saving_usage_status,
             category:categories(name),
             source_account:accounts!transactions_source_account_id_fkey(name),
             target_account:accounts!transactions_target_account_id_fkey(name),
             source_goal:saving_goals!transactions_source_goal_id_fkey(name),
             target_goal:saving_goals!transactions_target_goal_id_fkey(name),
             actor_member:household_members(display_name, family_role)`,
            { count: "exact" }
          )
          .eq("household_id", householdId)
          .order("date", { ascending: false })
          .order("created_at", { ascending: false })
          .range(from, to);

        if (activeTab === "income") {
          query = query.eq("type", "income");
        } else if (activeTab === "expense") {
          query = query.in("type", ["expense", "expense_from_saving"]);
        } else if (activeTab === "saving") {
          query = query.in("type", ["saving_deposit", "reallocate", "investment_return"]);
        } else if (activeTab === "move") {
          query = query.in("type", ["transfer", "opening_balance", "balance_adjustment"]);
        }

        let summaryQuery = supabase
          .from("transactions")
          .select("type, amount, amount_enc")
          .eq("household_id", householdId)
          .in("type", ["income", "expense", "expense_from_saving", "saving_deposit"]);

        if (accountFilter !== "all") {
          query = query.or(
            `source_account_id.eq.${accountFilter},target_account_id.eq.${accountFilter}`
          );
          summaryQuery = summaryQuery.or(
            `source_account_id.eq.${accountFilter},target_account_id.eq.${accountFilter}`
          );
        }
        if (categoryFilter !== "all") {
          query = query.eq("category_id", categoryFilter);
          summaryQuery = summaryQuery.eq("category_id", categoryFilter);
        }
        if (goalFilter !== "all") {
          query = query.or(
            `source_goal_id.eq.${goalFilter},target_goal_id.eq.${goalFilter}`
          );
          summaryQuery = summaryQuery.or(
            `source_goal_id.eq.${goalFilter},target_goal_id.eq.${goalFilter}`
          );
        }
        if (actorFilter !== "all") {
          if (actorFilter === "bersama") {
            query = query.eq("actor", "Bersama");
            summaryQuery = summaryQuery.eq("actor", "Bersama");
          } else {
            query = query.eq("actor_member_id", actorFilter);
            summaryQuery = summaryQuery.eq("actor_member_id", actorFilter);
          }
        }

        const effectiveStart =
          startDate ||
          (debouncedSearch && rangeChip === "1m" && !endDate
            ? null
            : computeRangeStart(rangeChip));

        if (effectiveStart) {
          query = query.gte("date", effectiveStart);
          summaryQuery = summaryQuery.gte("date", effectiveStart);
        }
        if (endDate) {
          query = query.lte("date", endDate);
          summaryQuery = summaryQuery.lte("date", endDate);
        }
        if (debouncedSearch) {
          query = query.ilike("description", `%${debouncedSearch}%`);
          summaryQuery = summaryQuery.ilike("description", `%${debouncedSearch}%`);
        }

        const [{ data, count, error }, sumRes] = await Promise.all([
          query,
          summaryQuery,
        ]);
        if (cancelled) return;
        if (error) throw new Error(error.message);

        const decryptedRows = await Promise.all(
          ((data ?? []) as unknown as TransactionRow[]).map(async (row) => ({
            ...row,
            amount: await decryptAmount(row.amount, row.amount_enc),
          }))
        );
        if (cancelled) return;

        const decryptedSummary = await Promise.all(
          ((sumRes.data ?? []) as { type: string; amount: number; amount_enc?: string | null }[]).map(
            async (r) => ({
              type: r.type,
              amount: await decryptAmount(r.amount, r.amount_enc),
            })
          )
        );
        if (cancelled) return;

        const nextTotals = {
          income: 0,
          incomeCount: 0,
          expense: 0,
          expenseCount: 0,
          saving: 0,
          savingCount: 0,
        };
        for (const r of decryptedSummary) {
          const amt = Number(r.amount || 0);
          if (r.type === "income") {
            nextTotals.income += amt;
            nextTotals.incomeCount += 1;
          } else if (r.type === "expense" || r.type === "expense_from_saving") {
            nextTotals.expense += amt;
            nextTotals.expenseCount += 1;
          } else if (r.type === "saving_deposit") {
            nextTotals.saving += amt;
            nextTotals.savingCount += 1;
          }
        }

        setRows(decryptedRows);
        setTotalCount(count ?? 0);
        setTotals(nextTotals);
        setErrorMsg(null);
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error ? err.message : "Gagal memuat riwayat transaksi."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [
    householdId,
    page,
    pageSize,
    activeTab,
    rangeChip,
    accountFilter,
    categoryFilter,
    goalFilter,
    actorFilter,
    startDate,
    endDate,
    debouncedSearch,
    reloadTick,
    passphrase,
    decryptAmount,
  ]);

  const triggerReload = React.useCallback(() => {
    setLoading(true);
    setReloadTick((t) => t + 1);
  }, []);

  // Automatically reload transaction table when mutations occur from global + FAB,
  // another tab, Realtime push from another device, or visibility resume.
  React.useEffect(() => {
    return subscribeLedgerMutations(() => {
      setReloadTick((t) => t + 1);
    });
  }, []);

  const handleDelete = async (id: string, desc: string) => {
    if (
      !window.confirm(
        `Hapus transaksi "${desc}"? Saldo akan otomatis dihitung ulang.`
      )
    ) {
      return;
    }
    const supabase = createClient();
    const { error } = await supabase.from("transactions").delete().eq("id", id);
    if (error) {
      setErrorMsg(error.message);
      return;
    }
    markLedgerMutated();
    router.refresh();
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const startIdx = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const endIdx = Math.min(totalCount, page * pageSize);

  const tabs: { id: CategoryTab; label: string }[] = [
    { id: "all", label: "Semua" },
    { id: "income", label: "Pendapatan" },
    { id: "expense", label: "Pengeluaran" },
    { id: "saving", label: "Tabungan" },
    { id: "move", label: "Pindah / Lainnya" },
  ];

  const currentMonthName = MONTHS_ID[getJakartaDateParts().month - 1];

  const chips: { id: RangeChip; label: string }[] = [
    { id: "1m", label: currentMonthName },
    { id: "3m", label: "3 Bulan Terakhir" },
    { id: "1y", label: "1 Tahun Terakhir" },
    { id: "all", label: "Semua" },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Riwayat Transaksi
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Pantau dan kelola catatan pendapatan, pengeluaran, dan tabungan rumah tangga.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline">
            <Link href="/transaksi/bulk">
              <MdAutoAwesome className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
              Catat Massal AI
            </Link>
          </Button>
          <Button
            type="button"
            onClick={() => {
              setEditingTx(null);
              setQuickOpen(true);
            }}
          >
            <MdAdd className="h-4 w-4" aria-hidden="true" />
            Catat Transaksi
          </Button>
        </div>
      </div>

      {/* Category Chips + Quick Date Range Chips */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Filter kategori transaksi"
          className="flex flex-wrap items-center gap-1.5"
        >
          {tabs.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setActiveTab(t.id);
                  setCategoryFilter("all");
                  setGoalFilter("all");
                  setPage(1);
                }}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                  active
                    ? "border-[var(--accent-solid)] bg-[var(--accent-tint)] text-[var(--accent-text)]"
                    : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                )}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map((c) => {
            const active = rangeChip === c.id && !startDate && !endDate;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setRangeChip(c.id);
                  setStartDate("");
                  setEndDate("");
                  setPage(1);
                }}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                  active
                    ? "border-[var(--accent-solid)] bg-[var(--accent-tint)] text-[var(--accent-text)]"
                    : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                )}
              >
                {c.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3-Column Summary Grid: Pendapatan, Pengeluaran, Tabungan */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <button
          type="button"
          onClick={() => {
            setActiveTab(activeTab === "income" ? "all" : "income");
            setCategoryFilter("all");
            setGoalFilter("all");
            setPage(1);
          }}
          className={cn(
            "text-left rounded-2xl border p-2.5 sm:p-4 space-y-1 sm:space-y-1.5 transition-all active:scale-[0.98] bg-[#A7F3D0] dark:bg-[#0F3D2B] border-[#34D399] dark:border-[#1E825A] min-w-0",
            activeTab === "income" && "ring-2 ring-[#047857] dark:ring-[#6EE7B7]"
          )}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] sm:text-xs font-semibold text-[#065F46] dark:text-[#6EE7B7] truncate">
              Pendapatan
            </span>
            <MdSouthWest
              className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#065F46] dark:text-[#6EE7B7] shrink-0"
              aria-hidden="true"
            />
          </div>
          <p className="font-display text-sm sm:text-xl font-bold text-[#161916] dark:text-[#F2F5F0] tabular-nums truncate">
            <span className="sm:hidden">{formatIDR(totals.income, true)}</span>
            <span className="hidden sm:inline">{formatIDR(totals.income)}</span>
          </p>
          <p className="text-[10px] sm:text-[11px] text-[#065F46] dark:text-[#A7F3D0] truncate">
            {totals.incomeCount} transaksi
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab(activeTab === "expense" ? "all" : "expense");
            setCategoryFilter("all");
            setGoalFilter("all");
            setPage(1);
          }}
          className={cn(
            "text-left rounded-2xl border p-2.5 sm:p-4 space-y-1 sm:space-y-1.5 transition-all active:scale-[0.98] bg-[#FDBA9E] dark:bg-[#472213] border-[#F08A55] dark:border-[#9E4520] min-w-0",
            activeTab === "expense" && "ring-2 ring-[#9A3412] dark:ring-[#FDBA74]"
          )}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] sm:text-xs font-semibold text-[#9A3412] dark:text-[#FDBA74] truncate">
              Pengeluaran
            </span>
            <MdNorthEast
              className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#9A3412] dark:text-[#FDBA74] shrink-0"
              aria-hidden="true"
            />
          </div>
          <p className="font-display text-sm sm:text-xl font-bold text-[#161916] dark:text-[#F2F5F0] tabular-nums truncate">
            <span className="sm:hidden">{formatIDR(totals.expense, true)}</span>
            <span className="hidden sm:inline">{formatIDR(totals.expense)}</span>
          </p>
          <p className="text-[10px] sm:text-[11px] text-[#9A3412] dark:text-[#FED7AA] truncate">
            {totals.expenseCount} transaksi
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab(activeTab === "saving" ? "all" : "saving");
            setCategoryFilter("all");
            setGoalFilter("all");
            setPage(1);
          }}
          className={cn(
            "text-left rounded-2xl border p-2.5 sm:p-4 space-y-1 sm:space-y-1.5 transition-all active:scale-[0.98] bg-[#BFDBFE] dark:bg-[#152E52] border-[#60A5FA] dark:border-[#2E5FA3] min-w-0",
            activeTab === "saving" && "ring-2 ring-[#1E40AF] dark:ring-[#93C5FD]"
          )}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] sm:text-xs font-semibold text-[#1E40AF] dark:text-[#93C5FD] truncate">
              Tabungan
            </span>
            <MdSavings
              className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#1E40AF] dark:text-[#93C5FD] shrink-0"
              aria-hidden="true"
            />
          </div>
          <p className="font-display text-sm sm:text-xl font-bold text-[#161916] dark:text-[#F2F5F0] tabular-nums truncate">
            <span className="sm:hidden">{formatIDR(totals.saving, true)}</span>
            <span className="hidden sm:inline">{formatIDR(totals.saving)}</span>
          </p>
          <p className="text-[10px] sm:text-[11px] text-[#1E40AF] dark:text-[#BFDBFE] truncate">
            {totals.savingCount} setoran
          </p>
        </button>
      </div>

      {/* Filters Card */}
      <Card>
        <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
          <div className="relative lg:col-span-2">
            <MdSearch
              className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <Input
              aria-label="Cari deskripsi transaksi"
              placeholder="Cari deskripsi..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>

          <DateFilterInput
            ariaLabel="Dari tanggal"
            placeholder="dd/mm/yyyy"
            value={startDate}
            onChange={(next) => {
              setStartDate(next);
              setPage(1);
            }}
          />
          <DateFilterInput
            ariaLabel="Sampai tanggal"
            placeholder="dd/mm/yyyy"
            value={endDate}
            onChange={(next) => {
              setEndDate(next);
              setPage(1);
            }}
          />

          {/* Conditional Filter: Alokasi on Tabungan tab, Kategori on other tabs */}
          {activeTab === "saving" ? (
            <ShadcnSelect
              value={goalFilter}
              onValueChange={(v) => {
                setGoalFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filter alokasi tabungan">
                <SelectValue placeholder="Semua Alokasi" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Alokasi</SelectItem>
                {goals.map((g) => (
                  <SelectItem key={g.id} value={g.id}>
                    {g.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </ShadcnSelect>
          ) : (
            <SearchableSelect
              value={categoryFilter}
              onValueChange={(v) => {
                setCategoryFilter(v);
                setPage(1);
              }}
              ariaLabel="Filter kategori"
              placeholder="Semua Kategori"
              searchPlaceholder="Cari kategori..."
              options={[
                { value: "all", label: "Semua Kategori" },
                ...(activeTab === "income"
                  ? categories
                      .filter((c) => c.type === "income")
                      .map((c) => ({ value: c.id, label: c.name }))
                  : activeTab === "expense"
                    ? categories
                        .filter((c) => c.type === "expense")
                        .map((c) => ({ value: c.id, label: c.name }))
                    : [
                        ...categories
                          .filter((c) => c.type === "expense")
                          .map((c) => ({
                            value: c.id,
                            label: c.name,
                            group: "Pengeluaran",
                          })),
                        ...categories
                          .filter((c) => c.type === "income")
                          .map((c) => ({
                            value: c.id,
                            label: c.name,
                            group: "Pendapatan",
                          })),
                      ]),
              ]}
            />
          )}

          <ShadcnSelect
            value={accountFilter}
            onValueChange={(v) => {
              setAccountFilter(v);
              setPage(1);
            }}
          >
            <SelectTrigger aria-label="Filter wadah">
              <SelectValue placeholder="Semua Wadah" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Wadah</SelectItem>
              {accounts.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name} ({a.type === "freespace" ? "Freespace" : "Tabungan"})
                </SelectItem>
              ))}
            </SelectContent>
          </ShadcnSelect>

          <ShadcnSelect
            value={actorFilter}
            onValueChange={(v) => {
              setActorFilter(v);
              setPage(1);
            }}
          >
            <SelectTrigger aria-label="Filter pelaku transaksi">
              <SelectValue placeholder="Semua Pelaku" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Pelaku</SelectItem>
              {members.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.display_name}
                </SelectItem>
              ))}
              <SelectItem value="bersama">Bersama</SelectItem>
            </SelectContent>
          </ShadcnSelect>
        </CardContent>
      </Card>

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-tint)] p-4 flex items-center justify-between text-xs text-[var(--danger-text)]"
        >
          <span>{errorMsg}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={triggerReload}
          >
            Coba Lagi
          </Button>
        </div>
      ) : null}

      {/* Data Table (Desktop) & Cards (Mobile) */}
      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-5 space-y-3">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                Tidak ada transaksi yang cocok
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Ubah rentang waktu, filter pencarian, atau catat transaksi baru.
              </p>
              <Button type="button" size="sm" onClick={() => setQuickOpen(true)}>
                Catat Transaksi
              </Button>
            </div>
          ) : (
            <>
              {/* Desktop Table (shadcn Table) */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-[var(--bg-subtle)]/50 hover:bg-[var(--bg-subtle)]/50">
                      <TableHead className="py-3 px-4 text-[var(--text-secondary)]">Tanggal</TableHead>
                      <TableHead className="py-3 px-4 text-[var(--text-secondary)]">Deskripsi</TableHead>
                      <TableHead className="py-3 px-4 text-[var(--text-secondary)]">Jenis & Kategori</TableHead>
                      <TableHead className="py-3 px-4 text-[var(--text-secondary)]">Wadah / Alokasi</TableHead>
                      <TableHead className="py-3 px-4 text-[var(--text-secondary)]">Pelaku</TableHead>
                      <TableHead className="py-3 px-4 text-right text-[var(--text-secondary)]">Nominal</TableHead>
                      <TableHead className="py-3 px-4 text-right text-[var(--text-secondary)]">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="text-sm">
                    {rows.map((r) => {
                      const isPositive =
                        r.type === "income" ||
                        r.type === "opening_balance" ||
                        r.type === "investment_return";
                      const isExpense =
                        r.type === "expense" || r.type === "expense_from_saving";
                      const actorLabel =
                        r.actor_member?.display_name || r.actor || "Bersama";
                      return (
                        <TableRow key={r.id}>
                          <TableCell className="py-3 px-4 text-xs text-[var(--text-secondary)] whitespace-nowrap">
                            {formatDateID(r.date)}
                          </TableCell>
                          <TableCell className="py-3 px-4">
                            <p className="font-medium text-[var(--text-primary)] text-xs">
                              <DecryptedText value={r.description} />
                            </p>
                            {r.notes ? (
                              <p className="text-[11px] text-[var(--text-muted)] truncate max-w-[260px]">
                                <DecryptedText value={r.notes} />
                              </p>
                            ) : null}
                          </TableCell>
                          <TableCell className="py-3 px-4">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge
                                variant={
                                  isPositive
                                    ? "income"
                                    : isExpense
                                      ? "expense"
                                      : "saving"
                                }
                              >
                                {TX_TYPE_LABELS[r.type] ?? r.type}
                              </Badge>
                              {r.category?.name ? (
                                <span className="text-xs text-[var(--text-secondary)] privacy-blur">
                                  {r.category.name}
                                </span>
                              ) : null}
                            </div>
                          </TableCell>
                          <TableCell className="py-3 px-4 text-xs text-[var(--text-secondary)]">
                            <div className="privacy-blur">
                              {r.source_account?.name && r.target_account?.name
                                ? `${r.source_account.name} -> ${r.target_account.name}`
                                : r.source_account?.name || r.target_account?.name || "-"}
                            </div>
                            {r.source_goal?.name || r.target_goal?.name ? (
                              <div className="text-[11px] text-[var(--saving-text)] privacy-blur">
                                {r.source_goal?.name && r.target_goal?.name
                                  ? `${r.source_goal.name} -> ${r.target_goal.name}`
                                  : r.target_goal?.name || r.source_goal?.name}
                              </div>
                            ) : null}
                          </TableCell>
                          <TableCell className="py-3 px-4 text-xs text-[var(--text-secondary)]">
                            {actorLabel}
                          </TableCell>
                          <TableCell
                            className={cn(
                              "py-3 px-4 text-right text-xs font-semibold tabular-nums whitespace-nowrap",
                              isPositive
                                ? "text-[var(--accent-text)]"
                                : isExpense
                                  ? "text-[var(--expense-text)]"
                                  : "text-[var(--saving-text)]"
                            )}
                          >
                            {isPositive ? "+" : isExpense ? "-" : ""}
                            {formatIDR(r.amount)}
                          </TableCell>
                          <TableCell className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => {
                                  setEditingTx(r);
                                  setQuickOpen(true);
                                }}
                                aria-label={`Edit transaksi ${r.description}`}
                                className="h-8 w-8 min-h-0 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                              >
                                <MdEdit className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => handleDelete(r.id, r.description)}
                                aria-label={`Hapus transaksi ${r.description}`}
                                className="h-8 w-8 min-h-0 text-[var(--text-muted)] hover:bg-[var(--danger-tint)] hover:text-[var(--danger-text)]"
                              >
                                <MdDeleteOutline className="h-4 w-4" aria-hidden="true" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile Cards */}
              <ul className="md:hidden divide-y divide-[var(--border-default)]">
                {rows.map((r) => {
                  const isPositive =
                    r.type === "income" ||
                    r.type === "opening_balance" ||
                    r.type === "investment_return";
                  const isExpense =
                    r.type === "expense" || r.type === "expense_from_saving";
                  const actorLabel =
                    r.actor_member?.display_name || r.actor || "Bersama";
                  return (
                    <li key={r.id} className="p-4 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium text-[var(--text-primary)]">
                          <DecryptedText value={r.description} />
                        </p>
                        <span
                          className={cn(
                            "text-sm font-semibold tabular-nums shrink-0",
                            isPositive
                              ? "text-[var(--accent-text)]"
                              : isExpense
                                ? "text-[var(--expense-text)]"
                                : "text-[var(--saving-text)]"
                          )}
                        >
                          {isPositive ? "+" : isExpense ? "-" : ""}
                          {formatIDR(r.amount)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)]">
                        <span>{formatDateID(r.date)}</span>
                        <span>•</span>
                        <span>{actorLabel}</span>
                        <span>•</span>
                        <Badge
                          variant={
                            isPositive ? "income" : isExpense ? "expense" : "saving"
                          }
                        >
                          {TX_TYPE_LABELS[r.type] ?? r.type}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[11px] text-[var(--text-secondary)]">
                          <span className="privacy-blur">
                            {r.source_account?.name && r.target_account?.name
                              ? `${r.source_account.name} -> ${r.target_account.name}`
                              : r.source_account?.name || r.target_account?.name || "-"}
                          </span>
                          {r.source_goal?.name || r.target_goal?.name ? (
                            <span className="text-[var(--saving-text)] privacy-blur">
                              {" • "}
                              {r.source_goal?.name && r.target_goal?.name
                                ? `${r.source_goal.name} -> ${r.target_goal.name}`
                                : r.target_goal?.name || r.source_goal?.name}
                            </span>
                          ) : null}
                          {r.category?.name ? (
                            <span className="privacy-blur">
                              {` • ${r.category.name}`}
                            </span>
                          ) : null}
                        </span>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTx(r);
                              setQuickOpen(true);
                            }}
                            className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(r.id, r.description)}
                            className="text-xs text-[var(--danger-text)] hover:underline"
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {/* Pagination Footer (10, 20, 50, 100) */}
          <div className="border-t border-[var(--border-default)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <span>Tampilkan</span>
              <ShadcnSelect
                value={String(pageSize)}
                onValueChange={(v) => {
                  setPageSize(Number(v));
                  setPage(1);
                }}
              >
                <SelectTrigger
                  aria-label="Jumlah baris per halaman"
                  className="h-9 w-[76px] text-xs"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAGE_SIZES.map((sz) => (
                    <SelectItem key={sz} value={String(sz)}>
                      {sz}
                    </SelectItem>
                  ))}
                </SelectContent>
              </ShadcnSelect>
              <span>
                per halaman ({startIdx}-{endIdx} dari{" "}
                {totalCount.toLocaleString("id-ID")})
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <MdChevronLeft className="h-4 w-4" aria-hidden="true" />
                Sebelumnya
              </Button>
              <span className="text-xs font-medium text-[var(--text-primary)] tabular-nums privacy-keep px-2">
                Hal {page} / {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Berikutnya
                <MdChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <QuickAddModal
        open={quickOpen}
        onClose={() => {
          setQuickOpen(false);
          setEditingTx(null);
        }}
        initialTransaction={editingTx}
        householdId={householdId}
        currentMember={currentMember}
        members={members}
        accounts={liveAccounts}
        goals={liveGoals}
        categories={categories}
        onSaved={() => {
          // Reload is triggered automatically by subscribeLedgerMutations via markLedgerMutated()
        }}
      />
    </div>
  );
}
