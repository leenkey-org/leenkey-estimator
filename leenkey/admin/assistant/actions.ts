"use server";

import { revalidatePath } from "next/cache";
import { getProfile } from "@/core/auth/session";
import { searchKnowledge, type KnowledgeCard } from "@/core/ai/knowledge";
import { createClient } from "@/lib/supabase/server";
import {
  knowledgeDeleteSchema,
  knowledgeImportSchema,
  knowledgeSearchSchema,
} from "@/lib/validations/admin-assistant";
import { knowledgeFileName, parseKnowledgeFile } from "./knowledge-file";

// Server actions of /admin/assistant (L1-30d, SPEC-V2 17): the test search
// of the FAQ, the import of a file of the FAQ (SQL admin_knowledge_import,
// security definer: is_admin(), audit_log) and the embeddings of the cards
// that have none (Edge Function `embed`, with the admin's session, as
// scripts/kb-embed.mjs does it), and the deletion of a card (SQL
// admin_knowledge_delete, DECISIONS.md 2026-12-04), and the lift of the
// pause of the free assistant (SQL admin_ai_free_pause_lift, DECISIONS.md
// 2026-12-13). No service role.

type ActionError = "auth" | "invalid" | "unavailable";

export type KnowledgeSearchResult =
  | { ok: true; data: KnowledgeCard[] }
  | { ok: false; error: ActionError };

export async function testKnowledgeSearch(input: unknown): Promise<KnowledgeSearchResult> {
  const profile = await getProfile();
  if (!profile?.roles.includes("admin")) return { ok: false, error: "auth" };
  const parsed = knowledgeSearchSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const result = await searchKnowledge({
    query: parsed.data.query,
    audience: parsed.data.audience,
  });
  return result.ok ? result : { ok: false, error: result.error };
}

/** The embeddings computed and those still missing (a later call goes on). */
export type EmbedProgress = { embedded: number; remaining: boolean };

/** The time an action of the page may take (maxDuration of the page is 60 s). */
const EMBED_BUDGET_MS = 45_000;

/**
 * One call of `embed` computes 8 cards; the model loads on the first one (up
 * to a minute when the function is cold). Calls follow each other within
 * EMBED_BUDGET_MS, each cut at what remains of it: the page says what is
 * left, the team asks again (a cut call loses nothing, the cards stay
 * without an embedding).
 */
async function embedMissing(): Promise<EmbedProgress | null> {
  const supabase = await createClient();
  const started = Date.now();
  let embedded = 0;
  for (;;) {
    const left = EMBED_BUDGET_MS - (Date.now() - started);
    if (left < 5_000) return { embedded, remaining: true };
    const { data, error } = await supabase.functions.invoke<{
      updated?: number;
      remaining?: boolean;
    }>("embed", { body: { reindex: true }, timeout: left });
    if (error || typeof data?.updated !== "number") {
      console.error("[admin] knowledge embedding failed", { error: error?.name ?? "response" });
      return embedded > 0 ? { embedded, remaining: true } : null;
    }
    embedded += data.updated;
    if (!data.remaining) return { embedded, remaining: false };
    if (data.updated === 0) return { embedded, remaining: true };
  }
}

export type KnowledgeImportResult =
  | {
      ok: true;
      data: {
        fileName: string;
        inserted: number;
        updated: number;
        removed: number;
        unchanged: number;
        /** null: the embeddings could not be computed now. */
        embedding: EmbedProgress | null;
      };
    }
  | { ok: false; error: ActionError | "empty" | "metadata" | "fileName"; question?: string };

export async function importKnowledgeFile(input: unknown): Promise<KnowledgeImportResult> {
  const profile = await getProfile();
  if (!profile?.roles.includes("admin")) return { ok: false, error: "auth" };
  const parsed = knowledgeImportSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const fileName = knowledgeFileName(parsed.data.fileName);
  if (!fileName) return { ok: false, error: "fileName" };
  const file = parseKnowledgeFile(parsed.data.content);
  if (!file.ok) return { ok: false, error: file.error, question: file.question };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_knowledge_import", {
    p_source_file: fileName,
    p_cards: file.cards,
  });
  if (error || !data[0]) {
    console.error("[admin] knowledge import failed", {
      user_id: profile.id,
      code: error?.code,
    });
    // 22023: a card the base refuses (too long, an unknown audience, twice).
    return { ok: false, error: error?.code === "22023" ? "invalid" : "unavailable" };
  }
  const counts = data[0];
  // Nothing new nor changed: nothing to compute.
  const embedding =
    counts.inserted + counts.updated > 0 ? await embedMissing() : { embedded: 0, remaining: false };
  revalidatePath("/admin/assistant");
  return {
    ok: true,
    data: {
      fileName,
      inserted: counts.inserted,
      updated: counts.updated,
      removed: counts.removed,
      unchanged: counts.unchanged,
      embedding,
    },
  };
}

export type EmbedResult = { ok: true; data: EmbedProgress } | { ok: false; error: ActionError };

/** « Calculer les embeddings manquants »: what an import left to do. */
export async function embedKnowledge(): Promise<EmbedResult> {
  const profile = await getProfile();
  if (!profile?.roles.includes("admin")) return { ok: false, error: "auth" };
  const progress = await embedMissing();
  revalidatePath("/admin/assistant");
  return progress ? { ok: true, data: progress } : { ok: false, error: "unavailable" };
}

export type KnowledgeDeleteResult =
  | { ok: true; data: { id: string } }
  | { ok: false; error: ActionError | "notFound" };

/**
 * « Supprimer » on a card of the FAQ (DECISIONS.md 2026-12-04): the base
 * deletes it and writes audit_log with its question (admin_knowledge_delete,
 * security definer: is_admin()). A card still in its file comes back at the
 * next import of that file.
 */
export async function deleteKnowledgeCard(input: unknown): Promise<KnowledgeDeleteResult> {
  const profile = await getProfile();
  if (!profile?.roles.includes("admin")) return { ok: false, error: "auth" };
  const parsed = knowledgeDeleteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_knowledge_delete", { p_id: parsed.data.id });
  if (error) {
    console.error("[admin] knowledge card deletion failed", {
      user_id: profile.id,
      entity_id: parsed.data.id,
      code: error.code,
    });
    // P0002: the card is already gone (deleted from another tab, or re-imported under a new id).
    return { ok: false, error: error.code === "P0002" ? "notFound" : "unavailable" };
  }
  revalidatePath("/admin/assistant");
  return { ok: true, data: { id: parsed.data.id } };
}

export type FreePauseLiftResult =
  | { ok: true; data: { lifted: boolean } }
  | { ok: false; error: ActionError };

/**
 * « Rétablir pour ce mois » (DECISIONS.md 2026-12-13): the free assistant
 * answers again until the end of the month, the breaker not tripped again
 * before the next one. SQL admin_ai_free_pause_lift (security definer:
 * is_admin(), audit_log). `lifted` false: nothing was paused (lifted
 * meanwhile by someone else).
 */
export async function liftFreePause(): Promise<FreePauseLiftResult> {
  const profile = await getProfile();
  if (!profile?.roles.includes("admin")) return { ok: false, error: "auth" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_ai_free_pause_lift");
  if (error) {
    console.error("[admin] free pause lift failed", { user_id: profile.id, code: error.code });
    return { ok: false, error: error.code === "42501" ? "auth" : "unavailable" };
  }
  revalidatePath("/admin/assistant");
  return { ok: true, data: { lifted: data === true } };
}
