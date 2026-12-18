import { describe, expect, it } from "vitest";
import { AI_DAILY_LIMITS } from "@/core/ai/quotas";
import {
  afterTurn,
  choosesProperty,
  quotaCounter,
  remainingOn,
  type AssistantQuota,
} from "@/leenkey/ai/quota-counter";
import { chatRequestSchema } from "@/lib/validations/assistant";

// The count of the day a message to the assistant uses (Cédric, DECISIONS.md
// 2026-12-17): a property under a paid plan has its own 100, everything else
// the count of the account. The database checks the property given and
// keeps the counts: supabase/tests/rls_ai_quota_per_property.sql.

const P1 = "0f0e0d0c-0000-4000-a000-000000000001";
const P2 = "0f0e0d0c-0000-4000-a000-000000000002";
const FREE = "0f0e0d0c-0000-4000-a000-000000000003";

describe("which count a message uses", () => {
  it("a conversation about a paid property of the seller: that property's", () => {
    expect(quotaCounter({ context: "seller", about: P2, paid: [P1, P2] })).toEqual({
      kind: "property",
      propertyId: P2,
    });
  });

  it("a conversation about an Autonomie property: the account's, even with paid ones", () => {
    expect(quotaCounter({ context: "seller", about: FREE, paid: [P1, P2] })).toEqual({
      kind: "account",
    });
    expect(quotaCounter({ context: "seller", about: FREE, paid: [] })).toEqual({
      kind: "account",
    });
  });

  it("about no property, one paid property: that one, nothing to choose", () => {
    const input = { context: "seller" as const, about: null, paid: [P1] };
    expect(quotaCounter(input)).toEqual({ kind: "property", propertyId: P1 });
    expect(choosesProperty(input)).toBe(false);
  });

  it("about no property, several paid: the one the seller chose, checked among them", () => {
    const input = { context: "seller" as const, about: null, paid: [P1, P2] };
    expect(choosesProperty(input)).toBe(true);
    expect(quotaCounter({ ...input, chosen: P2 })).toEqual({ kind: "property", propertyId: P2 });
    expect(quotaCounter(input)).toBeNull();
    expect(quotaCounter({ ...input, chosen: FREE })).toBeNull();
  });

  it("about no property, no paid property: the account's", () => {
    expect(quotaCounter({ context: "seller", about: null, paid: [] })).toEqual({
      kind: "account",
    });
  });

  it("a buyer, and the team: always the account's", () => {
    expect(quotaCounter({ context: "buyer", about: null, chosen: P1, paid: [P1, P2] })).toEqual({
      kind: "account",
    });
    expect(choosesProperty({ context: "buyer", about: null, paid: [P1, P2] })).toBe(false);
    expect(quotaCounter({ context: "seller", about: P1, paid: [P1], admin: true })).toEqual({
      kind: "account",
    });
  });
});

describe("the messages left, as the assistant shows them", () => {
  const quota: AssistantQuota = {
    account: 7,
    properties: [
      { id: P1, name: "Maison 5 pièces", remaining: 100 },
      { id: P2, name: "T2", remaining: 1 },
    ],
  };

  it("on the count the next message uses", () => {
    expect(remainingOn(quota, { kind: "account" })).toBe(7);
    expect(remainingOn(quota, { kind: "property", propertyId: P2 })).toBe(1);
    expect(remainingOn(quota, null)).toBeUndefined();
    expect(remainingOn(undefined, { kind: "account" })).toBeUndefined();
    expect(remainingOn({ account: null, properties: [] }, { kind: "account" })).toBeNull();
  });

  it("one less on its count only after a turn accepted; none left after a refusal", () => {
    const after = afterTurn(quota, { kind: "property", propertyId: P1 }, "accepted");
    expect(after).toEqual({
      account: 7,
      properties: [
        { id: P1, name: "Maison 5 pièces", remaining: 99 },
        { id: P2, name: "T2", remaining: 1 },
      ],
    });
    expect(afterTurn(quota, { kind: "account" }, "accepted").account).toBe(6);
    expect(afterTurn(quota, { kind: "account" }, "limit").account).toBe(0);
    expect(
      afterTurn(quota, { kind: "property", propertyId: P2 }, "limit").properties[1]?.remaining,
    ).toBe(0);
    expect(afterTurn({ account: null, properties: [] }, { kind: "account" }, "accepted")).toEqual({
      account: null,
      properties: [],
    });
  });

  it("100 a day per paid property", () => {
    expect(AI_DAILY_LIMITS.paidProperty).toBe(100);
  });
});

describe("the request", () => {
  it("carries the property chosen for the count, a uuid", () => {
    expect(
      chatRequestSchema.safeParse({ context: "seller", message: "Bonjour", quotaPropertyId: P1 })
        .success,
    ).toBe(true);
    expect(
      chatRequestSchema.safeParse({ context: "seller", message: "Bonjour", quotaPropertyId: "x" })
        .success,
    ).toBe(false);
  });
});
