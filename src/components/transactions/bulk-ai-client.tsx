"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  MdAdd,
  MdArrowBack,
  MdAutoAwesome,
  MdCheckCircle,
  MdClose,
  MdDeleteOutline,
  MdDoneAll,
  MdPhotoCamera,
  MdReceiptLong,
  MdSettings,
  MdUploadFile,
  MdWarningAmber,
} from "react-icons/md";
import { createClient } from "@/lib/supabase/client";
import { markLedgerMutated } from "@/lib/mutation-sync";
import { useHouseholdCrypto } from "@/components/crypto/crypto-provider";
import {
  cn,
  FAMILY_ROLE_LABELS,
  formatIDR,
  getJakartaTodayISO,
} from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge, Input, Label } from "@/components/ui/primitives";
import { Checkbox } from "@/components/ui/checkbox";
import { CurrencyInput } from "@/components/ui/currency-input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  ShadcnSelect,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { ParsedBulkTxDraft } from "@/app/api/ai/parse-transactions/route";
import type {
  AccountWithBalance,
  CategoryItem,
  GoalWithBalance,
  HouseholdMember,
  SavingUsageStatus,
} from "@/types/database";

type BulkRowKind = "expense" | "income" | "saving_deposit" | "transfer";

interface BulkDraftRow {
  localId: string;
  selected: boolean;
  date: string;
  kind: BulkRowKind;
  amount: string; // digits string
  description: string;
  notes: string;
  category_id: string;
  source_account_id: string;
  target_account_id: string;
  source_goal_id: string;
  target_goal_id: string;
  saving_usage_status: SavingUsageStatus;
  actor_value: string;
  confidence_note: string;
}

interface UploadedImageItem {
  id: string;
  name: string;
  previewUrl: string;
  mimeType: string;
  data: string; // raw base64
}

interface BulkAiClientProps {
  householdId: string;
  currentMember: HouseholdMember | null;
  members: HouseholdMember[];
  accounts: AccountWithBalance[];
  goals: GoalWithBalance[];
  categories: CategoryItem[];
  initialHasGeminiKey: boolean;
  aiTableReady: boolean;
  embedded?: boolean;
}

function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

