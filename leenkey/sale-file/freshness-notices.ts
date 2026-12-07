import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { FRESHNESS_RULES, type DocumentType } from "@/lib/config/documents";
import type { Database } from "@/types/database";
import { buildChecklist, type FiledDocument, type RequirementLine } from "./checklist";
import {
  planNotices,
  refreshList,
  wantedNotices,
  type FreshnessEvent,
  type FreshnessNotice,
  type RefreshItem,
} from "./freshness";

// The daily task « Documents périmés ou incomplets » (avenant n° 2,
// DECISIONS.md 2026-12-08), called by /api/cron/document-freshness with the
// service role client of the cron: for each property with documents, the
// list « Documents à actualiser ou à compléter » as its seller reads it
// (buildChecklist, the rules of the team and of the code), then a notice to
// the seller for what was never told (document_freshness_notify: once per
// document and per event, once per file incomplete, in the app and by
// email). A file no longer incomplete is forgotten, to be told again if it
// becomes so again. Idempotent: the base keeps what was told, under a
// unique key; two runs at once tell it once.

type Admin = SupabaseClient<Database>;

/** Rows read per request (the PostgREST limit of a project is 1 000). */
const PAGE = 1000;
/** Far above what the site holds: a run never loops for ever. */
const PAGES_MAX = 50;

type Candidate =
  Database["public"]["Functions"]["document_freshness_candidates"]["Returns"][number];

export type FreshnessRunSummary = {
  properties: number;
  sent: number;
  cleared: number;
  failed: number;
};

/** The facts a notice carries for its words (the base adds the property and the document). */
function noticeFacts(item: RefreshItem | undefined): Record<string, string | number | null> {
  if (!item) return {};
  return {
    reason: item.reason,
    date: item.date,
    valid_until: item.validUntil,
    months: item.months,
    notice_year: item.noticeYear,
    filed: item.filed,
    expected: item.expected,
  };
}

async function readCandidates(admin: Admin): Promise<Candidate[]> {
  const types = Object.keys(FRESHNESS_RULES) as DocumentType[];
  const rows: Candidate[] = [];
  for (let page = 0; page < PAGES_MAX; page += 1) {
    const { data, error } = await admin
      .rpc("document_freshness_candidates", { p_types: types })
      .range(page * PAGE, page * PAGE + PAGE - 1);
    if (error) throw new Error(`document_freshness_candidates: ${error.code} ${error.message}`);
    rows.push(...data);
    if (data.length < PAGE) break;
  }
  return rows;
}

async function readSent(admin: Admin): Promise<FreshnessNotice[]> {
  const rows: FreshnessNotice[] = [];
  for (let page = 0; page < PAGES_MAX; page += 1) {
    const { data, error } = await admin
      .from("document_freshness_notices")
      .select("property_id, document_id, document_type, event")
      .order("id")
      .range(page * PAGE, page * PAGE + PAGE - 1);
    if (error) throw new Error(`document_freshness_notices: ${error.code} ${error.message}`);
    for (const row of data) {
      if (row.event === "expiring" || row.event === "expired" || row.event === "incomplete") {
        rows.push({
          propertyId: row.property_id,
          documentId: row.document_id,
          documentType: row.document_type,
          event: row.event satisfies FreshnessEvent,
        });
      }
    }
    if (data.length < PAGE) break;
  }
  return rows;
}

/** The list of each property, from the rows of the base (pure, tested through its parts). */
export function refreshByProperty(
  rows: readonly Candidate[],
  now: Date,
): Map<string, RefreshItem[]> {
  const byProperty = new Map<string, Candidate[]>();
  for (const row of rows) {
    byProperty.set(row.property_id, [...(byProperty.get(row.property_id) ?? []), row]);
  }
  const result = new Map<string, RefreshItem[]>();
  for (const [propertyId, own] of byProperty) {
    const first = own[0];
    const requirements = new Map<DocumentType, RequirementLine>();
    for (const row of own) {
      if (row.requirement) {
        requirements.set(row.document_type, {
          type: row.document_type,
          requirement: row.requirement,
          validityMonths: row.validity_months,
        });
      }
    }
    const filed: FiledDocument[] = own.map((row) => ({
      id: row.document_id,
      type: row.document_type,
      title: row.title,
      createdAt: row.created_at,
      documentDate: row.document_date,
    }));
    const checklist = buildChecklist(
      {
        type: first?.property_type ?? null,
        rented: first?.property_type !== "terrain" && first?.occupancy === "loue",
        requirements: [...requirements.values()],
      },
      filed,
      [],
      null,
      now,
    );
    result.set(propertyId, refreshList(checklist.groups.flatMap((group) => group.lines)));
  }
  return result;
}

export async function notifyDocumentFreshness(
  admin: Admin,
  now = new Date(),
): Promise<FreshnessRunSummary> {
  const [candidates, sent] = await Promise.all([readCandidates(admin), readSent(admin)]);
  const lists = refreshByProperty(candidates, now);
  const summary: FreshnessRunSummary = { properties: lists.size, sent: 0, cleared: 0, failed: 0 };
  for (const [propertyId, items] of lists) {
    const { send, clear } = planNotices(
      wantedNotices(propertyId, items),
      sent.filter((notice) => notice.propertyId === propertyId),
    );
    for (const notice of send) {
      const item = items.find(
        (candidate) =>
          candidate.type === notice.documentType &&
          (notice.event === "incomplete"
            ? candidate.state === "incomplete"
            : candidate.document?.id === notice.documentId),
      );
      const { data, error } = await admin.rpc("document_freshness_notify", {
        p_property: propertyId,
        // An incomplete file is told about its type: no document.
        ...(notice.documentId ? { p_document: notice.documentId } : {}),
        p_type: notice.documentType,
        p_event: notice.event,
        p_facts: noticeFacts(item),
      });
      if (error) {
        summary.failed += 1;
        console.error("[sale-file] freshness notice failed", {
          entity_id: notice.documentId ?? propertyId,
          event: notice.event,
          code: error.code,
        });
      } else if (data) {
        summary.sent += 1;
      }
    }
    for (const notice of clear) {
      const { error } = await admin
        .from("document_freshness_notices")
        .delete()
        .eq("property_id", propertyId)
        .eq("document_type", notice.documentType)
        .eq("event", "incomplete")
        .is("document_id", null);
      if (error) {
        summary.failed += 1;
        console.error("[sale-file] freshness notice not forgotten", {
          entity_id: propertyId,
          code: error.code,
        });
      } else {
        summary.cleared += 1;
      }
    }
  }
  return summary;
}

/** The route works at this hour in Paris only (07:20, scheduled at 5:20 and 6:20 UTC). */
export const FRESHNESS_HOUR = 7;

/** The hour of `now` in Paris. */
export function parisHour(now: Date): number {
  return Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Paris",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(now),
  );
}
