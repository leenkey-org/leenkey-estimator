import { z } from "zod";
import { looksLikeLink } from "@/core/notifications/user-text";
import { acceptanceConditions, formatNumericDateTime } from "@/leenkey/offers/document";
import { formatPrice, formatSurface } from "@/lib/format";
import { frFinancingStatus } from "@/lib/i18n/sections/financingStatus";
import { frNotaryTransmission } from "@/lib/i18n/sections/notaryTransmission";
import { frOffer } from "@/lib/i18n/sections/offer";
import { frPropertyType } from "@/lib/i18n/sections/propertyType";
import { Constants } from "@/types/database";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = {
  financingStatus: frFinancingStatus,
  notaryTransmission: frNotaryTransmission,
  offer: frOffer,
  propertyType: frPropertyType,
} as const;

const t = fr.notaryTransmission.summary;

// The summary of a sale for its notary (the model of Cédric, DECISIONS.md
// 2026-12-13), pure and unit-tested: the snapshot the database takes when the
// file leaves, is sent again or is completed (notary_transmissions.summary,
// notary_summary_build), read again here (a field of another kind reads as
// absent) and written as sections of rows, the same on the page of the
// notary and in their emails. The buyers are in it only through an accepted
// offer (the rule of offer_for_seller). The financing is the one the buyer
// declared, its status in the words of SPEC-V2 4 (never « validé »).

const text = z
  .string()
  .nullish()
  .catch(null)
  .transform((value) => (value ?? "").trim());
const count = z.number().finite().nullish().catch(null);
const flag = z.boolean().nullish().catch(null);

const person = z.object({
  first_name: text,
  last_name: text,
  phone: text,
  email: text,
});

const summarySchema = z.object({
  built_at: z.string().nullish().catch(null),
  property: z
    .object({
      type: z.enum(Constants.public.Enums.property_type).nullish().catch(null),
      address_line: text,
      postal_code: text,
      city: text,
      surface_m2: count,
      carrez_m2: count,
      rooms: count,
      is_coownership: flag,
      copro_lots: count,
      reference: text,
    })
    .catch({
      type: null,
      address_line: "",
      postal_code: "",
      city: "",
      surface_m2: null,
      carrez_m2: null,
      rooms: null,
      is_coownership: null,
      copro_lots: null,
      reference: "",
    }),
  sellers: z.array(person).catch([]),
  notary: z.object({ name: text, office: text, email: text, phone: text }).nullish().catch(null),
  offer: z
    .object({
      reference: text,
      price_cents: count,
      submitted_at: z.string().nullish().catch(null),
      signed_at: z.string().nullish().catch(null),
      accepted_at: z.string().nullish().catch(null),
      financing_mode: z.enum(Constants.public.Enums.financing_mode).nullish().catch(null),
      loan_amount_cents: count,
      down_payment_cents: count,
      financing_status: z.enum(Constants.public.Enums.financing_status).nullish().catch(null),
      condition_prior_sale: flag,
      condition_authorization: flag,
      condition_other: flag,
      conditions_details: text,
      acquisition_mode: z.enum(Constants.public.Enums.acquisition_mode).nullish().catch(null),
      acquisition_mode_other: text,
      buyers: z.array(person).catch([]),
      sci: z.object({ name: text, siren: text, representative: text }).nullish().catch(null),
    })
    .nullish()
    .catch(null),
});

export type NotarySummary = z.infer<typeof summarySchema>;

/** The summary stored with a transmission; null when there is none (a file sent before 2026-12-13). */
export function readNotarySummary(value: unknown): NotarySummary | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const parsed = summarySchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export type SummaryRow = { label: string; value: string };

export type SummaryBlock =
  | { kind: "rows"; rows: SummaryRow[] }
  | { kind: "subtitle"; text: string }
  | { kind: "text"; text: string }
  | { kind: "list"; items: string[] };

export type SummarySection = { id: string; title: string; blocks: SummaryBlock[] };

/** Rows with something to say only. */
function rows(entries: [label: string, value: string | null][]): SummaryBlock[] {
  const kept = entries.flatMap(([label, value]) =>
    value !== null && value.trim() !== "" ? [{ label, value }] : [],
  );
  return kept.length > 0 ? [{ kind: "rows", rows: kept }] : [];
}

type Person = z.infer<typeof person>;

function personRows(who: Person): SummaryBlock[] {
  return rows([
    [t.lastName, who.last_name],
    [t.firstName, who.first_name],
    [t.phone, who.phone],
    [t.email, who.email],
  ]);
}

const money = (cents: number | null | undefined) =>
  cents !== null && cents !== undefined && cents > 0 ? formatPrice(cents) : null;

const moment = (value: string | null | undefined) => {
  if (!value || Number.isNaN(Date.parse(value))) return null;
  return formatNumericDateTime(value);
};

