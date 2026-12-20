import { notificationData } from "@/core/notifications/types";
import { readAlertCriteria } from "@/lib/validations/alert";
import { alertSummary } from "@/leenkey/alerts/presentation";
import { describeNotification } from "@/leenkey/notifications/catalog";
import { answersFromEstimation } from "@/leenkey/properties/from-estimation";
import { formatAmount, formatDay, formatHour, formatPrice, formatSurface } from "@/lib/format";
import { chargesValue } from "@/leenkey/properties/charges";
import { frAccount } from "@/lib/i18n/sections/account";
import { frAdminAssistant } from "@/lib/i18n/sections/adminAssistant";
import { frAdminCases } from "@/lib/i18n/sections/adminCases";
import { frAdvisorInterventions } from "@/lib/i18n/sections/advisorInterventions";
import { frBuyerSpace } from "@/lib/i18n/sections/buyerSpace";
import { frFinancingDocument } from "@/lib/i18n/sections/financingDocument";
import { frFinancingStatus } from "@/lib/i18n/sections/financingStatus";
import { frIdentityDocument } from "@/lib/i18n/sections/identityDocument";
import { frLegal } from "@/lib/i18n/sections/legal";
import { frListing } from "@/lib/i18n/sections/listing";
import { frListingStatus } from "@/lib/i18n/sections/listingStatus";
import { frOffer } from "@/lib/i18n/sections/offer";
import { frPlan } from "@/lib/i18n/sections/plan";
import { frProperties } from "@/lib/i18n/sections/properties";
import { frPropertyType } from "@/lib/i18n/sections/propertyType";
import { frSaleFile } from "@/lib/i18n/sections/saleFile";
import { frVisits } from "@/lib/i18n/sections/visits";

// « Mes données » (/compte/donnees, DECISIONS.md 2026-12-10): what
// account_export returns (the latest definition, in
// supabase/migrations/20261205100000_occupancy_lease.sql), turned into
// sections a person reads: French labels, dates in Europe/Paris, amounts in
// euros, the labels of the site for its values. Never an id nor a storage
// path. Pure: the page renders what this returns, the tests check it.

// The texts this module shows (lib/i18n/sections, P-06).
const fr = {
  account: frAccount,
  adminAssistant: frAdminAssistant,
  adminCases: frAdminCases,
  advisorInterventions: frAdvisorInterventions,
  buyerSpace: frBuyerSpace,
  financingDocument: frFinancingDocument,
  financingStatus: frFinancingStatus,
  identityDocument: frIdentityDocument,
  legal: frLegal,
  listingStatus: frListingStatus,
  offer: frOffer,
  plan: frPlan,
  properties: frProperties,
  propertyType: frPropertyType,
  saleFile: frSaleFile,
  visits: frVisits,
} as const;

const t = fr.account.data;
const f = t.fields;
const characteristics = fr.properties.characteristics;

export type DataGroupId = keyof typeof t.groups;

/**
 * Every key of the export (account_export, plus « account » added by the
 * page and the route), its group, in the order of the page. A key shown
 * inside another one (the messages in their conversation) names it.
 */
export const EXPORT_KEYS = {
  account: { group: "identity" },
  profile: { group: "identity" },
  legal_acceptances: { group: "identity" },
  buyer_profile: { group: "identity" },
  identity_documents: { group: "identity" },
  financing_documents: { group: "identity" },
  properties: { group: "sale" },
  listings: { group: "sale" },
  photos: { group: "sale" },
  documents: { group: "sale" },
  leases: { group: "sale" },
  notaries: { group: "sale" },
  visit_slots: { group: "sale" },
  visits: { group: "sale" },
  offers_received: { group: "sale" },
  valuations: { group: "sale" },
  subscriptions: { group: "sale" },
  advisor_interventions: { group: "sale" },
  requests_to_the_team: { group: "sale" },
  favorites: { group: "purchase" },
  favorite_lists: { group: "purchase" },
  alerts: { group: "purchase" },
  visit_invitations: { group: "purchase" },
  offers_sent: { group: "purchase" },
  offer_events: { group: "purchase" },
  documents_shared_with_me: { group: "purchase" },
  document_access_requests: { group: "purchase" },
  conversations: { group: "exchanges" },
  messages: { group: "exchanges", within: "conversations" },
  notifications: { group: "exchanges" },
  assistant_conversations: { group: "assistant" },
  assistant_messages: { group: "assistant", within: "assistant_conversations" },
  push_devices: { group: "technical" },
} as const satisfies Record<string, { group: DataGroupId; within?: keyof typeof t.categories }>;

export type ExportKey = keyof typeof EXPORT_KEYS;

const GROUP_ORDER: readonly DataGroupId[] = [
  "identity",
  "sale",
  "purchase",
  "exchanges",
  "assistant",
  "technical",
];

