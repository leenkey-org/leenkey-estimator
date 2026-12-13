import "server-only";
import { z } from "zod";
import { DOCUMENT_CATEGORY, type DocumentType } from "@/lib/config/documents";
import { frNotaryTransmission } from "@/lib/i18n/sections/notaryTransmission";
import { frSaleFile } from "@/lib/i18n/sections/saleFile";
import { createClient } from "@/lib/supabase/server";
import { createPublicClient } from "@/lib/supabase/public";
import { effectiveStatus, isNotaryStatus, isNotaryToken, tokenReference } from "./notary-link";
import type { NotaryStatus } from "./notary-link";
import { notaryPieceName, parisDay } from "./notary-pieces";
import { readNotarySummary, type NotarySummary } from "./notary-summary";
import type { QueryResult } from "./queries";

// The sale file sent to the notary (DECISIONS.md 2026-12-10), as its parties
// read it: the seller their transmissions (RLS, by column: never the hash of
// the token nor who checked), the team every transmission
// (admin_notary_transmissions), the notary the page of a link
// (notary_transmission_by_token, anonymous: each reading is an opening).

const isDocumentType = (value: unknown): value is DocumentType =>
  typeof value === "string" && value in DOCUMENT_CATEGORY;

/** A transmission as the seller reads it. */
export type SellerNotaryTransmission = {
  id: string;
  status: NotaryStatus;
  documentIds: string[];
  notaryName: string | null;
  notaryOffice: string | null;
  notaryEmail: string | null;
  reviewRequestedAt: string | null;
  teamNote: string | null;
  checkedAt: string | null;
  sentAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
  /** The last time pieces were added to it (« Ajouter des pièces »). */
  completedAt: string | null;
  /** The last opening of its link by the notary (page, piece, offer or ZIP). */
  lastOpenedAt: string | null;
};

export type SellerNotaryFile = {
  /** The preparation in progress, one per property. */
  open: SellerNotaryTransmission | null;
  /** The files sent, the latest first. */
  sent: SellerNotaryTransmission[];
  /** The plan of the property has the check of the team (notary_coordination). */
  reviewRequired: boolean;
};

/** The transmissions of a property and whether the team checks them first. */
export async function sellerNotaryFile(propertyId: string): Promise<QueryResult<SellerNotaryFile>> {
  const supabase = await createClient();
  const [rows, review] = await Promise.all([
    supabase
      .from("notary_transmissions")
      .select(
        "id, status, document_ids, notary_name, notary_office, notary_email, review_requested_at, team_note, checked_at, sent_at, expires_at, revoked_at, completed_at, created_at",
      )
      .eq("property_id", propertyId)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase.rpc("notary_review_required", { p_property: propertyId }),
  ]);
  if (rows.error || review.error) {
    console.error("[sale-file] notary transmissions read failed", {
      entity_id: propertyId,
      code: rows.error?.code ?? review.error?.code,
    });
    return { ok: false, error: "unavailable" };
  }
  const ids = rows.data.map((row) => row.id);
  const openings = ids.length
    ? await supabase
        .from("notary_transmission_openings")
        .select("transmission_id, created_at")
        .in("transmission_id", ids)
        .order("created_at", { ascending: false })
    : { data: [], error: null };
  if (openings.error) {
    console.error("[sale-file] notary openings read failed", {
      entity_id: propertyId,
      code: openings.error.code,
    });
    return { ok: false, error: "unavailable" };
  }
  const lastOpened = new Map<string, string>();
  for (const opening of openings.data) {
    if (!lastOpened.has(opening.transmission_id)) {
      lastOpened.set(opening.transmission_id, opening.created_at);
    }
  }
  const now = new Date();
  const transmissions = rows.data.flatMap((row): SellerNotaryTransmission[] =>
    isNotaryStatus(row.status)
      ? [
          {
            id: row.id,
            status: effectiveStatus(row.status, row.expires_at, now),
            documentIds: row.document_ids,
            notaryName: row.notary_name,
            notaryOffice: row.notary_office,
            notaryEmail: row.notary_email,
            reviewRequestedAt: row.review_requested_at,
            teamNote: row.team_note,
            checkedAt: row.checked_at,
            sentAt: row.sent_at,
            expiresAt: row.expires_at,
            revokedAt: row.revoked_at,
            completedAt: row.completed_at,
            lastOpenedAt: lastOpened.get(row.id) ?? null,
          },
        ]
      : [],
  );
  return {
    ok: true,
    data: {
      open: transmissions.find((item) => item.sentAt === null && item.status !== "revoked") ?? null,
      sent: transmissions.filter((item) => item.sentAt !== null).slice(0, 10),
      reviewRequired: review.data === true,
    },
  };
}

