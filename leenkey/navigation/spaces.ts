// Spaces of the site and their routes (SPEC-V2 section 3, DECISIONS
// 2026-10-17). No label here: the root layout tracks the space on every page
// (space-context.tsx) and must not bring the texts of the site to the V1 pages.

import { matchesPath, pathnameOf } from "@/components/shared/nav-items";

export type Space = "seller" | "buyer" | "admin";

export const ROUTES = {
  home: "/",
  search: "/acheter",
  listing: "/annonce",
  valuation: "/estimer",
  concept: "/concept",
  pricing: "/tarifs",
  faq: "/faq",
  invest: "/investir",
  about: "/qui-sommes-nous",
  contact: "/contact",
  /** The two ways to start a sale (DECISIONS 2026-10-26). */
  sell: "/vendre",
  sellerSignUp: "/inscription?role=seller",
  seller: "/vendeur",
  sellerProperties: "/vendeur/biens",
  newProperty: "/vendeur/biens/nouveau",
  buyer: "/acquereur",
  /** The buying project and its financing (L1-25). */
  buyerProfile: "/acquereur/profil",
  favourites: "/acquereur/favoris",
  /** The visits of a buyer (Cédric, DECISIONS.md 2026-12-09); one visit is /visites/[id]. */
  buyerVisits: "/acquereur/visites",
  visit: "/visites",
  assistant: "/assistant",
  /** The assistant of the buyer, about no listing in particular (L2-06). */
  buyerAssistant: "/assistant?contexte=acquereur",
  /** How the assistant uses artificial intelligence (L1-43). */
  aiPolicy: "/intelligence-artificielle",
  messages: "/messages",
  /** The plans of a seller's property: order, passage, withdrawal (L1-26). */
  plan: "/vendeur/formule",
  /**
   * Where an email leads to order a plan: a page of the website only, never
   * opened by the mobile application (DECISIONS.md 2026-12-23).
   */
  subscribe: "/souscrire",
  account: "/compte",
  /** « Mes espaces » of « Mon compte », where « Je vends » or « J'achète » is added. */
  accountSpaces: "/compte#compte-espaces",
  accountIdentity: "/compte/informations",
  accountEmail: "/compte/email",
  accountPassword: "/compte/mot-de-passe",
  /** Two-factor authentication (DECISIONS.md 2026-12-18); MFA_ENROLL_PATH of core/auth/session.ts. */
  accountTwoFactor: "/compte/double-authentification",
  notificationSettings: "/compte/notifications",
  /** The documents sellers shared with a buyer (L3-04). */
  buyerDocuments: "/acquereur/documents",
  /** The alerts of a buyer (L3-06). */
  buyerAlerts: "/acquereur/alertes",
  /** The data of the account, readable (DECISIONS.md 2026-12-10). */
  accountData: "/compte/donnees",
  /** The data of the account, as a JSON file (L2-10, route handler). */
  accountExport: "/compte/export",
  accountDeletion: "/compte/supprimer",
  admin: "/admin",
  adminListings: "/admin/annonces",
  /** The listings to review first (lib/validations/admin.ts, ADMIN_LISTING_FILTERS). */
  adminListingsToReview: "/admin/annonces?statut=a-valider",
  adminUsers: "/admin/utilisateurs",
  adminCases: "/admin/dossiers",
  adminOffers: "/admin/offres",
  adminReports: "/admin/signalements",
  /** The withdrawals to refund and the credit notes (DECISIONS.md 2026-11-25). */
  adminRefunds: "/admin/remboursements",
  /** The rules of the diagnostics (DECISIONS.md 2026-11-27). */
  adminDiagnostics: "/admin/diagnostics",
  adminMessages: "/admin/messages",
  /** The interventions of the adviser, beside the conversations (DECISIONS.md 2026-11-23). */
  adminInterventions: "/admin/messages/interventions",
  adminAssistant: "/admin/assistant",
} as const;

/**
 * The dialog of the assistant of the public site (VisitorAssistant), opened
 * by the « Assistant » tab of a visitor (requestDialog, DECISIONS.md 2026-12-10).
 */
export const VISITOR_ASSISTANT_DIALOG = "visitor-assistant";

/**
 * Space a path belongs to: the back office, the seller and the buyer areas
 * (the search with them). Null for the pages shared by all (messages,
 * account, assistant), the listings and the other public pages.
 */
export function ownSpace(path: string): Space | null {
  const pathname = pathnameOf(path);
  if (matchesPath(pathname, ROUTES.admin)) return "admin";
  if (matchesPath(pathname, ROUTES.seller)) return "seller";
  if (matchesPath(pathname, ROUTES.buyer) || matchesPath(pathname, ROUTES.search)) return "buyer";
  return null;
}

/**
 * A space the account may be in: the back office for an admin only, a 404
 * for any other account, which keeps the tabs and the bell of its own space
 * (the seller and buyer areas are open to every account). Null otherwise.
 */
export function allowedSpace(space: Space | null, roles: readonly string[]): Space | null {
  return space === "admin" && !roles.includes("admin") ? null : space;
}

/**
 * Space of a page, which picks the bottom tabs and the notifications text,
 * without history: its own (ownSpace) when the account may be in it,
 * otherwise the roles of the account: seller when it sells, otherwise buyer,
 * admin for an admin-only account. In the browser, a page without a space of
 * its own takes the last one visited first (SpaceProvider).
 */
export function spaceFor(path: string, roles: readonly string[]): Space {
  const own = allowedSpace(ownSpace(path), roles);
  if (own) return own;
  if (roles.includes("seller")) return "seller";
  if (roles.includes("admin") && !roles.includes("buyer")) return "admin";
  return "buyer";
}

/**
 * Space of a page in the browser (useSpace): the last one visited
 * (SpaceProvider, which does not know the roles), unless the account may not
 * be in it, otherwise the one of the page and of the roles (spaceFor).
 */
export function pageSpace(last: Space | null, path: string, roles: readonly string[]): Space {
  return allowedSpace(last, roles) ?? spaceFor(path, roles);
}

/**
 * Last space visited after a client navigation to `path` (SpaceProvider):
 * the page's own, or the previous one for a page without one.
 */
export function followSpace(previous: Space | null, path: string): Space | null {
  return ownSpace(path) ?? previous;
}
