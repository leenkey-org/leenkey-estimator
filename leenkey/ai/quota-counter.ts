import type { AssistantContext } from "@/lib/validations/assistant";

// Which count of the day a message to the assistant uses (Cédric,
// DECISIONS.md 2026-12-17; the limits: core/ai/quotas.ts). Pure, read by the
// server (leenkey/ai/quota.ts, which decides) and by the assistant on screen
// (« Messages restants » and the choice of the property), so both say the
// same. The database checks the property given (ai_quota_consume: the
// caller's, with the right `ai_extended`).
//
// - The conversation is about a property under a paid plan of the person:
//   that property's count.
// - It is about a property without a paid plan, or it is the conversation
//   of a buyer: the count of the account.
// - It is about no property: the only paid property of the person, or the
//   one they chose among several (`chosen`); none: the count of the account.
// - The team: always the count of the account (no limit).

export type QuotaCounter = { kind: "account" } | { kind: "property"; propertyId: string };

/** The count of the account. */
export const ACCOUNT_COUNTER: QuotaCounter = { kind: "account" };
const ACCOUNT = ACCOUNT_COUNTER;

export type CounterInput = {
  context: AssistantContext;
  /** The property the conversation is about, when it has one. */
  about: string | null;
  /** The property chosen by the seller, for a conversation about none. */
  chosen?: string | null;
  /** The properties of the person under a paid plan (ai_paid_property_quotas). */
  paid: readonly string[];
  admin?: boolean;
};

/** Whether the seller chooses the property of the count: about none, several paid. */
export function choosesProperty({ context, about, paid, admin }: CounterInput): boolean {
  return !admin && context === "seller" && !about && paid.length > 1;
}

/** The count of the message; null: a property must be chosen first (choosesProperty). */
export function quotaCounter(input: CounterInput): QuotaCounter | null {
  const { context, about, chosen, paid, admin } = input;
  if (admin || context === "buyer") return ACCOUNT;
  if (about) return paid.includes(about) ? { kind: "property", propertyId: about } : ACCOUNT;
  const [only] = paid;
  if (only === undefined) return ACCOUNT;
  if (paid.length === 1) return { kind: "property", propertyId: only };
  return chosen && paid.includes(chosen) ? { kind: "property", propertyId: chosen } : null;
}

/**
 * The messages left today, as the assistant shows them: the count of the
 * account (null: no limit) and of each paid property, with its name.
 */
export type AssistantQuota = {
  account: number | null;
  properties: { id: string; name: string; remaining: number }[];
};

/** What is left on a count; null: no limit; undefined: unknown (nothing shown). */
export function remainingOn(
  quota: AssistantQuota | undefined,
  counter: QuotaCounter | null,
): number | null | undefined {
  if (!quota || !counter) return undefined;
  if (counter.kind === "account") return quota.account;
  return quota.properties.find((property) => property.id === counter.propertyId)?.remaining;
}

/**
 * The quota after a turn: one less on its count when the server accepted
 * it, none left when it refused it at the limit.
 */
export function afterTurn(
  quota: AssistantQuota,
  counter: QuotaCounter,
  outcome: "accepted" | "limit",
): AssistantQuota {
  const next = (left: number) => (outcome === "limit" ? 0 : Math.max(0, left - 1));
  if (counter.kind === "account") {
    return { ...quota, account: quota.account === null ? null : next(quota.account) };
  }
  return {
    ...quota,
    properties: quota.properties.map((property) =>
      property.id === counter.propertyId
        ? { ...property, remaining: next(property.remaining) }
        : property,
    ),
  };
}
