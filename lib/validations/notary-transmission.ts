import { z } from "zod";

// The sale file sent to the notary (DECISIONS.md 2026-12-10): the same
// rules as the functions of 20261212110000_notary_transmissions.sql,
// checked here first.

/** The documents of one sending: 1 to 100, each once. */
export const NOTARY_DOCUMENTS_MAX = 100;
/** A note of the team to the seller. */
export const NOTARY_NOTE_MAX = 1000;
export const NOTARY_MISSING_NOTE_MIN = 3;

const documentIds = z
  .array(z.string().uuid())
  .min(1)
  .max(NOTARY_DOCUMENTS_MAX)
  .refine((ids) => new Set(ids).size === ids.length);

/** The selection of the seller, to send or to have checked. */
export const notarySelectionSchema = z.object({
  propertyId: z.string().uuid(),
  documentIds,
});

/** One transmission of the seller (« Couper l'accès », « Renvoyer »). */
export const notaryTransmissionSchema = z.object({
  propertyId: z.string().uuid(),
  transmissionId: z.string().uuid(),
});

/** The decision of the team: « Dossier vérifié » (a note, facultative) or « Pièce manquante » (a note). */
export const notaryDecisionSchema = z.discriminatedUnion("decision", [
  z.object({
    transmissionId: z.string().uuid(),
    decision: z.literal("checked"),
    note: z
      .string()
      .trim()
      .max(NOTARY_NOTE_MAX)
      .transform((value) => (value === "" ? null : value))
      .nullable()
      .optional()
      .transform((value) => value ?? null),
  }),
  z.object({
    transmissionId: z.string().uuid(),
    decision: z.literal("missing"),
    note: z.string().trim().min(NOTARY_MISSING_NOTE_MIN).max(NOTARY_NOTE_MAX),
  }),
]);

export type NotaryDecisionInput = z.input<typeof notaryDecisionSchema>;

/**
 * « Ajouter des pièces » to a file sent (DECISIONS.md 2026-12-13): the
 * documents added, and the pieces they replace (each by a document of its
 * type, checked by the database), each once.
 */
export const notaryCompletionSchema = z
  .object({
    propertyId: z.string().uuid(),
    transmissionId: z.string().uuid(),
    documentIds,
    replacedIds: z
      .array(z.string().uuid())
      .max(NOTARY_DOCUMENTS_MAX)
      .refine((ids) => new Set(ids).size === ids.length)
      .default([]),
  })
  .refine((value) => value.replacedIds.length <= value.documentIds.length);
