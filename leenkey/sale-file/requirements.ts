import "server-only";
import type { DiagnosticStage, DocumentType, PropertyType } from "@/lib/config/documents";
import { createClient } from "@/lib/supabase/server";
import type { ChecklistProperty } from "./checklist";

// What the rules of the diagnostics ask of a property (Cédric, DECISIONS.md
// 2026-11-27): the one server-side reader of diagnostic_requirements, for
// the documents tab, the publication step, the visits tab, the upgrade
// prompt and the back office. One SQL call per property, with the session of
// the caller (the seller of the property, or the team; anyone else is
// refused). The database decides again at each transition (listing_submit,
// visit_slot_add, visit_invite, visit_book). The assistant may call
// diagnosticRequirements too (leenkey/ai is not changed here: a later step).

type Client = Awaited<ReturnType<typeof createClient>>;
export type QueryResult<T> = { ok: true; data: T } | { ok: false; error: "unavailable" };

export type DiagnosticRequirementRow = {
  type: DocumentType;
  requirement: "required" | "optional" | "not_applicable";
  /** The first stage this diagnostic holds back while required and not there. */
  blockingStage: DiagnosticStage;
  validityMonths: number | null;
  partOfDdt: boolean;
  /** Its own document, or a DDT that covers it, deposited. */
  filed: boolean;
  /** « Non concerné » (or a property not subject to the DPE). */
  exempt: boolean;
  /** Deposited longer ago than its validity: shown, never blocking. */
  expired: boolean;
  /** Not required, or filed, or « Non concerné ». */
  satisfied: boolean;
};

const STAGE_ORDER: readonly DiagnosticStage[] = [
  "none",
  "publication",
  "first_visit",
  "offer",
  "agreement",
];

/** The rows of diagnostic_requirements for a property, at `at` (now by default). */
export async function diagnosticRequirements(
  propertyId: string,
  at?: Date,
  client?: Client,
): Promise<QueryResult<DiagnosticRequirementRow[]>> {
  const supabase = client ?? (await createClient());
  const { data, error } = await supabase.rpc("diagnostic_requirements", {
    p_property: propertyId,
    ...(at ? { p_at: at.toISOString() } : {}),
  });
  if (error || !data) {
    console.error("[sale-file] requirements read failed", {
      entity_id: propertyId,
      code: error?.code,
    });
    return { ok: false, error: "unavailable" };
  }
  return { ok: true, data: data.map(requirementRowOf) };
}

/** The columns of a row of diagnostic_requirements the engines read. */
type RequirementRpcRow = {
  diagnostic: DocumentType;
  requirement: DiagnosticRequirementRow["requirement"];
  blocking_stage: DiagnosticStage;
  validity_months: number | null;
  part_of_ddt: boolean;
  filed: boolean;
  exempt: boolean;
  expired: boolean;
  satisfied: boolean;
};

/** A row of diagnostic_requirements as the engines read it. */
function requirementRowOf(row: RequirementRpcRow): DiagnosticRequirementRow {
  return {
    type: row.diagnostic,
    requirement: row.requirement,
    blockingStage: row.blocking_stage,
    validityMonths: row.validity_months,
    partOfDdt: row.part_of_ddt,
    filed: row.filed,
    exempt: row.exempt,
    expired: row.expired,
    satisfied: row.satisfied,
  };
}

/**
 * The rows of diagnostic_requirements for several properties of the seller
 * at once (« Mon espace vendeur », DECISIONS.md 2026-12-08), by property: one
 * call (seller_diagnostic_requirements, security invoker), the properties
 * that are not theirs left out.
 */
