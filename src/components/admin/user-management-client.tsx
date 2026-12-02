"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  MdAccessTime,
  MdCheck,
  MdClose,
  MdDeleteOutline,
  MdGroup,
  MdHome,
  MdRefresh,
  MdSearch,
  MdShowChart,
  MdWarningAmber,
} from "react-icons/md";
import { createClient } from "@/lib/supabase/client";
import { cn, formatDateID } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { Badge, Input, Label } from "@/components/ui/primitives";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type {
  AccessRequestStatus,
  AppAccessRequest,
  SuperAdminUserOverview,
} from "@/types/database";

interface UserManagementClientProps {
  initialUsers: SuperAdminUserOverview[];
  overviewRpcReady: boolean;
}

type StatusFilter = "all" | AccessRequestStatus;

export function UserManagementClient({
  initialUsers,
  overviewRpcReady: initialRpcReady,
}: UserManagementClientProps) {
  const router = useRouter();
  const [users, setUsers] = React.useState<SuperAdminUserOverview[]>(initialUsers);
  const [rpcReady, setRpcReady] = React.useState(initialRpcReady);
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("all");
  const [search, setSearch] = React.useState("");
  const [refreshing, setRefreshing] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] =
    React.useState<SuperAdminUserOverview | null>(null);
  const [deleteConfirmEmail, setDeleteConfirmEmail] = React.useState("");

  const reloadUsers = React.useCallback(async () => {
    setRefreshing(true);
    setErrorMsg(null);
    try {
      const supabase = createClient();
      const { data: overviewData, error: overviewErr } = await supabase.rpc(
        "super_admin_get_user_overview"
      );

      if (!overviewErr && Array.isArray(overviewData)) {
        setRpcReady(true);
        setUsers(overviewData as SuperAdminUserOverview[]);
      } else {
        setRpcReady(false);
        const { data: reqData } = await supabase
          .from("app_access_requests")
          .select("*")
          .order("created_at", { ascending: false });
        if (Array.isArray(reqData)) {
          setUsers(
            (reqData as AppAccessRequest[]).map((r) => ({
              ...r,
              has_household: false,
              household_name: null,
              household_member_count: 0,
              transaction_count: 0,
              last_tx_date: null,
            }))
          );
        }
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  const handleUpdateStatus = async (
    req: SuperAdminUserOverview,
    nextStatus: AccessRequestStatus
  ) => {
    setBusyId(req.id);
    setErrorMsg(null);
    setMessage(null);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { error } = await supabase
      .from("app_access_requests")
      .update({
        status: nextStatus,
        reviewed_by: user?.id ?? null,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", req.id);

    setBusyId(null);
    if (error) {
      setErrorMsg(error.message);
      return;
    }
    setMessage(
      nextStatus === "approved"
        ? `Akses untuk ${req.email} telah disetujui.`
        : `Akses untuk ${req.email} telah ditolak.`
    );
    await reloadUsers();
    router.refresh();
  };

  const handleConfirmDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteTarget) return;
    if (
      deleteConfirmEmail.trim().toLowerCase() !==
      deleteTarget.email.trim().toLowerCase()
    ) {
      return;
    }

    const req = deleteTarget;
    setBusyId(req.id);
    setErrorMsg(null);
    setMessage(null);

    const supabase = createClient();
    const { error: rpcErr } = await supabase.rpc(
      "super_admin_delete_access_and_household",
      { p_request_id: req.id }
    );
    if (rpcErr) {
      const { error: delErr } = await supabase
        .from("app_access_requests")
        .delete()
        .eq("id", req.id);
      if (delErr) {
        setErrorMsg(delErr.message);
      }
    } else {
      setMessage(
        `Akses dan data rumah tangga buatan ${req.email} telah dihapus.`
      );
    }

    setBusyId(null);
    setDeleteTarget(null);
    setDeleteConfirmEmail("");
    await reloadUsers();
    router.refresh();
  };

  // KPIs
  const totalCount = users.length;
  const pendingCount = users.filter((u) => u.status === "pending").length;
  const approvedCount = users.filter((u) => u.status === "approved").length;
  const withHouseholdCount = users.filter((u) => u.has_household).length;
  const totalTxCount = users.reduce(
    (sum, u) => sum + Number(u.transaction_count || 0),
    0
  );

  // Filtered & sorted rows
  const filteredUsers = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    const rank = (s: AccessRequestStatus) =>
      s === "pending" ? 0 : s === "approved" ? 1 : 2;
    return [...users]
      .filter((u) => {
        if (statusFilter !== "all" && u.status !== statusFilter) return false;
        if (!q) return true;
        return (
          u.email.toLowerCase().includes(q) ||
          (u.full_name ?? "").toLowerCase().includes(q) ||
          (u.household_name ?? "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => rank(a.status) - rank(b.status));
  }, [users, statusFilter, search]);

  const filterChips: { id: StatusFilter; label: string; count: number }[] = [
    { id: "all", label: "Semua", count: totalCount },
    { id: "pending", label: "Menunggu", count: pendingCount },
    { id: "approved", label: "Disetujui", count: approvedCount },
    {
      id: "rejected",
      label: "Ditolak",
      count: users.filter((u) => u.status === "rejected").length,
    },
  ];

  return (
    <div className="w-full space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Manajemen User
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Panel Super Admin: kelola persetujuan pendaftar baru, status
            pembuatan rumah tangga, dan ringkasan aktivitas transaksi.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void reloadUsers()}
          disabled={refreshing}
          className="w-full sm:w-auto"
        >
          <MdRefresh
            className={cn("h-4 w-4", refreshing && "animate-spin")}
            aria-hidden="true"
          />
          {refreshing ? "Memuat..." : "Muat Ulang"}
        </Button>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card className="bg-[#CFE8AE] dark:bg-[#1E3814] border-[#8CC34B] dark:border-[#4D7C0F]">
          <CardContent className="p-4 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#365314] dark:text-[#BEF264]">
                Total Pendaftar
              </span>
              <MdGroup
                className="h-4 w-4 text-[#365314] dark:text-[#BEF264] shrink-0"
                aria-hidden="true"
              />
            </div>
            <p className="font-display text-2xl font-bold text-[#161916] dark:text-[#F2F5F0] tabular-nums privacy-keep">
              {totalCount}
            </p>
            <p className="text-[11px] text-[#3F5328] dark:text-[#C5D8B8]">
              {approvedCount} akun disetujui
            </p>
          </CardContent>
        </Card>

        <Card className="bg-[#FDE08D] dark:bg-[#3D2E0D] border-[#EAB308] dark:border-[#8A6414]">
          <CardContent className="p-4 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#713F12] dark:text-[#FDE047]">
                Menunggu Konfirmasi
              </span>
              <MdAccessTime
                className="h-4 w-4 text-[#713F12] dark:text-[#FDE047] shrink-0"
                aria-hidden="true"
              />
            </div>
            <p className="font-display text-2xl font-bold text-[#161916] dark:text-[#F2F5F0] tabular-nums privacy-keep">
              {pendingCount}
            </p>
            <p className="text-[11px] text-[#6B4E16] dark:text-[#E5D4A1]">
              {pendingCount > 0 ? "Perlu ditinjau Admin" : "Semua sudah ditinjau"}
            </p>
          </CardContent>
        </Card>

        <Card className="bg-[#A7F3D0] dark:bg-[#0F3D2B] border-[#34D399] dark:border-[#1E825A]">
          <CardContent className="p-4 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#065F46] dark:text-[#6EE7B7]">
                Sudah Buat Ruta
              </span>
              <MdHome
                className="h-4 w-4 text-[#065F46] dark:text-[#6EE7B7] shrink-0"
                aria-hidden="true"
              />
            </div>
            <p className="font-display text-2xl font-bold text-[#161916] dark:text-[#F2F5F0] tabular-nums privacy-keep">
              {rpcReady ? withHouseholdCount : "-"}
            </p>
            <p className="text-[11px] text-[#065F46] dark:text-[#A7F3D0]">
              {rpcReady
                ? `${Math.max(0, approvedCount - withHouseholdCount)} belum onboarding`
                : "Jalankan migrasi 009"}
            </p>
          </CardContent>
        </Card>

        <Card className="bg-[#BFDBFE] dark:bg-[#152E52] border-[#60A5FA] dark:border-[#2E5FA3]">
          <CardContent className="p-4 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#1E40AF] dark:text-[#93C5FD]">
                Total Transaksi
              </span>
              <MdShowChart
                className="h-4 w-4 text-[#1E40AF] dark:text-[#93C5FD] shrink-0"
                aria-hidden="true"
              />
            </div>
            <p className="font-display text-2xl font-bold text-[#161916] dark:text-[#F2F5F0] tabular-nums privacy-keep">
              {rpcReady ? totalTxCount.toLocaleString("id-ID") : "-"}
            </p>
            <p className="text-[11px] text-[#1E40AF] dark:text-[#BFDBFE]">
              Akumulasi seluruh ruta pendaftar
            </p>
          </CardContent>
        </Card>
      </div>

      {!rpcReady ? (
        <div className="rounded-xl border border-[var(--saving-fill)]/50 bg-[var(--saving-tint)] p-3.5 text-xs text-[var(--saving-text)]">
          Info: Jalankan SQL migrasi{" "}
          <code className="font-mono font-semibold">
            20261202000009_super_admin_user_overview.sql
          </code>{" "}
          di Supabase SQL Editor agar kolom status rumah tangga &amp; jumlah
          transaksi tiap akun tampil otomatis.
        </div>
      ) : null}

      {message ? (
        <div className="rounded-xl border border-[var(--accent-fill)]/40 bg-[var(--accent-tint)] p-3 text-xs text-[var(--accent-text)] font-medium">
          {message}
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

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {filterChips.map((chip) => {
            const active = statusFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setStatusFilter(chip.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                  active
                    ? "border-[var(--accent-solid)] bg-[var(--accent-tint)] text-[var(--accent-text)]"
                    : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                )}
              >
                <span>{chip.label}</span>
                <span className="text-[10px] font-bold opacity-80 tabular-nums privacy-keep">
                  {chip.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-72">
          <MdSearch
            className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <Input
            aria-label="Cari email, nama, atau rumah tangga"
            placeholder="Cari email, nama, atau ruta..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-9 text-xs"
          />
        </div>
      </div>

      {/* Desktop Table & Mobile Cards */}
      <Card>
        <CardContent className="p-0">
          {filteredUsers.length === 0 ? (
            <div className="p-10 text-center space-y-1.5">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                Tidak ada pendaftar yang cocok
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Coba ubah filter status atau kata kunci pencarian.
              </p>
            </div>
          ) : (
            <>
              {/* Desktop Full Table (shadcn Table) */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-[var(--bg-subtle)]/50 hover:bg-[var(--bg-subtle)]/50">
                      <TableHead className="py-3 px-4 text-[var(--text-secondary)]">Pengguna</TableHead>
                      <TableHead className="py-3 px-4 text-[var(--text-secondary)]">Status Akses</TableHead>
                      <TableHead className="py-3 px-4 text-[var(--text-secondary)]">Status Rumah Tangga</TableHead>
                      <TableHead className="py-3 px-4 text-right text-[var(--text-secondary)]">Transaksi</TableHead>
                      <TableHead className="py-3 px-4 text-right text-[var(--text-secondary)]">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="text-xs">
                    {filteredUsers.map((u) => {
                      const isBusyRow = busyId === u.id;
                      return (
                        <TableRow key={u.id}>
                          <TableCell className="py-3 px-4">
                            <div className="flex items-center gap-2.5 min-w-0">
                              {u.avatar_url ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={u.avatar_url}
                                  alt={u.full_name || u.email}
                                  width={32}
                                  height={32}
                                  className="h-8 w-8 rounded-full border border-[var(--border-default)] object-cover shrink-0"
                                />
                              ) : (
                                <div className="h-8 w-8 rounded-full bg-[var(--accent-tint)] text-[var(--accent-text)] text-[11px] font-bold flex items-center justify-center shrink-0">
                                  {(u.full_name || u.email)
                                    .slice(0, 2)
                                    .toUpperCase()}
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="font-semibold text-[var(--text-primary)] truncate">
                                  {u.full_name || u.email.split("@")[0]}
                                </p>
                                <p className="text-[11px] text-[var(--text-muted)] truncate">
                                  {u.email}
                                </p>
                                <p className="text-[10px] text-[var(--text-muted)] mt-0.5">
                                  Daftar: {formatDateID(u.created_at.slice(0, 10))}
                                </p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="py-3 px-4 whitespace-nowrap">
                            {u.status === "pending" ? (
                              <Badge variant="saving">Menunggu</Badge>
                            ) : u.status === "approved" ? (
                              <Badge variant="income">Disetujui</Badge>
                            ) : (
                              <Badge variant="danger">Ditolak</Badge>
                            )}
                          </TableCell>
                          <TableCell className="py-3 px-4">
                            {!rpcReady ? (
                              <span className="text-[var(--text-muted)]">-</span>
                            ) : u.has_household ? (
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-1.5">
                                  <Badge variant="income">Sudah Buat Ruta</Badge>
                                  <span className="text-[11px] text-[var(--text-muted)] tabular-nums privacy-keep">
                                    ({u.household_member_count} anggota)
                                  </span>
                                </div>
                                <p className="text-xs font-medium text-[var(--text-primary)] truncate max-w-[240px]">
                                  {u.household_name}
                                </p>
                              </div>
                            ) : (
                              <Badge variant="neutral">Belum Buat Ruta</Badge>
                            )}
                          </TableCell>
                          <TableCell className="py-3 px-4 text-right whitespace-nowrap">
                            {!rpcReady ? (
                              <span className="text-[var(--text-muted)]">-</span>
                            ) : (
                              <div className="space-y-0.5">
                                <p className="font-semibold text-[var(--text-primary)] tabular-nums privacy-keep">
                                  {u.transaction_count.toLocaleString("id-ID")}{" "}
                                  transaksi
                                </p>
                                <p className="text-[10px] text-[var(--text-muted)]">
                                  {u.last_tx_date
                                    ? `Terakhir: ${formatDateID(u.last_tx_date)}`
                                    : "Belum ada mutasi"}
                                </p>
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {u.status !== "approved" ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={isBusyRow}
                                  onClick={() =>
                                    void handleUpdateStatus(u, "approved")
                                  }
                                  className="h-8 px-2.5 text-xs"
                                >
                                  <MdCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                  Setujui
                                </Button>
                              ) : null}
                              {u.status !== "rejected" ? (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={isBusyRow}
                                  onClick={() =>
                                    void handleUpdateStatus(u, "rejected")
                                  }
                                  className="h-8 px-2.5 text-xs text-[var(--danger-text)] border-[var(--danger-border)] hover:bg-[var(--danger-tint)]"
                                >
                                  <MdClose className="h-3.5 w-3.5" aria-hidden="true" />
                                  Tolak
                                </Button>
                              ) : null}
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                disabled={isBusyRow}
                                onClick={() => {
                                  setDeleteTarget(u);
                                  setDeleteConfirmEmail("");
                                }}
                                aria-label={`Hapus akun ${u.email}`}
                                title="Hapus akun & rumah tangga buatannya"
                                className="h-8 w-8 text-[var(--text-muted)] hover:bg-[var(--danger-tint)] hover:text-[var(--danger-text)]"
                              >
                                <MdDeleteOutline className="h-3.5 w-3.5" aria-hidden="true" />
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
                {filteredUsers.map((u) => {
                  const isBusyRow = busyId === u.id;
                  return (
                    <li key={u.id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {u.avatar_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={u.avatar_url}
                              alt={u.full_name || u.email}
                              width={34}
                              height={34}
                              className="h-8 w-8 rounded-full border border-[var(--border-default)] object-cover shrink-0"
                            />
                          ) : (
                            <div className="h-8 w-8 rounded-full bg-[var(--accent-tint)] text-[var(--accent-text)] text-xs font-bold flex items-center justify-center shrink-0">
                              {(u.full_name || u.email).slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                              {u.full_name || u.email.split("@")[0]}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)] truncate">
                              {u.email}
                            </p>
                          </div>
                        </div>
                        {u.status === "pending" ? (
                          <Badge variant="saving">Menunggu</Badge>
                        ) : u.status === "approved" ? (
                          <Badge variant="income">Disetujui</Badge>
                        ) : (
                          <Badge variant="danger">Ditolak</Badge>
                        )}
                      </div>

                      {rpcReady ? (
                        <div className="grid grid-cols-2 gap-2 rounded-xl bg-[var(--bg-subtle)]/50 p-2.5 text-[11px]">
                          <div>
                            <p className="text-[var(--text-muted)]">Rumah Tangga</p>
                            <p className="font-semibold text-[var(--text-primary)] truncate">
                              {u.has_household
                                ? `${u.household_name} (${u.household_member_count})`
                                : "Belum Buat Ruta"}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-[var(--text-muted)]">Transaksi</p>
                            <p className="font-semibold text-[var(--text-primary)] tabular-nums privacy-keep">
                              {u.transaction_count.toLocaleString("id-ID")} tx
                            </p>
                          </div>
                        </div>
                      ) : null}

                      <div className="flex items-center gap-1.5">
                        {u.status !== "approved" ? (
                          <Button
                            type="button"
                            size="sm"
                            disabled={isBusyRow}
                            onClick={() => void handleUpdateStatus(u, "approved")}
                            className="h-8 px-2.5 text-xs"
                          >
                            <MdCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            Setujui
                          </Button>
                        ) : null}
                        {u.status !== "rejected" ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isBusyRow}
                            onClick={() => void handleUpdateStatus(u, "rejected")}
                            className="h-8 px-2.5 text-xs text-[var(--danger-text)] border-[var(--danger-border)] hover:bg-[var(--danger-tint)]"
                          >
                            <MdClose className="h-3.5 w-3.5" aria-hidden="true" />
                            Tolak
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={isBusyRow}
                          onClick={() => {
                            setDeleteTarget(u);
                            setDeleteConfirmEmail("");
                          }}
                          aria-label={`Hapus akun ${u.email}`}
                          className="h-8 w-8 ml-auto text-[var(--text-muted)] hover:bg-[var(--danger-tint)] hover:text-[var(--danger-text)]"
                        >
                          <MdDeleteOutline className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </CardContent>
      </Card>

      {/* Confirmation Modal for Destructive Account + Household Deletion */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (busyId) return;
          setDeleteTarget(null);
          setDeleteConfirmEmail("");
        }}
        title="Konfirmasi Hapus Akun"
        description="Tindakan ini permanen dan tidak bisa dibatalkan."
        centered
      >
        {deleteTarget ? (
          <form onSubmit={handleConfirmDelete} className="space-y-4">
            <div className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-tint)] p-3.5 text-xs text-[var(--danger-text)] leading-relaxed flex items-start gap-2.5">
              <MdWarningAmber
                className="h-4 w-4 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="font-semibold">
                  Akses dan seluruh data rumah tangga buatan akun ini akan
                  dihapus permanen
                </p>
                <p>
                  Menghapus{" "}
                  <span className="font-semibold break-all">
                    {deleteTarget.email}
                  </span>{" "}
                  akan ikut menghapus rumah tangga, wadah, kategori, tabungan,
                  dan semua transaksi yang pernah dibuat oleh akun tersebut.
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="confirm-delete-user-email">
                Ketik ulang email untuk konfirmasi:{" "}
                <span className="font-mono text-[var(--text-primary)] select-all">
                  {deleteTarget.email}
                </span>
              </Label>
              <Input
                id="confirm-delete-user-email"
                type="email"
                value={deleteConfirmEmail}
                onChange={(e) => setDeleteConfirmEmail(e.target.value)}
                placeholder={deleteTarget.email}
                autoComplete="off"
                autoFocus
                className="h-10"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                disabled={Boolean(busyId)}
                onClick={() => {
                  setDeleteTarget(null);
                  setDeleteConfirmEmail("");
                }}
                className="w-full sm:w-auto"
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={
                  Boolean(busyId) ||
                  deleteConfirmEmail.trim().toLowerCase() !==
                    deleteTarget.email.trim().toLowerCase()
                }
                className="w-full sm:w-auto bg-[var(--danger-solid)] hover:bg-[var(--danger-solid)]/90 text-white"
              >
                <MdDeleteOutline className="h-4 w-4" aria-hidden="true" />
                {busyId ? "Menghapus..." : "Hapus Permanen"}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
