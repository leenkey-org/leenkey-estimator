import { looksLikeLink } from "@/core/notifications/user-text";
import { legalDate } from "@/leenkey/billing/withdrawal";
import { acceptanceConditions } from "@/leenkey/offers/document";
import type { DocumentType } from "@/lib/config/documents";
import { formatDay, formatHour, formatPrice, formatRooms, formatSurface } from "@/lib/format";
import { frFinancingStatus } from "@/lib/i18n/sections/financingStatus";
import { frNotaryTransmission } from "@/lib/i18n/sections/notaryTransmission";
import { frOffer } from "@/lib/i18n/sections/offer";
import { frPropertyType } from "@/lib/i18n/sections/propertyType";
import { frSaleFile } from "@/lib/i18n/sections/saleFile";
import type { NotarySummary } from "./notary-summary";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = {
  financingStatus: frFinancingStatus,
  notaryTransmission: frNotaryTransmission,
  offer: frOffer,
  propertyType: frPropertyType,
  saleFile: frSaleFile,
} as const;

const t = fr.notaryTransmission.email;

// What the email to the notary says of a sale (the layout of Cédric,
// 2026-12-18), pure and unit-tested: one block per category, nothing said
// twice. Built from the snapshot of the summary (notary_transmissions.summary,
// read by readNotarySummary): the property, the accepted price, the accepted
// offer and its financing, the parties; then the pieces, by their number and
// the label of their type. The page of the notary keeps summarySections.
// Words typed by people that a mail client would make a link of are left out
// (L1-22), except an email address, which is shown as what it is. The
// financing is the one the buyer declared, its status in the words of
// SPEC-V2 4 (never « validé »). Dates and hours in Paris.

export type NotaryEmailPerson = {
  name: string | null;
  email: string | null;
  phone: string | null;
};

export type NotaryEmailColumn = { label: string; value: string; tone: "plain" | "success" };

export type NotaryEmailOffer = {
  /** « Offre LK-2026-00001 du 12 décembre 2026, envoyée à 13 h 09 et acceptée à 13 h 15. » */
  sentence: string;
  /** The loan (or « Sans prêt »), the down payment, the status of the proof: those known. */
  columns: NotaryEmailColumn[];
  conditionsLabel: string;
  conditions: string;
};

export type NotaryEmailParties = {
  sellers: { heading: string; people: NotaryEmailPerson[] } | null;
  buyers: {
    heading: string;
    /** « Autre : … », the way of buying the buyer typed. */
    mode: string | null;
    sci: { name: string | null; lines: string[] } | null;
    people: NotaryEmailPerson[];
  } | null;
};

export type NotaryEmailView = {
  /** « LK-0015 », the reference of the listing. */
  reference: string | null;
  /** « sa maison », « son appartement », « son bien ». */
  noun: string;
  /** « 63 rue du Mauregard »; null when unknown (the address of the caller then). */
  street: string | null;
  /** « 91360 Épinay-sur-Orge ». */
  place: string | null;
  /** « Maison · 71 m² habitables · 4 pièces », the facts known only. */
  facts: string | null;
  /** « 225 000 € », the price of the accepted offer. */
  price: string | null;
  offer: NotaryEmailOffer | null;
  parties: NotaryEmailParties | null;
};

const EMAIL_ADDRESS = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

/** Words that can go in an email; null otherwise. */
const safe = (value: string | null | undefined): string | null => {
  const text = (value ?? "").trim();
  return text !== "" && !looksLikeLink(text) ? text : null;
};

const money = (cents: number | null | undefined) =>
  cents !== null && cents !== undefined && cents > 0 ? formatPrice(cents) : null;

/** « 12 décembre 2026 » and « 13 h 09 » of a moment, in Paris. */
const moment = (value: string | null | undefined) =>
  value && !Number.isNaN(Date.parse(value))
    ? { day: legalDate(value), hour: formatHour(value) }
    : null;

/** « Obtention du prêt immobilier. »: a sentence, its own punctuation kept. */
const sentence = (text: string) => (/[.!?…]$/.test(text) ? text : `${text}.`);

type Person = NotarySummary["sellers"][number];

function people(list: readonly Person[]): NotaryEmailPerson[] {
  return list.flatMap((who) => {
    const name = [safe(who.first_name), safe(who.last_name)].filter(Boolean).join(" ") || null;
    const email = EMAIL_ADDRESS.test(who.email) ? who.email : null;
    const phone = safe(who.phone);
    return name || email || phone ? [{ name, email, phone }] : [];
  });
}

