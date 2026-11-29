import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || (!anonKey && !serviceKey)) {
    return NextResponse.json({ householdCount: null });
  }

  try {
    // Prefer public SECURITY DEFINER RPC (works even without service role key)
    if (anonKey) {
      const anonClient = createSupabaseClient(url, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await anonClient.rpc("get_public_household_count");
      if (!error && typeof data === "number") {
        return NextResponse.json(
          { householdCount: data },
          {
            headers: {
              "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
            },
          }
        );
      }
    }

    // Fallback to server-side service role count if RPC migration hasn't been applied yet
    if (serviceKey) {
      const adminClient = createSupabaseClient(url, serviceKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { count, error } = await adminClient
        .from("households")
        .select("id", { count: "exact", head: true });
      if (!error && typeof count === "number") {
        return NextResponse.json(
          { householdCount: count },
          {
            headers: {
              "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
            },
          }
        );
      }
    }
  } catch {
    // Graceful fallback if DB is unreachable
  }

  return NextResponse.json({ householdCount: null });
}