/** A transmission as the team reads it. */
export type AdminNotaryTransmission = {
  id: string;
  propertyId: string;
  listingId: string | null;
  reference: string | null;
  sellerName: string | null;
  status: NotaryStatus;
  documents: { id: string; type: DocumentType; title: string; removed: boolean }[];
  notaryName: string | null;
  notaryOffice: string | null;
  notaryEmail: string | null;
  reviewRequestedAt: string | null;
  teamNote: string | null;
  checkedAt: string | null;
  checkedByFirstName: string | null;
  sentAt: string | null;
  expiresAt: string | null;
  lastOpenedAt: string | null;
  createdAt: string;
};

const adminDocument = z.object({
  id: z.string(),
  type: z.string(),
  title: z.string(),
  removed: z.boolean(),
});

/** The transmissions of a property (or of all), for the back office. */
export async function adminNotaryTransmissions(
  propertyId: string | null,
): Promise<QueryResult<AdminNotaryTransmission[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(
    "admin_notary_transmissions",
    propertyId ? { p_property: propertyId } : {},
  );
  if (error) {
    console.error("[admin] notary transmissions read failed", {
      entity_id: propertyId,
      code: error.code,
    });
    return { ok: false, error: "unavailable" };
  }
  return {
    ok: true,
    data: data.flatMap((row): AdminNotaryTransmission[] => {
      if (!isNotaryStatus(row.status)) return [];
      const documents = z.array(adminDocument).safeParse(row.documents);
      // Generated types declare the columns of a function result as never null.
      const nullable = (value: string | null) => value ?? null;
      return [
        {
          id: row.id,
          propertyId: row.property_id,
          listingId: nullable(row.listing_id),
          reference: nullable(row.reference),
          sellerName:
            [row.seller_first_name, row.seller_last_name].filter(Boolean).join(" ") || null,
          status: row.status,
          documents: documents.success
            ? documents.data.flatMap((document) =>
                isDocumentType(document.type) ? [{ ...document, type: document.type }] : [],
              )
            : [],
          notaryName: nullable(row.notary_name),
          notaryOffice: nullable(row.notary_office),
          notaryEmail: nullable(row.notary_email),
          reviewRequestedAt: nullable(row.review_requested_at),
          teamNote: nullable(row.team_note),
          checkedAt: nullable(row.checked_at),
          checkedByFirstName: nullable(row.checked_by_first_name),
          sentAt: nullable(row.sent_at),
          expiresAt: nullable(row.expires_at),
          lastOpenedAt: nullable(row.last_opened_at),
          createdAt: row.created_at,
        },
      ];
    }),
  };
}

/** A piece of the file as the notary reads it: its number and its name, never a title typed. */
export type NotaryPiece = {
  id: string;
  number: number;
  /** « 05-DPE-2025-03-14.pdf ». */
  name: string;
  type: DocumentType;
  /** The date read in it (YYYY-MM-DD), when the file reads well. */
  date: string | null;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
};

/** The page of a link, as the notary reads it. */
export type NotaryLinkView = {
  sentAt: string;
  expiresAt: string;
  completedAt: string | null;
  notaryOffice: string | null;
  sellerName: string | null;
  propertyType: "appartement" | "maison" | "terrain" | "autre";
  address: string;
  /** The summary of the sale (null for a file sent before 2026-12-13). */
  summary: NotarySummary | null;
  /** The accepted offer, piece 1. */
  offer: { reference: string; acceptedAt: string | null; name: string } | null;
  documents: NotaryPiece[];
};

const piecesSchema = z.object({
  offer: z
    .object({
      reference: z.string(),
      accepted_at: z.string().nullable(),
    })
    .nullable()
    .catch(null),
  documents: z.array(
    z.object({
      id: z.string(),
      piece_number: z.number().int().positive(),
      type: z.string(),
      mime_type: z.string(),
      size_bytes: z.number(),
      created_at: z.string(),
      document_date: z.string().nullable(),
    }),
  ),
});