async function compressImageToBase64(
  file: File
): Promise<{ mimeType: string; data: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Format gambar tidak dapat dibaca."));
      img.onload = () => {
        const maxSide = 1600;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          if (width >= height) {
            height = Math.round((height * maxSide) / width);
            width = maxSide;
          } else {
            width = Math.round((width * maxSide) / height);
            height = maxSide;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas tidak tersedia di browser."));
          return;
        }
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
        const commaIdx = dataUrl.indexOf(",");
        resolve({
          mimeType: "image/jpeg",
          data: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl,
          previewUrl: dataUrl,
        });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function createEmptyRow(): BulkDraftRow {
  return {
    localId: makeId(),
    selected: true,
    date: getJakartaTodayISO(),
    kind: "expense",
    amount: "",
    description: "",
    notes: "",
    category_id: "",
    source_account_id: "",
    target_account_id: "",
    source_goal_id: "",
    target_goal_id: "",
    saving_usage_status: "habis_pakai",
    actor_value: "",
    confidence_note: "",
  };
}

export function BulkAiClient({
  householdId,
  currentMember,
  members,
  accounts,
  goals,
  categories,
  initialHasGeminiKey,
  aiTableReady,
  embedded = false,
}: BulkAiClientProps) {
  const router = useRouter();
  const { encryptField } = useHouseholdCrypto();
  const isAdmin = currentMember?.access_role === "admin";

  const [hasGeminiKey, setHasGeminiKey] = React.useState(initialHasGeminiKey);
  const [quickKeyInput, setQuickKeyInput] = React.useState("");
  const [savingQuickKey, setSavingQuickKey] = React.useState(false);

  const [noteText, setNoteText] = React.useState("");
  const [images, setImages] = React.useState<UploadedImageItem[]>([]);
  const [parsing, setParsing] = React.useState(false);
  const [parseSummary, setParseSummary] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);

  const [rows, setRows] = React.useState<BulkDraftRow[]>([]);
  const [submitting, setSubmitting] = React.useState(false);

  // Quick mass-fill state (for applying source account / actor / date to empty rows in 1 click)
  const [massAccountId, setMassAccountId] = React.useState("");
  const [massActorValue, setMassActorValue] = React.useState("");
  const [massDate, setMassDate] = React.useState("");

  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const cameraInputRef = React.useRef<HTMLInputElement>(null);

  const accountMap = React.useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );
  const freespaceAccounts = React.useMemo(
    () => accounts.filter((a) => a.type === "freespace"),
    [accounts]
  );
  const savingAccounts = React.useMemo(
    () => accounts.filter((a) => a.type === "saving"),
    [accounts]
  );
  const expenseCategories = React.useMemo(
    () => categories.filter((c) => c.type === "expense"),
    [categories]
  );
  const incomeCategories = React.useMemo(
    () => categories.filter((c) => c.type === "income"),
    [categories]
  );

  const handleFilesAdded = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList).filter((f) =>
      f.type.startsWith("image/")
    );
    if (incoming.length === 0) return;

    const remainingSlots = Math.max(0, 5 - images.length);
    if (remainingSlots === 0) {
      setErrorMsg("Maksimal 5 foto struk dalam sekali analisis.");
      return;
    }

    setErrorMsg(null);
    const toProcess = incoming.slice(0, remainingSlots);
    const nextItems: UploadedImageItem[] = [];
    for (const file of toProcess) {
      try {
        const compressed = await compressImageToBase64(file);
        nextItems.push({
          id: makeId(),
          name: file.name || "struk.jpg",
          ...compressed,
        });
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Gagal memproses foto struk."
        );
      }
    }
    if (nextItems.length > 0) {
      setImages((prev) => [...prev, ...nextItems]);
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const pastedFiles: File[] = [];
    for (const item of Array.from(items)) {
      if (item.type.startsWith("image/")) {
        const f = item.getAsFile();
        if (f) pastedFiles.push(f);
      }
    }
    if (pastedFiles.length > 0) {
      e.preventDefault();
      void handleFilesAdded(pastedFiles);
    }
  };

  const handleSaveQuickKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickKeyInput.trim();
    if (!isAdmin || trimmed.length < 15) return;
    setSavingQuickKey(true);
    setErrorMsg(null);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const { error } = await supabase.from("household_ai_settings").upsert(
        {
          household_id: householdId,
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
        setQuickKeyInput("");
        router.refresh();
      }
    } finally {
      setSavingQuickKey(false);
    }
  };

  const handleAnalyzeWithAI = async () => {
    if (!noteText.trim() && images.length === 0) {
      setErrorMsg("Tempel catatan teks atau unggah minimal 1 foto struk dulu.");
      return;
    }
    setParsing(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setParseSummary(null);

    try {
      const res = await fetch("/api/ai/parse-transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: noteText.trim(),
          images: images.map((im) => ({
            mimeType: im.mimeType,
            data: im.data,
          })),
        }),
      });
      const json = (await res.json()) as {
        transactions?: ParsedBulkTxDraft[];
        summaryNote?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || "Gagal membaca catatan dengan AI.");
      }

      const drafts = (json.transactions ?? []).map<BulkDraftRow>((t) => ({
        localId: makeId(),
        selected: true,
        date: t.date || getJakartaTodayISO(),
        kind:
          t.type === "expense_from_saving"
            ? "expense"
            : (t.type as BulkRowKind),
        amount: t.amount > 0 ? String(t.amount) : "",
        description: t.description ?? "",
        notes: t.notes ?? "",
        category_id: t.category_id ?? "",
        source_account_id: t.source_account_id ?? "",
        target_account_id: t.target_account_id ?? "",
        source_goal_id: t.source_goal_id ?? "",
        target_goal_id: t.target_goal_id ?? "",
        saving_usage_status: t.saving_usage_status ?? "habis_pakai",
        actor_value: t.actor_value ?? "",
        confidence_note: t.confidence_note ?? "",
      }));

      if (drafts.length === 0) {
        setErrorMsg(
          "AI tidak menemukan transaksi yang terbaca. Coba perjelas foto atau format catatan."
        );
      } else {
        setRows((prev) => [...prev, ...drafts]);
        setParseSummary(
          json.summaryNote ||
            `${drafts.length} item transaksi berhasil dibaca. Periksa & lengkapi kolom yang masih kosong sebelum menyimpan.`
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal menganalisis dengan Gemini AI."
      );
    } finally {
      setParsing(false);
    }
  };

  const updateRow = (localId: string, patch: Partial<BulkDraftRow>) => {
    setRows((prev) =>
      prev.map((r) => (r.localId === localId ? { ...r, ...patch } : r))
    );
  };

  const handleRowKindChange = (localId: string, nextKind: BulkRowKind) => {
    updateRow(localId, {
      kind: nextKind,
      category_id: "",
      source_account_id: "",
      target_account_id: "",
      source_goal_id: "",
      target_goal_id: "",
    });
  };

  const removeRow = (localId: string) => {
    setRows((prev) => prev.filter((r) => r.localId !== localId));
  };

  const applyMassFill = (overwriteAll: boolean) => {
    setRows((prev) =>
      prev.map((r) => {
        if (!r.selected) return r;
        const next = { ...r };
        if (massDate && (overwriteAll || !next.date)) {
          next.date = massDate;
        }
        if (massActorValue && (overwriteAll || !next.actor_value)) {
          next.actor_value = massActorValue;
        }
        if (massAccountId) {
          const pickedAcc = accountMap.get(massAccountId);
          if (next.kind === "expense" && (overwriteAll || !next.source_account_id)) {
            next.source_account_id = massAccountId;
          } else if (
            next.kind === "income" &&
            pickedAcc?.type === "freespace" &&
            (overwriteAll || !next.target_account_id)
          ) {
            next.target_account_id = massAccountId;
          } else if (
            next.kind === "saving_deposit" &&
            pickedAcc?.type === "freespace" &&
            (overwriteAll || !next.source_account_id)
          ) {
            next.source_account_id = massAccountId;
          }
        }
        return next;
      })
    );
  };

  const getRowMissingFields = React.useCallback(
    (r: BulkDraftRow): string[] => {
      const missing: string[] = [];
      const num = parseInt(r.amount.replace(/[^\d]/g, ""), 10) || 0;
      if (num <= 0) missing.push("Nominal");
      if (!r.description.trim()) missing.push("Deskripsi");
      if (!r.date) missing.push("Tanggal");

      if (r.kind === "expense") {
        if (!r.source_account_id) missing.push("Sumber Dana");
        if (!r.category_id) missing.push("Kategori");
        const srcAcc = accountMap.get(r.source_account_id);
        if (srcAcc?.type === "saving" && !r.source_goal_id) {
          missing.push("Alokasi Tabungan");
        }
      } else if (r.kind === "income") {
        if (!r.target_account_id) missing.push("Wadah Tujuan");
        if (!r.category_id) missing.push("Kategori");
      } else if (r.kind === "saving_deposit") {
        if (!r.source_account_id) missing.push("Dari Freespace");
        if (!r.target_account_id) missing.push("Ke Tabungan");
        if (!r.target_goal_id) missing.push("Alokasi");
      } else if (r.kind === "transfer") {
        if (!r.source_account_id) missing.push("Wadah Asal");
        if (!r.target_account_id) missing.push("Wadah Tujuan");
        const srcAcc = accountMap.get(r.source_account_id);
        const tgtAcc = accountMap.get(r.target_account_id);
        if (srcAcc?.type === "saving" && !r.source_goal_id) {
          missing.push("Alokasi Asal");
        }
        if (tgtAcc?.type === "saving" && !r.target_goal_id) {
          missing.push("Alokasi Tujuan");
        }
        if (
          r.source_account_id &&
          r.target_account_id &&
          r.source_account_id === r.target_account_id &&
          r.source_goal_id === r.target_goal_id
        ) {
          missing.push("Sumber & Tujuan harus beda");
        }
      }
      return missing;
    },
    [accountMap]
  );

  const selectedRows = React.useMemo(
    () => rows.filter((r) => r.selected),
    [rows]
  );

  const incompleteSelectedCount = React.useMemo(
    () => selectedRows.filter((r) => getRowMissingFields(r).length > 0).length,
    [selectedRows, getRowMissingFields]
  );

  const totals = React.useMemo(() => {
    let expense = 0;
    let income = 0;
    let saving = 0;
    for (const r of selectedRows) {
      const amt = parseInt(r.amount.replace(/[^\d]/g, ""), 10) || 0;
      if (r.kind === "expense") expense += amt;
      else if (r.kind === "income") income += amt;
      else if (r.kind === "saving_deposit") saving += amt;
    }
    return { expense, income, saving };
  }, [selectedRows]);

  // Aggregate outgoing balance check per source account across selected rows
  const balanceWarnings = React.useMemo(() => {
    const outgoingByAccount = new Map<string, number>();
    for (const r of selectedRows) {
      const amt = parseInt(r.amount.replace(/[^\d]/g, ""), 10) || 0;
      if (amt <= 0 || !r.source_account_id) continue;
      if (
        r.kind === "expense" ||
        r.kind === "saving_deposit" ||
        r.kind === "transfer"
      ) {
        outgoingByAccount.set(
          r.source_account_id,
          (outgoingByAccount.get(r.source_account_id) ?? 0) + amt
        );
      }
    }
    const warns: string[] = [];
    for (const [accId, totalOut] of outgoingByAccount.entries()) {
      const acc = accountMap.get(accId);
      if (acc && totalOut > Number(acc.balance ?? 0)) {
        warns.push(
          `Total keluar dari "${acc.name}" (${formatIDR(totalOut)}) melebihi saldo saat ini (${formatIDR(acc.balance)}).`
        );
      }
    }
    return warns;
  }, [selectedRows, accountMap]);

  const allSelected =
    rows.length > 0 && rows.every((r) => r.selected);

  const handleBulkSubmit = async () => {
    if (selectedRows.length === 0) {
      setErrorMsg("Centang minimal 1 baris transaksi untuk disimpan.");
      return;
    }
    if (incompleteSelectedCount > 0) {
      setErrorMsg(
        `Masih ada ${incompleteSelectedCount} baris yang kolom wajibnya belum lengkap. Lengkapi kolom bertanda kuning terlebih dahulu.`
      );
      return;
    }
    if (balanceWarnings.length > 0) {
      setErrorMsg(balanceWarnings[0]);
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const payloads = await Promise.all(
        selectedRows.map(async (r) => {
          const numericAmount = parseInt(r.amount.replace(/[^\d]/g, ""), 10);
          const chosenMember =
            members.find((m) => m.id === r.actor_value) ?? null;
          const actorMemberId = chosenMember ? chosenMember.id : null;
          const actorName = chosenMember
            ? chosenMember.display_name
            : r.actor_value === "bersama" || !r.actor_value
              ? currentMember?.display_name ?? "Bersama"
              : "Bersama";
          const finalActorMemberId =
            r.actor_value === "bersama"
              ? null
              : chosenMember
                ? chosenMember.id
                : currentMember?.id ?? null;

          const encryptedDesc = await encryptField(r.description.trim());
          const trimmedNote = r.notes.trim();
          const encryptedNote = trimmedNote
            ? await encryptField(trimmedNote)
            : null;

          const srcAcc = accountMap.get(r.source_account_id);
          const tgtAcc = accountMap.get(r.target_account_id);

          const base = {
            household_id: householdId,
            date: r.date,
            amount: numericAmount,
            actor_member_id: actorMemberId ?? finalActorMemberId,
            actor: r.actor_value === "bersama" ? "Bersama" : actorName,
            created_by: user?.id ?? null,
            description: encryptedDesc,
            notes: encryptedNote,
            category_id: null as string | null,
            source_account_id: null as string | null,
            target_account_id: null as string | null,
            source_goal_id: null as string | null,
            target_goal_id: null as string | null,
            saving_usage_status: null as SavingUsageStatus | null,
          };

          if (r.kind === "expense") {
            if (srcAcc?.type === "saving") {
              return {
                ...base,
                type: "expense_from_saving",
                category_id: r.category_id,
                source_account_id: r.source_account_id,
                source_goal_id: r.source_goal_id,
                saving_usage_status: r.saving_usage_status,
              };
            }
            return {
              ...base,
              type: "expense",
              category_id: r.category_id,
              source_account_id: r.source_account_id,
            };
          }

          if (r.kind === "income") {
            return {
              ...base,
              type: "income",
              category_id: r.category_id,
              target_account_id: r.target_account_id,
            };
          }

          if (r.kind === "saving_deposit") {
            return {
              ...base,
              type: "saving_deposit",
              source_account_id: r.source_account_id,
              target_account_id: r.target_account_id,
              target_goal_id: r.target_goal_id,
            };
          }

          // transfer
          return {
            ...base,
            type: "transfer",
            source_account_id: r.source_account_id,
            target_account_id: r.target_account_id,
            source_goal_id:
              srcAcc?.type === "saving" ? r.source_goal_id || null : null,
            target_goal_id:
              tgtAcc?.type === "saving" ? r.target_goal_id || null : null,
          };
        })
      );

      const { error } = await supabase.from("transactions").insert(payloads);
      if (error) throw new Error(error.message);

      const savedCount = payloads.length;
      setRows((prev) => prev.filter((r) => !r.selected));
      setNoteText("");
      setImages([]);
      setParseSummary(null);
      setSuccessMsg(
        `Berhasil menyimpan ${savedCount} transaksi sekaligus! Semua saldo dan grafik otomatis diperbarui.`
      );
      markLedgerMutated();
      router.refresh();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal menyimpan transaksi massal."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const renderAccountGoalControls = (r: BulkDraftRow, missing: string[]) => {
    const srcAcc = accountMap.get(r.source_account_id);
    const tgtAcc = accountMap.get(r.target_account_id);
    const warnClass = "border-[var(--saving-fill)] ring-1 ring-[var(--saving-fill)]/50";

    if (r.kind === "expense") {
      return (
        <div className="space-y-1.5 min-w-[190px]">
          <ShadcnSelect
            value={r.source_account_id}
            onValueChange={(v) => updateRow(r.localId, { source_account_id: v })}
          >
            <SelectTrigger
              className={cn(
                "h-9 text-xs",
                missing.includes("Sumber Dana") && warnClass
              )}
            >
              <SelectValue placeholder="Pilih sumber dana" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectLabel>Freespace</SelectLabel>
                {freespaceAccounts.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.name}
                  </SelectItem>
                ))}
              </SelectGroup>
              <SelectGroup>
                <SelectLabel>Tabungan</SelectLabel>
                {savingAccounts.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    [Tabungan] {a.name}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </ShadcnSelect>

          {srcAcc?.type === "saving" ? (
            <div className="grid grid-cols-1 gap-1.5">
              <ShadcnSelect
                value={r.source_goal_id}
                onValueChange={(v) => updateRow(r.localId, { source_goal_id: v })}
              >
                <SelectTrigger
                  className={cn(
                    "h-8 text-[11px]",
                    missing.includes("Alokasi Tabungan") && warnClass
                  )}
                >
                  <SelectValue placeholder="Pilih alokasi tabungan" />
                </SelectTrigger>
                <SelectContent>
                  {goals.map((g) => (
                    <SelectItem key={g.id} value={g.id}>
                      {g.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </ShadcnSelect>
              <ShadcnSelect
                value={r.saving_usage_status}
                onValueChange={(v) =>
                  updateRow(r.localId, {
                    saving_usage_status: v as SavingUsageStatus,
                  })
                }
              >
                <SelectTrigger className="h-8 text-[11px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="habis_pakai">Habis Pakai</SelectItem>
                  <SelectItem value="pinjam_sementara">Pinjam Sementara</SelectItem>
                </SelectContent>
              </ShadcnSelect>
            </div>
          ) : null}
        </div>
      );
    }

    if (r.kind === "income") {
      return (
        <div className="min-w-[190px]">
          <ShadcnSelect
            value={r.target_account_id}
            onValueChange={(v) => updateRow(r.localId, { target_account_id: v })}
          >
            <SelectTrigger
              className={cn(
                "h-9 text-xs",
                missing.includes("Wadah Tujuan") && warnClass
              )}
            >
              <SelectValue placeholder="Masuk ke wadah..." />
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
      );
    }

    if (r.kind === "saving_deposit") {
      return (
        <div className="space-y-1.5 min-w-[200px]">
          <ShadcnSelect
            value={r.source_account_id}
            onValueChange={(v) => updateRow(r.localId, { source_account_id: v })}
          >
            <SelectTrigger
              className={cn(
                "h-8 text-[11px]",
                missing.includes("Dari Freespace") && warnClass
              )}
            >
              <SelectValue placeholder="Dari Freespace..." />
            </SelectTrigger>
            <SelectContent>
              {freespaceAccounts.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </ShadcnSelect>
          <ShadcnSelect
            value={r.target_account_id}
            onValueChange={(v) => updateRow(r.localId, { target_account_id: v })}
          >
            <SelectTrigger
              className={cn(
                "h-8 text-[11px]",
                missing.includes("Ke Tabungan") && warnClass
              )}
            >
              <SelectValue placeholder="Ke wadah tabungan..." />
            </SelectTrigger>
            <SelectContent>
              {savingAccounts.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </ShadcnSelect>
          <ShadcnSelect
            value={r.target_goal_id}
            onValueChange={(v) => updateRow(r.localId, { target_goal_id: v })}
          >
            <SelectTrigger
              className={cn(
                "h-8 text-[11px]",
                missing.includes("Alokasi") && warnClass
              )}
            >
              <SelectValue placeholder="Alokasi tujuan..." />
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
      );
    }

    // transfer
    return (
      <div className="space-y-1.5 min-w-[200px]">
        <ShadcnSelect
          value={r.source_account_id}
          onValueChange={(v) => updateRow(r.localId, { source_account_id: v })}
        >
          <SelectTrigger
            className={cn(
              "h-8 text-[11px]",
              missing.includes("Wadah Asal") && warnClass
            )}
          >
            <SelectValue placeholder="Dari wadah..." />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectLabel>Freespace</SelectLabel>
              {freespaceAccounts.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                </SelectItem>
              ))}
            </SelectGroup>
            <SelectGroup>
              <SelectLabel>Tabungan</SelectLabel>
              {savingAccounts.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  [Tabungan] {a.name}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </ShadcnSelect>
        {srcAcc?.type === "saving" ? (
          <ShadcnSelect
            value={r.source_goal_id}
            onValueChange={(v) => updateRow(r.localId, { source_goal_id: v })}
          >
            <SelectTrigger
              className={cn(
                "h-8 text-[11px]",
                missing.includes("Alokasi Asal") && warnClass
              )}
            >
              <SelectValue placeholder="Alokasi asal..." />
            </SelectTrigger>
            <SelectContent>
              {goals.map((g) => (
                <SelectItem key={g.id} value={g.id}>
                  {g.name}
                </SelectItem>
              ))}
            </SelectContent>
          </ShadcnSelect>
        ) : null}
        <ShadcnSelect
          value={r.target_account_id}
          onValueChange={(v) => updateRow(r.localId, { target_account_id: v })}
        >
          <SelectTrigger
            className={cn(
              "h-8 text-[11px]",
              missing.includes("Wadah Tujuan") && warnClass
            )}
          >
            <SelectValue placeholder="Ke wadah..." />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectLabel>Freespace</SelectLabel>
              {freespaceAccounts.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                </SelectItem>
              ))}
            </SelectGroup>
            <SelectGroup>
              <SelectLabel>Tabungan</SelectLabel>
              {savingAccounts.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  [Tabungan] {a.name}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </ShadcnSelect>
        {tgtAcc?.type === "saving" ? (
          <ShadcnSelect
            value={r.target_goal_id}
            onValueChange={(v) => updateRow(r.localId, { target_goal_id: v })}
          >
            <SelectTrigger
              className={cn(
                "h-8 text-[11px]",
                missing.includes("Alokasi Tujuan") && warnClass
              )}
            >
              <SelectValue placeholder="Alokasi tujuan..." />
            </SelectTrigger>
            <SelectContent>
              {goals.map((g) => (
                <SelectItem key={g.id} value={g.id}>
                  {g.name}
                </SelectItem>
              ))}
            </SelectContent>
          </ShadcnSelect>
        ) : null}
      </div>
    );
  };

  return (
    <div className="space-y-5" onPaste={handlePaste}>
      {/* Page Header (hidden when embedded inside /cepat tab) */}
      {!embedded ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <Link
              href="/transaksi"
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <MdArrowBack className="h-3.5 w-3.5" aria-hidden="true" />
              Kembali ke Transaksi
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                Catat Massal AI & Scan Struk
              </h1>
              <Badge variant={hasGeminiKey ? "income" : "saving"} className="gap-1">
                <MdAutoAwesome className="h-3 w-3" aria-hidden="true" />
                {hasGeminiKey ? "Gemini AI Siap" : "API Key Belum Diatur"}
              </Badge>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Tempel catatan WhatsApp atau unggah foto struk belanja (otomatis dipecah per item). Kolom yang tidak tertulis dibiarkan kosong agar Anda pilih manual sebelum disimpan.
            </p>
          </div>

          <Button asChild variant="outline" size="sm">
            <Link href="/pengaturan">
              <MdSettings className="h-4 w-4" aria-hidden="true" />
              Atur API Key
            </Link>
          </Button>
        </div>
      ) : null}

      {/* Missing API Key Banner */}
      {!hasGeminiKey ? (
        <Card className="border-[var(--saving-fill)]/50 bg-[var(--saving-tint)]/40">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm text-[var(--saving-text)]">
              <MdWarningAmber className="h-4 w-4 shrink-0" aria-hidden="true" />
              Gemini API Key Rumah Tangga Belum Diatur
            </CardTitle>
            <CardDescription>
              {!aiTableReady
                ? "Tabel household_ai_settings belum dijalankan di Supabase SQL Editor."
                : isAdmin
                  ? "Masukkan Gemini API Key milik rumah tangga Anda di bawah ini (atau lewat menu Pengaturan) agar semua anggota bisa memakai fitur scan struk & catatan WA."
                  : "Minta Admin rumah tangga Anda mengatur Gemini API Key di menu Pengaturan."}
            </CardDescription>
          </CardHeader>
          {aiTableReady && isAdmin ? (
            <CardContent>
              <form
                onSubmit={handleSaveQuickKey}
                className="flex flex-col sm:flex-row gap-2.5"
              >
                <Input
                  type="password"
                  placeholder="Tempel Gemini API Key (dimulai dengan AIza...)"
                  value={quickKeyInput}
                  onChange={(e) => setQuickKeyInput(e.target.value)}
                  className="flex-1 font-mono text-xs"
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={savingQuickKey || quickKeyInput.trim().length < 15}
                >
                  {savingQuickKey ? "Menyimpan..." : "Simpan API Key"}
                </Button>
              </form>
            </CardContent>
          ) : null}
        </Card>
      ) : null}

      {/* Feedback Alerts */}
      {errorMsg ? (
        <div
          role="alert"
          className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-tint)] p-3.5 text-xs text-[var(--danger-text)] flex items-start gap-2"
        >
          <MdWarningAmber className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      ) : null}

      {successMsg ? (
        <div className="rounded-xl border border-[var(--accent-fill)]/40 bg-[var(--accent-tint)] p-3.5 text-xs text-[var(--accent-text)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 font-medium">
            <MdCheckCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{successMsg}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button asChild size="sm" variant="outline">
              <Link href="/transaksi">Lihat Transaksi</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/">Ke Dashboard</Link>
            </Button>
          </div>
        </div>
      ) : null}

      {/* Step 1: Input Area (WA Text + Receipt Photos) */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2">
            <MdReceiptLong className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
            1. Masukkan Catatan WA atau Foto Struk
          </CardTitle>
          <CardDescription>
            Bisa tempel teks saja, foto struk saja (maks. 5 foto), atau keduanya sekaligus (misal foto struk + catatan &quot;bayar pakai GoPay&quot;). Anda juga bisa langsung tekan Ctrl+V / Cmd+V untuk menempel screenshot struk.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="bulk-wa-text">Catatan Teks / Pesan WhatsApp (Opsional jika upload struk)</Label>
            <textarea
              id="bulk-wa-text"
              rows={4}
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder={
                "Contoh:\n- Beli galon 22rb tunai\n- Kopi kenangan 28rb gopay\n- Bayar listrik 350rb bca\n- Nabung dana darurat 1jt dari bca ke bibit"
              }
              className="flex w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-fill)] resize-y"
            />
          </div>

          {/* Photo Upload Controls */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) void handleFilesAdded(e.target.files);
                  e.target.value = "";
                }}
              />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) void handleFilesAdded(e.target.files);
                  e.target.value = "";
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={images.length >= 5}
                onClick={() => cameraInputRef.current?.click()}
              >
                <MdPhotoCamera className="h-4 w-4" aria-hidden="true" />
                Foto Struk
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={images.length >= 5}
                onClick={() => fileInputRef.current?.click()}
              >
                <MdUploadFile className="h-4 w-4" aria-hidden="true" />
                Pilih Gambar ({images.length}/5)
              </Button>
            </div>

            {images.length > 0 ? (
              <div className="flex flex-wrap gap-2.5 pt-1">
                {images.map((im) => (
                  <div
                    key={im.id}
                    className="relative group h-20 w-20 rounded-xl border border-[var(--border-default)] overflow-hidden bg-[var(--bg-subtle)]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={im.previewUrl}
                      alt={im.name}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setImages((prev) => prev.filter((x) => x.id !== im.id))
                      }
                      aria-label={`Hapus gambar ${im.name}`}
                      className="absolute top-1 right-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-white hover:bg-black"
                    >
                      <MdClose className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setRows((prev) => [...prev, createEmptyRow()])}
            >
              <MdAdd className="h-4 w-4" aria-hidden="true" />
              Tambah Baris Manual
            </Button>

            <Button
              type="button"
              disabled={
                parsing ||
                !hasGeminiKey ||
                (!noteText.trim() && images.length === 0)
              }
              onClick={() => void handleAnalyzeWithAI()}
            >
              <MdAutoAwesome className="h-4 w-4" aria-hidden="true" />
              {parsing
                ? "Gemini sedang membaca..."
                : "Analisis dengan Gemini AI"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Step 2: Editable Bulk Review Table */}
      {rows.length > 0 ? (
        <Card>
          <CardHeader className="pb-3 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <CardTitle>
                  2. Review & Lengkapi Transaksi ({selectedRows.length}/{rows.length} dipilih)
                </CardTitle>
                <CardDescription>
                  {parseSummary ||
                    "Periksa hasil pembacaan AI. Kolom berbingkai kuning wajib dilengkapi sebelum disimpan."}
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {incompleteSelectedCount > 0 ? (
                  <Badge variant="saving" className="gap-1">
                    <MdWarningAmber className="h-3.5 w-3.5" aria-hidden="true" />
                    {incompleteSelectedCount} baris perlu dilengkapi
                  </Badge>
                ) : selectedRows.length > 0 ? (
                  <Badge variant="income" className="gap-1">
                    <MdCheckCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    Siap disimpan
                  </Badge>
                ) : null}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setRows((prev) => [...prev, createEmptyRow()])}
                >
                  <MdAdd className="h-4 w-4" aria-hidden="true" />
                  Baris Baru
                </Button>
              </div>
            </div>

            {/* Quick Mass-Fill Helper Bar */}
            <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)]/70 p-3 space-y-2">
              <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
                Isi Cepat Massal (untuk semua baris tercentang yang masih kosong):
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
                <ShadcnSelect
                  value={massAccountId}
                  onValueChange={setMassAccountId}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Pilih sumber dana..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectLabel>Freespace</SelectLabel>
                      {freespaceAccounts.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                    <SelectGroup>
                      <SelectLabel>Tabungan</SelectLabel>
                      {savingAccounts.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          [Tabungan] {a.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </ShadcnSelect>

                <ShadcnSelect
                  value={massActorValue}
                  onValueChange={setMassActorValue}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Pilih pelaku..." />
                  </SelectTrigger>
                  <SelectContent>
                    {members.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.display_name} (
                        {FAMILY_ROLE_LABELS[m.family_role] ?? m.family_role})
                      </SelectItem>
                    ))}
                    <SelectItem value="bersama">Bersama</SelectItem>
                  </SelectContent>
                </ShadcnSelect>

                <Input
                  type="date"
                  aria-label="Tanggal massal"
                  value={massDate}
                  onChange={(e) => setMassDate(e.target.value)}
                  className="h-9 text-xs"
                />

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={!massAccountId && !massActorValue && !massDate}
                    onClick={() => applyMassFill(false)}
                    className="flex-1 h-9 text-xs"
                  >
                    <MdDoneAll className="h-3.5 w-3.5" aria-hidden="true" />
                    Isi Kosong
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!massAccountId && !massActorValue && !massDate}
                    onClick={() => applyMassFill(true)}
                    className="h-9 text-xs"
                    title="Timpa nilai pada semua baris tercentang"
                  >
                    Semua
                  </Button>
                </div>
              </div>
            </div>

            {balanceWarnings.length > 0 ? (
              <div
                role="alert"
                className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-tint)] p-3 text-xs text-[var(--danger-text)] space-y-1"
              >
                {balanceWarnings.map((w, i) => (
                  <p key={i}>{w}</p>
                ))}
              </div>
            ) : null}
          </CardHeader>

          <CardContent className="p-0">
            {/* Desktop Table */}
            <div className="hidden lg:block">
              <Table>
                <TableHeader>
                  <TableRow className="bg-[var(--bg-subtle)]/50 hover:bg-[var(--bg-subtle)]/50">
                    <TableHead className="w-10 px-3">
                      <Checkbox
                        aria-label="Pilih semua baris"
                        checked={allSelected}
                        onCheckedChange={(checked) =>
                          setRows((prev) =>
                            prev.map((r) => ({ ...r, selected: Boolean(checked) }))
                          )
                        }
                      />
                    </TableHead>
                    <TableHead className="px-2.5 w-[132px]">Tanggal</TableHead>
                    <TableHead className="px-2.5 w-[112px]">Jenis</TableHead>
                    <TableHead className="px-2.5 min-w-[180px]">Deskripsi</TableHead>
                    <TableHead className="px-2.5 w-[148px]">Nominal</TableHead>
                    <TableHead className="px-2.5 min-w-[165px]">Kategori</TableHead>
                    <TableHead className="px-2.5 min-w-[205px]">Wadah / Alokasi</TableHead>
                    <TableHead className="px-2.5 w-[140px]">Pelaku</TableHead>
                    <TableHead className="w-10 px-2 text-right">Hapus</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="text-xs">
                  {rows.map((r) => {
                    const missing = r.selected ? getRowMissingFields(r) : [];
                    const warnClass =
                      "border-[var(--saving-fill)] ring-1 ring-[var(--saving-fill)]/50";
                    const catOptions =
                      r.kind === "income"
                        ? incomeCategories
                        : r.kind === "expense"
                          ? expenseCategories
                          : [];

                    return (
                      <TableRow
                        key={r.localId}
                        className={cn(
                          "align-top",
                          !r.selected && "opacity-50"
                        )}
                      >
                        <TableCell className="px-3 py-3 pt-4">
                          <Checkbox
                            aria-label={`Pilih baris ${r.description || "transaksi"}`}
                            checked={r.selected}
                            onCheckedChange={(checked) =>
                              updateRow(r.localId, { selected: Boolean(checked) })
                            }
                          />
                        </TableCell>
                        <TableCell className="px-2.5 py-2.5">
                          <Input
                            type="date"
                            value={r.date}
                            onChange={(e) =>
                              updateRow(r.localId, { date: e.target.value })
                            }
                            className="h-9 text-xs px-2"
                          />
                        </TableCell>
                        <TableCell className="px-2.5 py-2.5">
                          <ShadcnSelect
                            value={r.kind}
                            onValueChange={(v) =>
                              handleRowKindChange(r.localId, v as BulkRowKind)
                            }
                          >
                            <SelectTrigger className="h-9 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="expense">Keluar</SelectItem>
                              <SelectItem value="income">Masuk</SelectItem>
                              <SelectItem value="saving_deposit">Nabung</SelectItem>
                              <SelectItem value="transfer">Pindah</SelectItem>
                            </SelectContent>
                          </ShadcnSelect>
                        </TableCell>
                        <TableCell className="px-2.5 py-2.5 space-y-1">
                          <Input
                            value={r.description}
                            onChange={(e) =>
                              updateRow(r.localId, { description: e.target.value })
                            }
                            placeholder="Nama item / deskripsi"
                            className={cn(
                              "h-9 text-xs",
                              missing.includes("Deskripsi") && warnClass
                            )}
                          />
                          <Input
                            value={r.notes}
                            onChange={(e) =>
                              updateRow(r.localId, { notes: e.target.value })
                            }
                            placeholder="Catatan / nama toko (opsional)"
                            className="h-7 text-[11px] text-[var(--text-muted)]"
                          />
                          {r.confidence_note ? (
                            <p className="text-[10px] text-[var(--saving-text)]">
                              AI: {r.confidence_note}
                            </p>
                          ) : null}
                        </TableCell>
                        <TableCell className="px-2.5 py-2.5">
                          <CurrencyInput
                            value={r.amount}
                            placeholder=""
                            onValueChange={(val) =>
                              updateRow(r.localId, { amount: val })
                            }
                            className={cn(
                              "h-9 text-xs",
                              missing.includes("Nominal") && warnClass
                            )}
                          />
                        </TableCell>
                        <TableCell className="px-2.5 py-2.5">
                          {r.kind === "expense" || r.kind === "income" ? (
                            <SearchableSelect
                              value={r.category_id}
                              onValueChange={(v) =>
                                updateRow(r.localId, { category_id: v })
                              }
                              options={catOptions.map((c) => ({
                                value: c.id,
                                label: c.name,
                              }))}
                              placeholder="Pilih kategori"
                              searchPlaceholder="Cari kategori..."
                              className={cn(
                                "h-9 text-xs",
                                missing.includes("Kategori") && warnClass
                              )}
                            />
                          ) : (
                            <span className="inline-block pt-2 text-[11px] text-[var(--text-muted)]">
                              -
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="px-2.5 py-2.5">
                          {renderAccountGoalControls(r, missing)}
                        </TableCell>
                        <TableCell className="px-2.5 py-2.5">
                          <ShadcnSelect
                            value={r.actor_value}
                            onValueChange={(v) =>
                              updateRow(r.localId, { actor_value: v })
                            }
                          >
                            <SelectTrigger className="h-9 text-xs">
                              <SelectValue
                                placeholder={
                                  currentMember?.display_name || "Bersama"
                                }
                              />
                            </SelectTrigger>
                            <SelectContent>
                              {members.map((m) => (
                                <SelectItem key={m.id} value={m.id}>
                                  {m.display_name}
                                </SelectItem>
                              ))}
                              <SelectItem value="bersama">Bersama</SelectItem>
                            </SelectContent>
                          </ShadcnSelect>
                        </TableCell>
                        <TableCell className="px-2 py-2.5 text-right">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => removeRow(r.localId)}
                            aria-label="Hapus baris"
                            className="h-8 w-8 min-h-0 text-[var(--text-muted)] hover:bg-[var(--danger-tint)] hover:text-[var(--danger-text)]"
                          >
                            <MdDeleteOutline className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            {/* Mobile Editable Cards */}
            <div className="lg:hidden divide-y divide-[var(--border-default)]">
              {rows.map((r, idx) => {
                const missing = r.selected ? getRowMissingFields(r) : [];
                const warnClass =
                  "border-[var(--saving-fill)] ring-1 ring-[var(--saving-fill)]/50";
                const catOptions =
                  r.kind === "income"
                    ? incomeCategories
                    : r.kind === "expense"
                      ? expenseCategories
                      : [];
                return (
                  <div
                    key={r.localId}
                    className={cn(
                      "p-4 space-y-3",
                      !r.selected && "opacity-55"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                        <Checkbox
                          checked={r.selected}
                          onCheckedChange={(checked) =>
                            updateRow(r.localId, { selected: Boolean(checked) })
                          }
                        />
                        <span>Baris #{idx + 1}</span>
                        {missing.length > 0 ? (
                          <Badge variant="saving" className="text-[10px]">
                            Perlu dilengkapi
                          </Badge>
                        ) : null}
                      </label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => removeRow(r.localId)}
                        aria-label="Hapus baris"
                        className="h-8 w-8 min-h-0 text-[var(--text-muted)] hover:bg-[var(--danger-tint)] hover:text-[var(--danger-text)]"
                      >
                        <MdDeleteOutline className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <Label>Jenis</Label>
                        <ShadcnSelect
                          value={r.kind}
                          onValueChange={(v) =>
                            handleRowKindChange(r.localId, v as BulkRowKind)
                          }
                        >
                          <SelectTrigger className="h-9 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="expense">Keluar</SelectItem>
                            <SelectItem value="income">Masuk</SelectItem>
                            <SelectItem value="saving_deposit">Nabung</SelectItem>
                            <SelectItem value="transfer">Pindah</SelectItem>
                          </SelectContent>
                        </ShadcnSelect>
                      </div>
                      <div className="space-y-1">
                        <Label>Tanggal</Label>
                        <Input
                          type="date"
                          value={r.date}
                          onChange={(e) =>
                            updateRow(r.localId, { date: e.target.value })
                          }
                          className="h-9 text-xs"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <Label>Deskripsi</Label>
                        <Input
                          value={r.description}
                          onChange={(e) =>
                            updateRow(r.localId, { description: e.target.value })
                          }
                          placeholder="Nama item / deskripsi"
                          className={cn(
                            "h-9 text-xs",
                            missing.includes("Deskripsi") && warnClass
                          )}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>Nominal</Label>
                        <CurrencyInput
                          value={r.amount}
                          placeholder=""
                          onValueChange={(val) =>
                            updateRow(r.localId, { amount: val })
                          }
                          className={cn(
                            "h-9 text-xs",
                            missing.includes("Nominal") && warnClass
                          )}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {r.kind === "expense" || r.kind === "income" ? (
                        <div className="space-y-1">
                          <Label>Kategori</Label>
                          <SearchableSelect
                            value={r.category_id}
                            onValueChange={(v) =>
                              updateRow(r.localId, { category_id: v })
                            }
                            options={catOptions.map((c) => ({
                              value: c.id,
                              label: c.name,
                            }))}
                            placeholder="Pilih kategori"
                            searchPlaceholder="Cari kategori..."
                            className={cn(
                              "h-9 text-xs",
                              missing.includes("Kategori") && warnClass
                            )}
                          />
                        </div>
                      ) : null}

                      <div className="space-y-1">
                        <Label>Wadah / Alokasi</Label>
                        {renderAccountGoalControls(r, missing)}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <Label>Pelaku</Label>
                        <ShadcnSelect
                          value={r.actor_value}
                          onValueChange={(v) =>
                            updateRow(r.localId, { actor_value: v })
                          }
                        >
                          <SelectTrigger className="h-9 text-xs">
                            <SelectValue
                              placeholder={
                                currentMember?.display_name || "Bersama"
                              }
                            />
                          </SelectTrigger>
                          <SelectContent>
                            {members.map((m) => (
                              <SelectItem key={m.id} value={m.id}>
                                {m.display_name}
                              </SelectItem>
                            ))}
                            <SelectItem value="bersama">Bersama</SelectItem>
                          </SelectContent>
                        </ShadcnSelect>
                      </div>
                      <div className="space-y-1">
                        <Label>Catatan</Label>
                        <Input
                          value={r.notes}
                          onChange={(e) =>
                            updateRow(r.localId, { notes: e.target.value })
                          }
                          placeholder="Nama toko (opsional)"
                          className="h-9 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Footer Totals & Submit CTA */}
            <div className="border-t border-[var(--border-default)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[var(--bg-canvas)]/40">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                {totals.expense > 0 ? (
                  <span className="text-[var(--text-secondary)]">
                    Keluar:{" "}
                    <strong className="font-semibold text-[var(--expense-text)] tabular-nums">
                      {formatIDR(totals.expense)}
                    </strong>
                  </span>
                ) : null}
                {totals.income > 0 ? (
                  <span className="text-[var(--text-secondary)]">
                    Masuk:{" "}
                    <strong className="font-semibold text-[var(--accent-text)] tabular-nums">
                      {formatIDR(totals.income)}
                    </strong>
                  </span>
                ) : null}
                {totals.saving > 0 ? (
                  <span className="text-[var(--text-secondary)]">
                    Nabung:{" "}
                    <strong className="font-semibold text-[var(--saving-text)] tabular-nums">
                      {formatIDR(totals.saving)}
                    </strong>
                  </span>
                ) : null}
              </div>

              <div className="flex items-center gap-2 justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={submitting}
                  onClick={() => {
                    if (window.confirm("Kosongkan semua baris draft ini?")) {
                      setRows([]);
                      setParseSummary(null);
                    }
                  }}
                >
                  Bersihkan
                </Button>
                <Button
                  type="button"
                  disabled={
                    submitting ||
                    selectedRows.length === 0 ||
                    incompleteSelectedCount > 0 ||
                    balanceWarnings.length > 0
                  }
                  onClick={() => void handleBulkSubmit()}
                >
                  <MdCheckCircle className="h-4 w-4" aria-hidden="true" />
                  {submitting
                    ? "Menyimpan..."
                    : `Simpan ${selectedRows.length} Transaksi`}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
