import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  currentHref,
  matchesPath,
  NAV_ICONS,
  pathnameOf,
  type NavItem,
} from "@/components/shared/nav-items";
import {
  accountInitial,
  accountMenu,
  ADMIN_NAV_ITEMS,
  barHasAccount,
  allowedSpace,
  bottomTabs,
  clientSpaces,
  FAVOURITES_LINK,
  followSpace,
  MENU_LINKS,
  notificationBell,
  ownSpace,
  pageSpace,
  ROUTES,
  sellCta,
  signInLink,
  SITE_LINKS,
  spaceFor,
  spaceSidebar,
  spaceSidebarFrom,
  spaceSwitcher,
  hasSpaceSidebar,
  isSalePath,
  saleProperty,
  TOP_NAV_LINKS,
  type Space,
  VISITOR_ASSISTANT_DIALOG,
} from "@/leenkey/navigation/config";
import { fr } from "@/lib/i18n/fr";
import { adminListingsHref } from "@/lib/validations/admin";

// L1-10: navigation shells (docs/DESIGN.md 10.6, DECISIONS 2026-10-17).

const SPACES: Space[] = ["seller", "buyer", "admin"];

const summary = (items: readonly NavItem[]) =>
  items.map(({ href, label, icon }) => ({ href, label, icon }));

describe("spaceFor", () => {
  it("reads the space of a page from its path", () => {
    expect(spaceFor("/admin", ["admin"])).toBe("admin");
    expect(spaceFor("/admin/annonces", ["admin", "seller"])).toBe("admin");
    expect(spaceFor("/vendeur", ["seller"])).toBe("seller");
    expect(spaceFor("/vendeur/dossier", ["seller", "buyer"])).toBe("seller");
    expect(spaceFor("/acquereur", ["seller", "buyer"])).toBe("buyer");
    expect(spaceFor("/acquereur/favoris", ["seller"])).toBe("buyer");
    expect(spaceFor("/acheter", [])).toBe("buyer");
    expect(spaceFor("/acheter?ville=savigny-sur-orge&rayon=5", ["seller"])).toBe("buyer");
  });

  it("gives the shared pages the space of the account's roles", () => {
    for (const path of ["/messages", "/messages/42", "/compte", "/assistant"]) {
      expect(spaceFor(path, ["seller"]), path).toBe("seller");
      expect(spaceFor(path, ["buyer"]), path).toBe("buyer");
      // A seller who also buys: the sale comes first.
      expect(spaceFor(path, ["buyer", "seller"]), path).toBe("seller");
      expect(spaceFor(path, ["admin"]), path).toBe("admin");
      expect(spaceFor(path, ["admin", "buyer"]), path).toBe("buyer");
      expect(spaceFor(path, ["admin", "seller"]), path).toBe("seller");
      expect(spaceFor(path, []), path).toBe("buyer");
    }
  });

  // The back office is a 404 for an account without the admin role.
  it("never gives the back office to an account without the admin role", () => {
    expect(spaceFor("/admin", ["seller"])).toBe("seller");
    expect(spaceFor("/admin/annonces", ["buyer"])).toBe("buyer");
    expect(spaceFor("/admin/annonces", ["buyer", "seller"])).toBe("seller");
    expect(spaceFor("/admin", [])).toBe("buyer");
  });

  it("cuts paths on segments only", () => {
    expect(spaceFor("/administration", ["seller"])).toBe("seller");
    expect(spaceFor("/vendeurs", ["buyer"])).toBe("buyer");
    expect(spaceFor("/acheteur", ["seller"])).toBe("seller");
    expect(spaceFor("/vendeur/", ["buyer"])).toBe("seller");
  });
});

describe("followSpace (client navigation, SpaceProvider)", () => {
  it("takes the space of a page that has one", () => {
    expect(ownSpace("/vendeur/dossier")).toBe("seller");
    expect(ownSpace("/acheter?ville=savigny-sur-orge")).toBe("buyer");
    expect(followSpace("seller", "/acquereur/favoris")).toBe("buyer");
    expect(followSpace("buyer", "/vendeur")).toBe("seller");
    expect(followSpace("seller", "/admin/annonces")).toBe("admin");
  });

  it("keeps the previous space on the pages without one, listings included", () => {
    for (const path of [
      "/messages",
      "/messages/42",
      "/compte",
      "/assistant",
      "/annonce/x-lk0001",
    ]) {
      expect(ownSpace(path), path).toBeNull();
      for (const space of SPACES) expect(followSpace(space, path), path).toBe(space);
      // Opened first: no space yet, the roles decide (spaceFor).
      expect(followSpace(null, path), path).toBeNull();
    }
    // The search belongs to the buyer area: a seller who goes from it to the
    // messages keeps the buyer tabs.
    expect(followSpace(followSpace("seller", "/acheter"), "/messages")).toBe("buyer");
  });
});