type PiecesJson = z.infer<typeof piecesSchema>;

/** The pieces of notary_pieces_json, named (the offer is the piece 1). */
export function readNotaryPieces(value: PiecesJson): {
  offer: NotaryLinkView["offer"];
  documents: NotaryPiece[];
} {
  const offer = value.offer
    ? {
        reference: value.offer.reference,
        acceptedAt: value.offer.accepted_at,
        name: notaryPieceName({
          number: 1,
          label: frNotaryTransmission.offerPiece,
          date: value.offer.accepted_at ? parisDay(value.offer.accepted_at) : null,
          mimeType: "application/pdf",
        }),
      }
    : null;
  return {
    offer,
    documents: value.documents.flatMap((document) =>
      isDocumentType(document.type)
        ? [
            {
              id: document.id,
              number: document.piece_number,
              name: notaryPieceName({
                number: document.piece_number,
                label: frSaleFile.types[document.type],
                date: document.document_date,
                mimeType: document.mime_type,
              }),
              type: document.type,
              date: document.document_date,
              mimeType: document.mime_type,
              sizeBytes: document.size_bytes,
              createdAt: document.created_at,
            },
          ]
        : [],
    ),
  };
}

const linkSchema = piecesSchema.extend({
  sent_at: z.string(),
  expires_at: z.string(),
  completed_at: z.string().nullable().catch(null),
  notary_office: z.string().nullable(),
  seller_first_name: z.string().nullable(),
  seller_last_name: z.string().nullable(),
  property_type: z.enum(["appartement", "maison", "terrain", "autre"]),
  address_line: z.string().nullable(),
  postal_code: z.string().nullable(),
  city: z.string().nullable(),
  summary: z.unknown(),
});

/**
 * The page of a link: null for a wrong, cut or expired one (all the same to
 * the visitor). Reading it records an opening. `unavailable` when the base
 * does not answer.
 */
export async function notaryLinkView(token: string): Promise<QueryResult<NotaryLinkView | null>> {
  if (!isNotaryToken(token)) return { ok: true, data: null };
  const { data, error } = await createPublicClient().rpc("notary_transmission_by_token", {
    p_token: token,
  });
  if (error) {
    console.error("[notary] link not read", { link: tokenReference(token), code: error.code });
    return { ok: false, error: "unavailable" };
  }
  if (data === null) return { ok: true, data: null };
  const parsed = linkSchema.safeParse(data);
  if (!parsed.success) {
    console.error("[notary] link not understood", { link: tokenReference(token) });
    return { ok: false, error: "unavailable" };
  }
  const link = parsed.data;
  const place = [link.postal_code, link.city].filter(Boolean).join(" ");
  return {
    ok: true,
    data: {
      sentAt: link.sent_at,
      expiresAt: link.expires_at,
      completedAt: link.completed_at,
      notaryOffice: link.notary_office,
      sellerName: [link.seller_first_name, link.seller_last_name].filter(Boolean).join(" ") || null,
      propertyType: link.property_type,
      address: [link.address_line, place].filter(Boolean).join(", "),
      summary: readNotarySummary(link.summary),
      ...readNotaryPieces(link),
    },
  };
}

/** What the emails to the notary need (notary_transmission_details: the owner or the team). */
export type NotaryDetails = {
  notaryName: string | null;
  notaryEmail: string | null;
  expiresAt: string | null;
  summary: NotarySummary | null;
  offer: NotaryLinkView["offer"];
  documents: NotaryPiece[];
};

const detailsSchema = piecesSchema.extend({
  notary_name: z.string().nullable(),
  notary_email: z.string().nullable(),
  expires_at: z.string().nullable(),
  summary: z.unknown(),
});

/** Reads notary_transmission_details; null when it is not understood. */
export function readNotaryDetails(value: unknown): NotaryDetails | null {
  const parsed = detailsSchema.safeParse(value);
  if (!parsed.success) return null;
  return {
    notaryName: parsed.data.notary_name,
    notaryEmail: parsed.data.notary_email,
    expiresAt: parsed.data.expires_at,
    summary: readNotarySummary(parsed.data.summary),
    ...readNotaryPieces(parsed.data),
  };
}
