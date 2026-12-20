// Leenkey's navigation (SPEC-V2 section 3, docs/DESIGN.md 10.6, DECISIONS
// 2026-10-17): which space a page belongs to, and the items of each bar. Plain
// data for the bars of components/shared, which know no route of the site.

import { loginPath } from "@/core/auth/next-path";
import { matchesPath, pathnameOf, type NavItem } from "@/components/shared/nav-items";
import { homePathForRoles } from "@/leenkey/auth/routes";
import { frNav } from "@/lib/i18n/sections/nav";
import { frSiteLinks } from "@/lib/i18n/sections/site/links";
import { ROUTES, VISITOR_ASSISTANT_DIALOG, type Space } from "./spaces";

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
  VISITOR_ASSISTANT_DIALOG,
} from "./spaces";

const tabs = fr.nav.tabs;

const MESSAGES_TAB: NavItem = { href: ROUTES.messages, label: tabs.messages, icon: "message" };
const ACCOUNT_TAB: NavItem = { href: ROUTES.account, label: tabs.account, icon: "user" };

const ADMIN_TABS: readonly NavItem[] = [
  { href: ROUTES.adminListings, label: tabs.listings, icon: "listings" },
  { href: ROUTES.adminCases, label: tabs.cases, icon: "folder" },
  { href: ROUTES.adminUsers, label: tabs.users, icon: "users" },
  { href: ROUTES.adminAssistant, label: tabs.assistant, icon: "sparkles" },
];

/**
 * Tabs of the BottomNav of a space (DESIGN.md 10.6). The space itself comes
 * first, « Mon espace » (Cédric, DECISIONS.md 2026-12-09: reached in one tap
 * from the messages too), « Ma vente » of each property under the seller's.
 * The seller buys too (DECISIONS 2026-10-19): « Acheter » opens the search. A
 * buyer has their visits (2026-12-09); their favourites are on « Mon espace
 * acquéreur », the seller side in the switcher of the spaces (SpaceSwitcher).
 * The assistant is a tab of every bar on a phone (Younes, DECISIONS.md
 * 2026-12-10): the page /assistant for an account, about the property of
 * « Ma vente » shown (`path`) for a seller, the buyer's own for a buyer; the
 * buyer's « Compte » leaves their bar for it (the account link of the page
 * headers, SpaceAccountLink). An account that holds neither space has no
 * assistant there (/assistant sends it away): its bar keeps « Compte ».
 * Signed out (the public pages, the search): the search, the assistant of
 * the site (a dialog of the page, not a link: VisitorAssistant), the two ways
 * to start a sale (/vendre, DECISIONS 2026-10-26); the favourites are on the
 * heart of each listing. With the roles of the account, « Mon espace » leads
 * to a space it holds: a seller who only sells, on the search, goes back to
 * « Mon espace vendeur » in one tap (the former « Vendre » tab), and the
 * other way round.
 */