describe("allowedSpace (useSpace)", () => {
  it("drops the back office for an account without the admin role", () => {
    expect(allowedSpace("admin", ["admin"])).toBe("admin");
    expect(allowedSpace("admin", ["admin", "seller"])).toBe("admin");
    expect(allowedSpace("admin", ["seller"])).toBeNull();
    expect(allowedSpace("admin", ["buyer", "seller"])).toBeNull();
    expect(allowedSpace("admin", [])).toBeNull();
    expect(allowedSpace(null, ["admin"])).toBeNull();
  });

  it("keeps the seller and buyer areas, open to every account", () => {
    for (const roles of [["seller"], ["buyer"], ["admin"], []]) {
      expect(allowedSpace("seller", roles)).toBe("seller");
      expect(allowedSpace("buyer", roles)).toBe("buyer");
    }
  });

  // seller_a opens /admin (a 404), then goes home: the provider keeps the
  // back office, the page takes the space of the account's roles (useSpace).
  it("after the 404 of the back office, the space of the account's roles", () => {
    const last = followSpace(followSpace("seller", "/admin"), "/");
    expect(last).toBe("admin");
    expect(pageSpace(last, "/", ["seller"])).toBe("seller");
    expect(pageSpace(followSpace(last, "/compte"), "/compte", ["buyer"])).toBe("buyer");
  });
});

describe("pageSpace (useSpace)", () => {
  it("keeps the back office for an admin on a page without a space of its own", () => {
    const last = followSpace(null, "/admin");
    expect(pageSpace(followSpace(last, "/compte"), "/compte", ["admin"])).toBe("admin");
    expect(pageSpace(followSpace(last, "/compte"), "/compte", ["admin", "seller"])).toBe("admin");
  });

  it("keeps the last space visited, otherwise the one of the page and of the roles", () => {
    expect(pageSpace("buyer", "/messages", ["seller"])).toBe("buyer");
    expect(pageSpace(null, "/messages", ["seller"])).toBe("seller");
    expect(pageSpace(null, "/admin", ["seller"])).toBe("seller");
    expect(pageSpace(null, "/admin", ["admin"])).toBe("admin");
  });
});

describe("column of a signed-in area (DECISIONS.md 2026-11-26)", () => {
  const links = (space: Space) =>
    spaceSidebar(space)?.groups.map((group) => group.map((item) => [item.label, item.href]));

  it("buyer: « Mon espace acquéreur », its pages (« Mes visites »), then the other side and the account", () => {
    expect(spaceSidebar("buyer")?.label).toBe("Navigation de l'espace acquéreur");
    // One name per space, « Mes visites » added (Cédric, DECISIONS.md 2026-12-09).
    expect(links("buyer")).toEqual([
      [
        ["Mon espace acquéreur", "/acquereur"],
        ["Mes favoris", "/acquereur/favoris"],
        ["Mes visites", "/acquereur/visites"],
        ["Mes alertes", "/acquereur/alertes"],
        ["Messages", "/messages"],
        ["Mon projet d'achat", "/acquereur/profil"],
        ["Documents partagés", "/acquereur/documents"],
      ],
      [
        ["Chercher", "/acheter"],
        ["Vendre", "/vendre"],
        ["Mon compte", "/compte"],
      ],
    ]);
  });

  it("seller: « Mon espace vendeur », the messages, then the other side and the account", () => {
    // « Ma vente » and « Dossier » are one page (DECISIONS.md 2026-12-08); the
    // plan of a property is a section of its « Ma vente ».
    expect(spaceSidebar("seller")?.label).toBe("Navigation de l'espace vendeur");
    expect(links("seller")).toEqual([
      [
        ["Mon espace vendeur", "/vendeur"],
        ["Messages", "/messages"],
      ],
      [
        ["Acheter", "/acheter"],
        ["Mon compte", "/compte"],
      ],
    ]);
  });

  it("none in the back office, which has its own sidebar", () => {
    expect(spaceSidebar("admin")).toBeNull();
  });

  it("the current item: the home on itself only, « Mon espace vendeur » under /vendeur", () => {
    const buyer = spaceSidebar("buyer")?.groups.flat() ?? [];
    expect(currentHref("/acquereur", buyer)).toBe("/acquereur");
    expect(currentHref("/acquereur/alertes", buyer)).toBe("/acquereur/alertes");
    expect(currentHref("/compte/notifications", buyer)).toBe("/compte");
    // A visit is under « Mes visites ».
    expect(currentHref("/acquereur/visites", buyer)).toBe("/acquereur/visites");
    expect(currentHref("/visites/5eed1000-0000-4000-8000-000000000001", buyer)).toBe(
      "/acquereur/visites",
    );
    expect(currentHref("/offres/abc", buyer)).toBeNull();
    const seller = spaceSidebar("seller")?.groups.flat() ?? [];
    expect(currentHref("/vendeur?bien=abc", seller)).toBe("/vendeur");
    expect(currentHref("/vendeur/biens/abc/etapes", seller)).toBe("/vendeur");
  });

  it("on the messaging from 1 280 px, the way back to « Mon espace » (DECISIONS.md 2026-12-09)", () => {
    expect(spaceSidebarFrom("/messages")).toBe("xl");
    expect(spaceSidebarFrom("/messages/5eed1000-0000-4000-8000-000000000001")).toBe("xl");
    expect(spaceSidebarFrom("/messages/nouveau?annonce=x")).toBe("xl");
    expect(hasSpaceSidebar("/messages")).toBe(true);
    expect(spaceSidebarFrom("/acquereur/favoris")).toBe("lg");
    expect(spaceSidebarFrom("/acquereur/visites")).toBe("lg");
    expect(spaceSidebarFrom("/compte")).toBe("lg");
    expect(spaceSidebarFrom("/vendeur")).toBe("lg");
  });

  it("not on the assistant, which keeps the whole width (G6)", () => {
    expect(spaceSidebarFrom("/assistant")).toBeNull();
    expect(hasSpaceSidebar("/assistant?bien=x")).toBe(false);
  });

  it("not in « Ma vente », which has the column of its property (DECISIONS.md 2026-12-08)", () => {
    const id = "5eed1000-0000-4000-8000-000000000001";
    expect(hasSpaceSidebar("/vendeur")).toBe(true);
    expect(hasSpaceSidebar(`/vendeur/biens/${id}`)).toBe(false);
    expect(hasSpaceSidebar(`/vendeur/biens/${id}/visites`)).toBe(false);
    expect(spaceSidebarFrom(`/vendeur/biens/${id}/documents`)).toBeNull();
    expect(isSalePath(`/vendeur/biens/${id}/photos?modifie=1`)).toBe(true);
    // Not the creation of a property, nor the list.
    expect(isSalePath("/vendeur/biens/nouveau")).toBe(false);
    expect(isSalePath("/vendeur/biens")).toBe(false);
    expect(isSalePath("/vendeur")).toBe(false);
    expect(isSalePath("/vendeurs/biens/x")).toBe(false);
  });
});