export type DataField = { label: string; value: string; long?: boolean };
export type DataItem = { title: string; fields: DataField[] };
export type DataEntry = { heading: string; date: string; text: string };
export type DataThread = { title: string; meta: string; entries: DataEntry[] };
export type DataCategory = {
  key: string;
  title: string;
  /** « 3 biens ». */
  count: string;
  items: DataItem[];
  /** Conversations, notifications: their entries, folded on the screen. */
  threads: DataThread[];
};
export type DataGroup = { id: DataGroupId; title: string; categories: DataCategory[] };
export type DataView = {
  groups: DataGroup[];
  /** The categories with nothing in them, named on one line at the end. */
  empty: string[];
};

/** What the export names by an id and the page reads besides (other people's listings, documents). */
export type DataRefs = {
  /** Listings by id: their title and their property. */
  listings: Record<string, { title: string; propertyId: string }>;
  /** Titles of the listings of other people's properties, by property id. */
  propertyTitles: Record<string, string>;
  /** Documents shared with the person, by id. */
  documents: Record<string, { title: string | null; type: string }>;
};

export const NO_REFS: DataRefs = { listings: {}, propertyTitles: {}, documents: {} };

// ---------------------------------------------------------------------------
// Values
// ---------------------------------------------------------------------------

const TIME_ZONE = "Europe/Paris";

type Row = Record<string, unknown>;

