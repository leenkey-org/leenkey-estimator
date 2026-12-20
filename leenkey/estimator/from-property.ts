import type { SellerProperty } from "@/leenkey/properties/queries";
import { departmentOf } from "@/leenkey/site/valuation-entry";
import type { DpeLetter, LeenkeyForm } from "./types";

// « Valoriser ce bien » (DECISIONS.md 2026-12-02, avenant n° 2): the answers
// of the wizard of the estimator taken from what the seller already entered
// for the property (step 1 and step 2 of the creation), so that nothing is
// typed twice. The reverse of leenkey/properties/from-estimation.ts. Only the
// answers change: the engine (estimation.ts) is the same, its figures are its
// own. What the property does not say stays empty, for the seller to answer.
// Pure.

export type PropertyForValuation = Pick<
  SellerProperty,
  "address" | "characteristics" | "chargesMonthlyCents"
>;

/** The seller's own contact, the contact step of the wizard filled in. */
export type ValuationContact = {
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  phone: string | null;
};

const TYPES = {
  appartement: "appartement",
  maison: "maison",
  terrain: "terrain",
} as const;

/** The heating of step 2 (HEATING_OPTIONS) as the wizard asks it: its kind, then its mode. */
const HEATING: Record<string, { chauffage: string | null; mode: string | null }> = {
  "Individuel gaz": { chauffage: "Gaz naturel", mode: "Individuel" },
  "Collectif gaz": { chauffage: "Gaz naturel", mode: "Collectif" },
  "Individuel électrique": { chauffage: "Électrique", mode: "Individuel" },
  "Individuel fioul": { chauffage: "Fioul", mode: "Individuel" },
  "Pompe à chaleur": { chauffage: "Pompe à chaleur", mode: null },
  "Bois ou granulés": { chauffage: "Bois", mode: null },
  Collectif: { chauffage: null, mode: "Collectif" },
};

/** A year of construction in the periods of the wizard (ANNEES_CONSTRUCTION). */
export function constructionPeriod(year: number | null): string | null {
  if (year === null) return null;
  if (year < 1950) return "Avant 1950";
  if (year <= 1970) return "1950–1970";
  if (year <= 1990) return "1971–1990";
  if (year <= 2000) return "1991–2000";
  if (year <= 2010) return "2001–2010";
  if (year <= 2020) return "2011–2020";
  return "Après 2020";
}

export function estimatorAnswersFromProperty(
  property: PropertyForValuation,
  contact: ValuationContact,
): Partial<LeenkeyForm> {
  const c = property.characteristics;
  const type = c.type && c.type in TYPES ? TYPES[c.type as keyof typeof TYPES] : null;
  const flat = type === "appartement";
  const department = departmentOf(property.address.postalCode);
  const outside = [
    c.features.includes("balcony") ? "balcon" : null,
    c.features.includes("terrace") ? "terrasse" : null,
    c.features.includes("garden") ? "jardin" : null,
    c.features.includes("parking") ? "parking" : null,
    c.features.includes("cellar") ? "cave" : null,
    // Only the list of an apartment has it.
    flat && c.features.includes("elevator") ? "ascenseur" : null,
  ].filter((item): item is string => item !== null);
  const heating = c.heating ? HEATING[c.heating] : undefined;
  const letter = (value: string | null) => (value && !c.dpeExempt ? (value as DpeLetter) : null);
  const answers: Partial<LeenkeyForm> = {
    type,
    // As the address base writes it: the line, then the postal code and the city.
    adresse: `${property.address.line} ${property.address.postalCode} ${property.address.city}`,
    code_postal: property.address.postalCode,
    ville: property.address.city,
    departement: department ?? "",
    exterieur: type === "terrain" ? [] : outside,
    dpe: type === "terrain" ? null : letter(c.dpe),
    ges: type === "terrain" ? null : letter(c.ges),
    chauffage: heating?.chauffage ?? null,
    chauffage_mode: heating?.mode ?? null,
    annee_construction:
      c.isNewBuild && c.buildYear === null ? "Après 2020" : constructionPeriod(c.buildYear),
    // The month as stored, as before the charges were entered per year (DECISIONS.md 2026-12-20).
    charges_copro:
      (c.coOwnership || flat) && property.chargesMonthlyCents !== null
        ? property.chargesMonthlyCents / 100
        : null,
    prenom: contact.firstName ?? "",
    nom: contact.lastName ?? "",
    email: contact.email ?? "",
    telephone: contact.phone ?? "",
  };
  if (type === "terrain") {
    answers.surface_terrain = c.surfaceM2;
    return answers;
  }
  answers.surface_habitable = c.surfaceM2;
  answers.surface_carrez = flat ? c.carrezM2 : null;
  answers.pieces = c.rooms;
  answers.chambres = c.bedrooms;
  if (flat) {
    answers.etage = c.floor;
    answers.nb_etages_batiment = c.floorsTotal;
  } else {
    answers.niveaux = c.floorsTotal;
  }
  return answers;
}
