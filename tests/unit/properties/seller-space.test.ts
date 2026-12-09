import { describe, expect, it } from "vitest";
import type { NextAction } from "@/leenkey/properties/next-action";
import {
  actionWaitsForSeller,
  cardCounters,
  chooseSpaceTab,
  countByProperty,
  saleCounters,
  sellerHomeRedirect,
  spaceTabCounts,
  spaceTabHref,
  spaceTabOf,
  spaceTiles,
} from "@/leenkey/properties/seller-space";

// « Espace vendeur à deux niveaux » (avenant n° 2, DECISIONS.md 2026-12-08):
// where /vendeur leads, the tabs, the counters of each sale, the tiles.

const A = "5eed1000-0000-4000-8000-000000000001";
const B = "5eed1000-0000-4000-8000-000000000002";
const C = "5eed1000-0000-4000-8000-000000000003";

describe("where /vendeur leads", () => {
  it("one property: straight to its « Ma vente »", () => {
    expect(sellerHomeRedirect([{ id: A }], null)).toBe(`/vendeur/biens/${A}`);
  });

  it("several properties: the list, unless one of theirs is asked (?bien=, older links)", () => {
    expect(sellerHomeRedirect([{ id: A }, { id: B }], null)).toBeNull();
    expect(sellerHomeRedirect([{ id: A }, { id: B }], B)).toBe(`/vendeur/biens/${B}`);
    // Someone else's: the list, never their « Ma vente ».
    expect(sellerHomeRedirect([{ id: A }, { id: B }], C)).toBeNull();
    // With one property, the one asked or not, its « Ma vente ».
    expect(sellerHomeRedirect([{ id: A }], C)).toBe(`/vendeur/biens/${A}`);
  });

  it("no property: the list (its empty state)", () => {
    expect(sellerHomeRedirect([], null)).toBeNull();
    expect(sellerHomeRedirect([], A)).toBeNull();
  });
});

describe("tabs of « Mon espace vendeur »", () => {
  it("in progress, drafts, finished, by the status of the listing", () => {
    for (const status of ["pending", "published", "paused", "rejected", "suspended"] as const) {
      expect(spaceTabOf({ listingStatus: status }), status).toBe("en-cours");
    }
    expect(spaceTabOf({ listingStatus: null })).toBe("brouillons");
    expect(spaceTabOf({ listingStatus: "draft" })).toBe("brouillons");
    expect(spaceTabOf({ listingStatus: "sold" })).toBe("terminees");
  });

  it("counts the sales of each tab", () => {
    expect(
      spaceTabCounts([
        { listingStatus: "published" },
        { listingStatus: "published" },
        { listingStatus: "draft" },
        { listingStatus: "sold" },
      ]),
    ).toEqual({ "en-cours": 2, brouillons: 1, terminees: 1 });
  });

  it("opens the tab asked when it holds a sale, otherwise the first one that does", () => {
    const counts = { "en-cours": 2, brouillons: 1, terminees: 0 };
    expect(chooseSpaceTab(counts, null)).toBe("en-cours");
    expect(chooseSpaceTab(counts, "brouillons")).toBe("brouillons");
    expect(chooseSpaceTab(counts, "terminees")).toBe("en-cours");
    expect(chooseSpaceTab(counts, "autre")).toBe("en-cours");
    expect(chooseSpaceTab({ "en-cours": 0, brouillons: 0, terminees: 3 }, null)).toBe("terminees");
    expect(chooseSpaceTab({ "en-cours": 0, brouillons: 0, terminees: 0 }, null)).toBe("en-cours");
  });

  it("each tab has its address, « En cours » the page itself", () => {
    expect(spaceTabHref("en-cours")).toBe("/vendeur");
    expect(spaceTabHref("brouillons")).toBe("/vendeur?onglet=brouillons");
    expect(spaceTabHref("terminees")).toBe("/vendeur?onglet=terminees");
  });
});