/** The sections of a summary, in the order of the model of Cédric. */
export function summarySections(summary: NotarySummary): SummarySection[] {
  const sections: SummarySection[] = [];
  const property = summary.property;
  const place = [property.postal_code, property.city].filter(Boolean).join(" ");
  sections.push({
    id: "property",
    title: t.property,
    blocks: rows([
      [t.type, property.type ? fr.propertyType[property.type] : null],
      [t.address, [property.address_line, place].filter(Boolean).join(", ")],
      [t.surface, property.surface_m2 ? formatSurface(property.surface_m2) : null],
      [t.carrez, property.carrez_m2 ? formatSurface(property.carrez_m2, 2) : null],
      [t.rooms, property.rooms ? String(property.rooms) : null],
      [
        t.coownership,
        property.is_coownership
          ? property.copro_lots
            ? t.coownershipLots(property.copro_lots)
            : t.yes
          : null,
      ],
      [t.reference, property.reference],
    ]),
  });

  const offer = summary.offer;
  sections.push({
    id: "price",
    title: t.price,
    blocks: offer
      ? rows([[t.acceptedPrice, money(offer.price_cents)]])
      : [{ kind: "text", text: t.noOffer }],
  });

  if (offer) {
    const loan = offer.financing_mode === "loan";
    sections.push({
      id: "financing",
      title: t.financing,
      blocks: [
        ...rows([
          [
            t.financingMode,
            offer.financing_mode ? fr.offer.document.financingModes[offer.financing_mode] : null,
          ],
          [t.loanAmount, loan ? money(offer.loan_amount_cents) : null],
          [t.downPayment, money(offer.down_payment_cents)],
          [
            t.financingStatus,
            offer.financing_status ? fr.financingStatus[offer.financing_status] : null,
          ],
        ]),
        { kind: "text", text: t.declared },
      ],
    });
    const conditions = acceptanceConditions({
      financingMode: offer.financing_mode ?? null,
      conditionPriorSale: offer.condition_prior_sale === true,
      conditionAuthorization: offer.condition_authorization === true,
      conditionOther: offer.condition_other === true,
      conditionsDetails: offer.conditions_details,
    });
    sections.push({
      id: "conditions",
      title: t.conditions,
      blocks:
        conditions.length > 0
          ? [{ kind: "list", items: conditions }]
          : [{ kind: "text", text: t.noCondition }],
    });
    sections.push({
      id: "offer",
      title: t.offer,
      blocks: [
        ...rows([
          [t.offerReference, offer.reference],
          [t.signedAt, moment(offer.signed_at ?? offer.submitted_at)],
          [t.acceptedAt, moment(offer.accepted_at)],
        ]),
        { kind: "text", text: t.signatureNote },
      ],
    });
  }

  const parties: SummaryBlock[] = [];
  summary.sellers.forEach((seller, index) => {
    parties.push(
      {
        kind: "subtitle",
        text: summary.sellers.length > 1 ? t.sellerNumber(index + 1) : t.seller,
      },
      ...personRows(seller),
    );
  });
  if (offer) {
    offer.buyers.forEach((buyer, index) => {
      parties.push(
        { kind: "subtitle", text: index === 0 ? t.buyer : t.coBuyer(index) },
        ...personRows(buyer),
      );
    });
    const mode =
      offer.acquisition_mode === "other"
        ? fr.offer.document.modeOther(offer.acquisition_mode_other)
        : offer.acquisition_mode
          ? fr.offer.buyer.modes[offer.acquisition_mode]
          : null;
    parties.push(...rows([[t.mode, mode]]));
    if (offer.sci) {
      parties.push(
        { kind: "subtitle", text: t.sci },
        ...rows([
          [t.sciName, offer.sci.name],
          [t.sciSiren, offer.sci.siren],
          [t.sciRepresentative, offer.sci.representative],
        ]),
      );
    }
  }
  sections.push({ id: "parties", title: t.parties, blocks: parties });

  if (summary.notary) {
    sections.push({
      id: "notary",
      title: t.notary,
      blocks: rows([
        [t.notaryName, summary.notary.name],
        [t.notaryOffice, summary.notary.office],
        [t.phone, summary.notary.phone],
        [t.email, summary.notary.email],
      ]),
    });
  }
  return sections.filter((section) => section.blocks.length > 0);
}

const EMAIL_ADDRESS = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

/**
 * The sections as an email may carry them (L1-22): words typed by people
 * that a mail client would make a link of are left out, except an email
 * address alone, which is what it says (the contact details of a party).
 */
export function emailSafeSections(sections: readonly SummarySection[]): SummarySection[] {
  const safe = (value: string) => !looksLikeLink(value) || EMAIL_ADDRESS.test(value.trim());
  return sections.map((section) => ({
    ...section,
    blocks: section.blocks.flatMap((block): SummaryBlock[] => {
      if (block.kind === "rows") {
        const kept = block.rows.filter((row) => safe(row.value));
        return kept.length > 0 ? [{ kind: "rows", rows: kept }] : [];
      }
      if (block.kind === "list") {
        const kept = block.items.filter(safe);
        return kept.length > 0 ? [{ kind: "list", items: kept }] : [];
      }
      return [block];
    }),
  }));
}
