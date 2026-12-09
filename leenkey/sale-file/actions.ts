"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getProfile } from "@/core/auth/session";
import { DECLARED_SALE_EVENTS, declareSaleEvent } from "@/leenkey/properties/sale-events";
import {
  DDT_TYPE,
  EXEMPTIBLE_DOCUMENTS,
  SALE_FILE_EXTENSIONS,
  SALE_FILE_MAX_BYTES,
  type DocumentType,
} from "@/lib/config/documents";
import { frSaleFile } from "@/lib/i18n/sections/saleFile";
import { createClient } from "@/lib/supabase/server";
import {
  answerRequestSchema,
  ddtCoverageSchema,
  exemptionSchema,
  fileDdtSchema,
  fileDocumentSchema,
  shareSchema,
  uploadStartSchema,
} from "@/lib/validations/sale-file";
import { buildChecklist, ddtDiagnostics, sniffSaleFile } from "./checklist";
import { checklistPropertyFor } from "./requirements";

// What a seller and a buyer do with the sale file (L3-04, SPEC-V2 15). A
// document weighs up to 20 MB, more than a server action carries: the
// browser sends the file to the private bucket through a signed upload URL
// made here with the session of the seller (the storage policy decides: its
// property, editable), then asks to file it. Before filing, the first bytes
// of the file are read: a file that is not what its name says is taken back.
// The database decides the rest (document_add, document_share…). No service
// role. A DDT (DECISIONS.md 2026-11-23) is filed the same way, with the
// diagnostics it covers, among the diagnostic lines of the property.

const BUCKET = "documents";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Client = Awaited<ReturnType<typeof createClient>>;

const revalidateFile = (propertyId: string) =>
  revalidatePath(`/vendeur/biens/${propertyId}/documents`);

export type UploadStartResult =
  | { ok: true; data: { path: string; uploadUrl: string } }
  | { ok: false; error: "auth" | "invalid" | "too_heavy" | "unavailable" };

/** A place in the bucket for one file, and the URL the browser sends it to (valid 2 hours, once). */
export async function startDocumentUpload(input: unknown): Promise<UploadStartResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  const parsed = uploadStartSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  if (parsed.data.sizeBytes > SALE_FILE_MAX_BYTES) return { ok: false, error: "too_heavy" };
  // Never the name of the file chosen: a new one (CLAUDE.md section 11).
  const path = `${parsed.data.propertyId}/sale/${randomUUID()}.${SALE_FILE_EXTENSIONS[parsed.data.mimeType]}`;
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) {
    console.error("[sale-file] upload not opened", {
      user_id: profile.id,
      entity_id: parsed.data.propertyId,
      error: error?.name,
    });
    return { ok: false, error: "unavailable" };
  }
  return { ok: true, data: { path, uploadUrl: data.signedUrl } };
}

async function removeFile(supabase: Client, path: string, userId: string) {
  const { error } = await supabase.storage.from(BUCKET).remove([path]);
  if (error) console.error("[sale-file] file not removed", { user_id: userId, error: error.name });
}

/**
 * What the file really is, from its first bytes, read through a short signed
 * URL; `unreadable` when the file could not be read (tried again, never
 * taken for a wrong file).
 */