describe("counters of each sale, from rows read for all of them", () => {
  const conversation = (
    propertyId: string,
    unread: boolean,
    kind: "listing" | "advisor" = "listing",
    role: "seller" | "buyer" = "seller",
  ) => ({ propertyId, unread, kind, role });

  it("counts by property", () => {
    expect(countByProperty([{ propertyId: A }, { propertyId: B }, { propertyId: A }])).toEqual(
      new Map([
        [A, 2],
        [B, 1],
      ]),
    );
  });

  it("unread conversations of buyers, offers to answer, visits to come, documents", () => {
    const counters = saleCounters([A, B, C], {
      conversations: [
        conversation(A, true),
        conversation(A, true),
        conversation(A, false),
        // The adviser has his section; a conversation where the seller buys is not this sale.
        conversation(A, true, "advisor"),
        conversation(B, true, "listing", "buyer"),
      ],
      offers: [
        { propertyId: A, status: "submitted" },
        { propertyId: A, status: "viewed" },
        { propertyId: A, status: "accepted" },
        { propertyId: B, status: "expired" },
      ],
      visits: [{ propertyId: B }],
      files: new Map([
        [A, { missing: 3, refresh: 1, points: 2 }],
        [B, { missing: 0, refresh: 0, points: 0 }],
      ]),
    });
    expect(counters.get(A)).toEqual({
      unread: 2,
      offersToAnswer: 2,
      visitsToCome: 0,
      documentsMissing: 3,
      documentsToRefresh: 1,
      pointsToCheck: 2,
    });
    expect(counters.get(B)).toMatchObject({ unread: 0, offersToAnswer: 0, visitsToCome: 1 });
    // Its file was not read (sold, or unavailable): nothing said of it.
    expect(counters.get(C)).toEqual({
      unread: 0,
      offersToAnswer: 0,
      visitsToCome: 0,
      documentsMissing: null,
      documentsToRefresh: null,
      pointsToCheck: null,
    });
  });

  it("no file read at all: the documents are unknown everywhere", () => {
    const counters = saleCounters([A], { conversations: [], offers: [], visits: [], files: null });
    expect(counters.get(A)?.documentsMissing).toBeNull();
  });

  it("a card shows what waits, in its order, the empty and unknown ones left out", () => {
    expect(
      cardCounters({
        unread: 2,
        offersToAnswer: 0,
        visitsToCome: 1,
        documentsMissing: null,
        documentsToRefresh: 4,
        pointsToCheck: 1,
      }),
    ).toEqual([
      { key: "unread", count: 2 },
      { key: "visits", count: 1 },
      { key: "refresh", count: 4 },
    ]);
  });
});

describe("tiles of « Mon espace vendeur »", () => {
  const advice: NextAction = {
    rule: "advice",
    step: { code: "contacts_visits", position: 3, title: "Contacts", description: "", tasks: [] },
  };
  const waiting: NextAction = {
    rule: "buyerWaiting",
    href: "/messages/1",
    firstName: "Thomas",
    since: "2026-12-01T10:00:00Z",
  };

  it("an action to do: a draft to finish, or a next action that waits for the seller", () => {
    expect(actionWaitsForSeller("draft", null)).toBe(true);
    expect(actionWaitsForSeller("sale", waiting)).toBe(true);
    // Nothing to do but wait (Leenkey reviews, the advice of a step), or sold.
    expect(actionWaitsForSeller("sale", advice)).toBe(false);
    expect(actionWaitsForSeller("sale", null)).toBe(false);
    expect(actionWaitsForSeller("sold", waiting)).toBe(false);
  });

  it("online, sold, and one action per property", () => {
    expect(
      spaceTiles([
        { listingStatus: "published", waits: true },
        { listingStatus: "published", waits: false },
        { listingStatus: "pending", waits: false },
        { listingStatus: "draft", waits: true },
        { listingStatus: "sold", waits: false },
      ]),
    ).toEqual({ online: 2, sold: 1, actions: 2 });
  });
});
