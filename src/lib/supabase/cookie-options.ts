import type { CookieOptions } from "@supabase/ssr";

// 7 days sliding cookie persistence for Supabase Auth session cookies
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export const SUPABASE_COOKIE_OPTIONS: CookieOptions = {
  path: "/",
  sameSite: "lax",
  maxAge: SESSION_MAX_AGE_SECONDS,
};

export function withSessionCookieOptions(
  value: string,
  options?: CookieOptions
): CookieOptions {
  const isDeletion = !value || options?.maxAge === 0;
  if (isDeletion) {
    return {
      ...options,
      path: options?.path ?? "/",
      sameSite: options?.sameSite ?? "lax",
      maxAge: 0,
    };
  }

  return {
    ...options,
    path: options?.path ?? "/",
    sameSite: options?.sameSite ?? "lax",
    maxAge: SESSION_MAX_AGE_SECONDS,
    secure:
      typeof options?.secure === "boolean"
        ? options.secure
        : process.env.NODE_ENV === "production",
  };
}
