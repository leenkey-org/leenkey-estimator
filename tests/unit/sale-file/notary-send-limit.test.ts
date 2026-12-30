import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { frNotaryTransmission } from "@/lib/i18n/sections/notaryTransmission";

// S-16 (docs/SECURITE.md, 2026-12-27): the emails to the notary are counted
// per account by the actions before anything is written, and by the database
// (LKN04), whose refusal reads the same for the seller. The caps of the
// database are tested in supabase/tests/rls_notary_email_throttle.sql.

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/core/auth/session", () => ({
  getProfile: async () => ({ id: "seller-1", firstName: "Alice", lastName: "Lenoir" }),
}));
const sendEmail = vi.fn();
vi.mock("@/core/notifications/email", () => ({ sendEmail }));
const allowAccount = vi.fn<(bucket: string, account: string) => Promise<boolean>>();
vi.mock("@/lib/rate-limit", () => ({ allowAccount }));

type Reply = { data: unknown; error: { code: string } | null };
const rpc = vi.fn<(name: string, args: unknown) => Promise<Reply>>();
// The documents read to order a selection: none known, the order given is kept.
const from = vi.fn(() => ({
  select: () => ({
    eq: () => ({ in: async () => ({ data: null, error: { code: "x" } }) }),
    in: async () => ({ data: null, error: { code: "x" } }),
  }),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc, from }) }));

const propertyId = "623efc8b-97d4-4902-ac43-406417498893";
const transmissionId = "0b7c6d2e-5d34-4f3c-8c0e-0e5a9a3f1b22";
const documentId = "8f0a3a39-22e8-4a0e-9a7b-0d1f3f0d2a11";

beforeEach(() => {
  rpc.mockReset();
  allowAccount.mockReset();
  sendEmail.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("the emails to the notary, counted per account", () => {
  it("refused by the limit of the site: nothing is prepared, sent again or added", async () => {
    allowAccount.mockResolvedValue(false);
    const { sendNotaryFile, resendNotaryFile, completeNotaryFile } = await import(
      "@/leenkey/sale-file/notary-transmission-actions"
    );
    expect(await sendNotaryFile({ propertyId, documentIds: [documentId] })).toEqual({
      ok: false,
      error: "too_many",
    });
    expect(await resendNotaryFile({ propertyId, transmissionId })).toEqual({
      ok: false,
      error: "too_many",
    });
    expect(
      await completeNotaryFile({
        propertyId,
        transmissionId,
        documentIds: [documentId],
        replacedIds: [],
      }),
    ).toEqual({ ok: false, error: "too_many" });
    expect(allowAccount.mock.calls).toEqual([
      ["notary_send", "seller-1"],
      ["notary_send", "seller-1"],
      ["notary_send", "seller-1"],
    ]);
    expect(rpc).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("an input refused is not counted", async () => {
    allowAccount.mockResolvedValue(true);
    const { sendNotaryFile } = await import("@/leenkey/sale-file/notary-transmission-actions");
    expect(await sendNotaryFile({ propertyId, documentIds: [] })).toEqual({
      ok: false,
      error: "invalid",
    });
    expect(allowAccount).not.toHaveBeenCalled();
  });

  it("refused by the cap of the database (LKN04): the same answer, no email", async () => {
    allowAccount.mockResolvedValue(true);
    rpc.mockImplementation(async (name) =>
      name === "notary_transmission_prepare"
        ? { data: transmissionId, error: null }
        : { data: null, error: { code: "LKN04" } },
    );
    const { sendNotaryFile, resendNotaryFile, completeNotaryFile } = await import(
      "@/leenkey/sale-file/notary-transmission-actions"
    );
    expect(await sendNotaryFile({ propertyId, documentIds: [documentId] })).toEqual({
      ok: false,
      error: "too_many",
    });
    expect(await resendNotaryFile({ propertyId, transmissionId })).toEqual({
      ok: false,
      error: "too_many",
    });
    expect(
      await completeNotaryFile({
        propertyId,
        transmissionId,
        documentIds: [documentId],
        replacedIds: [],
      }),
    ).toEqual({ ok: false, error: "too_many" });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("the seller is told why, in the voice of Leenkey", () => {
    const text = frNotaryTransmission.seller.errors.too_many;
    expect(text).toContain("nous limitons");
    expect(text).not.toMatch(/\bon\b/i);
  });
});

describe("the migration of S-16", () => {
  const sql = readFileSync("supabase/migrations/20261230110000_notary_email_throttle.sql", "utf8");

  it("the table of the counts is open to nobody", () => {
    expect(sql).toContain(
      "alter table public.notary_transmission_emails enable row level security;",
    );
    expect(sql).toContain(
      "revoke all on table public.notary_transmission_emails from public, anon, authenticated;",
    );
    expect(sql).not.toMatch(/create policy/);
  });

  it("the caps said in its header are those of the trigger", () => {
    expect(sql).toContain("if v_hour >= 5 or v_day >= 10 or v_account >= 20 then");
    expect(sql).toContain("using errcode = 'LKN04'");
  });
});
