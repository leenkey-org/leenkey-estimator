import { beforeEach, describe, expect, it, vi } from "vitest";
import { frSaleFile } from "@/lib/i18n/sections/saleFile";
import { notaryContactSchema } from "@/lib/validations/notary";

// The notary of a property (DECISIONS.md 2026-12-02, « Coordonnées du
// notaire »): what the form accepts (the same rules as the table
// property_notaries), and the actions with a script of answers for the
// Supabase client. The RLS is tested in supabase/tests/rls_property_notaries.sql.

const propertyId = "623efc8b-97d4-4902-ac43-406417498893";
const valid = {
  propertyId,
  name: "Maître Claire Durand",
  office: "Étude Durand et associés",
  email: "c.durand@notaires.test",
  phone: "01 23 45 67 89",
  address: "",
};

describe("the contact of the notary", () => {
  it("name, office, email and phone; the address is facultative", () => {
    expect(notaryContactSchema.parse(valid)).toEqual({ ...valid, address: null });
    expect(
      notaryContactSchema.parse({ ...valid, address: "  5 place de la Mairie, 91600 Ville " })
        .address,
    ).toBe("5 place de la Mairie, 91600 Ville");
    expect(notaryContactSchema.safeParse({ ...valid, phone: "+33 (0)1 23-45.67.89" }).success).toBe(
      true,
    );
  });

  it("refuses what the table refuses", () => {
    const refused = (change: Partial<typeof valid>) =>
      notaryContactSchema.safeParse({ ...valid, ...change }).success;
    expect(refused({ name: " " })).toBe(false);
    expect(refused({ name: "x".repeat(121) })).toBe(false);
    expect(refused({ office: "" })).toBe(false);
    expect(refused({ email: "pas-une-adresse" })).toBe(false);
    expect(refused({ email: "a b@notaires.test" })).toBe(false);
    expect(refused({ phone: "appelez-moi" })).toBe(false);
    expect(refused({ phone: "12345" })).toBe(false);
    expect(refused({ phone: "1".repeat(16) })).toBe(false);
    expect(refused({ address: "Rue" })).toBe(false);
    expect(refused({ address: "a".repeat(301) })).toBe(false);
    expect(refused({ propertyId: "x" })).toBe(false);
  });

  it("its texts follow the editorial rules", () => {
    const texts = JSON.stringify(frSaleFile.seller.notaryContact);
    expect(texts).not.toMatch(/\bon\b|estimation|Prix ferme|ouvrées/i);
    expect(frSaleFile.seller.notaryContact.title).toBe("Votre notaire");
  });
});

type Answer = { data: unknown; error: { code: string } | null };
type Call = { table: string; op: string; values?: unknown; filters: [string, unknown][] };

const mocks = vi.hoisted(() => ({
  profile: { id: "a11ce000-0000-4000-8000-000000000001", roles: ["seller"] } as {
    id: string;
    roles: string[];
  } | null,
  answers: [] as Answer[],
  calls: [] as Call[],
  revalidatePath: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/core/auth/session", () => ({ getProfile: async () => mocks.profile }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from(table: string) {
      const call: Call = { table, op: "select", filters: [] };
      mocks.calls.push(call);
      const answer = async () => mocks.answers.shift() ?? { data: null, error: null };
      const chain = {
        select: () => chain,
        update(values: unknown) {
          Object.assign(call, { op: "update", values });
          return chain;
        },
        insert(values: unknown) {
          Object.assign(call, { op: "insert", values });
          return answer();
        },
        delete() {
          call.op = "delete";
          return chain;
        },
        eq(column: string, value: unknown) {
          call.filters.push([column, value]);
          return call.op === "delete" ? answer() : chain;
        },
        maybeSingle: answer,
      };
      return chain;
    },
  }),
}));

describe("the actions on the notary", () => {
  beforeEach(() => {
    mocks.profile = { id: "a11ce000-0000-4000-8000-000000000001", roles: ["seller"] };
    mocks.answers = [];
    mocks.calls = [];
    mocks.revalidatePath.mockReset();
  });

  it("enters the contact when there is none, without ever writing the property twice", async () => {
    const { saveNotaryContact } = await import("@/leenkey/sale-file/notary-actions");
    mocks.answers.push({ data: null, error: null }, { data: null, error: null });
    expect(await saveNotaryContact(valid)).toEqual({ ok: true, data: null });
    const contact = {
      name: valid.name,
      office: valid.office,
      email: valid.email,
      phone: valid.phone,
      address: null,
    };
    expect(mocks.calls[0]).toMatchObject({
      table: "property_notaries",
      op: "update",
      values: contact,
    });
    expect(mocks.calls[0]?.filters).toEqual([["property_id", propertyId]]);
    expect(mocks.calls[1]).toMatchObject({
      op: "insert",
      values: { property_id: propertyId, ...contact },
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/vendeur/biens/${propertyId}/documents`);
  });

  it("changes the contact there is", async () => {
    const { saveNotaryContact } = await import("@/leenkey/sale-file/notary-actions");
    mocks.answers.push({ data: { id: "n1" }, error: null });
    expect(await saveNotaryContact({ ...valid, phone: "0612345678" })).toEqual({
      ok: true,
      data: null,
    });
    expect(mocks.calls).toHaveLength(1);
  });

  it("says which fields are wrong, and refuses what the database refuses", async () => {
    const { saveNotaryContact } = await import("@/leenkey/sale-file/notary-actions");
    expect(await saveNotaryContact({ ...valid, email: "x", phone: "y" })).toEqual({
      ok: false,
      error: "invalid",
      fields: ["email", "phone"],
    });
    expect(mocks.calls).toHaveLength(0);
    mocks.profile = null;
    expect(await saveNotaryContact(valid)).toEqual({ ok: false, error: "auth" });
    mocks.profile = { id: "a11ce000-0000-4000-8000-000000000001", roles: ["seller"] };
    // Not their property (or deleted): the policy refuses the insert.
    mocks.answers.push({ data: null, error: null }, { data: null, error: { code: "42501" } });
    expect(await saveNotaryContact(valid)).toEqual({ ok: false, error: "not_found" });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.answers.push({ data: null, error: { code: "08006" } });
    expect(await saveNotaryContact(valid)).toEqual({ ok: false, error: "unavailable" });
    log.mockRestore();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("removes the contact", async () => {
    const { removeNotaryContact } = await import("@/leenkey/sale-file/notary-actions");
    expect(await removeNotaryContact({ propertyId })).toEqual({ ok: true, data: null });
    expect(mocks.calls[0]).toMatchObject({ table: "property_notaries", op: "delete" });
    expect(mocks.calls[0]?.filters).toEqual([["property_id", propertyId]]);
    expect(await removeNotaryContact({ propertyId: "x" })).toEqual({
      ok: false,
      error: "invalid",
    });
  });
});