export function bottomTabs(
  space: Space,
  signedIn = true,
  roles?: readonly string[],
  path?: string | null,
): readonly NavItem[] {
  const home = (own: ClientSpace) => {
    const held = roles ? clientSpaces(roles) : [];
    if (held.length === 0 || held.some((item) => item.space === own)) return SPACE_HOME[own];
    return held[0]?.href ?? SPACE_HOME[own];
  };
  // /assistant opens for an account that sells or buys (assistantPageContext).
  const assisted = !roles || clientSpaces(roles).length > 0;
  const assistant = (href: string): NavItem => ({
    href,
    label: tabs.assistant,
    icon: "sparkles",
    match: [ROUTES.assistant],
  });
  switch (space) {
    case "seller": {
      const property = saleProperty(path);
      return [
        { href: home("seller"), label: tabs.space, icon: "dashboard" },
        { href: ROUTES.search, label: tabs.buy, icon: "search" },
        ...(assisted
          ? [assistant(property ? `${ROUTES.assistant}?bien=${property}` : ROUTES.assistant)]
          : []),
        MESSAGES_TAB,
        ACCOUNT_TAB,
      ];
    }
    case "buyer":
      return signedIn
        ? [
            { href: home("buyer"), label: tabs.space, icon: "dashboard" },
            { href: ROUTES.search, label: tabs.search, icon: "search" },
            {
              href: ROUTES.buyerVisits,
              label: tabs.visits,
              icon: "calendar",
              match: [ROUTES.visit],
            },
            ...(assisted
              ? [assistant(ROUTES.buyerAssistant), MESSAGES_TAB]
              : [MESSAGES_TAB, ACCOUNT_TAB]),
          ]
        : [
            { href: ROUTES.search, label: tabs.search, icon: "search" },
            {
              // The dialog of the page; without one, the sign-in, then the
              // assistant of the account.
              href: ROUTES.assistant,
              label: tabs.assistant,
              icon: "sparkles",
              dialog: VISITOR_ASSISTANT_DIALOG,
            },
            { href: ROUTES.sell, label: tabs.sell, icon: "square-plus" },
            MESSAGES_TAB,
            ACCOUNT_TAB,
          ];
    case "admin":
      return ADMIN_TABS;
  }
}

/** The bar shows « Compte »; otherwise the headers of the pages do (SpaceAccountLink). */
export function barHasAccount(items: readonly NavItem[]): boolean {
  return items.some((item) => item.href === ROUTES.account);
}

/**
 * The property of « Ma vente » shown at `path` (/vendeur/biens/[id] and its
 * sections), null elsewhere: the assistant of the seller is asked about it.
 */
export function saleProperty(path: string | null | undefined): string | null {
  if (!path || !isSalePath(path)) return null;
  return pathnameOf(path).split("/")[3] ?? null;
}

type ClientSpace = Exclude<Space, "admin">;

const SPACE_HOME: Record<ClientSpace, string> = { seller: ROUTES.seller, buyer: ROUTES.buyer };

const CLIENT_SPACES: readonly { space: ClientSpace; href: string; label: string }[] = [
  { space: "seller", href: ROUTES.seller, label: fr.nav.spaces.seller },
  { space: "buyer", href: ROUTES.buyer, label: fr.nav.spaces.buyer },
];

/**
 * The client spaces an account holds (« Mon espace vendeur », « Mon espace
 * acquéreur »), the sale first as everywhere (spaceFor), from its roles.
 */
export function clientSpaces(
  roles: readonly string[],
): { space: ClientSpace; href: string; label: string }[] {
  return CLIENT_SPACES.filter(({ space }) => roles.includes(space)).map((item) => ({ ...item }));
}

/**
 * The switcher of the spaces (Cédric, DECISIONS.md 2026-12-09): in the column
 * of the space, the mobile header of the signed-in areas and the account
 * menu. Both spaces for an account that sells and buys; for one that holds a
 * single one, the other offered as « Je vends aussi » or « J'achète aussi »,
 * which leads to « Mes espaces » of « Mon compte » (the same action: « Ajouter
 * »). Null without a client role (an admin only).
 */
