import { chargesMonthlyCents } from "./charges";
import type { KeyFact } from "@/components/shared/key-facts-table";
import type { KeyFigure } from "@/components/shared/key-figures";
import type { NavIconName } from "@/components/shared/nav-items";
import { listingKeyFacts } from "@/leenkey/listings/key-facts";
import { listingSummary } from "@/leenkey/listings/presentation";
import { formatPrice, formatSurface } from "@/lib/format";
import { frListing } from "@/lib/i18n/sections/listing";
import { frProperties } from "@/lib/i18n/sections/properties";
import { frSellerSpace } from "@/lib/i18n/sections/sellerSpace";
import { missingCharacteristics } from "@/lib/validations/property";
import type { Database } from "@/types/database";
import { creationStep, editableOnceSent, inCreation } from "./creation";
import type { SellerProperty } from "./queries";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { listing: frListing, properties: frProperties, sellerSpace: frSellerSpace } as const;

// Rules of the page of a property (L1-14, SPEC-V2 8.3): its tabs, its key
// figures and the actions its status allows. Pure: unit tested.

type ListingStatus = Database["public"]["Enums"]["listing_status"];

/**
 * The sections of « Ma vente » (avenant n° 2, DECISIONS.md 2026-12-08), in
 * the address: the dashboard is the page of the property itself; the
 * information of the property moved under /infos (it was the page itself
 * before); « Annonce et photos » is /annonce and /photos.
 */
export type SheetTab =
  | "tableau"
  | "etapes"
  | "infos"
  | "annonce"
  | "photos"
  | "contacts"
  | "visites"
  | "offres"
  | "documents"
  | "conseiller";

/** Address of a section of « Ma vente »; the dashboard is the page of the property itself. */
export function sheetHref(propertyId: string, tab: SheetTab = "tableau"): string {
  const base = `/vendeur/biens/${propertyId}`;
  return tab === "tableau" ? base : `${base}/${tab}`;
}

/** The plans of a property (/vendeur/formule, L1-26): the section « Formule » leads there. */
export function planHref(propertyId: string): string {
  return `/vendeur/formule?bien=${propertyId}`;
}

/** A section of « Ma vente », as the column and the tabs list it. */
export type SaleSection = {
  key: SheetTab | "formule";
  href: string;
  label: string;
  icon: NavIconName;
  /** Current on its own path only (the dashboard, above its sections). */
  exact?: boolean;
  /** Other paths that make it current (« Annonce et photos » on /photos). */
  match?: string[];
};

/**
 * The ten sections of « Ma vente », in the order of the maquette
 * (docs/maquettes/MaVente.dc.html): the dashboard, the steps, the
 * information, the listing and its photos, the contacts, the visits, the
 * offers, the documents, the adviser, the plan.
 */
export function saleSections(propertyId: string): SaleSection[] {
  const t = fr.sellerSpace.sale.sections;
  return [
    {
      key: "tableau",
      href: sheetHref(propertyId),
      label: t.dashboard,
      icon: "layout-grid",
      exact: true,
    },
    // All the steps of the sale (L1-24, « Toutes les étapes »).
    { key: "etapes", href: sheetHref(propertyId, "etapes"), label: t.steps, icon: "list-checks" },
    { key: "infos", href: sheetHref(propertyId, "infos"), label: t.infos, icon: "info" },
    {
      key: "annonce",
      href: sheetHref(propertyId, "annonce"),
      label: t.listing,
      icon: "megaphone",
      match: [sheetHref(propertyId, "photos")],
    },
    // The conversations of this property (the messaging keeps all of them).
    {
      key: "contacts",
      href: sheetHref(propertyId, "contacts"),
      label: t.contacts,
      icon: "message",
    },
    // Slots, invitations and visits (L3-02).
    { key: "visites", href: sheetHref(propertyId, "visites"), label: t.visits, icon: "calendar" },
    // The offers received on the property, with their history (L2-04a).
    { key: "offres", href: sheetHref(propertyId, "offres"), label: t.offers, icon: "hand-coins" },
    // The sale file: checklist, shares, access requests (L3-04).
    {
      key: "documents",
      href: sheetHref(propertyId, "documents"),
      label: t.documents,
      icon: "folder-open",
    },
    {
      key: "conseiller",
      href: sheetHref(propertyId, "conseiller"),
      label: t.advisor,
      icon: "headset",
    },
    { key: "formule", href: planHref(propertyId), label: t.plan, icon: "tag" },
  ];
}

