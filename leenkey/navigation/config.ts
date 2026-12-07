// Leenkey's navigation (SPEC-V2 section 3, docs/DESIGN.md 10.6, DECISIONS
// 2026-10-17): which space a page belongs to, and the items of each bar. Plain
// data for the bars of components/shared, which know no route of the site.

import { loginPath } from "@/core/auth/next-path";
import { matchesPath, pathnameOf, type NavItem } from "@/components/shared/nav-items";
import { homePathForRoles } from "@/leenkey/auth/routes";
import { frNav } from "@/lib/i18n/sections/nav";
import { frSiteLinks } from "@/lib/i18n/sections/site/links";
import { ROUTES, type Space } from "./spaces";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { nav: frNav, site: { links: frSiteLinks } } as const;

export {
  allowedSpace,
  followSpace,
  ownSpace,
  pageSpace,
  ROUTES,
  spaceFor,
  type Space,
} from "./spaces";

const tabs = fr.nav.tabs;

const SHARED_TABS: readonly NavItem[] = [
  { href: ROUTES.messages, label: tabs.messages, icon: "message" },
  { href: ROUTES.account, label: tabs.account, icon: "user" },
];

const ADMIN_TABS: readonly NavItem[] = [
  { href: ROUTES.adminListings, label: tabs.listings, icon: "listings" },
  { href: ROUTES.adminCases, label: tabs.cases, icon: "folder" },
  { href: ROUTES.adminUsers, label: tabs.users, icon: "users" },
  { href: ROUTES.adminAssistant, label: tabs.assistant, icon: "sparkles" },
];

/**
 * Tabs of the BottomNav of a space (DESIGN.md 10.6). Every account buys and
 * sells (DECISIONS 2026-10-19): in the middle of the seller and buyer bars,
 * the way to the other side. « Acheter » opens the search; « Vendre » the
 * seller area once signed in, otherwise the two ways to start a sale
 * (/vendre, DECISIONS 2026-10-26; the search shows the buyer tabs to every
 * visitor).
 */
export function bottomTabs(space: Space, signedIn = true): readonly NavItem[] {
  switch (space) {
    case "seller":
      // « Mes ventes » (avenant n° 2, DECISIONS.md 2026-12-08): « Mon espace
      // vendeur » and « Ma vente » of each property under it.
      return [
        { href: ROUTES.seller, label: tabs.sales, icon: "dashboard" },
        { href: ROUTES.search, label: tabs.buy, icon: "search" },
        ...SHARED_TABS,
      ];
    case "buyer":
      return [
        { href: ROUTES.search, label: tabs.search, icon: "search" },
        { href: ROUTES.favourites, label: tabs.favourites, icon: "heart" },
        {
          href: signedIn ? ROUTES.seller : ROUTES.sell,
          label: tabs.sell,
          icon: "square-plus",
        },
        ...SHARED_TABS,
      ];
    case "admin":
      return ADMIN_TABS;
  }
}

/**
 * Links of the TopNav. « Vendre » leads to its two ways, the analysis of
 * value or the listing straight away (/vendre, DECISIONS 2026-10-26);
 * « Acheter » stays current on a listing (AnnonceDesktop); « Tarifs » joins
 * them with the public site in V2 (DECISIONS 2026-10-19), then « Qui
 * sommes-nous » and « Contact » (DECISIONS 2026-10-20). The page of the
 * investors left the menus on 2026-11-20 (reached by its link only). No
 * « Guides »: no such page in the SPEC.
 */
export const TOP_NAV_LINKS: readonly NavItem[] = [
  { href: ROUTES.search, label: fr.nav.links.buy, match: [ROUTES.listing] },
  { href: ROUTES.sell, label: fr.nav.links.sell },
  // Below their width, they would run into « Vendre mon bien »: the footer
  // and the mobile menu have them.
  { href: ROUTES.pricing, label: fr.site.links.pricing, from: "lg" },
  { href: ROUTES.valuation, label: fr.nav.links.valuation },
  { href: ROUTES.about, label: fr.site.links.about, from: "xl" },
  { href: ROUTES.contact, label: fr.site.links.contact, from: "lg" },
];

