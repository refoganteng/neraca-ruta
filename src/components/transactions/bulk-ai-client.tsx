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
  MdNorthEast,
  MdPhotoCamera,
  MdSavings,
  MdSettings,
  MdSouthWest,
  MdSwapHoriz,
  MdUploadFile,
  MdWarningAmber,
} from "react-icons/md";
import { createClient } from "@/lib/supabase/client";
import { markLedgerMutated } from "@/lib/mutation-sync";
import { useHouseholdCrypto } from "@/components/crypto/crypto-provider";
import { useE2eeLedger } from "@/components/crypto/e2ee-ledger-provider";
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
import { DatePicker } from "@/components/ui/date-picker";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ShadcnSelect,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ParsedBulkTxDraft } from "@/app/api/ai/parse-transactions/route";
import type {
  AccountWithBalance,
  CategoryItem,
  GoalWithBalance,
  HouseholdMember,
  SavingUsageStatus,
} from "@/types/database";

type BulkTab = "expense" | "income" | "saving" | "move";
type MoveMode = "transfer_fs" | "transfer_sv" | "withdraw_sv";

interface BulkDraftRow {
  localId: string;
  selected: boolean;
  date: string;
  tab: BulkTab;
  moveMode: MoveMode;
  amount: string;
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
  data: string;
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

const TAB_ITEMS: { id: BulkTab; label: string; icon: React.ElementType }[] = [
  { id: "expense", label: "Keluar", icon: MdNorthEast },
  { id: "income", label: "Masuk", icon: MdSouthWest },
  { id: "saving", label: "Nabung", icon: MdSavings },
  { id: "move", label: "Pindah", icon: MdSwapHoriz },
];

function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function getDescriptionPlaceholder(
  tab: BulkTab,
  moveMode: MoveMode,
  isExpenseFromSaving: boolean
): string {
  if (tab === "income") {
    return "Contoh: Gaji bulanan, bonus proyek, hasil usaha";
  }
  if (tab === "saving") {
    return "Contoh: Nabung dana darurat, beli emas, investasi";
  }
  if (tab === "move") {
    if (moveMode === "transfer_fs") {
      return "Contoh: Pindah dana BCA ke GoPay / tarik tunai";
    }
    if (moveMode === "transfer_sv") {
      return "Contoh: Pindah tabungan ke Bibit / alokasi pendidikan";
    }
    return "Contoh: Ambil tabungan dana darurat ke Freespace";
  }
  if (isExpenseFromSaving) {
    return "Contoh: Biaya servis mobil, DP rumah, biaya berobat";
  }
  return "Contoh: Belanja sayur, bayar listrik, makan siang";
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
    tab: "expense",
    moveMode: "transfer_fs",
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
  accounts: initialAccounts,
  goals: initialGoals,
  categories,
  initialHasGeminiKey,
  aiTableReady,
  embedded = false,
}: BulkAiClientProps) {
  const router = useRouter();
  const { encryptField, encryptAmount } = useHouseholdCrypto();
  const ledger = useE2eeLedger();
  const useClientLedger = Boolean(ledger?.enabled && ledger.ready);
  const accounts = useClientLedger ? ledger!.accounts : initialAccounts;
  const goals = useClientLedger ? ledger!.goals : initialGoals;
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

  // Quick mass-fill controls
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

      const drafts = (json.transactions ?? []).map<BulkDraftRow>((t) => {
        let tab: BulkTab = "expense";
        let moveMode: MoveMode = "transfer_fs";

        if (t.type === "income") {
          tab = "income";
        } else if (t.type === "saving_deposit") {
          tab = "saving";
        } else if (t.type === "transfer") {
          tab = "move";
          const src = accountMap.get(t.source_account_id);
          const tgt = accountMap.get(t.target_account_id);
          if (src?.type === "saving" && tgt?.type === "freespace") {
            moveMode = "withdraw_sv";
          } else if (src?.type === "saving" || tgt?.type === "saving") {
            moveMode = "transfer_sv";
          } else {
            moveMode = "transfer_fs";
          }
        }

        return {
          localId: makeId(),
          selected: true,
          date: t.date || getJakartaTodayISO(),
          tab,
          moveMode,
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
        };
      });

      if (drafts.length === 0) {
        setErrorMsg(
          "AI tidak menemukan transaksi yang terbaca. Coba perjelas foto atau tulis ulang catatannya."
        );
      } else {
        setRows((prev) => [...prev, ...drafts]);
        setParseSummary(
          json.summaryNote ||
            `${drafts.length} transaksi berhasil dibaca. Cek dan lengkapi kolom yang masih kosong.`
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

  const handleRowTabChange = (localId: string, nextTab: BulkTab) => {
    updateRow(localId, {
      tab: nextTab,
      category_id: "",
      source_account_id: "",
      target_account_id: "",
      source_goal_id: "",
      target_goal_id: "",
    });
  };

  const handleRowMoveModeChange = (localId: string, nextMoveMode: MoveMode) => {
    updateRow(localId, {
      moveMode: nextMoveMode,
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
          if (next.tab === "expense" && (overwriteAll || !next.source_account_id)) {
            next.source_account_id = massAccountId;
          } else if (
            next.tab === "income" &&
            pickedAcc?.type === "freespace" &&
            (overwriteAll || !next.target_account_id)
          ) {
            next.target_account_id = massAccountId;
          } else if (
            next.tab === "saving" &&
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

      if (r.tab === "expense") {
        if (!r.source_account_id) missing.push("Sumber Dana");
        if (!r.category_id) missing.push("Kategori");
        const srcAcc = accountMap.get(r.source_account_id);
        if (srcAcc?.type === "saving" && !r.source_goal_id) {
          missing.push("Alokasi Tabungan");
        }
      } else if (r.tab === "income") {
        if (!r.target_account_id) missing.push("Wadah Tujuan");
        if (!r.category_id) missing.push("Kategori");
      } else if (r.tab === "saving") {
        if (!r.source_account_id) missing.push("Dari Freespace");
        if (!r.target_account_id) missing.push("Ke Wadah Tabungan");
        if (!r.target_goal_id) missing.push("Alokasi Tabungan");
      } else if (r.tab === "move") {
        if (r.moveMode === "transfer_fs") {
          if (!r.source_account_id) missing.push("Dari Wadah");
          if (!r.target_account_id) missing.push("Ke Wadah");
          if (
            r.source_account_id &&
            r.target_account_id &&
            r.source_account_id === r.target_account_id
          ) {
            missing.push("Wadah harus beda");
          }
        } else if (r.moveMode === "transfer_sv") {
          if (!r.source_account_id) missing.push("Wadah Asal");
          if (!r.source_goal_id) missing.push("Alokasi Asal");
          if (!r.target_account_id) missing.push("Wadah Tujuan");
          if (!r.target_goal_id) missing.push("Alokasi Tujuan");
          if (
            r.source_account_id &&
            r.target_account_id &&
            r.source_goal_id &&
            r.target_goal_id &&
            r.source_account_id === r.target_account_id &&
            r.source_goal_id === r.target_goal_id
          ) {
            missing.push("Sumber & tujuan harus beda");
          }
        } else {
          if (!r.source_account_id) missing.push("Wadah Tabungan Asal");
          if (!r.source_goal_id) missing.push("Alokasi Asal");
          if (!r.target_account_id) missing.push("Wadah Freespace Tujuan");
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
      if (r.tab === "expense") expense += amt;
      else if (r.tab === "income") income += amt;
      else if (r.tab === "saving") saving += amt;
    }
    return { expense, income, saving };
  }, [selectedRows]);

  const balanceWarnings = React.useMemo(() => {
    const outgoingByAccount = new Map<string, number>();
    for (const r of selectedRows) {
      const amt = parseInt(r.amount.replace(/[^\d]/g, ""), 10) || 0;
      if (amt <= 0 || !r.source_account_id) continue;
      if (r.tab === "expense" || r.tab === "saving" || r.tab === "move") {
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

  const allSelected = rows.length > 0 && rows.every((r) => r.selected);

  const handleBulkSubmit = async () => {
    if (selectedRows.length === 0) {
      setErrorMsg("Centang minimal 1 transaksi untuk disimpan.");
      return;
    }
    if (incompleteSelectedCount > 0) {
      setErrorMsg(
        `Masih ada ${incompleteSelectedCount} transaksi yang kolom wajibnya belum lengkap.`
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
          const actorMemberId =
            r.actor_value === "bersama"
              ? null
              : chosenMember
                ? chosenMember.id
                : currentMember?.id ?? null;
          const actorName =
            r.actor_value === "bersama"
              ? "Bersama"
              : chosenMember
                ? chosenMember.display_name
                : currentMember?.display_name ?? "Bersama";

          const encryptedDesc = await encryptField(r.description.trim());
          const trimmedNote = r.notes.trim();
          const encryptedNote = trimmedNote
            ? await encryptField(trimmedNote)
            : null;
          const encAmt = await encryptAmount(numericAmount);

          const srcAcc = accountMap.get(r.source_account_id);

          const base = {
            household_id: householdId,
            date: r.date,
            amount: encAmt.amount,
            amount_enc: encAmt.amount_enc,
            actor_member_id: actorMemberId,
            actor: actorName,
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

          if (r.tab === "expense") {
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

          if (r.tab === "income") {
            return {
              ...base,
              type: "income",
              category_id: r.category_id,
              target_account_id: r.target_account_id,
            };
          }

          if (r.tab === "saving") {
            return {
              ...base,
              type: "saving_deposit",
              source_account_id: r.source_account_id,
              target_account_id: r.target_account_id,
              target_goal_id: r.target_goal_id,
            };
          }

          // move (transfer_fs / transfer_sv / withdraw_sv)
          if (r.moveMode === "transfer_fs") {
            return {
              ...base,
              type: "transfer",
              source_account_id: r.source_account_id,
              target_account_id: r.target_account_id,
            };
          }
          if (r.moveMode === "transfer_sv") {
            return {
              ...base,
              type: "transfer",
              source_account_id: r.source_account_id,
              target_account_id: r.target_account_id,
              source_goal_id: r.source_goal_id,
              target_goal_id: r.target_goal_id,
            };
          }
          return {
            ...base,
            type: "transfer",
            source_account_id: r.source_account_id,
            target_account_id: r.target_account_id,
            source_goal_id: r.source_goal_id,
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
        `Berhasil menyimpan ${savedCount} transaksi sekaligus! Semua saldo otomatis diperbarui.`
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
                Catat AI & Scan Struk
              </h1>
              <Badge variant={hasGeminiKey ? "income" : "saving"} className="gap-1">
                <MdAutoAwesome className="h-3 w-3" aria-hidden="true" />
                {hasGeminiKey ? "AI Siap" : "API Key Belum Diatur"}
              </Badge>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Tempel catatan WA atau unggah foto struk belanja, lalu cek hasilnya sebelum disimpan.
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

      {/* Missing API Key Setup Card */}
      {!hasGeminiKey ? (
        <Card className="border-[var(--saving-fill)]/50 bg-[var(--saving-tint)]/35">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm text-[var(--saving-text)]">
              <MdWarningAmber className="h-4 w-4 shrink-0" aria-hidden="true" />
              Aktifkan Gemini API Key Rumah Tangga
            </CardTitle>
            <CardDescription>
              {!aiTableReady
                ? "Tabel household_ai_settings belum dijalankan di Supabase SQL Editor."
                : isAdmin
                  ? "Masukkan Gemini API Key rumah tangga Anda di bawah ini agar semua anggota bisa memakai Catat AI."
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
                  placeholder="Tempel Gemini API Key (AIza...)"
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

      {/* Alerts */}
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

      {/* Simple & Spacious Input Card */}
      <Card>
        <CardContent className="p-4 sm:p-5 space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="bulk-wa-text" className="text-sm font-semibold text-[var(--text-primary)]">
                Catatan Transaksi atau Foto Struk
              </Label>
              <span className="text-[11px] text-[var(--text-muted)] hidden sm:inline">
                Bisa Ctrl+V / Cmd+V tempel gambar struk
              </span>
            </div>
            <textarea
              id="bulk-wa-text"
              rows={7}
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder={
                "Tempel catatan dari WA atau tulis bebas di sini...\n\nContoh:\n- Beli galon 22rb tunai\n- Kopi kenangan 28rb gopay\n- Bayar listrik 350rb bca\n- Nabung dana darurat 1jt dari bca ke bibit\n\nAtau unggah foto struk belanja di bawah (otomatis dipecah per item)."
              }
              className="flex min-h-[190px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)]/50 px-3.5 py-3 text-sm leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-fill)] resize-y"
            />
          </div>

          {/* Attached Receipt Photos Preview */}
          {images.length > 0 ? (
            <div className="flex flex-wrap gap-2.5">
              {images.map((im) => (
                <div
                  key={im.id}
                  className="relative h-20 w-20 rounded-xl border border-[var(--border-default)] overflow-hidden bg-[var(--bg-subtle)]"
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
                    className="absolute top-1 right-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-white hover:bg-black"
                  >
                    <MdClose className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          ) : null}

          {/* Clean Action Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1 border-t border-[var(--border-default)]/70">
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
                Upload ({images.length}/5)
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setRows((prev) => [...prev, createEmptyRow()])}
              >
                <MdAdd className="h-4 w-4" aria-hidden="true" />
                Form Kosong
              </Button>
            </div>

            <Button
              type="button"
              disabled={
                parsing ||
                !hasGeminiKey ||
                (!noteText.trim() && images.length === 0)
              }
              onClick={() => void handleAnalyzeWithAI()}
              className="w-full sm:w-auto"
            >
              <MdAutoAwesome className="h-4 w-4" aria-hidden="true" />
              {parsing ? "AI sedang membaca..." : "Baca dengan AI"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Step 2: Results formatted 1:1 like the Manual Transaction Form */}
      {rows.length > 0 ? (
        <div className="space-y-4">
          {/* Compact Top Review & Mass-Fill Bar */}
          <Card>
            <CardContent className="p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Checkbox
                    id="bulk-select-all"
                    checked={allSelected}
                    onCheckedChange={(checked) =>
                      setRows((prev) =>
                        prev.map((r) => ({ ...r, selected: Boolean(checked) }))
                      )
                    }
                  />
                  <label
                    htmlFor="bulk-select-all"
                    className="cursor-pointer space-y-0.5"
                  >
                    <p className="font-display text-sm font-semibold text-[var(--text-primary)]">
                      Hasil Pembacaan ({selectedRows.length}/{rows.length} transaksi dipilih)
                    </p>
                    {parseSummary ? (
                      <p className="text-xs text-[var(--text-muted)]">
                        {parseSummary}
                      </p>
                    ) : null}
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {incompleteSelectedCount > 0 ? (
                    <Badge variant="saving" className="gap-1">
                      <MdWarningAmber className="h-3.5 w-3.5" aria-hidden="true" />
                      {incompleteSelectedCount} perlu dilengkapi
                    </Badge>
                  ) : selectedRows.length > 0 ? (
                    <Badge variant="income" className="gap-1">
                      <MdCheckCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Semua siap disimpan
                    </Badge>
                  ) : null}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setRows((prev) => [...prev, createEmptyRow()])}
                  >
                    <MdAdd className="h-4 w-4" aria-hidden="true" />
                    Tambah Item
                  </Button>
                </div>
              </div>

              {/* Simple Mass-Fill Strip */}
              <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)]/60 p-3 space-y-2">
                <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                  Isi cepat sekaligus (untuk transaksi yang masih kosong):
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
                  <ShadcnSelect
                    value={massAccountId}
                    onValueChange={setMassAccountId}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Sumber Dana" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectLabel>Wadah Freespace (Belanja)</SelectLabel>
                        {freespaceAccounts.map((a) => (
                          <SelectItem key={a.id} value={a.id}>
                            {a.name}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                      <SelectGroup>
                        <SelectLabel>Wadah Tabungan</SelectLabel>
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
                      <SelectValue placeholder="Pelaku Transaksi" />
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

                  <DatePicker
                    ariaLabel="Tanggal massal"
                    placeholder="Tanggal (opsional)"
                    value={massDate}
                    onChange={setMassDate}
                    clearable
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
                      title="Terapkan ke semua transaksi yang dicentang"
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
            </CardContent>
          </Card>

          {/* Individual Manual-Form Style Cards (1-col on small, 2-col on wide desktop when >1 item) */}
          <div
            className={cn(
              "grid grid-cols-1 gap-4",
              rows.length > 1 && "xl:grid-cols-2"
            )}
          >
            {rows.map((r, idx) => {
              const missing = r.selected ? getRowMissingFields(r) : [];
              const warnClass =
                "border-[var(--saving-fill)] ring-1 ring-[var(--saving-fill)]/50";
              const srcAcc = accountMap.get(r.source_account_id);
              const tgtAcc = accountMap.get(r.target_account_id);
              const isExpenseFromSaving =
                r.tab === "expense" && srcAcc?.type === "saving";
              const descPlaceholder = getDescriptionPlaceholder(
                r.tab,
                r.moveMode,
                isExpenseFromSaving
              );

              return (
                <Card
                  key={r.localId}
                  className={cn(
                    "transition-opacity",
                    !r.selected && "opacity-55",
                    r.selected &&
                      missing.length > 0 &&
                      "border-[var(--saving-fill)]/60"
                  )}
                >
                  {/* Card Top Bar */}
                  <div className="flex items-center justify-between gap-2 border-b border-[var(--border-default)] px-4 sm:px-5 py-3">
                    <label className="inline-flex cursor-pointer items-center gap-2.5 min-w-0">
                      <Checkbox
                        checked={r.selected}
                        onCheckedChange={(checked) =>
                          updateRow(r.localId, { selected: Boolean(checked) })
                        }
                      />
                      <span className="font-display text-sm font-semibold text-[var(--text-primary)]">
                        Transaksi #{idx + 1}
                      </span>
                      {r.selected ? (
                        missing.length > 0 ? (
                          <Badge variant="saving" className="text-[10px]">
                            Lengkapi: {missing.slice(0, 2).join(", ")}
                            {missing.length > 2 ? ` +${missing.length - 2}` : ""}
                          </Badge>
                        ) : (
                          <Badge variant="income" className="text-[10px]">
                            Lengkap
                          </Badge>
                        )
                      ) : (
                        <Badge variant="neutral" className="text-[10px]">
                          Dilewati
                        </Badge>
                      )}
                    </label>

                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => removeRow(r.localId)}
                      aria-label={`Hapus transaksi ${idx + 1}`}
                      className="h-8 w-8 min-h-0 text-[var(--text-muted)] hover:bg-[var(--danger-tint)] hover:text-[var(--danger-text)]"
                    >
                      <MdDeleteOutline className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>

                  {/* Card Body: Exact same order & labels as Manual Form */}
                  <CardContent className="p-4 sm:p-5 space-y-4">
                    {/* 1. Jenis Transaksi Tabs */}
                    <Tabs
                      value={r.tab}
                      onValueChange={(v) =>
                        handleRowTabChange(r.localId, v as BulkTab)
                      }
                    >
                      <TabsList
                        aria-label={`Jenis transaksi #${idx + 1}`}
                        className="grid w-full grid-cols-4 gap-1"
                      >
                        {TAB_ITEMS.map((item) => {
                          const Icon = item.icon;
                          return (
                            <TabsTrigger
                              key={item.id}
                              value={item.id}
                              className="py-2 text-xs"
                            >
                              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                              {item.label}
                            </TabsTrigger>
                          );
                        })}
                      </TabsList>
                    </Tabs>

                    {/* 2. Jenis Pindah (only when tab === "move") */}
                    {r.tab === "move" ? (
                      <div className="space-y-1.5">
                        <Label>Jenis Pindah</Label>
                        <ShadcnSelect
                          value={r.moveMode}
                          onValueChange={(v) =>
                            handleRowMoveModeChange(r.localId, v as MoveMode)
                          }
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Pilih jenis pindah" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="transfer_fs">
                              Pindah Antar Freespace (mis. Bank ke Tunai)
                            </SelectItem>
                            <SelectItem value="transfer_sv">
                              Pindah Antar Tabungan (Wadah &amp; Alokasi)
                            </SelectItem>
                            <SelectItem value="withdraw_sv">
                              Tabungan ke Freespace (Ambil Tabungan)
                            </SelectItem>
                          </SelectContent>
                        </ShadcnSelect>
                      </div>
                    ) : null}

                    {/* 3. Tanggal & Nominal */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div className="space-y-1.5">
                        <Label htmlFor={`b-date-${r.localId}`}>Tanggal</Label>
                        <DatePicker
                          id={`b-date-${r.localId}`}
                          value={r.date}
                          onChange={(next) =>
                            updateRow(r.localId, { date: next })
                          }
                          ariaLabel={`Tanggal transaksi #${idx + 1}`}
                          className={cn(missing.includes("Tanggal") && warnClass)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor={`b-amount-${r.localId}`}>Nominal</Label>
                        <CurrencyInput
                          id={`b-amount-${r.localId}`}
                          placeholder=""
                          value={r.amount}
                          onValueChange={(val) =>
                            updateRow(r.localId, { amount: val })
                          }
                          className={cn(missing.includes("Nominal") && warnClass)}
                        />
                      </div>
                    </div>

                    {/* 4. Account / Category / Goal fields per tab (identical to Manual Form) */}
                    {r.tab === "expense" ? (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div className="space-y-1.5">
                            <Label>Sumber Dana (Freespace / Tabungan)</Label>
                            <ShadcnSelect
                              value={r.source_account_id}
                              onValueChange={(v) =>
                                updateRow(r.localId, { source_account_id: v })
                              }
                            >
                              <SelectTrigger
                                className={cn(
                                  missing.includes("Sumber Dana") && warnClass
                                )}
                              >
                                <SelectValue placeholder="Pilih sumber dana" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectGroup>
                                  <SelectLabel>Wadah Freespace (Belanja)</SelectLabel>
                                  {freespaceAccounts.map((a) => (
                                    <SelectItem key={a.id} value={a.id}>
                                      {a.name}
                                    </SelectItem>
                                  ))}
                                </SelectGroup>
                                <SelectGroup>
                                  <SelectLabel>
                                    Wadah Tabungan (Otomatis potong tabungan)
                                  </SelectLabel>
                                  {savingAccounts.map((a) => (
                                    <SelectItem key={a.id} value={a.id}>
                                      [Tabungan] {a.name}
                                    </SelectItem>
                                  ))}
                                </SelectGroup>
                              </SelectContent>
                            </ShadcnSelect>
                          </div>

                          <div className="space-y-1.5">
                            <Label>Kategori Pengeluaran</Label>
                            <SearchableSelect
                              value={r.category_id}
                              onValueChange={(v) =>
                                updateRow(r.localId, { category_id: v })
                              }
                              options={expenseCategories.map((c) => ({
                                value: c.id,
                                label: c.name,
                              }))}
                              placeholder="Pilih kategori"
                              searchPlaceholder="Cari kategori pengeluaran..."
                              ariaLabel="Kategori Pengeluaran"
                              className={cn(
                                missing.includes("Kategori") && warnClass
                              )}
                            />
                          </div>
                        </div>

                        {isExpenseFromSaving ? (
                          <div className="rounded-xl border border-[var(--saving-fill)]/40 bg-[var(--saving-tint)] p-3.5 space-y-2.5">
                            <p className="text-xs font-medium text-[var(--saving-text)]">
                              Belanja dari Tabungan: otomatis tercatat sebagai pengeluaran sekaligus memotong alokasi tabungan.
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div className="space-y-1">
                                <Label>Alokasi yang Dipakai</Label>
                                <ShadcnSelect
                                  value={r.source_goal_id}
                                  onValueChange={(v) =>
                                    updateRow(r.localId, { source_goal_id: v })
                                  }
                                >
                                  <SelectTrigger
                                    className={cn(
                                      missing.includes("Alokasi Tabungan") &&
                                        warnClass
                                    )}
                                  >
                                    <SelectValue placeholder="Pilih alokasi" />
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
                              <div className="space-y-1">
                                <Label>Status Pemakaian</Label>
                                <ShadcnSelect
                                  value={r.saving_usage_status}
                                  onValueChange={(v) =>
                                    updateRow(r.localId, {
                                      saving_usage_status: v as SavingUsageStatus,
                                    })
                                  }
                                >
                                  <SelectTrigger>
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="habis_pakai">
                                      Habis Pakai
                                    </SelectItem>
                                    <SelectItem value="pinjam_sementara">
                                      Pinjam Sementara
                                    </SelectItem>
                                  </SelectContent>
                                </ShadcnSelect>
                              </div>
                            </div>
                          </div>
                        ) : null}
                      </>
                    ) : null}

                    {r.tab === "income" ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div className="space-y-1.5">
                          <Label>Masuk ke Wadah Freespace</Label>
                          <ShadcnSelect
                            value={r.target_account_id}
                            onValueChange={(v) =>
                              updateRow(r.localId, { target_account_id: v })
                            }
                          >
                            <SelectTrigger
                              className={cn(
                                missing.includes("Wadah Tujuan") && warnClass
                              )}
                            >
                              <SelectValue placeholder="Pilih wadah tujuan" />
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
                        <div className="space-y-1.5">
                          <Label>Kategori Pendapatan</Label>
                          <SearchableSelect
                            value={r.category_id}
                            onValueChange={(v) =>
                              updateRow(r.localId, { category_id: v })
                            }
                            options={incomeCategories.map((c) => ({
                              value: c.id,
                              label: c.name,
                            }))}
                            placeholder="Pilih kategori"
                            searchPlaceholder="Cari kategori pendapatan..."
                            ariaLabel="Kategori Pendapatan"
                            className={cn(
                              missing.includes("Kategori") && warnClass
                            )}
                          />
                        </div>
                      </div>
                    ) : null}

                    {r.tab === "saving" ? (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="space-y-1.5">
                          <Label>Dari Freespace</Label>
                          <ShadcnSelect
                            value={r.source_account_id}
                            onValueChange={(v) =>
                              updateRow(r.localId, { source_account_id: v })
                            }
                          >
                            <SelectTrigger
                              className={cn(
                                missing.includes("Dari Freespace") && warnClass
                              )}
                            >
                              <SelectValue placeholder="Pilih asal" />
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
                        <div className="space-y-1.5">
                          <Label>Ke Wadah Tabungan</Label>
                          <ShadcnSelect
                            value={r.target_account_id}
                            onValueChange={(v) =>
                              updateRow(r.localId, { target_account_id: v })
                            }
                          >
                            <SelectTrigger
                              className={cn(
                                missing.includes("Ke Wadah Tabungan") && warnClass
                              )}
                            >
                              <SelectValue placeholder="Pilih wadah" />
                            </SelectTrigger>
                            <SelectContent>
                              {savingAccounts.map((a) => (
                                <SelectItem key={a.id} value={a.id}>
                                  {a.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </ShadcnSelect>
                        </div>
                        <div className="space-y-1.5">
                          <Label>Alokasi Tabungan</Label>
                          <ShadcnSelect
                            value={r.target_goal_id}
                            onValueChange={(v) =>
                              updateRow(r.localId, { target_goal_id: v })
                            }
                          >
                            <SelectTrigger
                              className={cn(
                                missing.includes("Alokasi Tabungan") && warnClass
                              )}
                            >
                              <SelectValue placeholder="Pilih alokasi" />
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
                      </div>
                    ) : null}

                    {r.tab === "move" ? (
                      r.moveMode === "transfer_fs" ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div className="space-y-1.5">
                            <Label>Dari Wadah Freespace</Label>
                            <ShadcnSelect
                              value={r.source_account_id}
                              onValueChange={(v) =>
                                updateRow(r.localId, { source_account_id: v })
                              }
                            >
                              <SelectTrigger
                                className={cn(
                                  missing.includes("Dari Wadah") && warnClass
                                )}
                              >
                                <SelectValue placeholder="Pilih wadah asal" />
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
                          <div className="space-y-1.5">
                            <Label>Ke Wadah Freespace</Label>
                            <ShadcnSelect
                              value={r.target_account_id}
                              onValueChange={(v) =>
                                updateRow(r.localId, { target_account_id: v })
                              }
                            >
                              <SelectTrigger
                                className={cn(
                                  missing.includes("Ke Wadah") && warnClass
                                )}
                              >
                                <SelectValue placeholder="Pilih wadah tujuan" />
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
                        </div>
                      ) : r.moveMode === "transfer_sv" ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/40 p-3 space-y-2.5">
                            <p className="text-xs font-semibold text-[var(--text-primary)]">
                              Sumber Tabungan
                            </p>
                            <div className="space-y-1">
                              <Label>Wadah Tabungan Asal</Label>
                              <ShadcnSelect
                                value={r.source_account_id}
                                onValueChange={(v) =>
                                  updateRow(r.localId, { source_account_id: v })
                                }
                              >
                                <SelectTrigger
                                  className={cn(
                                    missing.includes("Wadah Asal") && warnClass
                                  )}
                                >
                                  <SelectValue placeholder="Pilih wadah tabungan" />
                                </SelectTrigger>
                                <SelectContent>
                                  {savingAccounts.map((a) => (
                                    <SelectItem key={a.id} value={a.id}>
                                      {a.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </ShadcnSelect>
                            </div>
                            <div className="space-y-1">
                              <Label>Alokasi Asal</Label>
                              <ShadcnSelect
                                value={r.source_goal_id}
                                onValueChange={(v) =>
                                  updateRow(r.localId, { source_goal_id: v })
                                }
                              >
                                <SelectTrigger
                                  className={cn(
                                    missing.includes("Alokasi Asal") && warnClass
                                  )}
                                >
                                  <SelectValue placeholder="Pilih alokasi asal" />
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
                          </div>

                          <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/40 p-3 space-y-2.5">
                            <p className="text-xs font-semibold text-[var(--text-primary)]">
                              Tujuan Tabungan
                            </p>
                            <div className="space-y-1">
                              <Label>Wadah Tabungan Tujuan</Label>
                              <ShadcnSelect
                                value={r.target_account_id}
                                onValueChange={(v) =>
                                  updateRow(r.localId, { target_account_id: v })
                                }
                              >
                                <SelectTrigger
                                  className={cn(
                                    missing.includes("Wadah Tujuan") && warnClass
                                  )}
                                >
                                  <SelectValue placeholder="Pilih wadah tujuan" />
                                </SelectTrigger>
                                <SelectContent>
                                  {savingAccounts.map((a) => (
                                    <SelectItem key={a.id} value={a.id}>
                                      {a.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </ShadcnSelect>
                            </div>
                            <div className="space-y-1">
                              <Label>Alokasi Tujuan</Label>
                              <ShadcnSelect
                                value={r.target_goal_id}
                                onValueChange={(v) =>
                                  updateRow(r.localId, { target_goal_id: v })
                                }
                              >
                                <SelectTrigger
                                  className={cn(
                                    missing.includes("Alokasi Tujuan") &&
                                      warnClass
                                  )}
                                >
                                  <SelectValue placeholder="Pilih alokasi tujuan" />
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
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/40 p-3 space-y-2.5">
                            <p className="text-xs font-semibold text-[var(--text-primary)]">
                              Sumber Tabungan
                            </p>
                            <div className="space-y-1">
                              <Label>Wadah Tabungan Asal</Label>
                              <ShadcnSelect
                                value={r.source_account_id}
                                onValueChange={(v) =>
                                  updateRow(r.localId, { source_account_id: v })
                                }
                              >
                                <SelectTrigger
                                  className={cn(
                                    missing.includes("Wadah Tabungan Asal") &&
                                      warnClass
                                  )}
                                >
                                  <SelectValue placeholder="Pilih wadah tabungan" />
                                </SelectTrigger>
                                <SelectContent>
                                  {savingAccounts.map((a) => (
                                    <SelectItem key={a.id} value={a.id}>
                                      {a.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </ShadcnSelect>
                            </div>
                            <div className="space-y-1">
                              <Label>Alokasi Asal</Label>
                              <ShadcnSelect
                                value={r.source_goal_id}
                                onValueChange={(v) =>
                                  updateRow(r.localId, { source_goal_id: v })
                                }
                              >
                                <SelectTrigger
                                  className={cn(
                                    missing.includes("Alokasi Asal") && warnClass
                                  )}
                                >
                                  <SelectValue placeholder="Pilih alokasi asal" />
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
                          </div>
                          <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/40 p-3 space-y-2.5">
                            <p className="text-xs font-semibold text-[var(--text-primary)]">
                              Tujuan Freespace
                            </p>
                            <div className="space-y-1">
                              <Label>Wadah Freespace Tujuan</Label>
                              <ShadcnSelect
                                value={r.target_account_id}
                                onValueChange={(v) =>
                                  updateRow(r.localId, { target_account_id: v })
                                }
                              >
                                <SelectTrigger
                                  className={cn(
                                    missing.includes("Wadah Freespace Tujuan") &&
                                      warnClass
                                  )}
                                >
                                  <SelectValue placeholder="Pilih wadah Freespace" />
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
                            {tgtAcc ? (
                              <p className="text-[11px] text-[var(--text-muted)]">
                                Saldo saat ini:{" "}
                                <span className="font-medium tabular-nums text-[var(--text-secondary)]">
                                  {formatIDR(tgtAcc.balance)}
                                </span>
                              </p>
                            ) : null}
                          </div>
                        </div>
                      )
                    ) : null}

                    {/* 5. Deskripsi & Pelaku Transaksi (exact same 7:5 grid as Manual Form) */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                      <div className="sm:col-span-7 space-y-1.5">
                        <Label htmlFor={`b-desc-${r.localId}`}>Deskripsi</Label>
                        <Input
                          id={`b-desc-${r.localId}`}
                          placeholder={descPlaceholder}
                          value={r.description}
                          onChange={(e) =>
                            updateRow(r.localId, { description: e.target.value })
                          }
                          className={cn(
                            missing.includes("Deskripsi") && warnClass
                          )}
                        />
                      </div>
                      <div className="sm:col-span-5 space-y-1.5">
                        <Label>Pelaku Transaksi</Label>
                        <ShadcnSelect
                          value={r.actor_value}
                          onValueChange={(v) =>
                            updateRow(r.localId, { actor_value: v })
                          }
                        >
                          <SelectTrigger>
                            <SelectValue
                              placeholder={
                                currentMember?.display_name || "Pilih pelaku"
                              }
                            />
                          </SelectTrigger>
                          <SelectContent>
                            {members.map((m) => (
                              <SelectItem key={m.id} value={m.id}>
                                {m.display_name} (
                                {FAMILY_ROLE_LABELS[m.family_role] ??
                                  m.family_role}
                                )
                              </SelectItem>
                            ))}
                            <SelectItem value="bersama">Bersama</SelectItem>
                          </SelectContent>
                        </ShadcnSelect>
                      </div>
                    </div>

                    {/* 6. Catatan (Opsional) */}
                    <div className="space-y-1.5">
                      <Label htmlFor={`b-notes-${r.localId}`}>
                        Catatan (Opsional)
                      </Label>
                      <Input
                        id={`b-notes-${r.localId}`}
                        placeholder="Keterangan tambahan jika perlu"
                        value={r.notes}
                        onChange={(e) =>
                          updateRow(r.localId, { notes: e.target.value })
                        }
                      />
                      {r.confidence_note ? (
                        <p className="text-[11px] text-[var(--saving-text)]">
                          Catatan AI: {r.confidence_note}
                        </p>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Bottom Summary & Save Bar */}
          <Card>
            <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                {totals.expense > 0 ? (
                  <span className="text-[var(--text-secondary)]">
                    Total Keluar:{" "}
                    <strong className="font-semibold text-[var(--expense-text)] tabular-nums">
                      {formatIDR(totals.expense)}
                    </strong>
                  </span>
                ) : null}
                {totals.income > 0 ? (
                  <span className="text-[var(--text-secondary)]">
                    Total Masuk:{" "}
                    <strong className="font-semibold text-[var(--accent-text)] tabular-nums">
                      {formatIDR(totals.income)}
                    </strong>
                  </span>
                ) : null}
                {totals.saving > 0 ? (
                  <span className="text-[var(--text-secondary)]">
                    Total Nabung:{" "}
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
                    if (window.confirm("Kosongkan semua hasil pembacaan ini?")) {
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
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
