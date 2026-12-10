import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { supabaseUrl } from "./config";

// Service role client: bypasses RLS. Only for Stripe webhooks, crons and
// leenkey/admin/actions.ts (CLAUDE.md sections 4 and 14), and the files of a
// link sent to a notary once the database checked its token
// (leenkey/sale-file/notary-files.ts, DECISIONS.md 2026-12-10). Never in core/ai/.
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  return createSupabaseClient<Database>(supabaseUrl(), key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
