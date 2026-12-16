// Daily limits of messages to the assistant (SPEC-V2 section 12), per role,
// never in a column. The assistant is part of the free plan: its limit must
// let a seller really sell. 10 for a seller without a paid property since
// 2026-12-10 (was 30; Cédric and Younes, DECISIONS.md 2026-12-10: about
// 0.01 $ a message, a monthly budget of 100 $ at launch). An account with
// several roles gets the highest limit of its roles. The count is profiles.ai_messages_today,
// restarted at midnight in Europe/Paris (SQL function ai_quota_consume).

export type QuotaRole = "seller" | "buyer" | "admin";

export const AI_DAILY_LIMITS = {
  buyer: 20,
  /** A seller without a property under a paid plan (DECISIONS.md 2026-12-10). */
  seller: 10,
  /** A seller with at least one property under a paid plan. */
  sellerPaid: 100,
  /** The admin: no limit. */
  admin: null,
} as const;

/** The limit of the day of an account; null: no limit. 0 when it has no role of the assistant. */
export function dailyLimit(
  roles: readonly string[],
  { hasPaidProperty }: { hasPaidProperty: boolean },
): number | null {
  if (roles.includes("admin")) return AI_DAILY_LIMITS.admin;
  const limits: number[] = [];
  if (roles.includes("seller")) {
    limits.push(hasPaidProperty ? AI_DAILY_LIMITS.sellerPaid : AI_DAILY_LIMITS.seller);
  }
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
