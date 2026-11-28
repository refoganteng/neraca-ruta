"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus, Scale, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/primitives";
import type { FamilyRole, InstitutionType } from "@/types/database";

interface DraftAccount {
  name: string;
  type: "freespace" | "saving";
  institution_type: InstitutionType;
  opening_balance: string;
  goal_name: string;
}

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = React.useState<1 | 2>(1);
  const [householdName, setHouseholdName] = React.useState("Neraca Rumah Tangga");
  const [displayName, setDisplayName] = React.useState("");
  const [familyRole, setFamilyRole] = React.useState<FamilyRole>("kepala_ruta");

  const [goals, setGoals] = React.useState([
    { name: "Dana Darurat", target: "50000000", monthly: "1000000" },
    { name: "Rumah", target: "250000000", monthly: "3000000" },
  ]);

  const [accounts, setAccounts] = React.useState<DraftAccount[]>([
    {
      name: "Rekening Utama",
      type: "freespace",
      institution_type: "bank",
      opening_balance: "0",
      goal_name: "",
    },
    {
      name: "Dompet Tunai",
      type: "freespace",
      institution_type: "cash",
      opening_balance: "0",
      goal_name: "",
    },
    {
      name: "Tabungan / Investasi",
      type: "saving",
      institution_type: "investment",
      opening_balance: "0",
      goal_name: "Dana Darurat",
    },
  ]);

  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const handleFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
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
          p_household_name: householdName,
          p_display_name: displayName || user.user_metadata?.full_name || "Admin",
          p_family_role: familyRole,
        }
      );

      if (hhErr || !householdId) {
        throw new Error(hhErr?.message || "Gagal membuat rumah tangga.");
      }

      // Create saving goals
      const validGoals = goals.filter((g) => g.name.trim());
      const { data: insertedGoals, error: gErr } = await supabase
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

      const goalMap = new Map<string, string>(
        (insertedGoals ?? []).map((g) => [g.name, g.id])
      );

      // Create accounts
      const validAccounts = accounts.filter((a) => a.name.trim());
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
      const today = new Date().toISOString().slice(0, 10);
      const openingRows = validAccounts
        .map((a) => {
          const amt = parseInt(a.opening_balance || "0", 10) || 0;
          if (amt <= 0) return null;
          return {
            household_id: householdId,
            date: today,
            type: "opening_balance",
            amount: amt,
            target_account_id: accMap.get(a.name.trim()) ?? null,
            target_goal_id:
              a.type === "saving"
                ? goalMap.get(a.goal_name) ?? insertedGoals?.[0]?.id ?? null
                : null,
            actor: displayName || "Admin",
            created_by: user.id,
            description: `Saldo Awal ${a.name.trim()}`,
            notes: "SAVEbefore saat onboarding rumah tangga",
          };
        })
        .filter((row): row is NonNullable<typeof row> => row !== null);

      if (openingRows.length > 0) {
        const { error: txErr } = await supabase
          .from("transactions")
          .insert(openingRows);
        if (txErr) throw new Error(txErr.message);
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

  return (
    <main className="min-h-screen bg-[#F6F7F4] py-8 px-4">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-[#3F6212] text-white flex items-center justify-center">
            <Scale className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-[#161916]">
              Siapkan Neraca Rumah Tangga
            </h1>
            <p className="text-xs text-[#636A63]">
              Mulai dari Freespace Rp 0 dengan memasukkan saldo awal (SAVEbefore) ke wadah tabungan.
            </p>
          </div>
        </div>

        <form onSubmit={handleFinish}>
          {step === 1 ? (
            <Card>
              <CardHeader>
                <CardTitle>Langkah 1: Identitas Rumah Tangga</CardTitle>
                <CardDescription>
                  Anda akan menjadi Admin pertama dan bisa mengundang anggota keluarga lain setelah ini.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="hh-name">Nama Rumah Tangga</Label>
                  <Input
                    id="hh-name"
                    required
                    value={householdName}
                    onChange={(e) => setHouseholdName(e.target.value)}
                    placeholder="Contoh: Neraca Ruta AR"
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
                      placeholder="Contoh: Revo"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="member-role">Peran di Rumah Tangga</Label>
                    <Select
                      id="member-role"
                      value={familyRole}
                      onChange={(e) => setFamilyRole(e.target.value as FamilyRole)}
                    >
                      <option value="kepala_ruta">Kepala Ruta</option>
                      <option value="suami">Suami</option>
                      <option value="istri">Istri</option>
                      <option value="anak">Anak</option>
                      <option value="lainnya">Lainnya</option>
                    </Select>
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <Button type="button" onClick={() => setStep(2)}>
                    Lanjut ke Wadah & Saldo Awal
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Langkah 2A: Alokasi Tabungan</CardTitle>
                  <CardDescription>
                    Tentukan tujuan tabungan keluarga Anda. Bisa ditambah kapan saja.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {goals.map((g, idx) => (
                    <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                      <div className="sm:col-span-5 space-y-1">
                        <Label htmlFor={`goal-name-${idx}`}>Nama Alokasi</Label>
                        <Input
                          id={`goal-name-${idx}`}
                          value={g.name}
                          onChange={(e) => {
                            const next = [...goals];
                            next[idx] = { ...g, name: e.target.value };
                            setGoals(next);
                          }}
                        />
                      </div>
                      <div className="sm:col-span-3 space-y-1">
                        <Label htmlFor={`goal-target-${idx}`}>Target Akhir (Rp)</Label>
                        <Input
                          id={`goal-target-${idx}`}
                          type="number"
                          min={0}
                          value={g.target}
                          onChange={(e) => {
                            const next = [...goals];
                            next[idx] = { ...g, target: e.target.value };
                            setGoals(next);
                          }}
                        />
                      </div>
                      <div className="sm:col-span-3 space-y-1">
                        <Label htmlFor={`goal-monthly-${idx}`}>Target/Bulan (Rp)</Label>
                        <Input
                          id={`goal-monthly-${idx}`}
                          type="number"
                          min={0}
                          value={g.monthly}
                          onChange={(e) => {
                            const next = [...goals];
                            next[idx] = { ...g, monthly: e.target.value };
                            setGoals(next);
                          }}
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label="Hapus alokasi"
                          onClick={() => setGoals(goals.filter((_, i) => i !== idx))}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setGoals([...goals, { name: "", target: "0", monthly: "0" }])
                    }
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Tambah Alokasi
                  </Button>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Langkah 2B: Wadah Uang & Saldo Awal (SAVEbefore)</CardTitle>
                  <CardDescription>
                    Biarkan saldo awal Freespace di Rp 0 dan masukkan uang yang sudah dimiliki ke wadah Tabungan.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {accounts.map((a, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-[#E4E7E0] p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end"
                    >
                      <div className="sm:col-span-4 space-y-1">
                        <Label htmlFor={`acc-name-${idx}`}>Nama Wadah</Label>
                        <Input
                          id={`acc-name-${idx}`}
                          value={a.name}
                          onChange={(e) => {
                            const next = [...accounts];
                            next[idx] = { ...a, name: e.target.value };
                            setAccounts(next);
                          }}
                        />
                      </div>
                      <div className="sm:col-span-3 space-y-1">
                        <Label htmlFor={`acc-type-${idx}`}>Jenis Wadah</Label>
                        <Select
                          id={`acc-type-${idx}`}
                          value={a.type}
                          onChange={(e) => {
                            const next = [...accounts];
                            next[idx] = {
                              ...a,
                              type: e.target.value as "freespace" | "saving",
                            };
                            setAccounts(next);
                          }}
                        >
                          <option value="freespace">Freespace (Belanja)</option>
                          <option value="saving">Tabungan</option>
                        </Select>
                      </div>
                      <div className="sm:col-span-4 space-y-1">
                        <Label htmlFor={`acc-bal-${idx}`}>Saldo Awal (Rp)</Label>
                        <Input
                          id={`acc-bal-${idx}`}
                          type="number"
                          min={0}
                          value={a.opening_balance}
                          onChange={(e) => {
                            const next = [...accounts];
                            next[idx] = { ...a, opening_balance: e.target.value };
                            setAccounts(next);
                          }}
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label="Hapus wadah"
                          onClick={() =>
                            setAccounts(accounts.filter((_, i) => i !== idx))
                          }
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>
                  ))}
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
                          opening_balance: "0",
                          goal_name: goals[0]?.name || "",
                        },
                      ])
                    }
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Tambah Wadah
                  </Button>

                  {errorMsg ? (
                    <div
                      role="alert"
                      className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#B91C1C]"
                    >
                      {errorMsg}
                    </div>
                  ) : null}

                  <div className="pt-3 flex items-center justify-between gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setStep(1)}
                    >
                      Kembali
                    </Button>
                    <Button type="submit" disabled={submitting}>
                      {submitting ? "Menyimpan..." : "Simpan & Buka Dashboard"}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </form>
      </div>
    </main>
  );
}