async function fileKind(supabase: Client, path: string) {
  const signed = await supabase.storage.from(BUCKET).createSignedUrl(path, 60);
  if (signed.error || !signed.data) return "unreadable" as const;
  try {
    const response = await fetch(signed.data.signedUrl, {
      headers: { Range: "bytes=0-1023" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok || !response.body) return "unreadable" as const;
    // A server that ignores the range sends the whole file: the first chunk is enough.
    const reader = response.body.getReader();
    const { value } = await reader.read();
    await reader.cancel().catch(() => {});
    return value ? sniffSaleFile(value) : null;
  } catch {
    return "unreadable" as const;
  }
}

/**
 * Declares the notary file complete once every document asked for from the
 * listing and before the agreement is filed or « Non concerné » (the « état
 * daté », asked for before the deed, does not hold it back: DECISIONS.md
 * 2026-11-23). The task stays ticked when a document is removed afterwards
 * (as every task of the sale: an event passed), while the tab shows the
 * count as it is (DECISIONS.md 2026-11-18).
 */
async function declareIfComplete(supabase: Client, propertyId: string, userId: string) {
  const [property, documents, exemptions] = await Promise.all([
    supabase
      .from("properties")
      .select("type, occupancy, dpe_exempt, dpe_exemption_reason")
      .eq("id", propertyId)
      .maybeSingle(),
    supabase
      .from("documents")
      .select("id, type, title, created_at, covers")
      .eq("property_id", propertyId)
      .is("deleted_at", null),
    supabase.from("document_exemptions").select("type, reason").eq("property_id", propertyId),
  ]);
  if (property.error || !property.data || documents.error || exemptions.error) return;
  // What the rules ask of it (DECISIONS.md 2026-11-27).
  const asked = await checklistPropertyFor(propertyId, property.data, supabase);
  if (!asked.ok) return;
  const checklist = buildChecklist(
    asked.data,
    (documents.data ?? []).map((row) => ({
      id: row.id,
      type: row.type,
      title: row.title,
      createdAt: row.created_at,
      covers: row.covers,
    })),
    exemptions.data ?? [],
    property.data.dpe_exempt ? (property.data.dpe_exemption_reason ?? "") : null,
  );
  if (!checklist.complete) return;
  const { error } = await supabase.rpc("sale_declare_event", {
    p_property_id: propertyId,
    p_event: "documents.notary_ready",
  });
  if (error) {
    console.error("[sale-file] notary file not declared", {
      user_id: userId,
      entity_id: propertyId,
      code: error.code,
    });
  }
}

export type FileDocumentResult =
  | { ok: true; data: { documentId: string } }
  | { ok: false; error: "auth" | "invalid" | "unsupported" | "too_heavy" | "unavailable" };

/**
 * Files a document whose file the browser just sent: the file is what its
 * name says (or it is taken back), then the database files it.
 */
async function fileChecked(
  profileId: string,
  document: {
    propertyId: string;
    path: string;
    type: DocumentType;
    title: string;
    covers?: DocumentType[];
  },
): Promise<FileDdtResult> {
  const { propertyId, path, type, title, covers } = document;
  if (!path.startsWith(`${propertyId}/sale/`)) return { ok: false, error: "invalid" };
  const supabase = await createClient();
  const kind = await fileKind(supabase, path);
  const expected = Object.entries(SALE_FILE_EXTENSIONS).find(([, extension]) =>
    path.endsWith(`.${extension}`),
  )?.[0];
  // Not read (the storage did not answer): the file stays, the filing is tried again.
  if (kind === "unreadable") return { ok: false, error: "unavailable" };
  if (!kind || kind !== expected) {
    await removeFile(supabase, path, profileId);
    return { ok: false, error: "unsupported" };
  }
  const { data, error } = await supabase.rpc("document_add", {
    p_property: propertyId,
    p_type: type,
    p_title: title,
    p_storage_path: path,
    ...(covers ? { p_covers: covers } : {}),
  });
  if (error) {
    // Not filed: the file is taken back (the storage policy allows it).
    await removeFile(supabase, path, profileId);
    if (error.code === "23514") {
      return {
        ok: false,
        error: error.message.includes("size_bytes") ? "too_heavy" : "unsupported",
      };
    }
    // One DDT per property (the index documents_one_ddt).
    if (error.code === "23505" && error.message.includes("documents_one_ddt")) {
      return { ok: false, error: "already" };
    }
    if (error.code !== "42501" && error.code !== "22023") {
      console.error("[sale-file] document not filed", {
        user_id: profileId,
        entity_id: propertyId,
        code: error.code,
      });
    }
    return { ok: false, error: "unavailable" };
  }
  await declareIfComplete(supabase, propertyId, profileId);
  revalidateFile(propertyId);
  return { ok: true, data: { documentId: data } };
}

/** Files a document whose file the browser just sent. */
export async function fileDocument(input: unknown): Promise<FileDocumentResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  const parsed = fileDocumentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const result = await fileChecked(profile.id, parsed.data);
  // « already » is about a DDT only: never the answer of this deposit.
  return !result.ok && result.error === "already" ? { ok: false, error: "unavailable" } : result;
}

export type FileDdtResult =
  | FileDocumentResult
  /** The property already has a DDT: removed first, then filed again. */
  | { ok: false; error: "already" };

/**
 * The diagnostic lines of a property, those a DDT may cover on it; null when
 * the property could not be read (RLS: not one of the caller).
 */
async function coverableDiagnostics(
  supabase: Client,
  propertyId: string,
): Promise<DocumentType[] | null> {
  const { data, error } = await supabase
    .from("properties")
    .select("type, occupancy")
    .eq("id", propertyId)
    .maybeSingle();
  if (error || !data) return null;
  // The diagnostic lines the rules ask of it (DECISIONS.md 2026-11-27).
  const asked = await checklistPropertyFor(propertyId, data, supabase);
  return asked.ok ? ddtDiagnostics(asked.data) : null;
}

/**
 * « Déposer mon DDT »: files the one file of the diagnostician with the
 * diagnostics it covers, among the diagnostic lines of the property. Its
 * name is ours (« Dossier de diagnostics (DDT) »): what a buyer reads.
 */
export async function fileDdt(input: unknown): Promise<FileDdtResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  const parsed = fileDdtSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { propertyId, path, covers } = parsed.data;
  if (!path.startsWith(`${propertyId}/sale/`)) return { ok: false, error: "invalid" };
  const supabase = await createClient();
  // Refused from here on: the file the browser just sent is taken back (the
  // storage policy decides: its owner, a file never filed).
  const refuse = async (error: "invalid" | "unavailable" | "already"): Promise<FileDdtResult> => {
    await removeFile(supabase, path, profile.id);
    return { ok: false, error };
  };
  const coverable = await coverableDiagnostics(supabase, propertyId);
  if (!coverable) return refuse("unavailable");
  if (!covers.every((type) => coverable.includes(type))) return refuse("invalid");
  // One DDT per property: said plainly before anything is filed (the
  // database refuses it too).
  const existing = await supabase
    .from("documents")
    .select("id", { count: "exact", head: true })
    .eq("property_id", propertyId)
    .eq("type", DDT_TYPE)
    .is("deleted_at", null);
  if (existing.error) return refuse("unavailable");
  if ((existing.count ?? 0) > 0) return refuse("already");
  return fileChecked(profile.id, {
    propertyId,
    path,
    type: DDT_TYPE,
    title: frSaleFile.types.ddt,
    covers,
  });
}