/** The tab after a change made from it (L1-14b): `?modifie=1` says it is saved. */
export function savedHref(propertyId: string, tab: SheetTab = "infos"): string {
  return `${sheetHref(propertyId, tab)}?modifie=1`;
}

/**
 * Where a part of the property changes from its page: the step of the
 * creation for a draft or a rejected listing; once sent (in review, online,
 * paused), its page of change (L1-14b), except the address, which no longer
 * changes; nowhere once suspended by Leenkey or sold.
 */
const CREATION_STEP = { address: "adresse", characteristics: "caracteristiques", listing: "prix" };
const CHANGE_PAGE = { characteristics: "caracteristiques", listing: "annonce" };

export function editHref(
  property: Pick<SellerProperty, "id" | "listingStatus">,
  part: "address" | "characteristics" | "listing",
): string | null {
  const base = `/vendeur/biens/${property.id}`;
  const status = property.listingStatus;
  if (inCreation(status)) return `${base}/${CREATION_STEP[part]}`;
  if (part === "address" || !editableOnceSent(status)) return null;
  return `${base}/modifier/${CHANGE_PAGE[part]}`;
}

/** The photos change in their tab while the listing does (L1-14b); read only once suspended or sold. */
export function photosEditable(status: ListingStatus | null): boolean {
  return inCreation(status) || editableOnceSent(status);
}

/**
 * What the seller can do from the page (SPEC-V2 8.3), by status: a draft
 * resumes or is deleted, a rejected listing is corrected through the steps
 * of the creation, an online one is paused or marked as sold, a paused one
 * goes back online or is sold. Sent, to correct, online or paused, the
 * listing is also deleted (« remove », DECISIONS.md 2026-11-22). Suspended
 * by Leenkey or sold: nothing (the SQL functions refuse it too).
 */
export type StatusAction =
  | "resume"
  | "fix"
  | "view"
  | "pause"
  | "publish"
  | "sold"
  | "delete"
  | "remove";

export function statusActions(status: ListingStatus | null): StatusAction[] {
  switch (status) {
    case null:
    case "draft":
      return ["resume", "delete"];
    case "rejected":
      return ["fix", "remove"];
    case "published":
      return ["view", "pause", "sold", "remove"];
    case "paused":
      return ["publish", "sold", "remove"];
    case "pending":
      return ["remove"];
    case "suspended":
    case "sold":
      return [];
  }
}

/** Where the creation resumes: the step after the last one filled. */
export function creationHref(property: Pick<SellerProperty, "id" | "characteristics" | "listing">) {
  return `/vendeur/biens/${property.id}/${creationStep(property.characteristics, property.listing)}`;
}

/** Name of a property: the title of its listing, or « Appartement 3 pièces · 68 m² ». */
export function propertyName(property: Pick<SellerProperty, "characteristics" | "listing">) {
  if (property.listing) return property.listing.title;
  const { type, rooms, surfaceM2 } = property.characteristics;
  return type !== null && rooms !== null && surfaceM2 !== null
    ? listingSummary({ type, rooms, surfaceM2 })
    : fr.properties.list.untitled;
}

/** Price per square metre, whole euros (in cents); null without a surface. */
export function pricePerM2Cents(priceCents: number, surfaceM2: number | null): number | null {
  if (surfaceM2 === null || surfaceM2 <= 0) return null;
  return Math.round(priceCents / surfaceM2 / 100) * 100;
}

