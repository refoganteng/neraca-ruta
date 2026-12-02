import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import {
  SUPABASE_COOKIE_OPTIONS,
  withSessionCookieOptions,
} from "@/lib/supabase/cookie-options";
import type { Household, HouseholdMember } from "@/types/database";

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

export async function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error(
      "Supabase belum dikonfigurasi. Isi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY di .env.local."
    );
  }
  const cookieStore = await cookies();
  return createServerClient(url, key, {
    cookieOptions: SUPABASE_COOKIE_OPTIONS,
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, withSessionCookieOptions(value, options))
          );
        } catch {
          // Server Component read-only cookie context
        }
      },
    },
  });
}

export interface HouseholdContext {
  user: {
    id: string;
    email: string;
    avatarUrl: string | null;
    fullName: string | null;
  };
  household: Household | null;
  currentMember: HouseholdMember | null;
  members: HouseholdMember[];
}

export async function getHouseholdContext(): Promise<HouseholdContext | null> {
  await connection();
  if (!isSupabaseConfigured()) return null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  // Attempt to claim any pending invite for this Google email
  const { data: claimedHouseholdId } = await supabase.rpc("claim_household_invite");

  let householdId: string | null = claimedHouseholdId ?? null;

  if (!householdId) {
    const { data: myMembership } = await supabase
      .from("household_members")
      .select("household_id")
      .eq("user_id", user.id)
      .eq("status", "active")
      .limit(1)
      .maybeSingle();
    householdId = myMembership?.household_id ?? null;
  }

  const userInfo = {
    id: user.id,
    email: user.email ?? "",
    avatarUrl: (user.user_metadata?.avatar_url as string | undefined) ?? null,
    fullName: (user.user_metadata?.full_name as string | undefined) ?? null,
  };

  if (!householdId) {
    return {
      user: userInfo,
      household: null,
      currentMember: null,
      members: [],
    };
  }

  const [{ data: household }, { data: members }] = await Promise.all([
    supabase
      .from("households")
      .select("id, name, currency, created_by, onboarding_completed, created_at")
      .eq("id", householdId)
      .single(),
    supabase
      .from("household_members")
      .select("id, household_id, user_id, email, display_name, family_role, access_role, status, created_at")
      .eq("household_id", householdId)
      .neq("status", "revoked")
      .order("created_at", { ascending: true }),
  ]);

  const memberList = (members ?? []) as HouseholdMember[];
  const currentMember =
    memberList.find((m) => m.user_id === user.id && m.status === "active") ?? null;

  return {
    user: userInfo,
    household: (household as Household | null) ?? null,
    currentMember,
    members: memberList,
  };
}