function isRow(value: unknown): value is Row {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function rowsOf(value: unknown): Row[] {
  if (Array.isArray(value)) return value.filter(isRow);
  return isRow(value) ? [value] : [];
}

function str(row: Row, key: string): string | null {
  const value = row[key];
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

function num(row: Row, key: string): number | null {
  const value = row[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function bool(row: Row, key: string): boolean | null {
  const value = row[key];
  return typeof value === "boolean" ? value : null;
}

/** The label the site gives a value, or the value itself when it has none. */
export function enumLabel(labels: Readonly<Record<string, unknown>>, value: string): string {
  const label = Object.hasOwn(labels, value) ? labels[value] : undefined;
  return typeof label === "string" ? label : value;
}

function validDate(value: string): Date | null {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** « 12 mars 2026 », the day in Paris of a moment. */
function parisDay(date: Date): string {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: TIME_ZONE,
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

/** « 12 mars 2026 à 14 h 05 », in Paris; the value as it is when it is not a date. */
export function formatExportDate(value: string): string {
  const date = validDate(value);
  return date ? t.at(parisDay(date), formatHour(date)) : value;
}

/** « 10 décembre 2026 à 14h05 »: the moment of the page, in its lead. */
export function formatExportMoment(date: Date): string {
  const parts = new Intl.DateTimeFormat("fr-FR", {
    timeZone: TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "00";
  return t.at(parisDay(date), `${part("hour")}h${part("minute")}`);
}

/** An amount in cents, in euros (« 990 € », « 891,50 € »). */
export function formatExportAmount(cents: number): string {
  return formatAmount(cents);
}

function dateOf(row: Row, key: string): string | null {
  const value = str(row, key);
  return value ? formatExportDate(value) : null;
}

/** A day of the calendar (« 2026-03-12 »): no time zone. */
function dayOf(row: Row, key: string): string | null {
  const value = str(row, key);
  return value && /^\d{4}-\d{2}-\d{2}/.test(value) ? formatDay(value) : value;
}

function priceOf(row: Row, key: string): string | null {
  const value = num(row, key);
  return value === null ? null : formatPrice(value);
}

function amountOf(row: Row, key: string): string | null {
  const value = num(row, key);
  return value === null ? null : formatAmount(value);
}

function yesNo(value: boolean | null): string | null {
  return value === null ? null : value ? t.yes : t.no;
}

function field(label: string, value: string | null | undefined, long = false): DataField[] {
  return value ? [{ label, value, ...(long ? { long: true } : {}) }] : [];
}

const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;

// ---------------------------------------------------------------------------
// The context: what the items name by id
// ---------------------------------------------------------------------------

type Context = {
  me: string | null;
  myProperties: Set<string>;
  propertyLabels: Map<string, string>;
  listingTitles: Map<string, string>;
  slotStarts: Map<string, string>;
  favoriteLists: Map<string, string>;
  offerReferences: Map<string, string>;
  refs: DataRefs;
};

function context(data: Row, refs: DataRefs): Context {
  const profile = rowsOf(data.profile)[0];
  const listings = rowsOf(data.listings);
  const listingTitles = new Map<string, string>();
  for (const [id, listing] of Object.entries(refs.listings)) listingTitles.set(id, listing.title);
  const ownListingTitle = new Map<string, string>();
  for (const listing of listings) {
    const id = str(listing, "id");
    const title = str(listing, "title");
    const propertyId = str(listing, "property_id");
    if (id && title) listingTitles.set(id, title);
    if (propertyId && title && (!ownListingTitle.has(propertyId) || !listing.deleted_at)) {
      ownListingTitle.set(propertyId, title);
    }
  }
  const propertyLabels = new Map<string, string>(Object.entries(refs.propertyTitles));
  const myProperties = new Set<string>();
  for (const property of rowsOf(data.properties)) {
    const id = str(property, "id");
    if (!id) continue;
    myProperties.add(id);
    const type = str(property, "type");
    const city = str(property, "city");
    const fallback =
      [type ? enumLabel(fr.propertyType, type) : null, city].filter(Boolean).join(" · ") ||
      fr.properties.list.untitled;
    propertyLabels.set(id, ownListingTitle.get(id) ?? fallback);
  }
  const slotStarts = new Map<string, string>();
  for (const slot of rowsOf(data.visit_slots)) {
    const id = str(slot, "id");
    const starts = str(slot, "starts_at");
    if (id && starts) slotStarts.set(id, starts);
  }
  const favoriteLists = new Map<string, string>();
  for (const list of rowsOf(data.favorite_lists)) {
    const id = str(list, "id");
    const name = str(list, "name");
    if (id && name) favoriteLists.set(id, name);
  }
  const offerReferences = new Map<string, string>();
  for (const offer of [...rowsOf(data.offers_sent), ...rowsOf(data.offers_received)]) {
    const id = str(offer, "id");
    const reference = str(offer, "reference");
    if (id && reference) offerReferences.set(id, reference);
  }
  return {
    me: profile ? str(profile, "id") : null,
    myProperties,
    propertyLabels,
    listingTitles,
    slotStarts,
    favoriteLists,
    offerReferences,
    refs,
  };
}

function propertyLabel(ctx: Context, propertyId: string | null): string {
  return (propertyId && ctx.propertyLabels.get(propertyId)) || t.values.someProperty;
}

function listingLabel(ctx: Context, listingId: string | null): string | null {
  return (listingId && ctx.listingTitles.get(listingId)) || null;
}

// ---------------------------------------------------------------------------
// The items of each key
// ---------------------------------------------------------------------------

type Describe = (row: Row, ctx: Context) => DataItem | null;

const describe: Record<ExportKey, Describe> = {
  account: (row) => ({
    title: t.categories.account.title,
    fields: [
      ...field(f.email, str(row, "email")),
      ...field(f.createdAt, dateOf(row, "created_at")),
    ],
  }),
  profile: (row) => {
    const roles = Array.isArray(row.roles) ? row.roles.filter((r) => typeof r === "string") : [];
    return {
      title: t.categories.profile.title,
      fields: [
        ...field(f.firstName, str(row, "first_name")),
        ...field(f.lastName, str(row, "last_name")),
        ...field(f.phone, str(row, "phone")),
        ...field(
          f.spaces,
          roles
            .map((role) =>
              role === "seller"
                ? fr.account.roles.seller.label
                : role === "buyer"
                  ? fr.account.roles.buyer.label
                  : role === "admin"
                    ? t.values.admin
                    : role,
            )
            .join(", "),
        ),
        ...field(f.createdAt, dateOf(row, "created_at")),
        ...field(f.suspendedAt, dateOf(row, "suspended_at")),
        ...field(f.reason, str(row, "suspension_reason")),
        ...field(f.deletedAt, dateOf(row, "deleted_at")),
      ],
    };
  },
  legal_acceptances: (row) => {
    const document = str(row, "document") ?? "";
    const titles: Record<string, string> = {
      cgu: fr.legal.terms.title,
      cgv: fr.legal.salesTerms.title,
      privacy: fr.legal.privacy.title,
    };
    return {
      title: enumLabel(titles, document),
      fields: [
        ...field(f.version, str(row, "version")),
        ...field(f.acceptedAt, dateOf(row, "accepted_at")),
      ],
    };
  },
  buyer_profile: (row) => {
    const project = str(row, "project");
    const cities = Array.isArray(row.target_cities)
      ? row.target_cities.filter((c) => typeof c === "string").join(", ")
      : null;
    const loan = bool(row, "loan_needed");
    const status = str(row, "financing_status");
    const profile = fr.buyerSpace.profile;
    return {
      title: project ? enumLabel(profile.projects, project) : t.categories.buyer_profile.title,
      fields: [
        ...field(f.cities, cities),
        ...field(f.budget, priceOf(row, "budget_max_cents")),
        ...field(f.downPayment, priceOf(row, "down_payment_cents")),
        ...field(
          f.loan,
          loan === null ? null : loan ? profile.loanOptions.yes : profile.loanOptions.no,
        ),
        ...field(f.loanAmount, priceOf(row, "loan_amount_cents")),
        ...field(f.financingStatus, status ? enumLabel(fr.financingStatus, status) : null),
        ...field(f.checkedAt, dateOf(row, "financing_checked_at")),
        ...field(f.situation, str(row, "situation_note"), true),
      ],
    };
  },
  identity_documents: (row) => {
    const type = str(row, "type") ?? "";
    return {
      title: enumLabel(fr.identityDocument.types, type),
      fields: [
        ...field(f.filedAt, dateOf(row, "created_at")),
        ...field(f.checkedAt, dateOf(row, "checked_at")),
        ...field(f.refusedAt, dateOf(row, "refused_at")),
        ...field(f.refusalReason, str(row, "refusal_reason"), true),
        ...field(f.withdrawnAt, dateOf(row, "withdrawn_at")),
        ...field(f.fileDeletedAt, dateOf(row, "file_deleted_at")),
      ],
    };
  },
  financing_documents: (row) => {
    const type = str(row, "type") ?? "";
    return {
      title: enumLabel(fr.financingDocument.types, type),
      fields: [
        ...field(f.documentDate, dayOf(row, "document_date")),
        ...field(f.filedAt, dateOf(row, "created_at")),
        ...field(f.checkedAt, dateOf(row, "checked_at")),
        ...field(f.withdrawnAt, dateOf(row, "deleted_at")),
      ],
    };
  },
  properties: (row, ctx) => {
    const type = str(row, "type");
    const surface = num(row, "surface_m2");
    const occupancy = str(row, "occupancy");
    const chargesCents = num(row, "charges_monthly_cents");
    const low = num(row, "estimation_low_cents");
    const high = num(row, "estimation_high_cents");
    const address = [str(row, "address_line"), [str(row, "postal_code"), str(row, "city")]]
      .flat()
      .filter(Boolean);
    return {
      title: propertyLabel(ctx, str(row, "id")),
      fields: [
        ...field(f.type, type ? enumLabel(fr.propertyType, type) : null),
        ...field(
          f.address,
          address.length
            ? `${address[0]}${address.length > 1 ? `, ${address.slice(1).join(" ")}` : ""}`
            : null,
        ),
        ...field(
          type === "terrain" ? characteristics.landSurface : characteristics.surface,
          surface === null ? null : formatSurface(surface),
        ),
        ...field(characteristics.rooms, num(row, "rooms")?.toString()),
        ...field(characteristics.bedrooms, num(row, "bedrooms")?.toString()),
        ...field(characteristics.floor, num(row, "floor")?.toString()),
        ...field(characteristics.buildYear, num(row, "build_year")?.toString()),
        ...field(characteristics.dpe, str(row, "dpe_class")),
        ...field(characteristics.ges, str(row, "ges_class")),
        ...field(characteristics.heating, str(row, "heating")),
        ...field(characteristics.orientation, str(row, "orientation")),
        // Per year with the monthly equivalent, as on the listing (DECISIONS.md 2026-12-20).
        ...field(
          frListing.facts.charges,
          chargesCents === null ? null : chargesValue(chargesCents),
        ),
        ...field(characteristics.tax, priceOf(row, "property_tax_yearly_cents")),
        ...field(f.occupancy, occupancy ? enumLabel(characteristics.occupancy, occupancy) : null),
        ...field(f.valuation, priceOf(row, "estimation_value_cents")),
        ...field(
          f.range,
          low !== null && high !== null ? `${formatPrice(low)} – ${formatPrice(high)}` : null,
        ),
        ...field(f.createdAt, dateOf(row, "created_at")),
        ...field(f.deletedAt, dateOf(row, "deleted_at")),
      ],
    };
  },
  listings: (row, ctx) => {
    const status = str(row, "status");
    return {
      title: str(row, "title") ?? propertyLabel(ctx, str(row, "property_id")),
      fields: [
        ...field(f.reference, str(row, "reference")),
        ...field(f.status, status ? enumLabel(fr.listingStatus, status) : null),
        ...field(f.price, priceOf(row, "price_cents")),
        ...field(f.publishedAt, dateOf(row, "published_at")),
        ...field(f.soldAt, dateOf(row, "sold_at")),
        ...field(f.soldPrice, priceOf(row, "sold_price_cents")),
        ...field(f.views, num(row, "views_count")?.toString()),
        ...field(f.toFix, str(row, "rejection_reason"), true),
        ...field(f.reason, str(row, "suspension_reason"), true),
        ...field(f.createdAt, dateOf(row, "created_at")),
        ...field(f.deletedAt, dateOf(row, "deleted_at")),
        ...field(f.description, str(row, "description"), true),
      ],
    };
  },
  // Grouped by property in describePhotos.
  photos: () => null,
  documents: (row, ctx) => {
    const type = str(row, "type") ?? "";
    return {
      title: str(row, "title") ?? enumLabel(fr.saleFile.types, type),
      fields: [
        ...field(f.type, type ? enumLabel(fr.saleFile.types, type) : null),
        ...field(f.property, propertyLabel(ctx, str(row, "property_id"))),
        ...field(f.filedAt, dateOf(row, "created_at")),
        ...field(f.deletedAt, dateOf(row, "deleted_at")),
      ],
    };
  },
  leases: (row, ctx) => {
    const lease = characteristics.lease;
    const kind = str(row, "lease_kind");
    const payments = str(row, "payments");
    return {
      title: propertyLabel(ctx, str(row, "property_id")),
      fields: [
        ...field(lease.kind, kind ? enumLabel(lease.kinds, kind) : null),
        ...field(lease.start, dayOf(row, "start_date")),
        ...field(lease.end, dayOf(row, "end_date")),
        ...field(lease.rent, amountOf(row, "rent_monthly_cents")),
        ...field(lease.charges, amountOf(row, "charges_monthly_cents")),
        ...field(lease.deposit, amountOf(row, "deposit_cents")),
        ...field(lease.payments, payments ? enumLabel(lease.paymentOptions, payments) : null),
      ],
    };
  },
  notaries: (row, ctx) => ({
    title: str(row, "name") ?? t.categories.notaries.title,
    fields: [
      ...field(f.office, str(row, "office")),
      ...field(f.email, str(row, "email")),
      ...field(f.phone, str(row, "phone")),
      ...field(f.address, str(row, "address")),
      ...field(f.property, propertyLabel(ctx, str(row, "property_id"))),
    ],
  }),
  visit_slots: (row, ctx) => ({
    title: dateOf(row, "starts_at") ?? t.categories.visit_slots.title,
    fields: [
      ...field(f.property, propertyLabel(ctx, str(row, "property_id"))),
      ...field(f.end, dateOf(row, "ends_at")),
      ...field(f.capacity, num(row, "capacity")?.toString()),
      ...field(f.removedAt, dateOf(row, "removed_at")),
    ],
  }),
  visits: (row, ctx) => {
    const status = str(row, "status");
    const interest = num(row, "buyer_interest");
    const slot = str(row, "slot_id");
    const starts = slot ? ctx.slotStarts.get(slot) : undefined;
    return {
      title: propertyLabel(ctx, str(row, "property_id")),
      fields: [
        ...field(f.slot, starts ? formatExportDate(starts) : null),
        ...field(f.status, status ? enumLabel(fr.visits.status, status) : null),
        ...field(f.askedAt, dateOf(row, "created_at")),
        ...field(f.cancelledAt, dateOf(row, "cancelled_at")),
        ...field(
          f.interest,
          interest === null
            ? null
            : `${fr.visits.feedback.interestValue(interest)} · ${enumLabel(fr.visits.feedback.interestLabels, String(interest))}`,
        ),
        ...field(f.buyerFeedback, str(row, "buyer_feedback"), true),
        ...field(f.sellerNote, str(row, "seller_feedback"), true),
      ],
    };
  },
  offers_received: (row, ctx) => offerItem(row, ctx, propertyLabel(ctx, str(row, "property_id"))),
  valuations: (row) => {
    const answers = answersFromEstimation(row.input);
    const type = answers.characteristics.type;
    const low = num(row, "low_cents");
    const high = num(row, "high_cents");
    return {
      title: dateOf(row, "created_at") ?? t.categories.valuations.title,
      fields: [
        ...field(f.type, type ? enumLabel(fr.propertyType, type) : null),
        ...field(f.address, answers.address),
        ...field(f.valuation, priceOf(row, "value_cents")),
        ...field(
          f.range,
          low !== null && high !== null ? `${formatPrice(low)} – ${formatPrice(high)}` : null,
        ),
        ...field(f.email, str(row, "email")),
      ],
    };
  },
  subscriptions: (row, ctx) => {
    const plan = str(row, "plan");
    const discount = num(row, "discount_cents");
    return {
      title: plan ? enumLabel(fr.plan, plan) : t.categories.subscriptions.title,
      fields: [
        ...field(f.property, propertyLabel(ctx, str(row, "property_id"))),
        ...field(f.amountPaid, amountOf(row, "amount_paid_cents")),
        ...field(f.discount, discount ? formatAmount(discount) : null),
        ...field(f.activatedAt, dateOf(row, "activated_at")),
        ...field(f.endsAt, dateOf(row, "ends_at")),
        ...field(f.withdrawalAt, dateOf(row, "withdrawal_requested_at")),
        ...field(f.refundedAt, dateOf(row, "refunded_at")),
      ],
    };
  },
  advisor_interventions: (row, ctx) => {
    const reason = str(row, "reason") ?? "";
    const status = str(row, "status");
    return {
      title: enumLabel(fr.advisorInterventions.reasons, reason),
      fields: [
        ...field(f.property, propertyLabel(ctx, str(row, "property_id"))),
        ...field(
          f.status,
          status ? enumLabel(fr.advisorInterventions.seller.status, status) : null,
        ),
        ...field(f.askedAt, dateOf(row, "requested_at")),
        ...field(f.doneAt, dateOf(row, "done_at")),
        ...field(f.message, str(row, "message"), true),
      ],
    };
  },
  requests_to_the_team: (row, ctx) => {
    const status = str(row, "status");
    const source = str(row, "source");
    const plan = str(row, "plan");
    const property = str(row, "property_id");
    return {
      title: str(row, "subject") ?? t.categories.requests_to_the_team.title,
      fields: [
        ...field(f.status, status ? enumLabel(fr.adminCases.status, status) : null),
        ...field(f.source, source ? enumLabel(fr.adminCases.sources, source) : null),
        ...field(f.plan, plan ? enumLabel(fr.plan, plan) : null),
        ...field(f.property, property ? propertyLabel(ctx, property) : null),
        ...field(f.createdAt, dateOf(row, "created_at")),
      ],
    };
  },
  favorites: (row, ctx) => {
    const list = str(row, "list_id");
    return {
      title: listingLabel(ctx, str(row, "listing_id")) ?? t.values.someProperty,
      fields: [
        ...field(f.list, list ? ctx.favoriteLists.get(list) : null),
        ...field(f.addedAt, dateOf(row, "created_at")),
      ],
    };
  },
  favorite_lists: (row) => ({
    title: str(row, "name") ?? t.categories.favorite_lists.title,
    fields: field(f.createdAt, dateOf(row, "created_at")),
  }),
  alerts: (row) => {
    const criteria = readAlertCriteria(row.criteria);
    return {
      title: str(row, "name") ?? t.categories.alerts.title,
      fields: [
        ...field(f.criteria, criteria ? alertSummary(criteria).join(" · ") : null),
        ...field(f.active, yesNo(bool(row, "active"))),
        ...field(f.createdAt, dateOf(row, "created_at")),
        ...field(f.lastSentAt, dateOf(row, "last_sent_at")),
      ],
    };
  },
  visit_invitations: (row, ctx) => {
    const property = str(row, "property_id");
    const mine = property !== null && ctx.myProperties.has(property);
    return {
      title: propertyLabel(ctx, property),
      fields: [
        ...field(f.direction, mine ? t.values.invitationSent : t.values.invitationReceived),
        ...field(f.receivedAt, dateOf(row, "created_at")),
        ...field(f.expiresAt, dateOf(row, "expires_at")),
      ],
    };
  },
  offers_sent: (row, ctx) => {
    const snapshot = isRow(row.property_snapshot) ? row.property_snapshot : {};
    const property =
      listingLabel(ctx, str(row, "listing_id")) ?? str(snapshot, "title") ?? t.values.someProperty;
    return offerItem(row, ctx, property);
  },
  offer_events: (row, ctx) => {
    const event = str(row, "event") ?? "";
    const offer = str(row, "offer_id");
    const reference = offer ? ctx.offerReferences.get(offer) : undefined;
    return {
      title: event === "created" ? t.values.offerCreated : enumLabel(fr.offer.status, event),
      fields: [
        ...field(f.offer, reference ? t.values.offer(reference) : null),
        ...field(f.date, dateOf(row, "created_at")),
      ],
    };
  },
  documents_shared_with_me: (row, ctx) => {
    const id = str(row, "document_id");
    const document = id ? ctx.refs.documents[id] : undefined;
    return {
      title:
        document?.title ??
        (document ? enumLabel(fr.saleFile.types, document.type) : t.values.sharedDocument),
      fields: [
        ...field(f.type, document ? enumLabel(fr.saleFile.types, document.type) : null),
        ...field(f.sharedAt, dateOf(row, "shared_at")),
      ],
    };
  },
  document_access_requests: (row, ctx) => {
    const status = str(row, "status");
    return {
      title: propertyLabel(ctx, str(row, "property_id")),
      fields: [
        ...field(f.status, status ? enumLabel(t.values.accessStatus, status) : null),
        ...field(f.askedAt, dateOf(row, "created_at")),
        ...field(f.answeredAt, dateOf(row, "answered_at")),
      ],
    };
  },
  // Threads, in describeConversations, describeNotifications and
  // describeAssistant; the messages inside their conversation.
  conversations: () => null,
  messages: () => null,
  assistant_messages: () => null,
  notifications: () => null,
  assistant_conversations: () => null,
  push_devices: (row) => {
    const platform = str(row, "platform") ?? "";
    return {
      title: enumLabel(t.values.platforms, platform),
      fields: [
        ...field(f.registeredAt, dateOf(row, "created_at")),
        ...field(f.lastSeenAt, dateOf(row, "last_seen_at")),
        ...field(f.disabledAt, dateOf(row, "disabled_at")),
      ],
    };
  },
};

function offerItem(row: Row, ctx: Context, property: string): DataItem {
  const status = str(row, "status");
  const mode = str(row, "financing_mode");
  const reference = str(row, "reference");
  const version = num(row, "version");
  return {
    title: reference ? t.values.offer(reference) : property,
    fields: [
      ...field(f.property, property),
      ...field(f.status, status ? enumLabel(fr.offer.status, status) : null),
      ...field(f.proposedPrice, priceOf(row, "price_cents")),
      ...field(f.financing, mode ? enumLabel(fr.offer.document.financingModes, mode) : null),
      ...field(f.downPayment, priceOf(row, "down_payment_cents")),
      ...field(
        f.loanAmount,
        num(row, "loan_amount_cents") ? priceOf(row, "loan_amount_cents") : null,
      ),
      ...field(f.offerVersion, version !== null && version > 1 ? String(version) : null),
      ...field(f.sentAt, dateOf(row, "submitted_at")),
      ...field(f.validUntil, dateOf(row, "validity_until")),
      ...field(f.answeredAt, dateOf(row, "answered_at")),
      ...field(f.withdrawnAt, dateOf(row, "withdrawn_at")),
      ...field(f.message, str(row, "message"), true),
    ],
  };
}

/** The photos, by property: how many, and their captions. */
function describePhotos(rows: Row[], ctx: Context): DataItem[] {
  const byProperty = new Map<string, Row[]>();
  for (const row of rows) {
    const property = str(row, "property_id") ?? "";
    byProperty.set(property, [...(byProperty.get(property) ?? []), row]);
  }
  const category = t.categories.photos;
  return [...byProperty.entries()].map(([property, photos]) => ({
    title: propertyLabel(ctx, property || null),
    fields: [
      ...field(f.count, t.count(photos.length, category.one, category.many)),
      ...field(
        f.captions,
        photos
          .map((photo) => str(photo, "caption"))
          .filter(Boolean)
          .join(" · "),
        true,
      ),
    ],
  }));
}

/** The conversations of the person, each with its messages in order. */
function describeConversations(data: Row, ctx: Context): DataThread[] {
  const people = t.people;
  const messages = rowsOf(data.messages);
  return rowsOf(data.conversations).map((conversation) => {
    const id = str(conversation, "id");
    const advisor = str(conversation, "kind") === "advisor";
    const iAmBuyer = ctx.me !== null && str(conversation, "buyer_id") === ctx.me;
    const other = advisor ? people.advisor : iAmBuyer ? people.seller : people.buyer;
    const own = messages.filter((message) => str(message, "conversation_id") === id);
    const title = advisor
      ? t.threads.advisor
      : (listingLabel(ctx, str(conversation, "listing_id")) ??
        propertyLabel(ctx, str(conversation, "property_id")));
    const started = dateOf(conversation, "created_at");
    const closed = dateOf(conversation, "closed_at");
    return {
      title,
      meta: [
        t.threads.messages(own.length),
        started ? t.threads.startedAt(started) : null,
        closed ? `${f.closedAt} ${closed}` : null,
      ]
        .filter(Boolean)
        .join(" · "),
      entries: own.map((message) => ({
        heading:
          str(message, "kind") === "system"
            ? people.leenkey
            : ctx.me !== null && str(message, "sender_id") === ctx.me
              ? people.you
              : other,
        date: dateOf(message, "created_at") ?? "",
        text: str(message, "body") ?? t.values.noText,
      })),
    };
  });
}

/** The text of a message of the assistant's log (ai_messages.content). */
function assistantText(role: string, content: unknown): string {
  if (!isRow(content)) return "";
  if (role === "user") return typeof content.text === "string" ? content.text : "";
  const blocks = Array.isArray(content.blocks) ? content.blocks : [];
  return blocks
    .flatMap((block) =>
      isRow(block) && block.type === "text" && typeof block.text === "string" ? [block.text] : [],
    )
    .join("\n\n");
}

function describeAssistant(data: Row): DataThread[] {
  const messages = rowsOf(data.assistant_messages);
  return rowsOf(data.assistant_conversations).map((conversation) => {
    const id = str(conversation, "id");
    const kind = str(conversation, "kind") ?? "chat";
    const entries = messages
      .filter((message) => str(message, "conversation_id") === id)
      .flatMap((message) => {
        const role = str(message, "role") ?? "";
        if (role !== "user" && role !== "assistant") return [];
        const text = assistantText(role, message.content).trim();
        if (!text) return [];
        return [
          {
            heading: role === "user" ? t.people.you : t.people.assistant,
            date: dateOf(message, "created_at") ?? "",
            text,
          },
        ];
      });
    const started = dateOf(conversation, "created_at");
    return {
      title: [enumLabel(fr.adminAssistant.journal.kinds, kind), started]
        .filter(Boolean)
        .join(" · "),
      meta: t.threads.messages(entries.length),
      entries,
    };
  });
}

function describeNotifications(rows: Row[]): DataThread[] {
  if (rows.length === 0) return [];
  return [
    {
      title: t.threads.notifications,
      meta: t.count(rows.length, t.categories.notifications.one, t.categories.notifications.many),
      entries: rows.map((row) => {
        const description = describeNotification({
          id: str(row, "id") ?? "",
          type: str(row, "type") ?? "",
          title: str(row, "title"),
          body: str(row, "body"),
          data: notificationData(row.data),
          link: str(row, "link"),
          createdAt: str(row, "created_at") ?? "",
          readAt: str(row, "read_at"),
        });
        return {
          heading: description.title,
          date: [dateOf(row, "created_at"), row.read_at ? null : t.values.unread]
            .filter(Boolean)
            .join(" · "),
          text: description.detail ?? "",
        };
      }),
    },
  ];
}

/**
 * A key the page does not know yet (added to account_export later): its
 * plain values under their column name, never an id nor a path.
 */
function describeUnknown(row: Row): DataItem {
  const fields = Object.entries(row).flatMap(([key, value]) => {
    if (key === "id" || key.endsWith("_id") || key.endsWith("_path")) return [];
    if (typeof value === "string") {
      if (!value.trim() || UUID.test(value)) return [];
      return field(key, /^\d{4}-\d{2}-\d{2}T/.test(value) ? formatExportDate(value) : value);
    }
    if (typeof value === "number") return field(key, String(value));
    if (typeof value === "boolean") return field(key, value ? t.yes : t.no);
    return [];
  });
  return { title: t.categories.other.title, fields };
}

// ---------------------------------------------------------------------------
// The page
// ---------------------------------------------------------------------------

function countLabel(count: number, noun: { one: string; many: string; f: boolean }): string {
  return count === 0 ? (noun.f ? t.none.f : t.none.m) : t.count(count, noun.one, noun.many);
}

function lowerFirst(value: string): string {
  return value.charAt(0).toLocaleLowerCase("fr-FR") + value.slice(1);
}

/**
 * The export (`account` and what account_export returns) as the page shows
 * it: the groups that hold something, in order; the empty categories named
 * at the end.
 */
export function buildDataView(data: Record<string, unknown>, refs: DataRefs = NO_REFS): DataView {
  const ctx = context(data, refs);
  const groups = new Map<DataGroupId, DataCategory[]>();
  const empty: string[] = [];

  for (const [key, entry] of Object.entries(EXPORT_KEYS) as [
    ExportKey,
    (typeof EXPORT_KEYS)[ExportKey],
  ][]) {
    if ("within" in entry) continue;
    const noun = t.categories[key];
    const rows = rowsOf(data[key]);
    let items: DataItem[] = [];
    let threads: DataThread[] = [];
    if (key === "photos") items = describePhotos(rows, ctx);
    else if (key === "conversations") threads = describeConversations(data, ctx);
    else if (key === "assistant_conversations") threads = describeAssistant(data);
    else if (key === "notifications") threads = describeNotifications(rows);
    else {
      items = rows.flatMap((row) => {
        const item = describe[key](row, ctx);
        return item ? [item] : [];
      });
    }
    if (rows.length === 0) {
      empty.push(lowerFirst(noun.title));
      continue;
    }
    const list = groups.get(entry.group) ?? [];
    list.push({ key, title: noun.title, count: countLabel(rows.length, noun), items, threads });
    groups.set(entry.group, list);
  }

  // A key added to account_export since this page: shown, never lost.
  for (const [key, value] of Object.entries(data)) {
    if (Object.hasOwn(EXPORT_KEYS, key) || key === "exported_at") continue;
    const rows = rowsOf(value);
    if (rows.length === 0) continue;
    const list = groups.get("technical") ?? [];
    list.push({
      key,
      title: `${t.categories.other.title} (${key})`,
      count: countLabel(rows.length, t.categories.other),
      items: rows.map(describeUnknown),
      threads: [],
    });
    groups.set("technical", list);
  }

  return {
    groups: GROUP_ORDER.flatMap((id) => {
      const categories = groups.get(id);
      return categories ? [{ id, title: t.groups[id], categories }] : [];
    }),
    empty,
  };
}