function floorValue(floor: number): string {
  const k = fr.listing.keyFigures;
  if (floor === 0) return k.groundFloor;
  if (floor < 0) return k.basement;
  return fr.listing.ordinal(floor);
}

/**
 * Key figures at the top of the page (SPEC-V2 8.3): surface, rooms, floor
 * (levels for a house), price per m². Unknown values are left out: a draft
 * just started has none.
 */
export function sheetFigures(
  property: Pick<SellerProperty, "characteristics" | "listing">,
): KeyFigure[] {
  const k = fr.listing.keyFigures;
  const { type, surfaceM2, rooms, floor, floorsTotal } = property.characteristics;
  const perM2 = property.listing ? pricePerM2Cents(property.listing.priceCents, surfaceM2) : null;
  const figures: Array<KeyFigure | null> = [
    surfaceM2 !== null
      ? { value: formatSurface(surfaceM2), label: type === "terrain" ? k.land : k.surface }
      : null,
    type !== "terrain" && rooms !== null && rooms > 0
      ? { value: String(rooms), label: k.rooms(rooms) }
      : null,
    type === "appartement"
      ? floor !== null
        ? { value: floorValue(floor), label: k.floor }
        : null
      : type === "maison" && floorsTotal
        ? { value: String(floorsTotal), label: k.levels(floorsTotal) }
        : null,
    perM2 !== null ? { value: formatPrice(perM2), label: fr.properties.sheet.pricePerM2 } : null,
  ];
  return figures.filter((figure): figure is KeyFigure => figure !== null);
}

/**
 * The characteristics of the Infos tab, in the table of the public page,
 * without the rows the documents will fill (L3); null while the type, the
 * surface or the rooms are missing (a draft). Free or sold rented as a buyer
 * reads it, then what the property is for its seller, never public
 * (DECISIONS.md 2026-12-05).
 */
export function sellerFacts(
  property: Pick<SellerProperty, "characteristics" | "orientation">,
): KeyFact[] | null {
  const c = property.characteristics;
  if (missingCharacteristics(c).length > 0 || c.type === null || c.surfaceM2 === null) return null;
  const has = (feature: (typeof c.features)[number]) => c.features.includes(feature);
  const cents = (euros: number | null) => (euros === null ? null : Math.round(euros * 100));
  const facts = listingKeyFacts(
    {
      type: c.type,
      surfaceM2: c.surfaceM2,
      carrezM2: c.carrezM2,
      rooms: c.rooms ?? 0,
      bedrooms: c.bedrooms,
      floor: c.floor,
      floorsTotal: c.floorsTotal,
      hasElevator: has("elevator"),
      hasBalcony: has("balcony"),
      hasTerrace: has("terrace"),
      hasGarden: has("garden"),
      hasParking: has("parking"),
      hasCellar: has("cellar"),
      orientation: property.orientation,
      buildYear: c.buildYear,
      isNewBuild: c.isNewBuild,
      dpe: c.dpe,
      energy: {
        exempt: c.dpeExempt,
        kwhM2Year: c.energyKwhM2Year,
        gesKgM2Year: c.gesKgM2Year,
      },
      ges: c.ges,
      heating: c.heating,
      chargesMonthlyCents:
        c.chargesYearlyEuros === null ? null : chargesMonthlyCents(c.chargesYearlyEuros),
      propertyTaxYearlyCents: cents(c.propertyTaxYearlyEuros),
      coproLots: c.coproLots,
      occupancy: c.occupancy
        ? {
            status: c.occupancy,
            leaseKind: c.leaseKind,
            rentMonthlyCents: cents(c.rentMonthlyEuros),
            endDate: c.leaseEnd,
          }
        : null,
    },
    { documents: false },
  );
  const k = fr.listing.facts;
  return c.residenceUse && c.type !== "terrain"
    ? [...facts, { label: k.residenceUse, value: k.residenceUses[c.residenceUse] }]
    : facts;
}