describe("bottom tabs (DESIGN.md 10.6)", () => {
  // « Mon espace » first, one tap from the messages too (Cédric, DECISIONS.md 2026-12-09).
  it("seller: Mon espace, Acheter, Assistant, Messages, Compte", () => {
    expect(summary(bottomTabs("seller"))).toEqual([
      { href: "/vendeur", label: "Mon espace", icon: "dashboard" },
      { href: "/acheter", label: "Acheter", icon: "search" },
      { href: "/assistant", label: "Assistant", icon: "sparkles" },
      { href: "/messages", label: "Messages", icon: "message" },
      { href: "/compte", label: "Compte", icon: "user" },
    ]);
  });

  // The assistant takes « Compte », in the headers of the pages (Younes, DECISIONS.md 2026-12-10).
  it("buyer: Mon espace, Chercher, Visites, Assistant, Messages", () => {
    expect(summary(bottomTabs("buyer"))).toEqual([
      { href: "/acquereur", label: "Mon espace", icon: "dashboard" },
      { href: "/acheter", label: "Chercher", icon: "search" },
      { href: "/acquereur/visites", label: "Visites", icon: "calendar" },
      { href: "/assistant?contexte=acquereur", label: "Assistant", icon: "sparkles" },
      { href: "/messages", label: "Messages", icon: "message" },
    ]);
    expect(barHasAccount(bottomTabs("buyer"))).toBe(false);
    expect(barHasAccount(bottomTabs("seller"))).toBe(true);
    expect(barHasAccount(bottomTabs("buyer", false))).toBe(true);
  });

  it("signed out: Chercher, Assistant (the dialog of the page), Vendre, Messages, Compte", () => {
    expect(bottomTabs("seller")[1]).toMatchObject({ href: "/acheter", label: "Acheter" });
    // The two ways to start a sale (DECISIONS 2026-10-26); the favourites on the heart of a listing.
    expect(summary(bottomTabs("buyer", false))).toEqual([
      { href: "/acheter", label: "Chercher", icon: "search" },
      { href: "/assistant", label: "Assistant", icon: "sparkles" },
      { href: "/vendre", label: "Vendre", icon: "square-plus" },
      { href: "/messages", label: "Messages", icon: "message" },
      { href: "/compte", label: "Compte", icon: "user" },
    ]);
    const visitor = bottomTabs("buyer", false);
    expect(visitor[1]?.dialog).toBe(VISITOR_ASSISTANT_DIALOG);
    // Only the visitor's tab opens a dialog; an account goes to the page /assistant.
    for (const tabs of [bottomTabs("seller"), bottomTabs("buyer"), bottomTabs("admin")]) {
      expect(tabs.some((tab) => tab.dialog)).toBe(false);
    }
    // A tab that opens a dialog is never the current one.
    expect(currentHref("/assistant", visitor)).toBeNull();
    // Messages ends every client bar, before « Compte » where it is.
    for (const tabs of [bottomTabs("seller"), bottomTabs("buyer", false)]) {
      expect(tabs.slice(-2).map((tab) => tab.label)).toEqual(["Messages", "Compte"]);
    }
    expect(bottomTabs("buyer").at(-1)?.label).toBe("Messages");
  });

  it("the assistant of a seller is asked about the property of « Ma vente » shown", () => {
    const id = "5eed0000-0000-4000-8000-000000000001";
    const assistant = (path?: string) => bottomTabs("seller", true, ["seller"], path)[2]?.href;
    expect(assistant(`/vendeur/biens/${id}`)).toBe(`/assistant?bien=${id}`);
    expect(assistant(`/vendeur/biens/${id}/offres`)).toBe(`/assistant?bien=${id}`);
    expect(assistant("/vendeur")).toBe("/assistant");
    expect(assistant("/vendeur/biens/nouveau")).toBe("/assistant");
    expect(assistant()).toBe("/assistant");
    expect(saleProperty(`/vendeur/biens/${id}/visites?x=1`)).toBe(id);
    expect(saleProperty("/acheter")).toBeNull();
    // Current on the page of the assistant, whatever its context.
    const tabs = bottomTabs("seller", true, ["seller"], `/vendeur/biens/${id}`);
    expect(currentHref(`/assistant?bien=${id}`, tabs)).toBe(`/assistant?bien=${id}`);
    expect(currentHref("/assistant", bottomTabs("buyer"))).toBe("/assistant?contexte=acquereur");
  });

  it("no assistant tab for an account that holds neither space (/assistant sends it away)", () => {
    expect(bottomTabs("buyer", true, ["admin"]).map((tab) => tab.label)).toEqual([
      "Mon espace",
      "Chercher",
      "Visites",
      "Messages",
      "Compte",
    ]);
    expect(bottomTabs("seller", true, []).map((tab) => tab.label)).toEqual([
      "Mon espace",
      "Acheter",
      "Messages",
      "Compte",
    ]);
    expect(bottomTabs("buyer", true, ["seller"]).map((tab) => tab.label)).toContain("Assistant");
  });

  it("« Mon espace » leads to a space the account holds (the former « Vendre » of a seller)", () => {
    // A seller who only sells, on the search (buyer tabs): back to the sale in one tap.
    expect(bottomTabs("buyer", true, ["seller"])[0]?.href).toBe("/vendeur");
    expect(bottomTabs("seller", true, ["buyer"])[0]?.href).toBe("/acquereur");
    // The space of the bar when the account holds it, or holds none.
    for (const roles of [["seller", "buyer"], ["buyer"], [], ["admin"]]) {
      expect(bottomTabs("buyer", true, roles)[0]?.href, roles.join()).toBe("/acquereur");
    }
    expect(bottomTabs("seller", true, ["seller", "buyer"])[0]?.href).toBe("/vendeur");
    expect(bottomTabs("seller", true, ["admin", "seller"])[0]?.href).toBe("/vendeur");
  });

  it("« Mon espace » is current under its space, « Visites » on a visit", () => {
    const buyer = bottomTabs("buyer");
    expect(currentHref("/acquereur", buyer)).toBe("/acquereur");
    expect(currentHref("/acquereur/favoris", buyer)).toBe("/acquereur");
    expect(currentHref("/acquereur/visites", buyer)).toBe("/acquereur/visites");
    expect(currentHref("/visites/5eed1000-0000-4000-8000-000000000001", buyer)).toBe(
      "/acquereur/visites",
    );
    expect(currentHref("/messages/42", buyer)).toBe("/messages");
  });

  it("admin: Annonces, Dossiers, Utilisateurs, Assistant", () => {
    expect(summary(bottomTabs("admin"))).toEqual([
      { href: "/admin/annonces", label: "Annonces", icon: "listings" },
      { href: "/admin/dossiers", label: "Dossiers", icon: "folder" },
      { href: "/admin/utilisateurs", label: "Utilisateurs", icon: "users" },
      { href: "/admin/assistant", label: "Assistant", icon: "sparkles" },
    ]);
  });

  it("five tabs for the seller and the buyer, four in the back office, a known icon each", () => {
    expect(bottomTabs("seller")).toHaveLength(5);
    expect(bottomTabs("buyer")).toHaveLength(5);
    expect(bottomTabs("admin")).toHaveLength(4);
    for (const tabs of [...SPACES.map((space) => bottomTabs(space)), bottomTabs("buyer", false)]) {
      for (const tab of tabs) expect(NAV_ICONS).toContain(tab.icon);
    }
  });
});

