import { createClient, getHouseholdContext } from "@/lib/supabase/server";
import { SettingsClient } from "@/components/settings/settings-client";

function maskApiKey(raw: string): string {
  const clean = raw.trim();
  if (clean.length <= 10) return "••••••••";
  return `${clean.slice(0, 6)}••••••${clean.slice(-4)}`;
}

export default async function PengaturanPage() {
  const ctx = await getHouseholdContext();
  if (!ctx?.household) return null;

  let aiTableReady = true;
  let hasGeminiKey = false;
  let maskedGeminiKey: string | null = null;

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("household_ai_settings")
      .select("gemini_api_key")
      .eq("household_id", ctx.household.id)
      .maybeSingle();

    if (error) {
      const code = (error as { code?: string }).code ?? "";
      const msg = error.message ?? "";
      if (
        code === "42P01" ||
        code === "PGRST205" ||
        msg.includes("does not exist") ||
        msg.includes("schema cache")
      ) {
        aiTableReady = false;
      }
    } else if (data?.gemini_api_key) {
      hasGeminiKey = true;
      maskedGeminiKey = maskApiKey(data.gemini_api_key);
    }
  } catch {
    aiTableReady = false;
  }

  return (
    <SettingsClient
      household={ctx.household}
      currentMember={ctx.currentMember}
      initialMembers={ctx.members}
      initialHasGeminiKey={hasGeminiKey}
      initialMaskedGeminiKey={maskedGeminiKey}
      aiTableReady={aiTableReady}
    />
  );
}
