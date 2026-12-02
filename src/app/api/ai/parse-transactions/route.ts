import { NextResponse } from "next/server";
import { createClient, getHouseholdContext } from "@/lib/supabase/server";
import { getJakartaTodayISO } from "@/lib/utils";

export const maxDuration = 60;

interface IncomingImage {
  mimeType: string;
  data: string; // raw base64 without data: prefix
}

interface ParseRequestBody {
  text?: string;
  images?: IncomingImage[];
}

export interface ParsedBulkTxDraft {
  date: string;
  type: "expense" | "expense_from_saving" | "income" | "saving_deposit" | "transfer";
  amount: number;
  description: string;
  notes: string;
  category_id: string;
  source_account_id: string;
  target_account_id: string;
  source_goal_id: string;
  target_goal_id: string;
  saving_usage_status: "habis_pakai" | "pinjam_sementara";
  actor_value: string; // member id or "bersama" or ""
  confidence_note: string;
}

const PREFERRED_GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash",
  "gemini-flash-lite-latest",
  "gemini-flash-latest",
] as const;

async function discoverAvailableFlashModels(apiKey: string): Promise<string[]> {
  try {
    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models",
      {
        headers: { "x-goog-api-key": apiKey },
      }
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      models?: {
        name?: string;
        supportedGenerationMethods?: string[];
      }[];
    };
    return (json.models ?? [])
      .filter(
        (m) =>
          m.name &&
          Array.isArray(m.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes("generateContent")
      )
      .map((m) => m.name!.replace(/^models\//, ""))
      .filter(
        (name) =>
          name.startsWith("gemini-") &&
          name.includes("flash") &&
          !name.includes("tts") &&
          !name.includes("audio") &&
          !name.includes("image") &&
          !name.includes("live") &&
          !name.includes("embedding")
      )
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  } catch {
    return [];
  }
}

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    transactions: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          date: {
            type: "STRING",
            description: "Tanggal transaksi format YYYY-MM-DD, atau string kosong jika tidak tertulis.",
          },
          type: {
            type: "STRING",
            enum: [
              "expense",
              "expense_from_saving",
              "income",
              "saving_deposit",
              "transfer",
            ],
          },
          amount: {
            type: "INTEGER",
            description: "Nominal positif dalam Rupiah (bilangan bulat tanpa titik/koma).",
          },
          description: {
            type: "STRING",
            description:
              "Nama item atau deskripsi ringkas dan jelas (sertakan jumlah jika > 1, misal: 'Susu UHT Ultra 1L x2').",
          },
          notes: {
            type: "STRING",
            description: "Catatan tambahan singkat jika ada (misal nama toko/merchant), atau kosong.",
          },
          category_id: {
            type: "STRING",
            description:
              "UUID kategori dari daftar yang diberikan jika cocok jelas, atau string kosong jika ragu/tidak cocok.",
          },
          source_account_id: {
            type: "STRING",
            description:
              "UUID wadah asal dari daftar HANYA jika metode bayar/sumber dana benar-benar tertulis di catatan atau struk; jika tidak ada, WAJIB string kosong.",
          },
          target_account_id: {
            type: "STRING",
            description:
              "UUID wadah tujuan dari daftar HANYA jika tertulis jelas; jika tidak ada, WAJIB string kosong.",
          },
          source_goal_id: {
            type: "STRING",
            description:
              "UUID alokasi tabungan asal dari daftar HANYA jika tertulis jelas; jika tidak ada, WAJIB string kosong.",
          },
          target_goal_id: {
            type: "STRING",
            description:
              "UUID alokasi tabungan tujuan dari daftar HANYA jika tertulis jelas; jika tidak ada, WAJIB string kosong.",
          },
          actor_value: {
            type: "STRING",
            description:
              "UUID anggota dari daftar atau 'bersama' HANYA jika pelaku tertulis jelas di catatan; jika tidak ada, WAJIB string kosong.",
          },
          confidence_note: {
            type: "STRING",
            description:
              "Keterangan singkat jika ada diskon/pajak atau info yang belum lengkap, atau string kosong.",
          },
        },
        required: [
          "date",
          "type",
          "amount",
          "description",
          "notes",
          "category_id",
          "source_account_id",
          "target_account_id",
          "source_goal_id",
          "target_goal_id",
          "actor_value",
          "confidence_note",
        ],
      },
    },
    summary_note: {
      type: "STRING",
      description: "Ringkasan 1 kalimat dalam bahasa Indonesia tentang hasil pembacaan.",
    },
  },
  required: ["transactions", "summary_note"],
};