describe("TopNav", () => {
  it("links: Acheter, Vendre (its two ways), Tarifs, Valoriser mon bien, Qui sommes-nous, Contact; no Guides", () => {
    expect(TOP_NAV_LINKS.map(({ href, label, from }) => ({ href, label, from }))).toEqual([
      { href: "/acheter", label: "Acheter", from: undefined },
      { href: "/vendre", label: "Vendre", from: undefined },
      // Where the bar has room for them (DESIGN.md 10.6).
      { href: "/tarifs", label: "Tarifs", from: "lg" },
      { href: "/estimer", label: "Valoriser mon bien", from: undefined },
      { href: "/qui-sommes-nous", label: "Qui sommes-nous", from: "xl" },
      { href: "/contact", label: "Contact", from: "lg" },
    ]);
  });

  it("no group in the bar: /investir left the menus (Cédric, DECISIONS 2026-11-20)", () => {
    expect(TOP_NAV_LINKS.filter((link) => link.items)).toHaveLength(0);
    expect(TOP_NAV_LINKS.some((link) => link.href === "/investir")).toBe(false);
    expect(SITE_LINKS.some((link) => link.href === "/investir")).toBe(false);
  });

  it("pages of the site: in the footer, and in the mobile menu after the TopNav", () => {
    expect(SITE_LINKS.map((link) => link.label)).toEqual([
      "Concept",
      "Tarifs",
      "FAQ",
      "Qui sommes-nous",
    ]);
    expect(MENU_LINKS.map((link) => link.label)).toEqual([
      "Acheter",
      "Vendre",
      "Tarifs",
      "Valoriser mon bien",
      "Qui sommes-nous",
      "Contact",
      "Concept",
      "FAQ",
    ]);
    // Each page once, those of the group included; every page of the footer.
    const pages = MENU_LINKS.flatMap((link) => link.items ?? [link]).map((link) => link.href);
    expect(new Set(pages).size).toBe(pages.length);
    for (const link of SITE_LINKS) expect(pages).toContain(link.href);
  });

  it("never says « estimer » nor « estimation » (CLAUDE.md section 16)", () => {
    const labels = [
      ...TOP_NAV_LINKS,
      ...TOP_NAV_LINKS.flatMap((link) => link.items ?? []),
      ...ADMIN_NAV_ITEMS,
      ...SPACES.flatMap((space) => bottomTabs(space)),
    ].map((item) => item.label);
    for (const label of labels) expect(label).not.toMatch(/estim/i);
  });

  it("« Vendre mon bien »: the two ways to start a sale, signed in or not", () => {
    expect(sellCta()).toEqual({ href: "/vendre", label: "Vendre mon bien" });
  });

  it("« Mon compte » signed out comes back to the page, its filters included", () => {
    expect(signInLink("/acheter")).toEqual({
      href: "/connexion?next=%2Facheter",
      label: "Mon compte",
    });
    expect(signInLink("/acheter?ville=savigny-sur-orge&rayon=5").href).toBe(
      "/connexion?next=%2Facheter%3Fville%3Dsavigny-sur-orge%26rayon%3D5",
    );
    // Never back to a page outside the site.
    expect(signInLink("//evil.example").href).toBe("/connexion");
  });

  it("favourites lead to the buyer's list", () => {
    expect(FAVOURITES_LINK).toEqual({ href: "/acquereur/favoris", label: "Favoris" });
  });
});

