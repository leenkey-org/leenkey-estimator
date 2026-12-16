import { frSaleDashboard } from "@/lib/i18n/sections/saleDashboard";
import { inCreation } from "./creation";
import type { SellerProperty } from "./queries";
import { creationHref, editHref, photosEditable, sheetHref, statusActions } from "./sheet";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { saleDashboard: frSaleDashboard } as const;

const t = fr.saleDashboard.todo.actions;

// The button of a task of the sale (Cédric, 2026-12-13; DECISIONS.md
// 2026-12-13), pure and unit-tested: where the seller does what ticks it,
// in « À faire », « Toutes les étapes » and « Prochaine action », instead of
// a « Fait » by hand. The database ticks the task from what it then holds
// (20261214120000_sale_tasks_auto.sql and the events of L1-23). null when
// nothing the seller does on a screen ticks it: the analysis of value is
// made before the property (L1-13b); the contacts, the visits, the offers
// and the publication are not their doing.

export type TaskButton = { label: string; href: string };

type ButtonProperty = Pick<SellerProperty, "id" | "listingStatus" | "characteristics" | "listing">;

/** The tab « Documents » of a property, at a place of it. */
const documents = (property: ButtonProperty, rest = "") =>
  `${sheetHref(property.id, "documents")}${rest}`;

const BUILDERS: Record<string, (property: ButtonProperty) => TaskButton | null> = {
  property_complete: (property) => {
    const href = editHref(property, "characteristics");
    return href ? { label: t.complete, href } : null;
  },
  photos_min6: (property) =>
    photosEditable(property.listingStatus)
      ? { label: t.photos, href: sheetHref(property.id, "photos") }
      : null,
  checklist_viewed: (property) => ({ label: t.checklist, href: documents(property) }),
  diagnostics_listed: (property) => ({ label: t.diagnostics, href: documents(property) }),
  // The price field of the listing (its creation, or its change once sent).
  price_strategy: (property) => {
    const href = editHref(property, "listing");
    return href ? { label: t.price, href: `${href}#prix` } : null;
  },
  listing_written: (property) => {
    const href = editHref(property, "listing");
    return href ? { label: t.write, href } : null;
  },
  listing_submitted: (property) =>
    inCreation(property.listingStatus) ? { label: t.submit, href: creationHref(property) } : null,
  visit_slots_opened: (property) => ({ label: t.slots, href: sheetHref(property.id, "visites") }),
  // « Votre notaire »: its form when none is entered.
  notary_chosen: (property) => ({ label: t.notary, href: documents(property, "#notaire") }),
  // The pieces the notary file still waits for.
  notary_file_complete: (property) => ({
    label: t.complete,
    href: documents(property, "?etape=manquantes#pieces"),
  }),
  // « Envoyer le dossier à votre notaire ».
  notary_file_sent: (property) => ({
    label: t.send,
    href: documents(property, "#dossier-notaire"),
  }),
  // The upload, the avant-contrat chosen, with the confirmation of its signature.
  precontract_signed: (property) => ({
    label: t.upload,
    href: documents(property, "?piece=avant_contrat#deposer"),
  }),
  deed_signed: (property) =>
    statusActions(property.listingStatus).includes("sold")
      ? { label: t.sold, href: sheetHref(property.id, "annonce") }
      : null,
};

/** The button of a task; null when it has none (by hand, or not the seller's doing). */
export function taskButton(code: string, property: ButtonProperty): TaskButton | null {
  return BUILDERS[code]?.(property) ?? null;
}

/**
 * The tasks with an event that the team may still mark from a case
 * (admin_case_task_set, DECISIONS.md 2026-12-13): « Dossier transmis au
 * notaire » in Sérénité and « Avant-contrat signé ». The same list in SQL.
 */
export const TEAM_MARKED_EVENTS: readonly string[] = ["notary.file_sent", "precontract.signed"];