/** « Modifier les diagnostics couverts »: which diagnostic lines a DDT filed covers. */
export async function setDdtCoverage(input: unknown): Promise<SimpleResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  const parsed = ddtCoverageSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { propertyId, documentId, covers } = parsed.data;
  const supabase = await createClient();
  const coverable = await coverableDiagnostics(supabase, propertyId);
  if (!coverable) return { ok: false, error: "unavailable" };
  if (!covers.every((type) => coverable.includes(type))) return { ok: false, error: "invalid" };
  // The document is one of this property (RLS: read by its seller only).
  const owned = await supabase
    .from("documents")
    .select("id")
    .eq("id", documentId)
    .eq("property_id", propertyId)
    .is("deleted_at", null)
    .maybeSingle();
  if (owned.error || !owned.data) return { ok: false, error: "unavailable" };
  const { error } = await supabase.rpc("document_coverage_set", {
    p_document: documentId,
    p_covers: covers,
  });
  if (error) {
    if (error.code === "22023") return { ok: false, error: "invalid" };
    if (error.code !== "42501") {
      console.error("[sale-file] coverage not changed", {
        user_id: profile.id,
        entity_id: documentId,
        code: error.code,
      });
    }
    return { ok: false, error: "unavailable" };
  }
  await declareIfComplete(supabase, propertyId, profile.id);
  revalidateFile(propertyId);
  return { ok: true, data: null };
}

export type SimpleResult =
  | { ok: true; data: null }
  | { ok: false; error: "auth" | "invalid" | "unavailable" };

/** Removes a document from the sale file (soft delete): buyers no longer read it. */
export async function removeDocument(
  propertyId: string,
  documentId: string,
): Promise<SimpleResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  if (!UUID.test(propertyId) || !UUID.test(documentId)) return { ok: false, error: "invalid" };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("documents")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", documentId)
    .eq("property_id", propertyId)
    .select("id");
  if (error || data.length === 0) {
    if (error) {
      console.error("[sale-file] document not removed", {
        user_id: profile.id,
        entity_id: documentId,
        code: error.code,
      });
    }
    return { ok: false, error: "unavailable" };
  }
  revalidateFile(propertyId);
  return { ok: true, data: null };
}

/** « Non concerné », with its reason; said again, the reason changes. */
export async function setExemption(input: unknown): Promise<SimpleResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  const parsed = exemptionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { propertyId, type, reason } = parsed.data;
  if (!EXEMPTIBLE_DOCUMENTS.includes(type)) return { ok: false, error: "invalid" };
  const supabase = await createClient();
  // Insert, then the reason alone when it is said again: the columns of the
  // key are not updatable (an upsert would ask for it).
  let { error } = await supabase
    .from("document_exemptions")
    .insert({ property_id: propertyId, type, reason });
  if (error?.code === "23505") {
    ({ error } = await supabase
      .from("document_exemptions")
      .update({ reason })
      .eq("property_id", propertyId)
      .eq("type", type));
  }
  if (error) {
    if (error.code !== "42501") {
      console.error("[sale-file] exemption not saved", {
        user_id: profile.id,
        entity_id: propertyId,
        code: error.code,
      });
    }
    return { ok: false, error: "unavailable" };
  }
  await declareIfComplete(supabase, propertyId, profile.id);
  revalidateFile(propertyId);
  return { ok: true, data: null };
}

