import "server-only";
import { chargesMonthlyCents } from "@/leenkey/properties/charges";
import type { AiTool } from "@/core/ai/tools/types";
import { consistencySentence } from "@/leenkey/sale-file/consistency";
import { propertyFileReview } from "@/leenkey/sale-file/consistency-data";
import { refreshText } from "@/leenkey/sale-file/freshness";
import { frSaleFile } from "@/lib/i18n/sections/saleFile";
import { frListingStatus } from "@/lib/i18n/sections/listingStatus";
import { PROPERTY_NOT_FOUND, sellerPropertyById } from "../seller-data";
import { parisDay, propertyInput, propertyInputSchema, type PropertyInput } from "./shared";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { listingStatus: frListingStatus, saleFile: frSaleFile } as const;

// get_property_details (SPEC-V2 section 12): a property of the seller, its
// characteristics, its listing and its analysis of value.

const euros = (cents: number | null) => (cents === null ? null : cents / 100);

export const getPropertyDetailsTool: AiTool<PropertyInput, unknown> = {
  name: "get_property_details",
  description:
    "Read one property of the seller: address, characteristics (type, surfaces, rooms, floor, " +
    "energy classes, heating, features, charges), whether it will be free or rented at the sale " +
    "and its lease (nature, dates, rent, charges, deposit, payments of the rent; the deposit and " +
    "the payments are never public), what it is for the seller (main or second home, rental; " +
    "never public), its listing (reference, title, full description, " +
    "price, status, refusal reason), its analysis of value (value and range, in euros) and the " +
    "points to check of its sale file: where the seller's answers differ from what their " +
    "analysed documents say (a point to check, never a fault; null when it could not be read), " +
    "and the documents of its sale file to refresh or to complete, from the dates read in them " +
    "(expired, expiring within 30 days, or incomplete; why and the piece to provide; a help, " +
    "never a verdict on the validity of a document; null when it could not be read).",
  input: propertyInput,
  inputSchema: propertyInputSchema,
  requiresConfirmation: false,
  contexts: ["seller"],
  async execute({ propertyId }, ctx) {
    const found = await sellerPropertyById(ctx.profileId, propertyId);
    if (!found.ok) return { error: "unavailable" };
    const property = found.data;
    if (!property) return { error: PROPERTY_NOT_FOUND };
    const { characteristics: c, listing, estimation } = property;
    // DECISIONS.md 2026-12-06: the seller's own property only (sellerPropertyById).
    // DECISIONS.md 2026-12-08: the documents to refresh or to complete, the same way.
    const review = await propertyFileReview(property.id, c);
    return {
      propertyId: property.id,
      address: property.address,
      characteristics: {
        type: c.type,
        livingAreaM2: c.surfaceM2,
        carrezM2: c.carrezM2,
        rooms: c.rooms,
        bedrooms: c.bedrooms,
        floor: c.floor,
        floorsTotal: c.floorsTotal,
        buildYear: c.buildYear,
        isNewBuild: c.isNewBuild,
        dpeClass: c.dpe,
        gesClass: c.ges,
        heating: c.heating,
        features: c.features,
        orientation: property.orientation,
        // Per year, as the listing shows them; the month is its equivalent.
        chargesYearlyEuros: c.chargesYearlyEuros,
        chargesMonthlyEquivalentEuros:
          c.chargesYearlyEuros === null ? null : chargesMonthlyCents(c.chargesYearlyEuros) / 100,
        propertyTaxYearlyEuros: c.propertyTaxYearlyEuros,
        coproLots: c.coproLots,
        inCoOwnership: c.coOwnership,
        // DECISIONS.md 2026-12-05: the seller's own answers; null when not said.
        atSale: c.occupancy === null ? null : c.occupancy === "loue" ? "rented" : "free",
        residenceUse: c.residenceUse,
        lease:
          c.occupancy === "loue" && c.leaseKind !== null
            ? {
                kind: c.leaseKind,
                startOn: c.leaseStart,
                nextTermOn: c.leaseEnd,
                rentMonthlyEuros: c.rentMonthlyEuros,
                chargesMonthlyEuros: c.leaseChargesMonthlyEuros,
                depositEuros: c.depositEuros,
                payments: c.rentPayments,
              }
            : null,
      },
      listing: listing
        ? {
            reference: listing.reference,
            title: listing.title,
            description: listing.description,
            priceEuros: listing.priceCents / 100,
            status: fr.listingStatus[listing.status],
            publishedOn: parisDay(listing.publishedAt),
            refusalReason: listing.rejectionReason,
          }
        : null,
      valuation: estimation
        ? {
            valueEuros: euros(estimation.valueCents),
            lowEuros: euros(estimation.lowCents),
            highEuros: euros(estimation.highCents),
            madeOn: parisDay(estimation.madeAt),
          }
        : null,
      pointsToCheck: review.ok
        ? review.data.points.map((point) => ({
            field: point.field,
            text: consistencySentence(point, "seller"),
          }))
        : null,
      documentsToRefresh: review.ok
        ? review.data.refresh.map((item) => {
            const text = refreshText(item);
            return {
              document: fr.saleFile.types[item.type],
              title: item.document?.title ?? null,
              state: text.state,
              validUntil: item.validUntil,
              why: text.why,
              piece: text.piece,
            };
          })
        : null,
    };
  },
};