describe("back office sidebar", () => {
  it("follows the order of AdminDesktop", () => {
    expect(summary(ADMIN_NAV_ITEMS)).toEqual([
      { href: "/admin", label: "Tableau de bord", icon: "layout-grid" },
      { href: "/admin/annonces", label: "Annonces", icon: "listings" },
      { href: "/admin/utilisateurs", label: "Utilisateurs", icon: "users" },
      { href: "/admin/dossiers", label: "Dossiers", icon: "folder" },
      { href: "/admin/messages", label: "Messages", icon: "message" },
      { href: "/admin/offres", label: "Offres", icon: "file" },
      { href: "/admin/remboursements", label: "Remboursements", icon: "refund" },
      { href: "/admin/signalements", label: "Signalements", icon: "flag" },
      { href: "/admin/diagnostics", label: "Diagnostics", icon: "clipboard-check" },
      { href: "/admin/assistant", label: "Assistant", icon: "sparkles" },
    ]);
  });

  it("shows no counter before the back office data (L1-19, L1-30)", () => {
    for (const item of ADMIN_NAV_ITEMS) expect(item.count).toBeUndefined();
  });
});

describe("current item: longest prefix of the path", () => {
  it("the tab of a sub-page, the deeper tab when two match", () => {
    const seller = bottomTabs("seller");
    expect(currentHref("/vendeur", seller)).toBe("/vendeur");
    // « Ma vente » of a property is under « Mes ventes » (DECISIONS.md 2026-12-08).
    expect(currentHref("/vendeur/biens/5eed1000-0000-4000-8000-000000000001", seller)).toBe(
      "/vendeur",
    );
    expect(currentHref("/vendeur/biens/5eed1000-0000-4000-8000-000000000001/photos", seller)).toBe(
      "/vendeur",
    );
    expect(currentHref("/vendeur/dossier", seller)).toBe("/vendeur");
    expect(currentHref("/messages/123", seller)).toBe("/messages");
    expect(currentHref("/compte", seller)).toBe("/compte");
  });

  it("no tab for a page outside the bar", () => {
    expect(currentHref("/vendeurs", bottomTabs("seller"))).toBeNull();
    expect(currentHref("/acquereurs", bottomTabs("buyer"))).toBeNull();
    expect(currentHref("/offres/abc", bottomTabs("buyer"))).toBeNull();
    expect(currentHref("/admin", bottomTabs("admin"))).toBeNull();
    expect(currentHref(null, bottomTabs("buyer"))).toBeNull();
    expect(currentHref("", bottomTabs("buyer"))).toBeNull();
  });

  it("ignores the query, the hash and a trailing slash", () => {
    const buyer = bottomTabs("buyer");
    expect(currentHref("/acheter?ville=epinay-sur-orge", buyer)).toBe("/acheter");
    expect(currentHref("/acquereur/visites/#liste", buyer)).toBe("/acquereur/visites");
  });

  it("back office: the dashboard only on /admin itself", () => {
    expect(currentHref("/admin", ADMIN_NAV_ITEMS)).toBe("/admin");
    expect(currentHref("/admin/annonces", ADMIN_NAV_ITEMS)).toBe("/admin/annonces");
    expect(currentHref("/admin/annonces/7f3c", ADMIN_NAV_ITEMS)).toBe("/admin/annonces");
    // L1-34: the messages of the clients, and one of their conversations.
    expect(currentHref("/admin/messages", ADMIN_NAV_ITEMS)).toBe("/admin/messages");
    expect(currentHref("/admin/messages/7f3c", ADMIN_NAV_ITEMS)).toBe("/admin/messages");
    // A page without an item lights none.
    expect(currentHref("/admin/inconnue", ADMIN_NAV_ITEMS)).toBeNull();
  });

  it("TopNav: « Acheter » on the search and on a listing, « Vendre » on its page only", () => {
    expect(currentHref("/acheter", TOP_NAV_LINKS)).toBe("/acheter");
    expect(currentHref("/annonce/maison-5-pieces-lk0002", TOP_NAV_LINKS)).toBe("/acheter");
    expect(currentHref("/vendre", TOP_NAV_LINKS)).toBe("/vendre");
    expect(currentHref("/", TOP_NAV_LINKS)).toBeNull();
    expect(currentHref("/estimer", TOP_NAV_LINKS)).toBe("/estimer");
    expect(currentHref("/vendeur", TOP_NAV_LINKS)).toBeNull();
    expect(currentHref("/annonces", TOP_NAV_LINKS)).toBeNull();
  });

  it("TopNav: « Qui sommes-nous » on its page; /investir is no longer in the bar", () => {
    expect(currentHref("/qui-sommes-nous", TOP_NAV_LINKS)).toBe("/qui-sommes-nous");
    expect(currentHref("/investir", TOP_NAV_LINKS)).toBeNull();
    expect(currentHref("/concept", TOP_NAV_LINKS)).toBeNull();
  });

  it("a group is current on the pages of its links and their sub-pages, without a match of its own", () => {
    const group: NavItem = {
      href: "/a",
      label: "A",
      items: [
        { href: "/a", label: "A" },
        { href: "/b", label: "B" },
        { href: "/c", label: "C", match: ["/d"] },
      ],
    };
    expect(currentHref("/b", [group])).toBe("/a");
    expect(currentHref("/c/x", [group])).toBe("/a");
    expect(currentHref("/d", [group])).toBe("/a");
    expect(currentHref("/e", [group])).toBeNull();
  });
});

