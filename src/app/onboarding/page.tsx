"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  MdAdd,
  MdAutoAwesome,
  MdCheck,
  MdDarkMode,
  MdDeleteOutline,
  MdLightMode,
  MdLogout,
  MdVisibility,
  MdVisibilityOff,
  MdVpnKey,
} from "react-icons/md";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/primitives";
import { CurrencyInput } from "@/components/ui/currency-input";
import {
  ShadcnSelect,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTheme } from "@/components/theme-provider";
import { CreatorFooter } from "@/components/layout/creator-footer";
import { DinoLoader } from "@/components/ui/dino-loader";
import { cn, getJakartaTodayISO } from "@/lib/utils";
import { encryptAmountValue, encryptText } from "@/lib/crypto";
import type { CategoryType, FamilyRole, InstitutionType } from "@/types/database";

interface DraftAccount {
  name: string;
  type: "freespace" | "saving";
  institution_type: InstitutionType;
  opening_balance: string;
  goal_name: string;
}

interface DraftCategory {
  name: string;
  type: CategoryType;
  monthly_budget: string;
}

const SAMPLE_GENERAL_CATEGORIES: DraftCategory[] = [
  { name: "Gaji", type: "income", monthly_budget: "" },
  { name: "Bonus / Tunjangan", type: "income", monthly_budget: "" },
  { name: "Makan & Minum", type: "expense", monthly_budget: "1500000" },
  { name: "Belanja Dapur", type: "expense", monthly_budget: "1000000" },
  { name: "Listrik, Air & Internet", type: "expense", monthly_budget: "500000" },
  { name: "Transportasi", type: "expense", monthly_budget: "500000" },
  { name: "Kebutuhan Rumah Tangga", type: "expense", monthly_budget: "600000" },
  { name: "Kesehatan", type: "expense", monthly_budget: "" },
  { name: "Pengeluaran Lainnya", type: "expense", monthly_budget: "" },
];

