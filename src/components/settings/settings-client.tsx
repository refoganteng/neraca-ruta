"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  RefreshCw,
  Shield,
  ShieldCheck,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn, FAMILY_ROLE_LABELS, formatDateID } from "@/lib/utils";
import { useHouseholdCrypto } from "@/components/crypto/crypto-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { InstallPwaButton } from "@/components/pwa/install-pwa-button";
import { Badge, Input, Label } from "@/components/ui/primitives";
import {
  ShadcnSelect,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  AccessRequestStatus,
  AccessRole,
  AppAccessRequest,
  FamilyRole,
  Household,
  HouseholdMember,
} from "@/types/database";

interface SettingsClientProps {
  household: Household;
  currentMember: HouseholdMember | null;
  initialMembers: HouseholdMember[];
  isSuperAdmin?: boolean;
  initialAccessRequests?: AppAccessRequest[];
}

export function SettingsClient({
  household,
  currentMember,
  initialMembers,
  isSuperAdmin = false,
  initialAccessRequests = [],
}: SettingsClientProps) {
  const router = useRouter();
  const {
    isSuperAdmin: isE2eeExempt,
    hasKey,
    setPassphrase,
    clearPassphrase,
  } = useHouseholdCrypto();
  const [e2eeInput, setE2eeInput] = React.useState("");
  const [showE2eeInput, setShowE2eeInput] = React.useState(false);
  const isAdmin = currentMember?.access_role === "admin";
  const [hhName, setHhName] = React.useState(household.name);
  const [members, setMembers] = React.useState<HouseholdMember[]>(initialMembers);
  const [accessRequests, setAccessRequests] =
    React.useState<AppAccessRequest[]>(initialAccessRequests);
  const [reqBusyId, setReqBusyId] = React.useState<string | null>(null);
  const [refreshingReqs, setRefreshingReqs] = React.useState(false);

  const [inviteName, setInviteName] = React.useState("");
  const [inviteEmail, setInviteEmail] = React.useState("");
  const [inviteFamilyRole, setInviteFamilyRole] = React.useState<FamilyRole>("istri");
  const [inviteAccessRole, setInviteAccessRole] = React.useState<AccessRole>("member");

  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const reloadMembers = async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("household_members")
      .select("id, household_id, user_id, email, display_name, family_role, access_role, status, created_at")
      .eq("household_id", household.id)
      .neq("status", "revoked")
      .order("created_at", { ascending: true });
    if (data) setMembers(data as HouseholdMember[]);
  };

  const handleSaveHousehold = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !hhName.trim()) return;
    setBusy(true);
    setMessage(null);
    setErrorMsg(null);
    const supabase = createClient();
    const { error } = await supabase
      .from("households")
      .update({ name: hhName.trim(), updated_at: new Date().toISOString() })
      .eq("id", household.id);
    setBusy(false);
    if (error) setErrorMsg(error.message);
    else setMessage("Nama rumah tangga berhasil diperbarui.");
  };

  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const email = inviteEmail.trim().toLowerCase();
    if (!email || !inviteName.trim()) return;
    setBusy(true);
    setMessage(null);
    setErrorMsg(null);

    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { error } = await supabase.from("household_members").insert({
      household_id: household.id,
      email,
      display_name: inviteName.trim(),
      family_role: inviteFamilyRole,
      access_role: inviteAccessRole,
      status: "invited",
      invited_by: user?.id ?? null,
    });

    setBusy(false);
    if (error) {
      setErrorMsg(
        error.message.includes("duplicate")
          ? "Email Google tersebut sudah terdaftar di rumah tangga ini."
          : error.message
      );
      return;
    }

    setInviteName("");
    setInviteEmail("");
    setMessage(
      `Anggota "${inviteName.trim()}" (${email}) berhasil didaftarkan. Saat ia login menggunakan akun Google tersebut, akses akan langsung aktif.`
    );
    reloadMembers();
  };

  const handleRevoke = async (member: HouseholdMember) => {
    if (!isAdmin || member.id === currentMember?.id) return;
    if (
      !window.confirm(
        `Cabut akses "${member.display_name}" (${member.email}) dari rumah tangga ini?`
      )
    ) {
      return;
    }
    const supabase = createClient();
    await supabase
      .from("household_members")
      .update({ status: "revoked" })
      .eq("id", member.id);
    reloadMembers();
  };

  const reloadAccessRequests = async () => {
    if (!isSuperAdmin) return;
    setRefreshingReqs(true);
    const supabase = createClient();
    const { data } = await supabase
      .from("app_access_requests")
      .select("*")
      .order("created_at", { ascending: false });
    if (Array.isArray(data)) {
      setAccessRequests(data as AppAccessRequest[]);
    }
    setRefreshingReqs(false);
  };

  const handleUpdateAccessStatus = async (
    req: AppAccessRequest,
    nextStatus: AccessRequestStatus
  ) => {
    setReqBusyId(req.id);
    setErrorMsg(null);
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

    setReqBusyId(null);
    if (error) {
      setErrorMsg(error.message);
      return;
    }
    setMessage(
      nextStatus === "approved"
        ? `Akses untuk ${req.email} telah disetujui.`
        : `Akses untuk ${req.email} telah ditolak.`
    );
    await reloadAccessRequests();
    router.refresh();
  };

  const [deleteTarget, setDeleteTarget] = React.useState<AppAccessRequest | null>(
    null
  );
  const [deleteConfirmEmail, setDeleteConfirmEmail] = React.useState("");

  const openDeleteAccessModal = (req: AppAccessRequest) => {
    setDeleteTarget(req);
    setDeleteConfirmEmail("");
  };

  const handleConfirmDeleteAccessRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteTarget) return;
    if (
      deleteConfirmEmail.trim().toLowerCase() !==
      deleteTarget.email.trim().toLowerCase()
    ) {
      return;
    }

    const req = deleteTarget;
    setReqBusyId(req.id);
    setErrorMsg(null);
    const supabase = createClient();
    const { error: rpcErr } = await supabase.rpc(
      "super_admin_delete_access_and_household",
      { p_request_id: req.id }
    );
    if (rpcErr) {
      // Fallback if migration 007 hasn't been applied yet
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
    setReqBusyId(null);
    setDeleteTarget(null);
    setDeleteConfirmEmail("");
    await reloadAccessRequests();
    router.refresh();
  };

  const sortedAccessRequests = React.useMemo(() => {
    const rank = (s: AccessRequestStatus) =>
      s === "pending" ? 0 : s === "approved" ? 1 : 2;
    return [...accessRequests].sort((a, b) => rank(a.status) - rank(b.status));
  }, [accessRequests]);

  const pendingReqCount = accessRequests.filter((r) => r.status === "pending").length;

  return (
    <div className={cn("space-y-5", !isSuperAdmin && "max-w-3xl")}>
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Pengaturan Rumah Tangga
        </h1>
        <p className="text-xs text-[var(--text-muted)]">
          Kelola profil rumah tangga dan daftarkan akun Google anggota rumah tangga agar bisa ikut mencatat.
        </p>
      </div>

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

      <div
        className={cn(
          isSuperAdmin ? "grid grid-cols-1 xl:grid-cols-12 gap-5 items-start" : "space-y-5"
        )}
      >
        {/* Left Column: Household Settings */}
        <div className={cn("space-y-5", isSuperAdmin && "xl:col-span-7")}>

      {/* Household Identity */}
      <Card>
        <CardHeader>
          <CardTitle>Profil Rumah Tangga</CardTitle>
          <CardDescription>Nama ini tampil di sidebar untuk semua anggota.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveHousehold} className="flex flex-col sm:flex-row gap-3">
            <Input
              aria-label="Nama rumah tangga"
              value={hhName}
              onChange={(e) => setHhName(e.target.value)}
              disabled={!isAdmin}
              className="flex-1"
            />
            {isAdmin ? (
              <Button type="submit" disabled={busy}>
                Simpan Perubahan
              </Button>
            ) : null}
          </form>
        </CardContent>
      </Card>

      {/* Multi-Google-Account Member List */}
      <Card>
        <CardHeader>
          <CardTitle>Anggota Rumah Tangga (Multi Akun Google)</CardTitle>
          <CardDescription>
            Setiap anggota bisa login dengan akun Google masing-masing dan otomatis tercatat sebagai pelaku transaksi.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <ul className="divide-y divide-[var(--border-default)]">
            {members.map((m) => (
              <li
                key={m.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">
                      {m.display_name}
                    </span>
                    <Badge variant="neutral">
                      {FAMILY_ROLE_LABELS[m.family_role] ?? m.family_role}
                    </Badge>
                    {m.access_role === "admin" ? (
                      <Badge variant="income" className="gap-1">
                        <Shield className="h-3 w-3" aria-hidden="true" />
                        Admin
                      </Badge>
                    ) : null}
                    <Badge variant={m.status === "active" ? "income" : "saving"}>
                      {m.status === "active" ? "Aktif" : "Menunggu Login"}
                    </Badge>
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">{m.email}</p>
                </div>

                {isAdmin && m.id !== currentMember?.id ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleRevoke(m)}
                    className="text-[var(--danger-text)] hover:bg-[var(--danger-tint)] self-start sm:self-center"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Cabut Akses
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>

          {isAdmin ? (
            <form
              onSubmit={handleInviteMember}
              className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)]/60 p-4 space-y-3"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                <UserPlus className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
                Daftarkan Anggota Baru
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="inv-name">Nama Panggilan</Label>
                  <Input
                    id="inv-name"
                    required
                    placeholder="Contoh: Arum"
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="inv-email">Email Google Anggota</Label>
                  <Input
                    id="inv-email"
                    type="email"
                    required
                    placeholder="istri@gmail.com"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Peran di Rumah Tangga</Label>
                  <ShadcnSelect
                    value={inviteFamilyRole}
                    onValueChange={(v) => setInviteFamilyRole(v as FamilyRole)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="kepala_ruta">Kepala Ruta</SelectItem>
                      <SelectItem value="suami">Suami</SelectItem>
                      <SelectItem value="istri">Istri</SelectItem>
                      <SelectItem value="anak">Anak</SelectItem>
                      <SelectItem value="lainnya">Lainnya</SelectItem>
                    </SelectContent>
                  </ShadcnSelect>
                </div>
                <div className="space-y-1">
                  <Label>Hak Akses</Label>
                  <ShadcnSelect
                    value={inviteAccessRole}
                    onValueChange={(v) => setInviteAccessRole(v as AccessRole)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="member">
                        Anggota (Catat & Lihat Neraca)
                      </SelectItem>
                      <SelectItem value="admin">
                        Admin (Bisa Kelola Anggota & Ruta)
                      </SelectItem>
                    </SelectContent>
                  </ShadcnSelect>
                </div>
              </div>
              <div className="pt-1 flex justify-end">
                <Button type="submit" disabled={busy}>
                  Daftarkan Anggota
                </Button>
              </div>
            </form>
          ) : (
            <p className="text-xs text-[var(--text-muted)]">
              Hanya Admin rumah tangga yang dapat menambah atau mencabut anggota.
            </p>
          )}
        </CardContent>
      </Card>

      {/* E2EE Family Privacy Key (for non-super-admin households) */}
      {!isSuperAdmin && !isE2eeExempt ? (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
                Kunci Privasi Rumah Tangga (Enkripsi E2EE)
              </CardTitle>
              <Badge variant={hasKey ? "income" : "neutral"}>
                {hasKey ? "Aktif di Perangkat Ini" : "Belum Diatur"}
              </Badge>
            </div>
            <CardDescription>
              Jika diaktifkan, deskripsi dan catatan transaksi baru dienkripsi AES-256-GCM langsung di browser Anda sebelum dikirim ke database. Kunci hanya disimpan di perangkat anggota rumah tangga dan tidak pernah dikirim ke server.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!e2eeInput.trim()) return;
                setPassphrase(e2eeInput.trim());
                setE2eeInput("");
                setMessage(
                  "Kunci Privasi Rumah Tangga aktif di perangkat ini. Gunakan kunci yang sama di perangkat anggota rumah tangga lain agar teks terdekripsi."
                );
              }}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <div className="relative flex-1">
                <Input
                  type={showE2eeInput ? "text" : "password"}
                  aria-label="Kunci Privasi Rumah Tangga"
                  placeholder={
                    hasKey
                      ? "Ganti kunci privasi rumah tangga..."
                      : "Masukkan PIN / frasa sandi rumah tangga (min. 4 karakter)"
                  }
                  minLength={4}
                  value={e2eeInput}
                  onChange={(e) => setE2eeInput(e.target.value)}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowE2eeInput((v) => !v)}
                  aria-label={
                    showE2eeInput ? "Sembunyikan sandi" : "Lihat sandi"
                  }
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] p-1"
                >
                  {showE2eeInput ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              <Button type="submit" disabled={e2eeInput.trim().length < 4}>
                {hasKey ? "Perbarui Kunci" : "Aktifkan Enkripsi"}
              </Button>
              {hasKey ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    clearPassphrase();
                    setMessage("Kunci Privasi dihapus dari perangkat ini.");
                  }}
                  className="text-[var(--danger-text)] border-[var(--danger-border)] hover:bg-[var(--danger-tint)]"
                >
                  Nonaktifkan
                </Button>
              ) : null}
            </form>
            <p className="text-[11px] text-[var(--text-muted)]">
              Catatan penting: simpan kunci ini bersama pasangan/anggota rumah tangga Anda. Karena bersifat zero-knowledge, admin server tidak dapat melihat maupun mereset kunci Anda.
            </p>
          </CardContent>
        </Card>
      ) : null}

      {/* Mobile-friendly Install App & Logout card */}
      <Card>
        <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
          <InstallPwaButton />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={async () => {
              const supabase = createClient();
              await supabase.auth.signOut();
              router.push("/login");
              router.refresh();
            }}
            className="text-[var(--danger-text)] border-[var(--danger-border)] hover:bg-[var(--danger-tint)]"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Keluar Akun
          </Button>
        </CardContent>
      </Card>
        </div>

        {/* Right Column (Super Admin only): New OAuth User Approval Panel */}
        {isSuperAdmin ? (
          <Card className="xl:col-span-5">
            <CardHeader className="flex-row items-start justify-between gap-2 space-y-0">
              <div>
                <div className="flex items-center gap-2">
                  <CardTitle className="flex items-center gap-1.5">
                    <ShieldCheck
                      className="h-4 w-4 text-[var(--accent-text)]"
                      aria-hidden="true"
                    />
                    Persetujuan Pendaftar
                  </CardTitle>
                  {pendingReqCount > 0 ? (
                    <Badge variant="saving">{pendingReqCount} Menunggu</Badge>
                  ) : null}
                </div>
                <CardDescription className="mt-1">
                  Panel Super Admin: konfirmasi akun Google baru sebelum bisa membuat rumah tangga.
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => void reloadAccessRequests()}
                disabled={refreshingReqs}
                aria-label="Muat ulang daftar pendaftar"
                title="Muat ulang"
              >
                <RefreshCw
                  className={cn("h-4 w-4", refreshingReqs && "animate-spin")}
                  aria-hidden="true"
                />
              </Button>
            </CardHeader>
            <CardContent>
              {sortedAccessRequests.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] text-center py-8">
                  Belum ada permintaan pendaftaran akun Google baru.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border-default)]">
                  {sortedAccessRequests.map((req) => {
                    const isBusyRow = reqBusyId === req.id;
                    const initials = (req.full_name || req.email || "U")
                      .slice(0, 2)
                      .toUpperCase();
                    return (
                      <li key={req.id} className="py-3.5 space-y-2.5">
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {req.avatar_url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={req.avatar_url}
                                alt={req.full_name || req.email}
                                width={32}
                                height={32}
                                className="h-8 w-8 rounded-full border border-[var(--border-default)] object-cover shrink-0"
                              />
                            ) : (
                              <div className="h-8 w-8 rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)] text-xs font-bold flex items-center justify-center shrink-0">
                                {initials}
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                                {req.full_name || "Pengguna Baru"}
                              </p>
                              <p className="text-[11px] text-[var(--text-muted)] truncate">
                                {req.email}
                              </p>
                              <p className="text-[10px] text-[var(--text-muted)] mt-0.5">
                                Daftar: {formatDateID(req.created_at)}
                              </p>
                            </div>
                          </div>

                          <Badge
                            variant={
                              req.status === "approved"
                                ? "income"
                                : req.status === "rejected"
                                  ? "danger"
                                  : "saving"
                            }
                            className="shrink-0"
                          >
                            {req.status === "approved"
                              ? "Disetujui"
                              : req.status === "rejected"
                                ? "Ditolak"
                                : "Menunggu"}
                          </Badge>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {req.status !== "approved" ? (
                            <Button
                              type="button"
                              size="sm"
                              disabled={isBusyRow}
                              onClick={() =>
                                void handleUpdateAccessStatus(req, "approved")
                              }
                              className="h-8 px-2.5 text-xs"
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              Setujui
                            </Button>
                          ) : null}
                          {req.status !== "rejected" ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isBusyRow}
                              onClick={() =>
                                void handleUpdateAccessStatus(req, "rejected")
                              }
                              className="h-8 px-2.5 text-xs text-[var(--danger-text)] border-[var(--danger-border)] hover:bg-[var(--danger-tint)]"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                              Tolak
                            </Button>
                          ) : null}
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={isBusyRow}
                            onClick={() => openDeleteAccessModal(req)}
                            aria-label={`Hapus permintaan ${req.email}`}
                            className="h-8 w-8 ml-auto text-[var(--text-muted)] hover:bg-[var(--danger-tint)] hover:text-[var(--danger-text)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        ) : null}
      </div>

      {/* Confirmation Modal for Destructive Account + Household Deletion */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (reqBusyId) return;
          setDeleteTarget(null);
          setDeleteConfirmEmail("");
        }}
        title="Konfirmasi Hapus Akun"
        description="Tindakan ini permanen dan tidak bisa dibatalkan."
        centered
      >
        {deleteTarget ? (
          <form onSubmit={handleConfirmDeleteAccessRequest} className="space-y-4">
            <div className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-tint)] p-3.5 text-xs text-[var(--danger-text)] leading-relaxed flex items-start gap-2.5">
              <AlertTriangle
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
              <Label htmlFor="confirm-delete-email">
                Ketik ulang email untuk konfirmasi:{" "}
                <span className="font-mono text-[var(--text-primary)] select-all">
                  {deleteTarget.email}
                </span>
              </Label>
              <Input
                id="confirm-delete-email"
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
                disabled={Boolean(reqBusyId)}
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
                  Boolean(reqBusyId) ||
                  deleteConfirmEmail.trim().toLowerCase() !==
                    deleteTarget.email.trim().toLowerCase()
                }
                className="w-full sm:w-auto bg-[var(--danger-solid)] hover:bg-[var(--danger-solid)]/90 text-white"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                {reqBusyId ? "Menghapus..." : "Hapus Permanen"}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