describe("path helpers", () => {
  it("pathnameOf keeps the path alone", () => {
    expect(pathnameOf("/acheter?ville=x#y")).toBe("/acheter");
    expect(pathnameOf("/vendeur/")).toBe("/vendeur");
    expect(pathnameOf("/")).toBe("/");
    expect(pathnameOf("")).toBe("/");
    expect(pathnameOf("?a=1")).toBe("/");
  });

  it("matchesPath cuts on segments, « / » covers itself only", () => {
    expect(matchesPath("/admin/annonces", "/admin")).toBe(true);
    expect(matchesPath("/admin", "/admin")).toBe(true);
    expect(matchesPath("/administration", "/admin")).toBe(false);
    expect(matchesPath("/acheter", "/")).toBe(false);
    expect(matchesPath("/", "/")).toBe(true);
  });
});

describe("bell and account menu", () => {
  it("the empty panel speaks to its space, the gear leads to the preferences (L1-22)", () => {
    expect(notificationBell("seller")).toEqual({
      emptyText: fr.nav.notifications.emptySeller,
      // « Compléter mon annonce » (DESIGN.md 10.7, L1-14): « Mon espace vendeur ».
      emptyAction: { href: "/vendeur", label: "Compléter mon annonce" },
      settingsHref: "/compte/notifications",
    });
    // « Créer une alerte » (DESIGN.md 10.7, L3-06): an alert is created from a search.
    expect(notificationBell("buyer").emptyAction).toEqual({
      href: "/acheter",
      label: "Créer une alerte",
    });
    expect(notificationBell("buyer").emptyText).toBe(fr.nav.notifications.emptyBuyer);
    expect(notificationBell("admin")).toEqual({
      emptyText: fr.nav.notifications.emptyAdmin,
      emptyAction: {
        href: "/admin/annonces?statut=a-valider",
        label: "Voir les annonces à valider",
      },
      settingsHref: "/compte/notifications",
    });
    // The same address as the filter of the back office.
    expect(ROUTES.adminListingsToReview).toBe(adminListingsHref({ status: "pending" }));
  });

  it("the avatar shows the capital initial of the first name", () => {
    expect(accountInitial("alice")).toBe("A");
    expect(accountInitial("Élodie")).toBe("É");
    expect(accountInitial("  chloé ")).toBe("C");
    expect(accountInitial("")).toBeNull();
    expect(accountInitial("   ")).toBeNull();
    expect(accountInitial(null)).toBeNull();
  });

  it("the space of a client is named after its role, an admin's is the back office", () => {
    // « Mon espace vendeur », « Mon espace acquéreur », never « Cockpit »
    // (Cédric, DECISIONS.md 2026-12-09); the back office for an admin
    // (Younes, 2026-10-28). « Voir le site » is added by the back office
    // only (app/(admin)/admin/layout.tsx).
    expect(accountMenu({ firstName: "Cédric", roles: ["admin"] })).toEqual({
      initial: "C",
      homeHref: "/admin",
      homeLabel: "Back office",
      accountHref: "/compte",
    });
    // Before the mandatory two-factor setup, the session has no admin role
    // (DECISIONS.md 2026-12-18): the back office stays in the menu.
    expect(
      accountMenu({ firstName: "Cédric", roles: [], mfaEnrollmentRequired: true }),
    ).toMatchObject({ homeHref: "/admin", homeLabel: "Back office" });
    expect(accountMenu({ firstName: "Alice", roles: ["seller"] })).toEqual({
      initial: "A",
      homeHref: "/vendeur",
      homeLabel: "Mon espace vendeur",
      // The other space, added from « Mon compte » (the same action as there).
      also: { href: "/compte#compte-espaces", label: "J'achète aussi" },
      plans: { href: "/vendeur/formule", label: "Ma formule" },
      accountHref: "/compte",
    });
    expect(accountMenu({ firstName: "Chloé", roles: ["buyer"] })).toEqual({
      initial: "C",
      homeHref: "/acquereur",
      homeLabel: "Mon espace acquéreur",
      also: { href: "/compte#compte-espaces", label: "Je vends aussi" },
      accountHref: "/compte",
    });
    // « Ma formule » for a seller only.
    expect(accountMenu({ firstName: "Chloé", roles: ["buyer"] })).not.toHaveProperty("plans");
    expect(accountMenu({ firstName: "Cédric", roles: ["admin"] })).not.toHaveProperty("spaces");
    // Without a role, the buyer space (spaceFor).
    expect(accountMenu({ firstName: null, roles: [] })).toMatchObject({
      homeHref: "/acquereur",
      homeLabel: "Mon espace acquéreur",
    });
    for (const roles of [["seller"], ["buyer"], ["seller", "buyer"], ["admin", "seller"]]) {
      const menu = accountMenu({ firstName: null, roles });
      const labels = [menu.homeLabel, ...(menu.spaces ?? []).map((space) => space.label)];
      expect(labels.join(" ")).not.toMatch(/cockpit/i);
    }
  });

  it("an account that sells and buys has both spaces, the sale first (switcher)", () => {
    expect(accountMenu({ firstName: null, roles: ["buyer", "seller"] })).toEqual({
      initial: null,
      homeHref: "/vendeur",
      homeLabel: "Mon espace vendeur",
      spaces: [{ href: "/acquereur", label: "Mon espace acquéreur" }],
      plans: { href: "/vendeur/formule", label: "Ma formule" },
      accountHref: "/compte",
    });
  });

  it("an admin who also sells or buys has those spaces after the back office (L1-64)", () => {
    expect(accountMenu({ firstName: "Younes", roles: ["admin", "seller"] })).toEqual({
      initial: "Y",
      homeHref: "/admin",
      homeLabel: "Back office",
      spaces: [{ href: "/vendeur", label: "Mon espace vendeur" }],
      plans: { href: "/vendeur/formule", label: "Ma formule" },
      accountHref: "/compte",
    });
    expect(accountMenu({ firstName: "Younes", roles: ["buyer", "admin"] }).spaces).toEqual([
      { href: "/acquereur", label: "Mon espace acquéreur" },
    ]);
    expect(
      accountMenu({ firstName: "Younes", roles: ["admin", "buyer", "seller"] }).spaces,
    ).toEqual([
      { href: "/vendeur", label: "Mon espace vendeur" },
      { href: "/acquereur", label: "Mon espace acquéreur" },
    ]);
    // An admin is never offered a client role to add.
    expect(accountMenu({ firstName: "Younes", roles: ["admin", "seller"] })).not.toHaveProperty(
      "also",
    );
  });
});

