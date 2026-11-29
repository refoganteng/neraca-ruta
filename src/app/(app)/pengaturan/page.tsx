import { createClient, getHouseholdContext } from "@/lib/supabase/server";
import { SettingsClient } from "@/components/settings/settings-client";
import type { AppAccessRequest } from "@/types/database";

export default async function PengaturanPage() {
  const ctx = await getHouseholdContext();
  if (!ctx?.household) return null;

  let isSuperAdmin = false;
  let initialAccessRequests: AppAccessRequest[] = [];

  try {
    const supabase = await createClient();
    const { data: superData, error: superErr } = await supabase.rpc(
      "is_super_admin"
    );
    if (!superErr && superData === true) {
      isSuperAdmin = true;
      const { data: reqData } = await supabase
        .from("app_access_requests")
        .select("*")
        .order("created_at", { ascending: false });
      if (Array.isArray(reqData)) {
        initialAccessRequests = reqData as AppAccessRequest[];
      }
    }
  } catch {
    // Graceful fallback if super admin tables not yet migrated
  }

  return (
    <SettingsClient
      household={ctx.household}
      currentMember={ctx.currentMember}
      initialMembers={ctx.members}
      isSuperAdmin={isSuperAdmin}
      initialAccessRequests={initialAccessRequests}
    />
  );
}
