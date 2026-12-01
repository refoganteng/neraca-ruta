import { redirect } from "next/navigation";
import { createClient, getHouseholdContext } from "@/lib/supabase/server";
import { UserManagementClient } from "@/components/admin/user-management-client";
import type {
  AppAccessRequest,
  SuperAdminUserOverview,
} from "@/types/database";

export default async function ManajemenUserPage() {
  const ctx = await getHouseholdContext();
  if (!ctx?.household) {
    redirect("/");
  }

  const supabase = await createClient();
  const { data: superData, error: superErr } = await supabase.rpc(
    "is_super_admin"
  );

  if (superErr || superData !== true) {
    redirect("/");
  }

  let initialUsers: SuperAdminUserOverview[] = [];
  let overviewRpcReady = false;

  const { data: overviewData, error: overviewErr } = await supabase.rpc(
    "super_admin_get_user_overview"
  );

  if (!overviewErr && Array.isArray(overviewData)) {
    overviewRpcReady = true;
    initialUsers = overviewData as SuperAdminUserOverview[];
  } else {
    // Graceful fallback before migration 009 is executed
    const { data: reqData } = await supabase
      .from("app_access_requests")
      .select("*")
      .order("created_at", { ascending: false });
    if (Array.isArray(reqData)) {
      initialUsers = (reqData as AppAccessRequest[]).map((r) => ({
        ...r,
        has_household: false,
        household_name: null,
        household_member_count: 0,
        transaction_count: 0,
        last_tx_date: null,
      }));
    }
  }

  return (
    <UserManagementClient
      initialUsers={initialUsers}
      overviewRpcReady={overviewRpcReady}
    />
  );
}