function offerOf(offer: NonNullable<NotarySummary["offer"]>): NotaryEmailOffer {
  const status = offer.financing_status;
  const columns: (NotaryEmailColumn | null)[] = [
    offer.financing_mode === "loan"
      ? money(offer.loan_amount_cents)
        ? { label: t.offer.loan, value: money(offer.loan_amount_cents) ?? "", tone: "plain" }
        : null
      : offer.financing_mode === "no_loan"
        ? {
            label: t.offer.financing,
            value: fr.offer.financing.modes.no_loan.title,
            tone: "plain",
          }
        : null,
    money(offer.down_payment_cents)
      ? { label: t.offer.downPayment, value: money(offer.down_payment_cents) ?? "", tone: "plain" }
      : null,
    status
      ? {
          label: t.offer.proof,
          value: fr.financingStatus[status],
          tone: status === "document_checked" ? "success" : "plain",
        }
      : null,
  ];
  // The loan in the words of the model; the others in the words of the offer.
  const conditions = [
    offer.financing_mode === "loan" ? t.offer.conditionLoan : null,
    ...acceptanceConditions({
      financingMode: null,
      conditionPriorSale: offer.condition_prior_sale === true,
      conditionAuthorization: offer.condition_authorization === true,
      conditionOther: offer.condition_other === true,
      conditionsDetails: offer.conditions_details,
    }).map(safe),
  ].filter((line): line is string => line !== null);
  return {
    sentence: t.offer.sentence(
      safe(offer.reference) ?? "",
      moment(offer.signed_at ?? offer.submitted_at),
      moment(offer.accepted_at),
    ),
    columns: columns.filter((column): column is NotaryEmailColumn => column !== null),
    conditionsLabel: t.offer.condition(conditions.length),
    conditions: conditions.length > 0 ? conditions.map(sentence).join(" ") : t.offer.noCondition,
  };
}

function partiesOf(summary: NotarySummary): NotaryEmailParties | null {
  const sellers = people(summary.sellers);
  const offer = summary.offer;
  const buyers = offer ? people(offer.buyers) : [];
  const sciName = safe(offer?.sci?.name);
  const sciLines = offer?.sci
    ? [
        safe(offer.sci.siren) ? t.parties.siren(safe(offer.sci.siren) ?? "") : null,
        safe(offer.sci.representative)
          ? t.parties.representative(safe(offer.sci.representative) ?? "")
          : null,
      ].filter((line): line is string => line !== null)
    : [];
  const sci = sciName || sciLines.length > 0 ? { name: sciName, lines: sciLines } : null;
  const mode = offer?.acquisition_mode ?? null;
  const other = mode === "other" ? safe(offer?.acquisition_mode_other) : null;
  const parties: NotaryEmailParties = {
    sellers:
      sellers.length > 0 ? { heading: t.parties.seller(sellers.length), people: sellers } : null,
    buyers:
      offer && (buyers.length > 0 || sci)
        ? {
            heading: mode ? t.parties.buyer[mode] : t.parties.buyer.unknown(buyers.length),
            mode: other ? fr.offer.document.modeOther(other) : null,
            sci,
            people: buyers,
          }
        : null,
  };
  return parties.sellers || parties.buyers ? parties : null;
}

/**
 * What the email says of a sale. Without a summary (a file sent before
 * 2026-12-13): « son bien », and nothing else: the caller shows its address.
 */
export function notaryEmailView(summary: NotarySummary | null): NotaryEmailView {
  if (!summary) {
    return {
      reference: null,
      noun: t.nouns.autre,
      street: null,
      place: null,
      facts: null,
      price: null,
      offer: null,
      parties: null,
    };
  }
  const property = summary.property;
  const type = property.type ?? "autre";
  const surface = property.surface_m2 ? formatSurface(property.surface_m2) : null;
  const facts = [
    // « autre » says nothing of the type.
    type !== "autre" ? fr.propertyType[type] : null,
    surface ? (type === "terrain" ? surface : t.habitable(surface)) : null,
    property.rooms && type !== "terrain" ? formatRooms(property.rooms) : null,
  ].filter((fact): fact is string => fact !== null);
  return {
    reference: safe(property.reference),
    noun: t.nouns[type],
    street: safe(property.address_line),
    place: [property.postal_code, safe(property.city)].filter(Boolean).join(" ") || null,
    facts: facts.length > 0 ? facts.join(" · ") : null,
    price: summary.offer ? money(summary.offer.price_cents) : null,
    offer: summary.offer ? offerOf(summary.offer) : null,
    parties: partiesOf(summary),
  };
}

export type NotaryEmailPiece = {
  /** The id of the document; null for the accepted offer. */
  id: string | null;
  /** « 01 », its number in the file, the same as on the page of the notary. */
  number: string;
  /** « Offre d'achat acceptée », « DPE »: the label of its type. */
  label: string;
  /** « 14 mars 2025 »: the date read in it, the day the offer was accepted; null when unknown. */
  date: string | null;
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const two = (value: number) => String(Math.max(1, Math.trunc(value))).padStart(2, "0");

/**
 * The pieces of the file as the email lists them: the accepted offer first
 * (piece 1, dated of its acceptance), then the documents by their number,
 * each under the label of its type and the date the analysis read in it.
 */
export function notaryEmailPieces(
  offer: { acceptedAt: string | null } | null,
  documents: readonly { id: string; number: number; type: DocumentType; date: string | null }[],
): NotaryEmailPiece[] {
  return [
    ...(offer
      ? [
          {
            id: null,
            number: two(1),
            label: fr.notaryTransmission.offerPiece,
            date: moment(offer.acceptedAt)?.day ?? null,
          },
        ]
      : []),
    ...documents.map((document) => ({
      id: document.id,
      number: two(document.number),
      label: fr.saleFile.types[document.type],
      date: document.date && DAY.test(document.date) ? formatDay(document.date) : null,
    })),
  ];
}