/**
 * The seller opened the tab « Documents » of their property (L3-07b,
 * DECISIONS.md 2026-11-24): the list of the documents to prepare and of the
 * diagnostics their property needs is in front of them, so the tasks
 * « Documents à préparer identifiés » and « Diagnostics nécessaires
 * identifiés » are done. sale_declare_event checks the account and the
 * property. The steps are read again only when a task was ticked.
 */
export async function markSaleFileSeen(propertyId: string): Promise<SimpleResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  if (!UUID.test(propertyId)) return { ok: false, error: "invalid" };
  let ticked = false;
  for (const event of DECLARED_SALE_EVENTS) {
    const result = await declareSaleEvent(propertyId, event);
    if (!result.ok) {
      return { ok: false, error: result.error === "forbidden" ? "invalid" : "unavailable" };
    }
    ticked ||= result.ticked;
  }
  if (ticked) {
    revalidatePath(`/vendeur/biens/${propertyId}/etapes`);
    revalidatePath("/vendeur");
  }
  return { ok: true, data: null };
}

export async function clearExemption(
  propertyId: string,
  type: DocumentType,
): Promise<SimpleResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  if (!UUID.test(propertyId) || !EXEMPTIBLE_DOCUMENTS.includes(type))
    return { ok: false, error: "invalid" };
  const supabase = await createClient();
  const { error } = await supabase
    .from("document_exemptions")
    .delete()
    .eq("property_id", propertyId)
    .eq("type", type);
  if (error) {
    console.error("[sale-file] exemption not cleared", {
      user_id: profile.id,
      entity_id: propertyId,
      code: error.code,
    });
    return { ok: false, error: "unavailable" };
  }
  revalidateFile(propertyId);
  return { ok: true, data: null };
}

export type ShareResult =
  | { ok: true; data: { shared: number } }
  | { ok: false; error: "auth" | "invalid" | "noRelation" | "unavailable" };

/** Shares documents of a property with a buyer in relation with it (one, or several at once). */
export async function shareDocuments(input: unknown): Promise<ShareResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  const parsed = shareSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("document_share", {
    p_documents: parsed.data.documentIds,
    p_buyer: parsed.data.buyerId,
  });
  if (error) {
    if (error.code === "22023") return { ok: false, error: "noRelation" };
    if (error.code !== "42501") {
      console.error("[sale-file] documents not shared", {
        user_id: profile.id,
        entity_id: parsed.data.propertyId,
        code: error.code,
      });
    }
    return { ok: false, error: "unavailable" };
  }
  revalidateFile(parsed.data.propertyId);
  return { ok: true, data: { shared: data } };
}

export async function unshareDocument(
  propertyId: string,
  documentId: string,
  buyerId: string,
): Promise<SimpleResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  if (![propertyId, documentId, buyerId].every((id) => UUID.test(id))) {
    return { ok: false, error: "invalid" };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("document_unshare", {
    p_document: documentId,
    p_buyer: buyerId,
  });
  if (error) {
    if (error.code !== "42501") {
      console.error("[sale-file] share not removed", {
        user_id: profile.id,
        entity_id: documentId,
        code: error.code,
      });
    }
    return { ok: false, error: "unavailable" };
  }
  revalidateFile(propertyId);
  return { ok: true, data: null };
}

/** Stops sharing every document of a property with a buyer. */
export async function unshareAll(propertyId: string, buyerId: string): Promise<SimpleResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  if (!UUID.test(propertyId) || !UUID.test(buyerId)) return { ok: false, error: "invalid" };
  const supabase = await createClient();
  const shared = await supabase
    .from("documents")
    .select("id, shares:document_shares!inner(buyer_id)")
    .eq("property_id", propertyId)
    .eq("shares.buyer_id", buyerId);
  if (shared.error) {
    console.error("[sale-file] shares read failed", {
      user_id: profile.id,
      entity_id: propertyId,
      code: shared.error.code,
    });
    return { ok: false, error: "unavailable" };
  }
  for (const document of shared.data) {
    const { error } = await supabase.rpc("document_unshare", {
      p_document: document.id,
      p_buyer: buyerId,
    });
    if (error) {
      if (error.code !== "42501") {
        console.error("[sale-file] share not removed", {
          user_id: profile.id,
          entity_id: document.id,
          code: error.code,
        });
      }
      revalidateFile(propertyId);
      return { ok: false, error: "unavailable" };
    }
  }
  revalidateFile(propertyId);
  return { ok: true, data: null };
}

