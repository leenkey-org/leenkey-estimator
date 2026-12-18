// Daily limits of messages to the assistant (SPEC-V2 section 12), never in a
// column. Two kinds of count (Cédric, DECISIONS.md 2026-12-17):
// - the count of an entity under a paid plan (a property whose plan gives
//   `ai_extended`): its own 100 a day, independent of the other entities of
//   the account, never transferred nor carried over;
// - the count of the account, for everything else, by role: 10 for a seller
//   (all their properties without a paid plan together; was 30 until
//   DECISIONS.md 2026-12-10), 20 for a buyer, the highest of its roles for an
//   account with several, the admin without a limit.
// Which count a message uses: leenkey/ai/quota-counter.ts. Both restart at
// midnight in Europe/Paris (SQL function ai_quota_consume:
// profiles.ai_messages_today, ai_property_quotas).

export type QuotaRole = "seller" | "buyer" | "admin";

export const AI_DAILY_LIMITS = {
  buyer: 20,
  /** A seller, for all their properties without a paid plan (DECISIONS.md 2026-12-10). */
  seller: 10,
  /** Each property under a paid plan, its own count (DECISIONS.md 2026-12-17). */
  paidProperty: 100,
  /** The admin: no limit. */
  admin: null,
} as const;

/**
 * The limit of the day of the count of the account; null: no limit. 0 when
 * it has no role of the assistant.
 */
export function dailyLimit(roles: readonly string[]): number | null {
  if (roles.includes("admin")) return AI_DAILY_LIMITS.admin;
  const limits: number[] = [];
  if (roles.includes("seller")) limits.push(AI_DAILY_LIMITS.seller);
  if (roles.includes("buyer")) limits.push(AI_DAILY_LIMITS.buyer);
  return limits.length === 0 ? 0 : Math.max(...limits);
}

/**
 * The messages left today (Cédric, DECISIONS.md 2026-12-13): the limit of the
 * day less what was counted on `today` (YYYY-MM-DD in Europe/Paris; a count
 * of another day is 0, as ai_quota_consume restarts it); null without a
 * limit (the admin).
 */
export function remainingToday(
  limit: number | null,
  counted: { used: number; date: string | null },
  today: string,
): number | null {
  if (limit === null) return null;
  const used = counted.date === today ? counted.used : 0;
  return Math.max(0, limit - used);
}

/**
 * The assistant of the public site (DECISIONS.md 2026-11-07), without an
 * account: questions per day per visitor (a cookie), per address (several
 * people behind one), and for the whole site, which caps what it costs.
 * Counted in SQL (ai_visitor_ask, its last version in supabase/migrations):
 * the same numbers there (tests/unit/ai/visitor.test.ts). 100 for the site
 * at launch (DECISIONS.md 2026-11-08).
 */
export const AI_VISITOR_LIMITS = {
  perVisitor: 10,
  perAddress: 30,
  site: 100,
} as const;