async function callGemini(
  apiKey: string,
  parts: Record<string, unknown>[]
): Promise<{ ok: true; data: unknown } | { ok: false; status: number; message: string }> {
  let lastError = "Gagal menghubungi Gemini API.";
  let lastStatus = 502;

  const tried = new Set<string>();
  const queue: string[] = [...PREFERRED_GEMINI_MODELS];
  let discoveredOnce = false;

  for (let i = 0; i < queue.length; i += 1) {
    const model = queue[i];
    if (tried.has(model)) continue;
    tried.add(model);

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: "application/json",
          responseSchema: RESPONSE_SCHEMA,
        },
      }),
    });

    if (res.ok) {
      const json = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) {
        return {
          ok: false,
          status: 502,
          message: "Gemini mengembalikan respons kosong. Coba ulangi atau perjelas gambar/catatan.",
        };
      }
      try {
        return { ok: true, data: JSON.parse(rawText) };
      } catch {
        return {
          ok: false,
          status: 502,
          message: "Format JSON dari Gemini tidak valid. Silakan coba lagi.",
        };
      }
    }

    lastStatus = res.status;
    let apiErrMsg = "";
    try {
      const errBody = (await res.json()) as { error?: { message?: string } };
      apiErrMsg = errBody.error?.message ?? "";
    } catch {
      // ignore json parse failure
    }

    const lowerErr = apiErrMsg.toLowerCase();
    const shouldTryNextModel =
      res.status === 404 ||
      res.status === 429 ||
      res.status === 500 ||
      res.status === 503 ||
      lowerErr.includes("no longer available") ||
      lowerErr.includes("not found") ||
      lowerErr.includes("not supported for generatecontent") ||
      lowerErr.includes("high demand") ||
      lowerErr.includes("overloaded") ||
      lowerErr.includes("quota");

    if (shouldTryNextModel) {
      lastError = apiErrMsg || `Model ${model} sedang sibuk/tidak tersedia (${res.status}).`;
      if (i === queue.length - 1 && !discoveredOnce) {
        discoveredOnce = true;
        const discovered = await discoverAvailableFlashModels(apiKey);
        for (const d of discovered) {
          if (!tried.has(d)) queue.push(d);
        }
      }
      continue;
    }
    if (res.status === 400 || res.status === 401 || res.status === 403) {
      return {
        ok: false,
        status: 400,
        message: apiErrMsg
          ? `Gemini API menolak permintaan (${res.status}): ${apiErrMsg}`
          : "Gemini API Key tidak valid atau ditolak. Periksa kembali API Key di halaman Pengaturan.",
      };
    }
    lastError = apiErrMsg || `Gemini API error (${res.status}).`;
    break;
  }

  return { ok: false, status: lastStatus, message: lastError };
}

