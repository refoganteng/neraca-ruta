"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  MdAutoAwesome,
  MdDeleteOutline,
  MdEdit,
  MdEnhancedEncryption,
  MdLogout,
  MdPersonAdd,
  MdShield,
  MdVisibility,
  MdVisibilityOff,
  MdVpnKey,
} from "react-icons/md";
import { createClient } from "@/lib/supabase/client";
import { FAMILY_ROLE_LABELS } from "@/lib/utils";
import { useHouseholdCrypto } from "@/components/crypto/crypto-provider";
import { isEncryptedText } from "@/lib/crypto";
import { markLedgerMutated } from "@/lib/mutation-sync";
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
  AccessRole,
  FamilyRole,
  Household,
  HouseholdMember,
} from "@/types/database";

interface SettingsClientProps {
  household: Household;
  currentMember: HouseholdMember | null;
  initialMembers: HouseholdMember[];
  initialHasGeminiKey?: boolean;
  initialMaskedGeminiKey?: string | null;
  aiTableReady?: boolean;
}

export function SettingsClient({
  household,
  currentMember,
  initialMembers,
  initialHasGeminiKey = false,
  initialMaskedGeminiKey = null,
  aiTableReady = true,
}: SettingsClientProps) {
  const router = useRouter();
  const {
    isSuperAdmin: isE2eeExempt,
    hasKey,
    setPassphrase,
    clearPassphrase,
    encryptField,
    encryptAmount,
  } = useHouseholdCrypto();
  const [e2eeInput, setE2eeInput] = React.useState("");
  const [showE2eeInput, setShowE2eeInput] = React.useState(false);
  const [migratingE2ee, setMigratingE2ee] = React.useState(false);

  const [hasGeminiKey, setHasGeminiKey] = React.useState(initialHasGeminiKey);
  const [maskedGeminiKey, setMaskedGeminiKey] = React.useState<string | null>(
    initialMaskedGeminiKey
  );
  const [geminiInput, setGeminiInput] = React.useState("");
  const [showGeminiInput, setShowGeminiInput] = React.useState(false);
  const [savingGemini, setSavingGemini] = React.useState(false);
  const isAdmin = currentMember?.access_role === "admin";
  const [hhName, setHhName] = React.useState(household.name);
  const [members, setMembers] = React.useState<HouseholdMember[]>(initialMembers);

  const [inviteName, setInviteName] = React.useState("");
  const [inviteEmail, setInviteEmail] = React.useState("");
  const [inviteFamilyRole, setInviteFamilyRole] = React.useState<FamilyRole>("istri");
  const [inviteAccessRole, setInviteAccessRole] = React.useState<AccessRole>("member");

  const [editingMember, setEditingMember] = React.useState<HouseholdMember | null>(null);
  const [editName, setEditName] = React.useState("");
  const [editEmail, setEditEmail] = React.useState("");
  const [editFamilyRole, setEditFamilyRole] = React.useState<FamilyRole>("lainnya");
  const [editAccessRole, setEditAccessRole] = React.useState<AccessRole>("member");
  const [editError, setEditError] = React.useState<string | null>(null);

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

    const { data: existingRows, error: lookupErr } = await supabase
      .from("household_members")
      .select("id, user_id, status")
      .eq("household_id", household.id)
      .ilike("email", email)
      .limit(1);

    if (lookupErr) {
      setBusy(false);
      setErrorMsg(lookupErr.message);
      return;
    }

    const existing = existingRows?.[0] as
      | { id: string; user_id: string | null; status: string }
      | undefined;

    if (existing) {
      if (existing.status === "revoked") {
        const nextStatus = existing.user_id ? "active" : "invited";
        const { error: reactivateErr } = await supabase
          .from("household_members")
          .update({
            email,
            display_name: inviteName.trim(),
            family_role: inviteFamilyRole,
            access_role: inviteAccessRole,
            status: nextStatus,
            invited_by: user?.id ?? null,
          })
          .eq("id", existing.id);

        setBusy(false);
        if (reactivateErr) {
          setErrorMsg(reactivateErr.message);
          return;
        }

        const savedName = inviteName.trim();
        setInviteName("");
        setInviteEmail("");
        setMessage(
          nextStatus === "active"
            ? `Akses anggota "${savedName}" (${email}) berhasil diaktifkan kembali.`
            : `Undangan untuk "${savedName}" (${email}) berhasil diaktifkan kembali. Saat ia login menggunakan akun Google tersebut, akses akan langsung aktif.`
        );
        await reloadMembers();
        router.refresh();
        return;
      }

      setBusy(false);
      setErrorMsg("Email Google tersebut sudah terdaftar di rumah tangga ini.");
      return;
    }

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

    const savedName = inviteName.trim();
    setInviteName("");
    setInviteEmail("");
    setMessage(
      `Anggota "${savedName}" (${email}) berhasil didaftarkan. Saat ia login menggunakan akun Google tersebut, akses akan langsung aktif.`
    );
    await reloadMembers();
    router.refresh();
  };

  const openEditMember = (member: HouseholdMember) => {
    if (!isAdmin) return;
    setEditingMember(member);
    setEditName(member.display_name);
    setEditEmail(member.email);
    setEditFamilyRole(member.family_role);
    setEditAccessRole(member.access_role);
    setEditError(null);
  };

  const handleSaveEditMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !editingMember) return;
    const trimmedName = editName.trim();
    const trimmedEmail = editEmail.trim().toLowerCase();
    if (!trimmedName) {
      setEditError("Nama panggilan wajib diisi.");
      return;
    }
    if (editingMember.status === "invited" && !trimmedEmail) {
      setEditError("Email Google wajib diisi.");
      return;
    }

    setBusy(true);
    setEditError(null);
    setMessage(null);
    setErrorMsg(null);

    const isSelf = editingMember.id === currentMember?.id;
    const payload: Record<string, string> = {
      display_name: trimmedName,
      family_role: editFamilyRole,
      access_role: isSelf ? editingMember.access_role : editAccessRole,
    };
    if (editingMember.status === "invited") {
      payload.email = trimmedEmail;
    }

    const supabase = createClient();
    const { error } = await supabase
      .from("household_members")
      .update(payload)
      .eq("id", editingMember.id);

    setBusy(false);
    if (error) {
      setEditError(
        error.message.includes("duplicate")
          ? "Email Google tersebut sudah terdaftar di rumah tangga ini."
          : error.message
      );
      return;
    }

    setEditingMember(null);
    setMessage(`Data anggota "${trimmedName}" berhasil diperbarui.`);
    await reloadMembers();
    router.refresh();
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
    if (member.status === "invited" && !member.user_id) {
      await supabase.from("household_members").delete().eq("id", member.id);
    } else {
      await supabase
        .from("household_members")
        .update({ status: "revoked" })
        .eq("id", member.id);
    }
    await reloadMembers();
    router.refresh();
  };

  const handleSaveGeminiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = geminiInput.trim();
    if (!isAdmin || trimmed.length < 15) return;
    setSavingGemini(true);
    setMessage(null);
    setErrorMsg(null);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const { error } = await supabase.from("household_ai_settings").upsert(
        {
          household_id: household.id,
          gemini_api_key: trimmed,
          updated_by: user?.id ?? null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "household_id" }
      );
      if (error) {
        setErrorMsg(error.message);
      } else {
        setHasGeminiKey(true);
        setMaskedGeminiKey(
          trimmed.length > 10
            ? `${trimmed.slice(0, 6)}••••••${trimmed.slice(-4)}`
            : "••••••••"
        );
        setGeminiInput("");
        setMessage(
          "Gemini API Key rumah tangga berhasil disimpan. Semua anggota kini bisa memakai fitur Catat Massal AI / Scan Struk."
        );
        router.refresh();
      }
    } finally {
      setSavingGemini(false);
    }
  };

  const handleRemoveGeminiKey = async () => {
    if (!isAdmin) return;
    if (
      !window.confirm(
        "Hapus Gemini API Key rumah tangga ini? Fitur Catat Massal AI akan nonaktif sampai API Key baru dimasukkan."
      )
    ) {
      return;
    }
    setSavingGemini(true);
    setMessage(null);
    setErrorMsg(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("household_ai_settings")
        .delete()
        .eq("household_id", household.id);
      if (error) {
        setErrorMsg(error.message);
      } else {
        setHasGeminiKey(false);
        setMaskedGeminiKey(null);
        setMessage("Gemini API Key rumah tangga telah dihapus.");
        router.refresh();
      }
    } finally {
      setSavingGemini(false);
    }
  };

  return (
    <div className="w-full space-y-5">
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

      <div className="space-y-5">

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
                        <MdShield className="h-3 w-3" aria-hidden="true" />
                        Admin
                      </Badge>
                    ) : null}
                    <Badge variant={m.status === "active" ? "income" : "saving"}>
                      {m.status === "active" ? "Aktif" : "Menunggu Login"}
                    </Badge>
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">{m.email}</p>
                </div>

                {isAdmin ? (
                  <div className="flex flex-wrap items-center gap-1.5 self-start sm:self-center">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => openEditMember(m)}
                      className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      <MdEdit className="h-3.5 w-3.5" aria-hidden="true" />
                      Edit
                    </Button>
                    {m.id !== currentMember?.id ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleRevoke(m)}
                        className="text-[var(--danger-text)] hover:bg-[var(--danger-tint)]"
                      >
                        <MdDeleteOutline className="h-3.5 w-3.5" aria-hidden="true" />
                        Cabut Akses
                      </Button>
                    ) : null}
                  </div>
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
                <MdPersonAdd className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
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

      {/* Per-Household Gemini AI API Key Card */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <MdAutoAwesome className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
              Asisten AI Catat Massal & Scan Struk (Gemini API Key)
            </CardTitle>
            <Badge variant={hasGeminiKey ? "income" : "neutral"}>
              {hasGeminiKey ? "Aktif" : "Belum Diatur"}
            </Badge>
          </div>
          <CardDescription>
            Simpan Gemini API Key milik rumah tangga Anda untuk membaca catatan WhatsApp dan foto struk belanja secara otomatis (dipecah per item). Dipakai bersama oleh semua anggota rumah tangga dan diproses lewat server.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {!aiTableReady ? (
            <div className="rounded-xl border border-[var(--saving-fill)]/40 bg-[var(--saving-tint)] p-3 text-xs text-[var(--saving-text)]">
              Tabel <code className="font-mono">household_ai_settings</code> belum dibuat di Supabase. Jalankan migrasi SQL terbaru terlebih dahulu.
            </div>
          ) : (
            <>
              {hasGeminiKey ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)]/70 px-3.5 py-2.5">
                  <div className="text-xs text-[var(--text-secondary)]">
                    API Key aktif:{" "}
                    <code className="font-mono font-semibold text-[var(--text-primary)]">
                      {maskedGeminiKey ?? "••••••••"}
                    </code>
                  </div>
                  <Button asChild variant="outline" size="sm">
                    <Link href="/transaksi/bulk">
                      <MdAutoAwesome className="h-3.5 w-3.5" aria-hidden="true" />
                      Buka Catat Massal AI
                    </Link>
                  </Button>
                </div>
              ) : null}

              {isAdmin ? (
                <form
                  onSubmit={handleSaveGeminiKey}
                  className="flex flex-col sm:flex-row gap-2.5"
                >
                  <div className="relative flex-1">
                    <Input
                      type={showGeminiInput ? "text" : "password"}
                      aria-label="Gemini API Key rumah tangga"
                      placeholder={
                        hasGeminiKey
                          ? "Tempel Gemini API Key baru untuk mengganti..."
                          : "Tempel Gemini API Key (dimulai dengan AIza...)"
                      }
                      value={geminiInput}
                      onChange={(e) => setGeminiInput(e.target.value)}
                      className="pr-10 font-mono text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowGeminiInput((v) => !v)}
                      aria-label={
                        showGeminiInput ? "Sembunyikan API Key" : "Lihat API Key"
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] p-1"
                    >
                      {showGeminiInput ? (
                        <MdVisibilityOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <MdVisibility className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <Button
                    type="submit"
                    disabled={savingGemini || geminiInput.trim().length < 15}
                  >
                    {savingGemini
                      ? "Menyimpan..."
                      : hasGeminiKey
                        ? "Ganti API Key"
                        : "Simpan API Key"}
                  </Button>
                  {hasGeminiKey ? (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={savingGemini}
                      onClick={handleRemoveGeminiKey}
                      className="text-[var(--danger-text)] border-[var(--danger-border)] hover:bg-[var(--danger-tint)]"
                    >
                      Hapus
                    </Button>
                  ) : null}
                </form>
              ) : (
                <p className="text-xs text-[var(--text-muted)]">
                  Hanya Admin rumah tangga yang dapat mengatur atau mengganti Gemini API Key.
                </p>
              )}

              <p className="text-[11px] text-[var(--text-muted)]">
                Belum punya API Key? Buat gratis di{" "}
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[var(--accent-text)] underline underline-offset-2"
                >
                  Google AI Studio (aistudio.google.com/apikey)
                </a>
                .
              </p>
            </>
          )}
        </CardContent>
      </Card>

      {/* E2EE Family Privacy Key (for non-super-admin households) */}
      {!isE2eeExempt ? (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <MdVpnKey className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
                Kunci Privasi Rumah Tangga (Enkripsi E2EE)
              </CardTitle>
              <Badge variant={hasKey ? "income" : "neutral"}>
                {hasKey ? "Aktif di Perangkat Ini" : "Belum Diatur"}
              </Badge>
            </div>
            <CardDescription>
              Nominal, deskripsi, dan catatan transaksi maupun transaksi terjadwal dienkripsi AES-256-GCM langsung di browser Anda sebelum dikirim ke database. Kunci hanya disimpan di perangkat anggota rumah tangga dan tidak pernah dikirim ke server.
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
                    <MdVisibilityOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <MdVisibility className="h-4 w-4" aria-hidden="true" />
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
            {hasKey && isAdmin ? (
              <div className="pt-2 border-t border-[var(--border-default)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <p className="text-xs text-[var(--text-secondary)]">
                  Punya transaksi atau jadwal lama yang nominal/deskripsinya belum terenkripsi? Enkripsi semuanya sekarang dengan satu klik.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={migratingE2ee}
                  onClick={async () => {
                    setMigratingE2ee(true);
                    setMessage(null);
                    try {
                      const supabase = createClient();
                      let txCount = 0;
                      let schedCount = 0;

                      const { data: legacyTxs, error: txErr } = await supabase
                        .from("transactions")
                        .select("id, amount, amount_enc, description, notes")
                        .eq("household_id", household.id)
                        .is("amount_enc", null);
                      if (txErr) throw new Error(txErr.message);

                      for (const row of legacyTxs ?? []) {
                        const encAmt = await encryptAmount(Number(row.amount || 0));
                        const encDesc =
                          row.description && !isEncryptedText(row.description)
                            ? await encryptField(row.description)
                            : row.description;
                        const encNotes =
                          row.notes && !isEncryptedText(row.notes)
                            ? await encryptField(row.notes)
                            : row.notes;
                        const { error: uErr } = await supabase
                          .from("transactions")
                          .update({
                            amount: encAmt.amount,
                            amount_enc: encAmt.amount_enc,
                            description: encDesc,
                            notes: encNotes,
                          })
                          .eq("id", row.id);
                        if (uErr) throw new Error(uErr.message);
                        txCount += 1;
                      }

                      const { data: legacyScheds, error: sErr } = await supabase
                        .from("scheduled_transactions")
                        .select("id, amount, amount_enc, description, notes")
                        .eq("household_id", household.id)
                        .is("amount_enc", null);
                      if (sErr) throw new Error(sErr.message);

                      for (const row of legacyScheds ?? []) {
                        const encAmt = await encryptAmount(Number(row.amount || 0));
                        const encDesc =
                          row.description && !isEncryptedText(row.description)
                            ? await encryptField(row.description)
                            : row.description;
                        const encNotes =
                          row.notes && !isEncryptedText(row.notes)
                            ? await encryptField(row.notes)
                            : row.notes;
                        const { error: uErr } = await supabase
                          .from("scheduled_transactions")
                          .update({
                            amount: encAmt.amount,
                            amount_enc: encAmt.amount_enc,
                            description: encDesc,
                            notes: encNotes,
                          })
                          .eq("id", row.id);
                        if (uErr) throw new Error(uErr.message);
                        schedCount += 1;
                      }

                      markLedgerMutated();
                      router.refresh();
                      setMessage(
                        txCount === 0 && schedCount === 0
                          ? "Semua data transaksi dan jadwal Anda sudah terenkripsi penuh."
                          : `Berhasil mengenkripsi ${txCount} transaksi dan ${schedCount} jadwal lama dengan AES-256-GCM.`
                      );
                    } catch (err) {
                      setMessage(
                        err instanceof Error
                          ? `Gagal mengenkripsi data lama: ${err.message}`
                          : "Gagal mengenkripsi data lama."
                      );
                    } finally {
                      setMigratingE2ee(false);
                    }
                  }}
                  className="shrink-0"
                >
                  <MdEnhancedEncryption className="h-4 w-4" aria-hidden="true" />
                  {migratingE2ee ? "Mengenkripsi..." : "Enkripsi Data Lama"}
                </Button>
              </div>
            ) : null}
            <p className="text-[11px] text-[var(--text-muted)]">
              Catatan penting: simpan kunci ini bersama pasangan/anggota rumah tangga Anda. Karena bersifat zero-knowledge, admin server tidak dapat melihat maupun mereset kunci Anda. Jika lupa kunci, data nominal dan deskripsi terenkripsi tidak dapat dipulihkan.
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
            <MdLogout className="h-4 w-4" aria-hidden="true" />
            Keluar Akun
          </Button>
        </CardContent>
      </Card>
      </div>

      {/* Edit Household Member Modal (Admin only) */}
      <Modal
        open={Boolean(editingMember)}
        onClose={() => {
          if (!busy) {
            setEditingMember(null);
            setEditError(null);
          }
        }}
        centered
        title="Edit Anggota Rumah Tangga"
        description={
          editingMember
            ? `Perbarui profil atau hak akses untuk ${editingMember.display_name}.`
            : undefined
        }
        className="sm:max-w-md"
      >
        {editingMember ? (
          <form onSubmit={handleSaveEditMember} className="space-y-4">
            {editError ? (
              <div
                role="alert"
                className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-tint)] p-3 text-xs text-[var(--danger-text)]"
              >
                {editError}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="edit-member-name">Nama Panggilan</Label>
              <Input
                id="edit-member-name"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="Contoh: Arum"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-member-email">Email Google</Label>
              <Input
                id="edit-member-email"
                type="email"
                required
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                disabled={editingMember.status !== "invited"}
              />
              {editingMember.status !== "invited" ? (
                <p className="text-[11px] text-[var(--text-muted)]">
                  Email tidak dapat diubah karena sudah terhubung dengan akun Google aktif.
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label>Peran di Rumah Tangga</Label>
              <ShadcnSelect
                value={editFamilyRole}
                onValueChange={(v) => setEditFamilyRole(v as FamilyRole)}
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

            <div className="space-y-1.5">
              <Label>Hak Akses</Label>
              <ShadcnSelect
                value={editAccessRole}
                onValueChange={(v) => setEditAccessRole(v as AccessRole)}
                disabled={editingMember.id === currentMember?.id}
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
              {editingMember.id === currentMember?.id ? (
                <p className="text-[11px] text-[var(--text-muted)]">
                  Hak akses admin milik sendiri tidak dapat diturunkan.
                </p>
              ) : null}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setEditingMember(null);
                  setEditError(null);
                }}
              >
                Batal
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "Menyimpan..." : "Simpan Perubahan"}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