export async function sellerDiagnosticRequirements(
  propertyIds: readonly string[],
  client?: Client,
): Promise<QueryResult<Map<string, DiagnosticRequirementRow[]>>> {
  const byProperty = new Map<string, DiagnosticRequirementRow[]>();
  if (propertyIds.length === 0) return { ok: true, data: byProperty };
  const supabase = client ?? (await createClient());
  const { data, error } = await supabase.rpc("seller_diagnostic_requirements", {
    p_properties: [...propertyIds],
  });
  if (error || !data) {
    console.error("[sale-file] requirements of the properties read failed", { code: error?.code });
    return { ok: false, error: "unavailable" };
  }
  for (const row of data) {
    const rows = byProperty.get(row.property_id) ?? [];
    rows.push(requirementRowOf(row));
    byProperty.set(row.property_id, rows);
  }
  return { ok: true, data: byProperty };
}

/**
 * What holds `stage` back, from the rows: the diagnostics required, not
 * there, that block at that stage or an earlier one (as diagnostic_blocking).
 */
export function blockingAt(
  rows: readonly DiagnosticRequirementRow[],
  stage: Exclude<DiagnosticStage, "none">,
): DocumentType[] {
  const limit = STAGE_ORDER.indexOf(stage);
  return rows
    .filter(
      (row) =>
        row.requirement === "required" &&
        !row.satisfied &&
        row.blockingStage !== "none" &&
        STAGE_ORDER.indexOf(row.blockingStage) <= limit,
    )
    .map((row) => row.type);
}

/** What the checklist reads of a property: its type, and whether it is sold rented. */
export type ChecklistFacts = { type: PropertyType | null; occupancy: string | null };

/**
 * The property of the checklist: its type, whether it is sold rented (« Loué »
 * at step 2: its rental documents are asked, DECISIONS.md 2026-12-05) and
 * the requirements of the rules.
 */
export function checklistPropertyOf(
  { type, occupancy }: ChecklistFacts,
  rows: readonly DiagnosticRequirementRow[],
): ChecklistProperty {
  return {
    type,
    // Never for land, whatever a row says (properties_occupancy clears it).
    rented: type !== "terrain" && occupancy === "loue",
    requirements: rows.map((row) => ({
      type: row.type,
      requirement: row.requirement,
      validityMonths: row.validityMonths,
    })),
  };
}

/** The checklist property of a property, read from the database (type, occupancy and rules). */
export async function checklistPropertyFor(
  propertyId: string,
  facts: ChecklistFacts,
  client?: Client,
): Promise<QueryResult<ChecklistProperty>> {
  const rows = await diagnosticRequirements(propertyId, undefined, client);
  return rows.ok ? { ok: true, data: checklistPropertyOf(facts, rows.data) } : rows;
}

/** What the two transitions of the seller wait for (publication step, visits tab). */
export type SaleFileGates = {
  /** Sending for review refused (LKD01): these diagnostics first. */
  publication: DocumentType[];
  /** Before the first visit (LKD02): these diagnostics first. */
  firstVisit: DocumentType[];
  /** The diagnostics a DDT may cover here (its required diagnostic lines). */
  coverable: DocumentType[];
  /** A DDT is filed. */
  hasDdt: boolean;
};

export function saleFileGates(
  rows: readonly DiagnosticRequirementRow[],
  hasDdt: boolean,
): SaleFileGates {
  return {
    publication: blockingAt(rows, "publication"),
    firstVisit: blockingAt(rows, "first_visit"),
    coverable: rows
      .filter((row) => row.partOfDdt && row.requirement === "required")
      .map((row) => row.type),
    hasDdt,
  };
}

/** The gates of a property, read with the session of its seller. */
export async function propertyGates(propertyId: string): Promise<QueryResult<SaleFileGates>> {
  const supabase = await createClient();
  const [rows, ddt] = await Promise.all([
    diagnosticRequirements(propertyId, undefined, supabase),
    supabase
      .from("documents")
      .select("id", { count: "exact", head: true })
      .eq("property_id", propertyId)
      .eq("type", "ddt")
      .is("deleted_at", null),
  ]);
  if (!rows.ok || ddt.error) return { ok: false, error: "unavailable" };
  return { ok: true, data: saleFileGates(rows.data, (ddt.count ?? 0) > 0) };
}
