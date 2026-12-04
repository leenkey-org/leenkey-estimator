import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

// DECISIONS.md 2026-12-04: « Supprimer » on a card of the FAQ of the
// assistant. The id is checked before the base is called; the base answers
// P0002 for a card already gone.

const rpc = vi.fn();
const revalidate = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: revalidate }));
vi.mock("@/core/auth/session", () => ({
  getProfile: async () => ({ id: "5eed0000-0000-4000-8000-000000000005", roles: ["admin"] }),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc }) }));
vi.mock("@/core/ai/knowledge", () => ({ searchKnowledge: vi.fn() }));

const CARD = "5eed0000-0000-4000-8000-0000000000aa";

describe("knowledgeDeleteSchema", () => {
  it("takes the id of a card, nothing else", async () => {
    const { knowledgeDeleteSchema } = await import("@/lib/validations/admin-assistant");
    expect(knowledgeDeleteSchema.safeParse({ id: CARD }).success).toBe(true);
    expect(knowledgeDeleteSchema.safeParse({ id: "not-a-uuid" }).success).toBe(false);
    expect(knowledgeDeleteSchema.safeParse({}).success).toBe(false);
    expect(knowledgeDeleteSchema.safeParse({ id: CARD, extra: 1 }).success).toBe(false);
  });
});

describe("deleteKnowledgeCard", () => {
  beforeEach(() => {
    rpc.mockReset();
    revalidate.mockReset();
  });

  it("refuses an invalid id without calling the base", async () => {
    const { deleteKnowledgeCard } = await import("@/leenkey/admin/assistant/actions");
    await expect(deleteKnowledgeCard({ id: "1; drop table" })).resolves.toEqual({
      ok: false,
      error: "invalid",
    });
    await expect(deleteKnowledgeCard(null)).resolves.toEqual({ ok: false, error: "invalid" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("deletes through admin_knowledge_delete and reads the page again", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    const { deleteKnowledgeCard } = await import("@/leenkey/admin/assistant/actions");
    await expect(deleteKnowledgeCard({ id: CARD })).resolves.toEqual({
      ok: true,
      data: { id: CARD },
    });
    expect(rpc).toHaveBeenCalledWith("admin_knowledge_delete", { p_id: CARD });
    expect(revalidate).toHaveBeenCalledWith("/admin/assistant");
  });

  it("says a card already gone, and any other failure without detail", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { deleteKnowledgeCard } = await import("@/leenkey/admin/assistant/actions");
    rpc.mockResolvedValueOnce({ data: null, error: { code: "P0002" } });
    await expect(deleteKnowledgeCard({ id: CARD })).resolves.toEqual({
      ok: false,
      error: "notFound",
    });
    rpc.mockResolvedValueOnce({ data: null, error: { code: "42501" } });
    await expect(deleteKnowledgeCard({ id: CARD })).resolves.toEqual({
      ok: false,
      error: "unavailable",
    });
    expect(revalidate).not.toHaveBeenCalled();
  });
});