export function spaceSwitcher(roles: readonly string[]): {
  spaces: { space: ClientSpace; href: string; label: string }[];
  also?: { href: string; label: string };
} | null {
  const spaces = clientSpaces(roles);
  if (spaces.length === 0) return null;
  if (spaces.length > 1) return { spaces };
  const label = spaces[0]?.space === "seller" ? fr.nav.spaces.alsoBuyer : fr.nav.spaces.alsoSeller;
  return { spaces, also: { href: ROUTES.accountSpaces, label } };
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
 * sidebar. The space first, under its one name (Cédric, DECISIONS.md
 * 2026-12-09); the visits of a buyer have their page since then; the offers
 * of a buyer are on their home, those of a seller on the page of the property.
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
            { href: ROUTES.buyer, label: fr.nav.spaces.buyer, icon: "layout-grid", exact: true },
            { href: ROUTES.favourites, label: sidebar.favourites, icon: "heart" },
            {
              href: ROUTES.buyerVisits,
              label: sidebar.visits,
              icon: "calendar",
              match: [ROUTES.visit],
            },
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
            { href: ROUTES.seller, label: fr.nav.spaces.seller, icon: "layout-grid" },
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
 * Where the column of the space is shown: everywhere in the signed-in areas
 * but « Ma vente » (the column of its property) and the assistant (G6). The
 * messaging keeps it (Cédric, DECISIONS.md 2026-12-09: the way back to « Mon
 * espace » stays in view), from 1 280 px only, where its two panes still
 * have room beside it; below, the TopNav and its account menu lead back.
 */
export function spaceSidebarFrom(path: string): "lg" | "xl" | null {
  if (isSalePath(path) || matchesPath(path, ROUTES.assistant)) return null;
  return matchesPath(path, ROUTES.messages) ? "xl" : "lg";
}

/** The column of the space is on this page (at one width or the other). */
export function hasSpaceSidebar(path: string): boolean {
  return spaceSidebarFrom(path) !== null;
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
 * An admin's space is the back office (Younes, 2026-10-28), a client's
 * « Mon espace vendeur » or « Mon espace acquéreur » (Cédric, DECISIONS.md
 * 2026-12-09): an account that sells and buys has both, the sale first; one
 * that holds a single one is offered the other (« J'achète aussi », its
 * « Mes espaces » in « Mon compte »). The way back to the site is given by
 * the back office itself (app/(admin)/admin/layout.tsx), not on the pages of
 * the site. An admin who also sells or buys (a property created, a seller
 * written to) has those spaces too, after the back office (L1-64).
 */
export function accountMenu(profile: {
  firstName: string | null;
  roles: readonly string[];
  /** An account of the team before its mandatory two-factor setup (core/auth/session.ts). */
  mfaEnrollmentRequired?: boolean;
}): {
  initial: string | null;
  homeHref: string;
  homeLabel: string;
  /** The other spaces of the account, after its home. */
  spaces?: { href: string; label: string }[];
  /** A client with one space: the other one, to add (« Je vends aussi »). */
  also?: { href: string; label: string };
  /** « Ma formule »: a seller's way to the plans of their properties. */
  plans?: { href: string; label: string };
  accountHref: string;
} {
  // An admin who has not set the mandatory two-factor authentication up yet
  // has no admin role in the session (DECISIONS.md 2026-12-18): the back
  // office stays in the menu, and opening it leads to the setup (requireAdmin).
  const admin = profile.roles.includes("admin") || profile.mfaEnrollmentRequired === true;
  const switcher = spaceSwitcher(profile.roles);
  const owned = (switcher?.spaces ?? []).map(({ href, label }) => ({ href, label }));
  // Without a role of its own, the buyer space (spaceFor): every account may buy.
  const [home, ...others] = admin
    ? [
        {
          href: profile.mfaEnrollmentRequired ? ROUTES.admin : homePathForRoles(profile.roles),
          label: fr.nav.backOffice,
        },
        ...owned,
      ]
    : owned.length > 0
      ? owned
      : [{ href: ROUTES.buyer, label: fr.nav.spaces.buyer }];
  return {
    initial: accountInitial(profile.firstName),
    homeHref: home?.href ?? ROUTES.buyer,
    homeLabel: home?.label ?? fr.nav.spaces.buyer,
    ...(others.length > 0 ? { spaces: others } : {}),
    ...(!admin && switcher?.also ? { also: switcher.also } : {}),
    ...(profile.roles.includes("seller")
      ? { plans: { href: ROUTES.plan, label: fr.nav.menu.plans } }
      : {}),
    accountHref: ROUTES.account,
  };
}
