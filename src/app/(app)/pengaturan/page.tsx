import { getHouseholdContext } from "@/lib/supabase/server";
import { SettingsClient } from "@/components/settings/settings-client";

export default async function PengaturanPage() {
  const ctx = await getHouseholdContext();
  if (!ctx?.household) return null;

  return (
    <SettingsClient
      household={ctx.household}
      currentMember={ctx.currentMember}
      initialMembers={ctx.members}
    />
  );
}
