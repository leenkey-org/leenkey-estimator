import type { ConversationSummary } from "@/leenkey/messaging/types";
import { dashboardMode, type DashboardMode } from "./dashboard";
import type { NextAction } from "./next-action";
import type { SellerProperty } from "./queries";
import { sheetHref } from "./sheet";

// « Espace vendeur à deux niveaux » (avenant n° 2, DECISIONS.md 2026-11-27 and
// 2026-12-08), as plain values (unit-tested): where /vendeur leads, the tabs
// of « Mon espace vendeur », the counters of each sale and the tiles above
// them. Nothing is read here: the rows come from sale-overview.ts.

/** The tabs of « Mon espace vendeur », as in the address (`?onglet=`). */
export const SPACE_TABS = ["en-cours", "brouillons", "terminees"] as const;
export type SpaceTab = (typeof SPACE_TABS)[number];

const TAB_OF_MODE: Record<DashboardMode, SpaceTab> = {
  sale: "en-cours",
  draft: "brouillons",
  sold: "terminees",
};

/** In review, online, paused, to correct or suspended: « En cours »; a draft; sold: « Terminées ». */
export function spaceTabOf(property: Pick<SellerProperty, "listingStatus">): SpaceTab {
  return TAB_OF_MODE[dashboardMode(property)];
}

/**
 * The tab shown: the one asked in the address when it holds a sale,
 * otherwise the first one that holds one (« En cours » first).
 */
export function chooseSpaceTab(
  counts: Readonly<Record<SpaceTab, number>>,
  requested: string | null | undefined,
): SpaceTab {
  const asked = SPACE_TABS.find((tab) => tab === requested);
  if (asked && counts[asked] > 0) return asked;
  return SPACE_TABS.find((tab) => counts[tab] > 0) ?? "en-cours";
}

/** How many sales each tab holds. */
export function spaceTabCounts(
  properties: readonly Pick<SellerProperty, "listingStatus">[],
): Record<SpaceTab, number> {
  const counts: Record<SpaceTab, number> = { "en-cours": 0, brouillons: 0, terminees: 0 };
  for (const property of properties) counts[spaceTabOf(property)] += 1;
  return counts;
}

/** The address of a tab of « Mon espace vendeur ». */
export function spaceTabHref(tab: SpaceTab): string {
  return tab === "en-cours" ? "/vendeur" : `/vendeur?onglet=${tab}`;
}

/**
 * Where /vendeur leads instead of the list (the five answers of the notes,
 * DECISIONS.md 2026-12-08): « ?bien= » (the link of the notifications of a
 * step, of older emails) to « Ma vente » of that property when it is the
 * seller's; a seller with one property straight to its « Ma vente ». Null:
 * the list (several properties, none, or a property asked that is not theirs).
 */
export function sellerHomeRedirect(
  properties: readonly Pick<SellerProperty, "id">[],
  requested: string | null | undefined,
): string | null {
  const asked = requested ? properties.find((property) => property.id === requested) : undefined;
  if (asked) return sheetHref(asked.id);
  if (properties.length === 1) return sheetHref(properties[0].id);
  return null;
}

/** What waits on the side of the seller, for one sale. */
export type SaleCounters = {
  /** Conversations of buyers about the property whose last message is unread. */
  unread: number;
  /** Offers sent and not answered yet (submitted or viewed). */
  offersToAnswer: number;
  /** Visits confirmed and still to come. */
  visitsToCome: number;
  /** Documents of the notary file to provide; null when the file could not be read. */
  documentsMissing: number | null;
  /** Documents to refresh or to complete; null when the file could not be read. */
  documentsToRefresh: number | null;
  /** Points to check in the file; null when the file could not be read. */
  pointsToCheck: number | null;
};

/** How many rows each property has. */
export function countByProperty(rows: readonly { propertyId: string }[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(row.propertyId, (counts.get(row.propertyId) ?? 0) + 1);
  return counts;
}

/** The offers that wait for an answer, as offer_for_seller gives their status. */
export const offerToAnswer = (status: string | null) =>
  status === "submitted" || status === "viewed";

/**
 * The counters of every property at once, from rows read for all of them
 * (sale-overview.ts): never one read per property.
 */
export function saleCounters(
  propertyIds: readonly string[],
  rows: {
    conversations: readonly Pick<ConversationSummary, "propertyId" | "role" | "kind" | "unread">[];
    offers: readonly { propertyId: string; status: string | null }[];
    visits: readonly { propertyId: string }[];
    /** By property; a property missing: its file could not be read. */
    files: ReadonlyMap<string, { missing: number; refresh: number; points: number }> | null;
  },
): Map<string, SaleCounters> {
  // The buyers who wrote (the adviser has his own section, and the next action).
  const unread = countByProperty(
    rows.conversations.filter(
      (conversation) =>
        conversation.unread && conversation.kind === "listing" && conversation.role === "seller",
    ),
  );
  const offers = countByProperty(rows.offers.filter((offer) => offerToAnswer(offer.status)));
  const visits = countByProperty(rows.visits);
  return new Map(
    propertyIds.map((id) => {
      const file = rows.files?.get(id) ?? null;
      return [
        id,
        {
          unread: unread.get(id) ?? 0,
          offersToAnswer: offers.get(id) ?? 0,
          visitsToCome: visits.get(id) ?? 0,
          documentsMissing: file ? file.missing : null,
          documentsToRefresh: file ? file.refresh : null,
          pointsToCheck: file ? file.points : null,
        },
      ];
    }),
  );
}

/**
 * The next action waits for the seller (« Actions à faire », one per
 * property, DECISIONS.md 2026-12-08): a draft to finish, a listing to
 * correct, a message, a task, documents; not an advice (nothing to do but
 * wait, as while Leenkey reviews the listing), nor a sold property.
 */
export function actionWaitsForSeller(mode: DashboardMode, action: NextAction | null): boolean {
  if (mode === "draft") return true;
  if (mode === "sold" || action === null) return false;
  return action.rule !== "advice";
}

/** The tiles of « Mon espace vendeur »: online, sold, actions to do. */
export function spaceTiles(
  sales: readonly { listingStatus: SellerProperty["listingStatus"]; waits: boolean }[],
): { online: number; sold: number; actions: number } {
  return {
    online: sales.filter((sale) => sale.listingStatus === "published").length,
    sold: sales.filter((sale) => sale.listingStatus === "sold").length,
    actions: sales.filter((sale) => sale.waits).length,
  };
}

/** The counters a card shows, in their order, the empty ones left out. */
export type CounterKey = "unread" | "offers" | "visits" | "missing" | "refresh";

export function cardCounters(counters: SaleCounters): { key: CounterKey; count: number }[] {
  const all: { key: CounterKey; count: number | null }[] = [
    { key: "unread", count: counters.unread },
    { key: "offers", count: counters.offersToAnswer },
    { key: "visits", count: counters.visitsToCome },
    { key: "missing", count: counters.documentsMissing },
    { key: "refresh", count: counters.documentsToRefresh },
  ];
  return all.filter((item): item is { key: CounterKey; count: number } => (item.count ?? 0) > 0);
}
