import { EnergyScales } from "@/components/shared/energy-scales";
import { formatInteger } from "@/lib/format";
import { frListing } from "@/lib/i18n/sections/listing";
import type { PublicListing } from "../queries";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { listing: frListing } as const;

const t = fr.listing;

/**
 * The two scales of the DPE of a listing (DECISIONS.md 2026-12-20): its
 * classes, with the figures of the label when the listing carries them (the
 * rule of the DPE decides it, L1-66). Nothing for land, nor for a property
 * not subject to the DPE: its mention says it.
 */
export function ListingEnergyScales({
  listing,
  className,
}: {
  listing: Pick<PublicListing, "type" | "dpe" | "ges" | "energy">;
  className?: string;
}) {
  if (listing.type === "terrain" || listing.energy.exempt) return null;
  const { kwhM2Year, gesKgM2Year } = listing.energy;
  return (
    <EnergyScales
      dpe={listing.dpe}
      ges={listing.ges}
      energyFigure={kwhM2Year === null ? null : t.facts.energyUseValue(formatInteger(kwhM2Year))}
      gesFigure={
        gesKgM2Year === null ? null : t.facts.gesEmissionsValue(formatInteger(gesKgM2Year))
      }
      className={className}
    />
  );
}

/** Whether a listing has its block « Performance énergétique »: classes of a DPE, or exempt of one. */
export function hasEnergyBlock(
  listing: Pick<PublicListing, "type" | "dpe" | "ges" | "energy">,
): boolean {
  if (listing.type === "terrain") return false;
  const { exempt, kwhM2Year, gesKgM2Year } = listing.energy;
  return (
    exempt ||
    listing.dpe !== null ||
    listing.ges !== null ||
    kwhM2Year !== null ||
    gesKgM2Year !== null
  );
}
