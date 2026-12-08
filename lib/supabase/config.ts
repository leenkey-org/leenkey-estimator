import { appEnv, type AppEnv } from "@/lib/env";

// Public Supabase settings, exposed to the browser by design (anon key + RLS).

/**
 * Options of the session cookies of Supabase Auth, the same for the server,
 * the middleware and the browser client. Secure outside the local stack
 * (security audit of 2026-12-10, S-04): @supabase/ssr does not set it, and a
 * first visit typed « http://leenkey.fr » (before HSTS is known) sent the
 * session in clear to the redirect. Not HttpOnly: the browser client of
 * Realtime reads the session (lib/supabase/client.ts). SameSite=Lax as before.
 */
export function sessionCookieOptions(env: AppEnv = appEnv()): {
  secure: boolean;
  sameSite: "lax";
  path: "/";
} {
  return { secure: env !== "local", sameSite: "lax", path: "/" };
}

export function supabaseUrl(): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) throw new Error("NEXT_PUBLIC_SUPABASE_URL is not set");
  return url;
}

export function supabaseAnonKey(): string {
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!key) throw new Error("NEXT_PUBLIC_SUPABASE_ANON_KEY is not set");
  return key;
}

/** False when the Supabase variables are missing (CI build, PR previews). */
export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}
