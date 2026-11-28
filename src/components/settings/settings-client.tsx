"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { LogOut, Shield, Trash2, UserPlus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { FAMILY_ROLE_LABELS } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
}

export function SettingsClient({
  household,
  currentMember,
  initialMembers,
}: SettingsClientProps) {
  const router = useRouter();
  const isAdmin = currentMember?.access_role === "admin";
  const [hhName, setHhName] = React.useState(household.name);
  const [members, setMembers] = React.useState<HouseholdMember[]>(initialMembers);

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

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Pengaturan Rumah Tangga
        </h1>
        <p className="text-xs text-[var(--text-muted)]">
          Kelola profil rumah tangga dan daftarkan akun Google anggota keluarga agar bisa ikut mencatat.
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
                  <Label>Peran Keluarga</Label>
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
  );
}