describe("switcher of the spaces (Cédric, DECISIONS.md 2026-12-09)", () => {
  it("both spaces for an account that sells and buys, the sale first", () => {
    expect(spaceSwitcher(["buyer", "seller"])).toEqual({
      spaces: [
        { space: "seller", href: "/vendeur", label: "Mon espace vendeur" },
        { space: "buyer", href: "/acquereur", label: "Mon espace acquéreur" },
      ],
    });
    expect(spaceSwitcher(["admin", "seller", "buyer"])?.spaces).toHaveLength(2);
  });

  it("one space: the other one offered, to add from « Mon compte »", () => {
    expect(spaceSwitcher(["seller"])).toEqual({
      spaces: [{ space: "seller", href: "/vendeur", label: "Mon espace vendeur" }],
      also: { href: "/compte#compte-espaces", label: "J'achète aussi" },
    });
    expect(spaceSwitcher(["buyer"])?.also).toEqual({
      href: "/compte#compte-espaces",
      label: "Je vends aussi",
    });
    // « Mes espaces » is the section of « Mon compte » that adds a role.
    expect(ROUTES.accountSpaces).toBe(`${ROUTES.account}#compte-espaces`);
  });

  it("none without a client role", () => {
    expect(spaceSwitcher(["admin"])).toBeNull();
    expect(spaceSwitcher([])).toBeNull();
    expect(clientSpaces(["admin"])).toEqual([]);
  });
});