/**
 * Pages of the public site (DECISIONS 2026-10-19, « V2 finale »): in the
 * footer of every V2 page and in the mobile menu, after the TopNav links. Not
 * /contact: the legal links of the footer already end with « Contact » (the
 * email of Leenkey, L1-36).
 */
export const SITE_LINKS: readonly NavItem[] = [
  { href: ROUTES.concept, label: fr.site.links.concept },
  { href: ROUTES.pricing, label: fr.site.links.pricing },
  { href: ROUTES.faq, label: fr.site.links.faq },
  { href: ROUTES.about, label: fr.site.links.about },
];

/** The pages the TopNav leads to, those of its groups included. */
const TOP_NAV_PAGES = TOP_NAV_LINKS.flatMap((link) => link.items ?? [link]).map(
  (link) => link.href,
);

/** Links of the mobile menu of the public pages (G1): the TopNav, then the rest of the site. */
export const MENU_LINKS: readonly NavItem[] = [
  ...TOP_NAV_LINKS,
  ...SITE_LINKS.filter((link) => !TOP_NAV_PAGES.includes(link.href)),
];

const admin = fr.nav.admin;

/** Back office sidebar, in the order of AdminDesktop (/admin/messages comes with L1-34). */
export const ADMIN_NAV_ITEMS: readonly NavItem[] = [
  { href: ROUTES.admin, label: admin.dashboard, icon: "layout-grid", exact: true },
  { href: ROUTES.adminListings, label: admin.listings, icon: "listings" },
  { href: ROUTES.adminUsers, label: admin.users, icon: "users" },
  { href: ROUTES.adminCases, label: admin.cases, icon: "folder" },
  // L1-34: the conversations with the sellers of a paid plan (SPEC-V2 17).
  { href: ROUTES.adminMessages, label: admin.messages, icon: "message" },
  { href: ROUTES.adminOffers, label: admin.offers, icon: "file" },
  // The withdrawals to refund and their credit notes (DECISIONS.md 2026-11-25).
  { href: ROUTES.adminRefunds, label: admin.refunds, icon: "refund" },
  { href: ROUTES.adminReports, label: admin.reports, icon: "flag" },
  // The rules of the diagnostics, versioned (DECISIONS.md 2026-11-27).
  { href: ROUTES.adminDiagnostics, label: admin.diagnostics, icon: "clipboard-check" },
  { href: ROUTES.adminAssistant, label: admin.assistant, icon: "sparkles" },
];

const sidebar = fr.nav.sidebar;

/**
 * The column of a signed-in area from 1 024 px (Younes, DECISIONS.md
 * 2026-11-26): the pages of the space that already exist, then, under a
 * line, the way to the other side (as the tabs of the BottomNav, DECISIONS
 * 2026-10-19) and the account. Null for the back office, which has its own
 * sidebar. The visits and the offers have no page of their own: a buyer
 * finds them on their home, a seller on the page of the property.
 */
export function spaceSidebar(
  space: Space,
): { label: string; groups: readonly (readonly NavItem[])[] } | null {
  switch (space) {
    case "buyer":
      return {
        label: sidebar.buyerLabel,
        groups: [
          [
            { href: ROUTES.buyer, label: sidebar.overview, icon: "layout-grid", exact: true },
            { href: ROUTES.favourites, label: sidebar.favourites, icon: "heart" },
            { href: ROUTES.buyerAlerts, label: sidebar.alerts, icon: "bell" },
            { href: ROUTES.messages, label: tabs.messages, icon: "message" },
            { href: ROUTES.buyerProfile, label: sidebar.project, icon: "wallet" },
            { href: ROUTES.buyerDocuments, label: sidebar.documents, icon: "folder" },
          ],
          [
            { href: ROUTES.search, label: tabs.search, icon: "search" },
            { href: ROUTES.sell, label: tabs.sell, icon: "square-plus" },
            { href: ROUTES.account, label: fr.nav.menu.account, icon: "user" },
          ],
        ],
      };
    case "seller":
      // « Mon espace vendeur » (DECISIONS.md 2026-12-08): « Ma vente » and
      // « Dossier » are one page now; « Ma vente » of a property has its own
      // column (hasSpaceSidebar), its plan among its sections.
      return {
        label: sidebar.sellerLabel,
        groups: [
          [
            { href: ROUTES.seller, label: sidebar.sellerSpace, icon: "layout-grid" },
            { href: ROUTES.messages, label: tabs.messages, icon: "message" },
          ],
          [
            { href: ROUTES.search, label: tabs.buy, icon: "search" },
            { href: ROUTES.account, label: fr.nav.menu.account, icon: "user" },
          ],
        ],
      };
    case "admin":
      return null;
  }
}