export default function OnboardingPage() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [step, setStep] = React.useState<1 | 2 | 3 | 4>(1);

  // All text fields start empty using placeholders only (no hardcoded defaults)
  const [householdName, setHouseholdName] = React.useState("");
  const [displayName, setDisplayName] = React.useState("");
  const [familyRole, setFamilyRole] = React.useState<FamilyRole>("kepala_ruta");

  const [goals, setGoals] = React.useState([
    { name: "", target: "", monthly: "" },
  ]);

  const [accounts, setAccounts] = React.useState<DraftAccount[]>([
    {
      name: "",
      type: "freespace",
      institution_type: "bank",
      opening_balance: "",
      goal_name: "",
    },
    {
      name: "",
      type: "saving",
      institution_type: "investment",
      opening_balance: "",
      goal_name: "",
    },
  ]);

  const [categories, setCategories] = React.useState<DraftCategory[]>([
    { name: "", type: "income", monthly_budget: "" },
    { name: "", type: "expense", monthly_budget: "" },
    { name: "", type: "expense", monthly_budget: "" },
  ]);

  const [familyPassphrase, setFamilyPassphrase] = React.useState("");
  const [confirmPassphrase, setConfirmPassphrase] = React.useState("");
  const [showPass, setShowPass] = React.useState(false);
  const [showConfirmPass, setShowConfirmPass] = React.useState(false);

  const [submitting, setSubmitting] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);
  const [accessChecked, setAccessChecked] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    async function verifyAccess() {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        if (active) router.replace("/login");
        return;
      }

      const { data: claimedHouseholdId } = await supabase.rpc(
        "claim_household_invite"
      );
      if (claimedHouseholdId) {
        if (active) router.replace("/");
        return;
      }

      const { data: accessStatus, error } = await supabase.rpc(
        "check_or_request_app_access"
      );
      if (
        active &&
        !error &&
        (accessStatus === "pending" || accessStatus === "rejected")
      ) {
        router.replace("/menunggu-persetujuan");
        return;
      }
      if (active) setAccessChecked(true);
    }
    void verifyAccess();
    return () => {
      active = false;
    };
  }, [router]);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.push("/login");
      router.refresh();
    } catch {
      setSigningOut(false);
    }
  };

  const handleNextStep1 = () => {
    if (!householdName.trim() || !displayName.trim()) {
      setErrorMsg("Nama Rumah Tangga dan Nama Panggilan wajib diisi.");
      return;
    }
    setErrorMsg(null);
    setStep(2);
  };

  const handleFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const pass = familyPassphrase.trim();
    if (pass && pass.length < 4) {
      setErrorMsg("Sandi Rumah Tangga minimal 4 karakter (atau kosongkan jika ingin diatur nanti).");
      return;
    }
    if (pass && pass !== confirmPassphrase.trim()) {
      setErrorMsg("Konfirmasi Sandi Rumah Tangga tidak cocok.");
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.push("/login");
        return;
      }

      const { data: householdId, error: hhErr } = await supabase.rpc(
        "create_household_with_admin",
        {
          p_household_name: householdName.trim(),
          p_display_name: displayName.trim() || user.user_metadata?.full_name || "Admin",
          p_family_role: familyRole,
        }
      );

      if (hhErr || !householdId) {
        throw new Error(hhErr?.message || "Gagal membuat rumah tangga.");
      }

      // If user entered custom categories, replace default non-system categories
      const validCategories = categories.filter((c) => c.name.trim());
      if (validCategories.length > 0) {
        await supabase
          .from("categories")
          .delete()
          .eq("household_id", householdId)
          .eq("is_system", false);

        const { error: catErr } = await supabase.from("categories").insert(
          validCategories.map((c) => ({
            household_id: householdId,
            name: c.name.trim(),
            type: c.type,
            monthly_budget:
              c.type === "expense"
                ? Math.max(0, parseInt(c.monthly_budget || "0", 10) || 0)
                : 0,
            is_system: false,
          }))
        );
        if (catErr) throw new Error(catErr.message);
      }

      // Create saving goals (only filled ones)
      const validGoals = goals.filter((g) => g.name.trim());
      let insertedGoals: { id: string; name: string }[] = [];
      if (validGoals.length > 0) {
        const { data: gData, error: gErr } = await supabase
          .from("saving_goals")
          .insert(
            validGoals.map((g) => ({
              household_id: householdId,
              name: g.name.trim(),
              target_amount: Math.max(0, parseInt(g.target || "0", 10) || 0),
              monthly_target: Math.max(0, parseInt(g.monthly || "0", 10) || 0),
            }))
          )
          .select("id, name");

        if (gErr) throw new Error(gErr.message);
        insertedGoals = gData ?? [];
      }

      const goalMap = new Map<string, string>(
        insertedGoals.map((g) => [g.name, g.id])
      );

      // Create accounts (only filled ones)
      const validAccounts = accounts.filter((a) => a.name.trim());
      if (validAccounts.length > 0) {
        const { data: insertedAccounts, error: aErr } = await supabase
          .from("accounts")
          .insert(
            validAccounts.map((a) => ({
              household_id: householdId,
              name: a.name.trim(),
              type: a.type,
              institution_type: a.institution_type,
              color: a.type === "freespace" ? "#3F6212" : "#A16207",
            }))
          )
          .select("id, name, type");

        if (aErr) throw new Error(aErr.message);

        const accMap = new Map<string, string>(
          (insertedAccounts ?? []).map((a) => [a.name, a.id])
        );

        // Insert SAVEbefore (opening_balance) entries where opening_balance > 0
        const today = getJakartaTodayISO();
        const openingRows = (
          await Promise.all(
            validAccounts.map(async (a) => {
              const amt = parseInt(a.opening_balance || "0", 10) || 0;
              if (amt <= 0) return null;
              const encAmt = pass
                ? await encryptAmountValue(amt, pass, householdId)
                : { amount: amt, amount_enc: null };
              const descPlain = `Saldo Awal ${a.name.trim()}`;
              const notesPlain = "SAVEbefore saat onboarding rumah tangga";
              return {
                household_id: householdId,
                date: today,
                type: "opening_balance",
                amount: encAmt.amount,
                amount_enc: encAmt.amount_enc,
                target_account_id: accMap.get(a.name.trim()) ?? null,
                target_goal_id:
                  a.type === "saving"
                    ? goalMap.get(a.goal_name) ?? insertedGoals[0]?.id ?? null
                    : null,
                actor: displayName.trim() || "Admin",
                created_by: user.id,
                description: pass
                  ? await encryptText(descPlain, pass, householdId)
                  : descPlain,
                notes: pass
                  ? await encryptText(notesPlain, pass, householdId)
                  : notesPlain,
              };
            })
          )
        ).filter((row): row is NonNullable<typeof row> => row !== null);

        if (openingRows.length > 0) {
          const { error: txErr } = await supabase
            .from("transactions")
            .insert(openingRows);
          if (txErr) throw new Error(txErr.message);
        }
      }

      // Save E2EE family passphrase locally if set (never sent to Supabase!)
      if (pass && typeof window !== "undefined") {
        try {
          window.localStorage.setItem(`neruta-e2ee-pass:${householdId}`, pass);
        } catch {
          // ignore storage quota errors
        }
      }

      await supabase
        .from("households")
        .update({ onboarding_completed: true })
        .eq("id", householdId);

      router.push("/");
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Terjadi kesalahan.");
      setSubmitting(false);
    }
  };

  const steps = [
    { id: 1 as const, label: "Identitas" },
    { id: 2 as const, label: "Wadah & Tabungan" },
    { id: 3 as const, label: "Kategori" },
    { id: 4 as const, label: "Sandi Rumah Tangga" },
  ];

  if (!accessChecked) {
    return (
      <main className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center">
        <DinoLoader message="Sabar ya, Kak! Dino sedang cek status akses..." />
      </main>
    );
  }

  return (
    <main className="relative min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden flex items-center justify-center p-4 sm:p-6">
      {/* Subtle ledger-paper grid background matching /login */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "linear-gradient(to right, var(--border-default) 1px, transparent 1px), linear-gradient(to bottom, var(--border-default) 1px, transparent 1px)",
          backgroundSize: "44px 44px",
          maskImage:
            "radial-gradient(ellipse 80% 75% at 50% 50%, #000 55%, transparent 100%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 80% 75% at 50% 50%, #000 55%, transparent 100%)",
          opacity: 0.7,
        }}
      />

      {/* Centered Bordered Container */}
      <div className="relative z-10 w-full max-w-3xl rounded-2xl border border-[var(--border-default)]/80 bg-[var(--bg-surface)]/95 backdrop-blur-xs shadow-sm">
        {/* Header Bar */}
        <div className="px-6 sm:px-8 pt-6 pb-5 border-b border-[var(--border-default)]/70">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo-aplikasi-sidebar.webp"
                alt="NERUTA"
                width={132}
                height={48}
                className="h-9 sm:h-10 w-auto object-contain shrink-0"
              />
              <div className="min-w-0">
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--accent-tint)] text-[var(--accent-text)]">
                  Setup Awal
                </span>
                <p className="text-xs text-[var(--text-muted)] mt-1 truncate">
                  Atur rumah tangga, wadah, kategori, dan sandi privasi rumah tangga Anda.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleSignOut}
                disabled={signingOut || submitting}
                className="text-xs text-[var(--text-muted)] hover:text-[var(--danger-text)]"
                title="Batal dan keluar ke halaman login"
              >
                <MdLogout className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">
                  {signingOut ? "Keluar..." : "Keluar"}
                </span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={toggleTheme}
                aria-label={
                  theme === "dark" ? "Aktifkan mode terang" : "Aktifkan mode gelap"
                }
                title={theme === "dark" ? "Mode Terang" : "Mode Gelap"}
              >
                {theme === "dark" ? (
                  <MdLightMode className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <MdDarkMode className="h-4 w-4" aria-hidden="true" />
                )}
              </Button>
            </div>
          </div>

          {/* 4-Step Indicator */}
          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2">
            {steps.map((s) => {
              const isActive = step === s.id;
              const isDone = step > s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    if (s.id < step) {
                      setErrorMsg(null);
                      setStep(s.id);
                    }
                  }}
                  disabled={s.id > step}
                  className={cn(
                    "flex items-center gap-2 rounded-xl border px-3 py-2 text-left transition-colors",
                    isActive
                      ? "border-[var(--accent-solid)] bg-[var(--accent-tint)] text-[var(--accent-text)]"
                      : isDone
                        ? "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-muted)] cursor-pointer"
                        : "border-[var(--border-default)]/70 bg-transparent text-[var(--text-muted)] cursor-default"
                  )}
                >
                  <span
                    className={cn(
                      "h-5 w-5 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0",
                      isActive
                        ? "bg-[var(--accent-solid)] text-white"
                        : isDone
                          ? "bg-[var(--accent-solid)]/20 text-[var(--accent-text)]"
                          : "bg-[var(--bg-muted)] text-[var(--text-muted)]"
                    )}
                  >
                    {isDone ? <MdCheck className="h-3 w-3" aria-hidden="true" /> : s.id}
                  </span>
                  <span className="text-xs font-semibold truncate">{s.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleFinish} className="p-6 sm:p-8">
          {step === 1 ? (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-lg font-bold text-[var(--text-primary)]">
                  Identitas Rumah Tangga
                </h1>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Anda menjadi Admin pertama dan dapat mengundang akun Google anggota rumah tangga lain di menu Pengaturan.
                </p>
              </div>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="hh-name">Nama Rumah Tangga</Label>
                  <Input
                    id="hh-name"
                    required
                    value={householdName}
                    onChange={(e) => setHouseholdName(e.target.value)}
                    placeholder="Contoh: Rumah Tangga Bahagia"
                    className="h-10"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="member-name">Nama Panggilan Anda</Label>
                    <Input
                      id="member-name"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Contoh: Budi"
                      className="h-10"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Peran di Rumah Tangga</Label>
                    <ShadcnSelect
                      value={familyRole}
                      onValueChange={(v) => setFamilyRole(v as FamilyRole)}
                    >
                      <SelectTrigger className="h-10">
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
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Siapa pun yang mendaftar (termasuk Istri) otomatis menjadi
                      Admin Ruta dan bisa menambahkan Kepala Ruta, Suami, Istri,
                      maupun Anak di menu Pengaturan.
                    </p>
                  </div>
                </div>
              </div>

              {errorMsg ? (
                <div
                  role="alert"
                  className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-tint)] p-3 text-xs text-[var(--danger-text)]"
                >
                  {errorMsg}
                </div>
              ) : null}

              <div className="pt-2 flex justify-end">
                <Button type="button" onClick={handleNextStep1}>
                  Lanjut ke Wadah & Tabungan
                </Button>
              </div>
            </div>
          ) : step === 2 ? (
            <div className="space-y-6">
              <div className="max-h-[430px] overflow-y-auto pr-1 space-y-6">
                {/* Alokasi Tabungan */}
                <section className="space-y-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                      Alokasi Tabungan (Opsional)
                    </h2>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      Tentukan tujuan tabungan rumah tangga. Boleh dikosongkan dulu dan diatur nanti di menu Tabungan.
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    {goals.map((g, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/50 p-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                      >
                        <div className="sm:col-span-5 space-y-1.5">
                          <Label htmlFor={`goal-name-${idx}`}>Nama Alokasi</Label>
                          <Input
                            id={`goal-name-${idx}`}
                            placeholder="Contoh: Dana Darurat"
                            value={g.name}
                            onChange={(e) => {
                              const next = [...goals];
                              next[idx] = { ...g, name: e.target.value };
                              setGoals(next);
                            }}
                            className="h-10"
                          />
                        </div>
                        <div className="sm:col-span-3 space-y-1.5">
                          <Label htmlFor={`goal-target-${idx}`}>Target Akhir</Label>
                          <CurrencyInput
                            id={`goal-target-${idx}`}
                            placeholder="50.000.000"
                            value={g.target}
                            onValueChange={(val) => {
                              const next = [...goals];
                              next[idx] = { ...g, target: val };
                              setGoals(next);
                            }}
                            className="h-10"
                          />
                        </div>
                        <div className="sm:col-span-3 space-y-1.5">
                          <Label htmlFor={`goal-monthly-${idx}`}>Target / Bulan</Label>
                          <CurrencyInput
                            id={`goal-monthly-${idx}`}
                            placeholder="1.000.000"
                            value={g.monthly}
                            onValueChange={(val) => {
                              const next = [...goals];
                              next[idx] = { ...g, monthly: val };
                              setGoals(next);
                            }}
                            className="h-10"
                          />
                        </div>
                        <div className="sm:col-span-1 flex justify-end">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-10 w-10"
                            aria-label="Hapus alokasi"
                            onClick={() => setGoals(goals.filter((_, i) => i !== idx))}
                          >
                            <MdDeleteOutline className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setGoals([...goals, { name: "", target: "", monthly: "" }])
                    }
                  >
                    <MdAdd className="h-3.5 w-3.5" aria-hidden="true" /> Tambah Alokasi
                  </Button>
                </section>

                <div className="border-t border-[var(--border-default)]/70" />

                {/* Wadah Uang & Saldo Awal */}
                <section className="space-y-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                      Wadah Uang & Saldo Awal
                    </h2>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      Isi rekening bank, e-wallet, dompet tunai, atau instrumen tabungan Anda beserta saldo awalnya.
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    {accounts.map((a, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/50 p-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                      >
                        <div className="sm:col-span-4 space-y-1.5">
                          <Label htmlFor={`acc-name-${idx}`}>Nama Wadah</Label>
                          <Input
                            id={`acc-name-${idx}`}
                            placeholder={
                              a.type === "freespace"
                                ? "Contoh: BCA / Tunai"
                                : "Contoh: Bibit / Emas"
                            }
                            value={a.name}
                            onChange={(e) => {
                              const next = [...accounts];
                              next[idx] = { ...a, name: e.target.value };
                              setAccounts(next);
                            }}
                            className="h-10"
                          />
                        </div>
                        <div className="sm:col-span-3 space-y-1.5">
                          <Label>Jenis Wadah</Label>
                          <ShadcnSelect
                            value={a.type}
                            onValueChange={(v) => {
                              const next = [...accounts];
                              next[idx] = {
                                ...a,
                                type: v as "freespace" | "saving",
                              };
                              setAccounts(next);
                            }}
                          >
                            <SelectTrigger className="h-10">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="freespace">Freespace</SelectItem>
                              <SelectItem value="saving">Tabungan</SelectItem>
                            </SelectContent>
                          </ShadcnSelect>
                        </div>
                        <div className="sm:col-span-4 space-y-1.5">
                          <Label htmlFor={`acc-bal-${idx}`}>Saldo Awal</Label>
                          <CurrencyInput
                            id={`acc-bal-${idx}`}
                            placeholder="0"
                            value={a.opening_balance}
                            onValueChange={(val) => {
                              const next = [...accounts];
                              next[idx] = { ...a, opening_balance: val };
                              setAccounts(next);
                            }}
                            className="h-10"
                          />
                        </div>
                        <div className="sm:col-span-1 flex justify-end">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-10 w-10"
                            aria-label="Hapus wadah"
                            onClick={() =>
                              setAccounts(accounts.filter((_, i) => i !== idx))
                            }
                          >
                            <MdDeleteOutline className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setAccounts([
                        ...accounts,
                        {
                          name: "",
                          type: "freespace",
                          institution_type: "bank",
                          opening_balance: "",
                          goal_name: goals[0]?.name || "",
                        },
                      ])
                    }
                  >
                    <MdAdd className="h-3.5 w-3.5" aria-hidden="true" /> Tambah Wadah
                  </Button>
                </section>
              </div>

              <div className="pt-3 border-t border-[var(--border-default)]/70 flex items-center justify-between gap-3">
                <Button type="button" variant="outline" onClick={() => setStep(1)}>
                  Kembali
                </Button>
                <Button type="button" onClick={() => setStep(3)}>
                  Lanjut ke Kategori
                </Button>
              </div>
            </div>
          ) : step === 3 ? (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                    Kategori Transaksi (Opsional)
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    Isi kategori sesuai kebiasaan rumah tangga Anda, atau klik tombol contoh untuk mengisi cepat. Kosongkan budget jika non-rutin.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setCategories(SAMPLE_GENERAL_CATEGORIES)}
                  className="shrink-0 text-xs"
                >
                  <MdAutoAwesome className="h-3.5 w-3.5" aria-hidden="true" />
                  Isi Contoh Umum
                </Button>
              </div>

              {/* Explicit Column Headers for Desktop */}
              <div className="hidden sm:grid sm:grid-cols-12 gap-2.5 px-3 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                <span className="sm:col-span-5">Nama Kategori</span>
                <span className="sm:col-span-3">Jenis</span>
                <span className="sm:col-span-3">Budget / Bulan</span>
                <span className="sm:col-span-1 text-right">Hapus</span>
              </div>

              <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                {categories.map((c, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/50 p-2.5"
                  >
                    <div className="sm:col-span-5 space-y-1 sm:space-y-0">
                      <Label className="sm:hidden text-[11px]">Nama Kategori</Label>
                      <Input
                        aria-label="Nama kategori"
                        value={c.name}
                        placeholder={
                          c.type === "income"
                            ? "Contoh: Gaji / Usaha"
                            : "Contoh: Makan & Minum"
                        }
                        onChange={(e) => {
                          const next = [...categories];
                          next[idx] = { ...c, name: e.target.value };
                          setCategories(next);
                        }}
                        className="h-10 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-3 space-y-1 sm:space-y-0">
                      <Label className="sm:hidden text-[11px]">Jenis</Label>
                      <ShadcnSelect
                        value={c.type}
                        onValueChange={(v) => {
                          const next = [...categories];
                          next[idx] = { ...c, type: v as CategoryType };
                          setCategories(next);
                        }}
                      >
                        <SelectTrigger className="h-10 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="expense">Pengeluaran</SelectItem>
                          <SelectItem value="income">Pendapatan</SelectItem>
                        </SelectContent>
                      </ShadcnSelect>
                    </div>
                    <div className="sm:col-span-3 space-y-1 sm:space-y-0">
                      <Label className="sm:hidden text-[11px]">Budget / Bulan</Label>
                      {c.type === "expense" ? (
                        <CurrencyInput
                          aria-label="Budget bulanan"
                          placeholder="Non-rutin"
                          value={c.monthly_budget}
                          onValueChange={(val) => {
                            const next = [...categories];
                            next[idx] = { ...c, monthly_budget: val };
                            setCategories(next);
                          }}
                          className="h-10 text-xs"
                        />
                      ) : (
                        <div className="h-10 flex items-center px-3 rounded-xl border border-dashed border-[var(--border-default)] text-[11px] text-[var(--text-muted)]">
                          Pemasukan
                        </div>
                      )}
                    </div>
                    <div className="sm:col-span-1 flex justify-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Hapus kategori"
                        onClick={() =>
                          setCategories(categories.filter((_, i) => i !== idx))
                        }
                        className="h-10 w-10"
                      >
                        <MdDeleteOutline className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setCategories([
                    ...categories,
                    { name: "", type: "expense", monthly_budget: "" },
                  ])
                }
              >
                <MdAdd className="h-3.5 w-3.5" aria-hidden="true" /> Tambah Kategori
              </Button>

              <div className="pt-3 border-t border-[var(--border-default)]/70 flex items-center justify-between gap-3">
                <Button type="button" variant="outline" onClick={() => setStep(2)}>
                  Kembali
                </Button>
                <Button type="button" onClick={() => setStep(4)}>
                  Lanjut ke Sandi Rumah Tangga
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-xl bg-[var(--accent-tint)] text-[var(--accent-text)] flex items-center justify-center shrink-0 mt-0.5">
                  <MdVpnKey className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                    Sandi Privasi Rumah Tangga (Opsional)
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                    Mengenkripsi deskripsi dan catatan transaksi langsung di browser (AES-256-GCM) sehingga developer maupun pengelola database tidak dapat membacanya. Dapat diubah kapan saja di menu Pengaturan.
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/50 p-4 space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <Label htmlFor="e2ee-pass">Sandi Rumah Tangga</Label>
                    <div className="relative">
                      <Input
                        id="e2ee-pass"
                        type={showPass ? "text" : "password"}
                        placeholder="Minimal 4 karakter (atau kosongkan)"
                        value={familyPassphrase}
                        onChange={(e) => setFamilyPassphrase(e.target.value)}
                        className="h-10 pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((v) => !v)}
                        aria-label={showPass ? "Sembunyikan sandi" : "Lihat sandi"}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] p-1"
                      >
                        {showPass ? (
                          <MdVisibilityOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <MdVisibility className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="e2ee-confirm">Ulangi Sandi Rumah Tangga</Label>
                    <div className="relative">
                      <Input
                        id="e2ee-confirm"
                        type={showConfirmPass ? "text" : "password"}
                        placeholder="Ketik ulang sandi yang sama"
                        disabled={!familyPassphrase.trim()}
                        value={confirmPassphrase}
                        onChange={(e) => setConfirmPassphrase(e.target.value)}
                        className="h-10 pr-10"
                      />
                      <button
                        type="button"
                        disabled={!familyPassphrase.trim()}
                        onClick={() => setShowConfirmPass((v) => !v)}
                        aria-label={
                          showConfirmPass
                            ? "Sembunyikan konfirmasi sandi"
                            : "Lihat konfirmasi sandi"
                        }
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-40 p-1"
                      >
                        {showConfirmPass ? (
                          <MdVisibilityOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <MdVisibility className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <ul className="text-[11px] text-[var(--text-secondary)] space-y-1 list-disc pl-4">
                  <li>
                    Sandi ini hanya tersimpan di browser perangkat Anda dan tidak pernah dikirim ke server.
                  </li>
                  <li>
                    Jika Anda mengundang pasangan/anggota rumah tangga, mereka cukup memasukkan sandi yang sama <strong>1 kali</strong> saat login di perangkat masing-masing.
                  </li>
                  <li>
                    Boleh dikosongkan sekarang jika belum ingin mengaktifkan enkripsi.
                  </li>
                </ul>
              </div>

              {errorMsg ? (
                <div
                  role="alert"
                  className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-tint)] p-3 text-xs text-[var(--danger-text)]"
                >
                  {errorMsg}
                </div>
              ) : null}

              <div className="pt-3 border-t border-[var(--border-default)]/70 flex items-center justify-between gap-3">
                <Button type="button" variant="outline" onClick={() => setStep(3)}>
                  Kembali
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? "Menyimpan..." : "Simpan & Buka Dashboard"}
                </Button>
              </div>
            </div>
          )}
        </form>

        {/* Footer inside Onboarding Modal matching /login */}
        <div className="border-t border-[var(--border-default)]/70 px-6 sm:px-8 py-3.5">
          <CreatorFooter />
        </div>
      </div>
    </main>
  );
}