export type AnswerRequestResult =
  | { ok: true; data: { shared: number } }
  | { ok: false; error: "auth" | "invalid" | "answered" | "unavailable" };

/**
 * « Accorder » shares the documents the seller ticked (DECISIONS.md
 * 2026-12-09; every document of the property without a list); « Refuser »
 * shares nothing.
 */
export async function answerAccessRequest(input: unknown): Promise<AnswerRequestResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  const parsed = answerRequestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("document_access_answer", {
    p_request: parsed.data.requestId,
    p_grant: parsed.data.grant,
    // The database checks that they are documents of this property (document_share).
    ...(parsed.data.grant && parsed.data.documentIds
      ? { p_documents: [...new Set(parsed.data.documentIds)] }
      : {}),
  });
  if (error) {
    if (error.code === "22023") return { ok: false, error: "answered" };
    if (error.code !== "42501") {
      console.error("[sale-file] request not answered", {
        user_id: profile.id,
        entity_id: parsed.data.requestId,
        code: error.code,
      });
    }
    return { ok: false, error: "unavailable" };
  }
  revalidateFile(parsed.data.propertyId);
  return { ok: true, data: { shared: data } };
}

export type RequestAccessResult =
  | { ok: true; data: null }
  | { ok: false; error: "auth" | "invalid" | "contactFirst" | "unavailable" };

/** A buyer in relation with a property asks its seller for the documents. */
export async function requestDocumentAccess(propertyId: string): Promise<RequestAccessResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  if (!UUID.test(propertyId)) return { ok: false, error: "invalid" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("document_access_request", { p_property: propertyId });
  if (error) {
    if (error.code === "22023") return { ok: false, error: "contactFirst" };
    if (error.code !== "42501") {
      console.error("[sale-file] access not requested", {
        user_id: profile.id,
        entity_id: propertyId,
        code: error.code,
      });
    }
    return { ok: false, error: "unavailable" };
  }
  revalidatePath("/messages", "layout");
  revalidatePath("/acquereur/documents");
  return { ok: true, data: null };
}

export type RetryAnalysisResult =
  | { ok: true; data: null }
  | { ok: false; error: "auth" | "invalid" | "limit" | "unavailable" };

/**
 * « Relancer l'analyse » of a document whose analysis failed (L3-05): it goes
 * back to the queue of the scheduled task; three times a day per document
 * (document_analysis_retry). The analysis itself is never written from here.
 */
export async function retryDocumentAnalysis(
  propertyId: string,
  documentId: string,
): Promise<RetryAnalysisResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  if (!UUID.test(propertyId) || !UUID.test(documentId)) return { ok: false, error: "invalid" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("document_analysis_retry", { p_document: documentId });
  if (error) {
    if (error.code === "54000") return { ok: false, error: "limit" };
    if (error.code === "22023") return { ok: false, error: "invalid" };
    if (error.code !== "42501") {
      console.error("[sale-file] analysis not asked again", {
        user_id: profile.id,
        entity_id: documentId,
        code: error.code,
      });
    }
    return { ok: false, error: "unavailable" };
  }
  revalidateFile(propertyId);
  return { ok: true, data: null };
}

/**
 * « Afficher sur l'annonce » / « Retirer de l'annonce »: the public facts of
 * an analysed document, shown on the listing once its seller says so.
 */
export async function setPublicFacts(
  propertyId: string,
  documentId: string,
  show: boolean,
): Promise<SimpleResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  if (!UUID.test(propertyId) || !UUID.test(documentId) || typeof show !== "boolean") {
    return { ok: false, error: "invalid" };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("document_public_facts_set", {
    p_document: documentId,
    p_show: show,
  });
  if (error) {
    if (error.code === "22023") return { ok: false, error: "invalid" };
    if (error.code !== "42501") {
      console.error("[sale-file] public facts not changed", {
        user_id: profile.id,
        entity_id: documentId,
        code: error.code,
      });
    }
    return { ok: false, error: "unavailable" };
  }
  revalidateFile(propertyId);
  return { ok: true, data: null };
}