/**
 * The messaging keeps the whole width (no column): its two panes continue on
 * the page of a conversation, which has another layout (G6).
 */
export function hasSpaceSidebar(path: string): boolean {
  return !matchesPath(path, ROUTES.messages) && !isSalePath(path);
}

/**
 * A page of « Ma vente », the space of one property (/vendeur/biens/[id] and
 * its sections, DECISIONS.md 2026-12-08): the column of the property takes
 * the place of the column of the space. Not the creation of a property.
 */
export function isSalePath(path: string): boolean {
  const segments = pathnameOf(path).split("/");
  return (
    matchesPath(path, ROUTES.sellerProperties) && segments.length >= 4 && segments[3] !== "nouveau"
  );
}

/** « Vendre mon bien »: the two ways to start a sale, signed in or not (DECISIONS 2026-10-26). */
export function sellCta(): { href: string; label: string } {
  return { href: ROUTES.sell, label: fr.nav.sellCta };
}

/** « Mon compte » when signed out: the login page, which comes back to `path`. */
export function signInLink(path: string): { href: string; label: string } {
  return { href: loginPath(path), label: fr.nav.signIn };
}

export const FAVOURITES_LINK = { href: ROUTES.favourites, label: fr.nav.favourites } as const;

/** Bell of a space: the sentence and the action of its empty panel, its settings (L1-22). */
export function notificationBell(space: Space): {
  emptyText: string;
  emptyAction?: { href: string; label: string };
  settingsHref: string;
} {
  const t = fr.nav.notifications;
  const empty = {
    seller: {
      emptyText: t.emptySeller,
      emptyAction: { href: ROUTES.seller, label: t.completeListing },
    },
    // DESIGN.md 10.7: an alert is created from a search (L3-06).
    buyer: {
      emptyText: t.emptyBuyer,
      emptyAction: { href: ROUTES.search, label: t.createAlert },
    },
    admin: {
      emptyText: t.emptyAdmin,
      emptyAction: { href: ROUTES.adminListingsToReview, label: t.reviewListings },
    },
  }[space];
  return { ...empty, settingsHref: ROUTES.notificationSettings };
}

/** Capital initial of the first name, for the avatar. */
export function accountInitial(firstName: string | null | undefined): string | null {
  const first = firstName?.trim().charAt(0);
  return first ? first.toLocaleUpperCase("fr-FR") : null;
}

/**
 * Account menu of a profile, without its sign-out action (a Server Action).
 * A client's space is the Cockpit, an admin's the back office (Younes,
 * 2026-10-28); the way back to the site is given by the back office itself
 * (app/(admin)/admin/layout.tsx),
 * not on the pages of the site. An admin who also sells or buys (a property
 * created, a seller written to) has their Cockpit too, after the back office
 * (L1-64).
 */
export function accountMenu(profile: { firstName: string | null; roles: readonly string[] }): {
  initial: string | null;
  homeHref: string;
  homeLabel: string;
  /** The Cockpit of an admin who also sells or buys. */
  cockpit?: { href: string; label: string };
  /** « Ma formule »: a seller's way to the plans of their properties. */
  plans?: { href: string; label: string };
  accountHref: string;
} {
  const admin = profile.roles.includes("admin");
  const clientRoles = profile.roles.filter((role) => role === "seller" || role === "buyer");
  return {
    initial: accountInitial(profile.firstName),
    homeHref: homePathForRoles(profile.roles),
    homeLabel: admin ? fr.nav.backOffice : fr.nav.menu.home,
    ...(admin && clientRoles.length > 0
      ? { cockpit: { href: homePathForRoles(clientRoles), label: fr.nav.menu.home } }
      : {}),
    ...(profile.roles.includes("seller")
      ? { plans: { href: ROUTES.plan, label: fr.nav.menu.plans } }
      : {}),
    accountHref: ROUTES.account,
  };
}
