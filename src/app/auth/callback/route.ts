import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // Automatically bind invited household member if Google email matches
      const { data: claimedHouseholdId } = await supabase.rpc(
        "claim_household_invite"
      );
      if (!claimedHouseholdId) {
        const { data: accessStatus, error: accessErr } = await supabase.rpc(
          "check_or_request_app_access"
        );
        if (!accessErr) {
          if (accessStatus === "pending" || accessStatus === "rejected") {
            return NextResponse.redirect(`${origin}/menunggu-persetujuan`);
          }
          if (accessStatus === "approved") {
            return NextResponse.redirect(`${origin}/onboarding`);
          }
        }
      }
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_failed`);
}