describe("every link of the navigation leads to a page", () => {
  // Routes of the app directory: folders without route groups or private ones.
  const appDir = fileURLToPath(new URL("../../../app/", import.meta.url));
  const routes = new Set(
    readdirSync(appDir, { recursive: true })
      .map((entry) => String(entry).replaceAll("\\", "/"))
      .filter((entry) => entry === "page.tsx" || entry.endsWith("/page.tsx"))
      .map((entry) => {
        const segments = entry
          .split("/")
          .slice(0, -1)
          .filter((segment) => !/^\(.*\)$/.test(segment));
        return `/${segments.join("/")}`;
      }),
  );

  it.each([
    ...TOP_NAV_LINKS.flatMap((link) => link.items ?? [link]).map((link) => link.href),
    ...SITE_LINKS.map((link) => link.href),
    ...ADMIN_NAV_ITEMS.map((item) => item.href),
    ...SPACES.flatMap((space) => bottomTabs(space).map((tab) => tab.href)),
    ...bottomTabs("buyer", false).map((tab) => tab.href),
    ...(["seller", "buyer"] as const).flatMap((space) =>
      (spaceSidebar(space)?.groups.flat() ?? []).map((item) => item.href),
    ),
    ...(spaceSwitcher(["seller", "buyer"])?.spaces ?? []).map((space) => space.href),
    spaceSwitcher(["buyer"])?.also?.href ?? "",
    sellCta().href,
    FAVOURITES_LINK.href,
    ROUTES.account,
  ])("%s", (href) => {
    expect(routes).toContain(pathnameOf(href));
  });
});