export async function POST(request: Request) {
  try {
    const ctx = await getHouseholdContext();
    if (!ctx) {
      return NextResponse.json(
        { error: "Sesi login berakhir. Silakan login kembali." },
        { status: 401 }
      );
    }
    if (!ctx.household) {
      return NextResponse.json(
        { error: "Anda belum tergabung di rumah tangga mana pun." },
        { status: 403 }
      );
    }

    const body = (await request.json()) as ParseRequestBody;
    const text = (body.text ?? "").trim();
    const images = Array.isArray(body.images) ? body.images.slice(0, 5) : [];

    if (!text && images.length === 0) {
      return NextResponse.json(
        { error: "Masukkan catatan teks atau unggah minimal 1 foto struk." },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const householdId = ctx.household.id;

    const [aiRes, catsRes, accsRes, goalsRes] = await Promise.all([
      supabase
        .from("household_ai_settings")
        .select("gemini_api_key")
        .eq("household_id", householdId)
        .maybeSingle(),
      supabase
        .from("categories")
        .select("id, name, type")
        .eq("household_id", householdId)
        .eq("is_archived", false)
        .order("name", { ascending: true }),
      supabase
        .from("accounts")
        .select("id, name, type, institution_type")
        .eq("household_id", householdId)
        .eq("is_archived", false)
        .order("name", { ascending: true }),
      supabase
        .from("saving_goals")
        .select("id, name")
        .eq("household_id", householdId)
        .eq("is_archived", false)
        .order("name", { ascending: true }),
    ]);

    if (aiRes.error) {
      return NextResponse.json(
        {
          error: `Gagal membaca pengaturan AI: ${aiRes.error.message}`,
        },
        { status: 500 }
      );
    }

    const apiKey = (aiRes.data?.gemini_api_key ?? "").replace(/[\s"']/g, "");
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            "Gemini API Key rumah tangga belum diatur. Admin dapat mengaturnya di menu Pengaturan.",
        },
        { status: 400 }
      );
    }

    const categories = (catsRes.data ?? []) as {
      id: string;
      name: string;
      type: string;
    }[];
    const accounts = (accsRes.data ?? []) as {
      id: string;
      name: string;
      type: string;
      institution_type: string;
    }[];
    const goals = (goalsRes.data ?? []) as { id: string; name: string }[];
    const members = ctx.members;
    const todayISO = getJakartaTodayISO();

    const prompt = [
      "Kamu adalah asisten pencatatan keuangan rumah tangga Indonesia (NERUTA).",
      `Tanggal hari ini (WIB): ${todayISO}.`,
      "",
      "TUGAS UTAMA:",
      "Ekstrak SEMUA transaksi dari catatan teks (misal chat WhatsApp) dan/atau foto struk belanja (misal Indomaret, Alfamart, supermarket, restoran, transfer bank).",
      "",
      "ATURAN KETAT (WAJIB DIPATUHI):",
      "1. UNTUK STRUK BELANJA: SELALU pecah setiap baris item barang menjadi baris transaksi TERPISAH. Jangan digabung menjadi 1 total struk!",
      "   - Jika ada baris diskon/potongan khusus untuk suatu item (misal 'DISKON -2.000'), kurangkan langsung ke harga item tersebut agar nominal bersihnya akurat.",
      "   - Jika ada pajak (PPN/PB1), biaya layanan, biaya parkir, biaya admin, atau kantong plastik yang terpisah di bawah struk, jadikan baris transaksi tersendiri jika nilainya > 0.",
      "   - Sertakan nama toko di field `notes` (misal 'Struk Indomaret'), dan tulis nama barang yang rapi & manusiawi di `description` (sertakan qty jika > 1, misal 'Susu UHT 1L x2').",
      "2. UNTUK CATATAN WA / TEKS: Pahami singkatan nominal Indonesia ('25rb'/'25k' = 25000, '1,5jt' = 1500000, '500' tergantung konteks).",
      "3. JANGAN MENEBAK / MENGARANG FIELD YANG TIDAK ADA DI SUMBER:",
      "   - `source_account_id` / `target_account_id`: isi UUID dari daftar Wadah HANYA jika metode pembayaran / rekening / dompet tertulis jelas (misal 'QRIS BCA', 'GoPay', 'Cash/Tunai', 'Mandiri', 'Bibit'). Jika tidak tertulis atau tidak ada yang cocok, WAJIB isi string kosong \"\".",
      "   - `category_id`: cocokkan dengan UUID Kategori yang paling masuk akal berdasarkan nama barang/transaksi (hanya kategori `expense` untuk pengeluaran, `income` untuk pemasukan). Jika benar-benar tidak jelas atau tidak cocok, isi \"\".",
      "   - `source_goal_id` / `target_goal_id`: isi UUID Alokasi Tabungan HANYA jika tertulis jelas (misal 'nabung dana darurat', 'ambil tabungan pendidikan'). Jika tidak, WAJIB \"\".",
      "   - `actor_value`: isi UUID Anggota atau 'bersama' HANYA jika nama/peran pelaku tertulis jelas di catatan. Jika tidak ada, WAJIB \"\".",
      "   - `date`: ambil tanggal dari struk/catatan dalam format YYYY-MM-DD (pahami 'kemarin', 'tadi', dsb. relatif terhadap tanggal hari ini). Jika tidak tertulis sama sekali, isi \"\".",
      "4. Jenis transaksi (`type`):",
      "   - `expense`: pengeluaran normal (default untuk struk belanja).",
      "   - `expense_from_saving`: pengeluaran yang jelas memakai wadah bertipe `saving` / tabungan.",
      "   - `income`: pemasukan (gaji, bonus, refund, penjualan).",
      "   - `saving_deposit`: setor/nabung dari Freespace ke Tabungan.",
      "   - `transfer`: pindah dana antar wadah atau ambil tabungan ke Freespace.",
      "",
      "REFERENSI DATA RUMAH TANGGA INI:",
      `Kategori Pengeluaran: ${JSON.stringify(categories.filter((c) => c.type === "expense").map((c) => ({ id: c.id, name: c.name })))}`,
      `Kategori Pendapatan: ${JSON.stringify(categories.filter((c) => c.type === "income").map((c) => ({ id: c.id, name: c.name })))}`,
      `Wadah (Accounts): ${JSON.stringify(accounts.map((a) => ({ id: a.id, name: a.name, group: a.type, instrument: a.institution_type })))}`,
      `Alokasi Tabungan (Goals): ${JSON.stringify(goals.map((g) => ({ id: g.id, name: g.name })))}`,
      `Anggota Rumah Tangga (Actors): ${JSON.stringify(members.map((m) => ({ id: m.id, name: m.display_name, role: m.family_role })))}`,
      "",
      text ? `CATATAN TEKS PENGGUNA:\n${text}` : "CATATAN TEKS PENGGUNA: (tidak ada, baca dari foto struk terlampir)",
    ].join("\n");

    const parts: Record<string, unknown>[] = [{ text: prompt }];
    for (const img of images) {
      if (!img?.data || !img?.mimeType) continue;
      parts.push({
        inlineData: {
          mimeType: img.mimeType,
          data: img.data,
        },
      });
    }

    const geminiResult = await callGemini(apiKey, parts);
    if (!geminiResult.ok) {
      return NextResponse.json(
        { error: geminiResult.message },
        { status: geminiResult.status }
      );
    }

    const parsed = geminiResult.data as {
      transactions?: Partial<ParsedBulkTxDraft>[];
      summary_note?: string;
    };

    const validCategoryIds = new Set(categories.map((c) => c.id));
    const validAccountMap = new Map(accounts.map((a) => [a.id, a]));
    const validGoalIds = new Set(goals.map((g) => g.id));
    const validMemberIds = new Set(members.map((m) => m.id));
    const validTypes = new Set([
      "expense",
      "expense_from_saving",
      "income",
      "saving_deposit",
      "transfer",
    ]);

    const sanitized: ParsedBulkTxDraft[] = (parsed.transactions ?? [])
      .filter((t) => t && (Number(t.amount) > 0 || (t.description ?? "").trim().length > 0))
      .map((t) => {
        let txType = validTypes.has(String(t.type))
          ? (t.type as ParsedBulkTxDraft["type"])
          : "expense";
        const srcAccId =
          t.source_account_id && validAccountMap.has(t.source_account_id)
            ? t.source_account_id
            : "";
        const tgtAccId =
          t.target_account_id && validAccountMap.has(t.target_account_id)
            ? t.target_account_id
            : "";

        // Auto-align expense vs expense_from_saving based on matched account group
        if (txType === "expense" && srcAccId) {
          if (validAccountMap.get(srcAccId)?.type === "saving") {
            txType = "expense_from_saving";
          }
        }

        const rawDate = String(t.date ?? "").trim();
        const isoDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : todayISO;
        const catId =
          t.category_id && validCategoryIds.has(t.category_id)
            ? t.category_id
            : "";
        const srcGoalId =
          t.source_goal_id && validGoalIds.has(t.source_goal_id)
            ? t.source_goal_id
            : "";
        const tgtGoalId =
          t.target_goal_id && validGoalIds.has(t.target_goal_id)
            ? t.target_goal_id
            : "";
        const actorVal =
          t.actor_value === "bersama"
            ? "bersama"
            : t.actor_value && validMemberIds.has(t.actor_value)
              ? t.actor_value
              : "";

        return {
          date: isoDate,
          type: txType,
          amount: Math.max(0, Math.round(Number(t.amount) || 0)),
          description: String(t.description ?? "").trim(),
          notes: String(t.notes ?? "").trim(),
          category_id:
            txType === "expense" ||
            txType === "expense_from_saving" ||
            txType === "income"
              ? catId
              : "",
          source_account_id: txType === "income" ? "" : srcAccId,
          target_account_id:
            txType === "expense" || txType === "expense_from_saving"
              ? ""
              : tgtAccId,
          source_goal_id:
            txType === "expense_from_saving" || txType === "transfer"
              ? srcGoalId
              : "",
          target_goal_id:
            txType === "saving_deposit" || txType === "transfer"
              ? tgtGoalId
              : "",
          saving_usage_status: "habis_pakai",
          actor_value: actorVal,
          confidence_note: String(t.confidence_note ?? "").trim(),
        };
      });

    return NextResponse.json({
      transactions: sanitized,
      summaryNote: parsed.summary_note ?? "",
    });
  } catch (err) {
    console.error("[AI Parse Transactions] Error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan saat memproses catatan dengan AI.",
      },
      { status: 500 }
    );
  }
}
