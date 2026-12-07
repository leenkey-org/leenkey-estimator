import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarCheck, ListChecks, Megaphone, Plus } from "lucide-react";
import { Button } from "@/components/shared/button";
import { EmptyState } from "@/components/shared/empty-state";
import { InlineAlert } from "@/components/shared/inline-alert";
import { LinkTabs } from "@/components/shared/link-tabs";
import { StatTile } from "@/components/shared/stat-tile";
import { requireProfile } from "@/core/auth/session";
import { currentStep } from "@/core/steps/progress";
import { AssistantHeaderLink } from "@/leenkey/ai/components/assistant-header-link";
import { SpaceNotificationBell } from "@/leenkey/navigation/components/space";
import { ROUTES } from "@/leenkey/navigation/spaces";
import { RecentNotifications } from "@/leenkey/notifications/components/recent-notifications";
import { SaleCard, type SaleCardData } from "@/leenkey/properties/components/sale-card";
import {
  dashboardMode,
  daysOnSale,
  nextActionView,
  stepHeading,
} from "@/leenkey/properties/dashboard";
import { sellerProperties } from "@/leenkey/properties/queries";
import { salesOverview } from "@/leenkey/properties/sale-overview";
import {
  actionWaitsForSeller,
  chooseSpaceTab,
  SPACE_TABS,
  spaceTabCounts,
  spaceTabHref,
  spaceTabOf,
  spaceTiles,
  sellerHomeRedirect,
} from "@/leenkey/properties/seller-space";
import { creationHref, sheetHref } from "@/leenkey/properties/sheet";
import { listingHref } from "@/leenkey/search/cards";
import { formatDate, formatInteger } from "@/lib/format";
import { frPlan } from "@/lib/i18n/sections/plan";
import { frProperties } from "@/lib/i18n/sections/properties";
import { frSaleDashboard } from "@/lib/i18n/sections/saleDashboard";
import { frSellerSpace } from "@/lib/i18n/sections/sellerSpace";
import { frSellStart } from "@/lib/i18n/sections/sellStart";
import { frSpaces } from "@/lib/i18n/sections/spaces";
import { cn } from "@/lib/utils";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = {
  plan: frPlan,
  properties: frProperties,
  saleDashboard: frSaleDashboard,
  sellerSpace: frSellerSpace,
  sellStart: frSellStart,
  spaces: frSpaces,
} as const;

export const metadata: Metadata = { title: fr.sellerSpace.metaTitle };

const t = fr.sellerSpace;
const list = fr.properties.list;
const PLANS: Record<string, string> = fr.plan;

type Props = {
  searchParams: Promise<{ bien?: string | string[]; onglet?: string | string[] }>;
};

const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : null);

/** The top of the page: the greeting, the title and its sentence; the assistant and the bell on a phone. */
function Top({
  firstName,
  roles,
  profileId,
}: {
  firstName: string | null;
  roles: readonly string[];
  profileId: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-lk-compact text-lk-ink-3">{fr.spaces.greeting(firstName)}</p>
        <h1 className="text-lk-h1 font-bold text-wide text-lk-ink lg:text-lk-h1-lg">{t.title}</h1>
        <p className="text-lk-body text-lk-ink-2">{t.intro}</p>
      </div>
      {/* The assistant beside the bell on a phone (Q26); from 768 px, the top bar. */}
      <div className="flex shrink-0 items-center gap-2 md:hidden">
        <AssistantHeaderLink tone="light" />
        <SpaceNotificationBell roles={roles} profileId={profileId} />
      </div>
    </div>
  );
}

// « Mon espace vendeur » (avenant n° 2, DECISIONS.md 2026-11-27 and
// 2026-12-08, docs/maquettes/EspaceVendeur.dc.html): every sale of the
// seller, in three tabs (in progress, drafts, finished), each a card with its
// status, plan, step, next action and what waits, and the way into its
// « Ma vente »; above, the online and sold properties and the actions to do
// (one per property: its next action); below, the last notifications. The
// counters of all the properties in a few reads (salesOverview), never one
// per property. A seller with one property lands on its « Ma vente »;
// « ?bien= » (older links) leads to « Ma vente » of that property.
export default async function SellerSpacePage({ searchParams }: Props) {
  const [profile, query] = await Promise.all([requireProfile(), searchParams]);
  const result = await sellerProperties(profile.id);
  const top = <Top firstName={profile.firstName} roles={profile.roles} profileId={profile.id} />;
  const frame = "lk-frame flex flex-col gap-7 py-8 md:py-10 lg:gap-8";

  if (!result.ok || result.data.length === 0) {
    return (
      <div className={frame}>
        {top}
        {!result.ok ? (
          <InlineAlert
            tone="danger"
            action={
              <Button asChild variant="ghost" size="sm">
                <Link href={ROUTES.seller}>{fr.properties.sheet.retry}</Link>
              </Button>
            }
          >
            {list.error}
          </InlineAlert>
        ) : (
          <EmptyState
            className="mt-6"
            title={fr.spaces.seller.title}
            description={fr.spaces.seller.text}
            action={
              // The two ways to start a sale (DECISIONS 2026-10-26).
              <div className="flex flex-wrap justify-center gap-3">
                <Button asChild>
                  <Link href={ROUTES.newProperty}>{list.create}</Link>
                </Button>
                <Button asChild variant="secondary">
                  <Link href={ROUTES.valuation}>{fr.sellStart.valuation.action}</Link>
                </Button>
              </div>
            }
          />
        )}
      </div>
    );
  }

  const properties = result.data;
  const target = sellerHomeRedirect(properties, one(query.bien));
  if (target) redirect(target);

  const now = new Date();
  const overview = await salesOverview(properties, { now });
  const cards = properties.map((property): SaleCardData & { waits: boolean } => {
    const sale = overview.ok ? overview.data.sales.get(property.id) : undefined;
    const progress = sale?.progress ?? null;
    const heading = progress ? stepHeading(progress) : null;
    const step = progress ? currentStep(progress) : null;
    const mode = dashboardMode(property);
    const listing = property.listing;
    let next: SaleCardData["next"] = null;
    if (mode === "draft") {
      next = { label: t.card.next, text: fr.saleDashboard.draft.title };
    } else if (mode === "sold") {
      const days = daysOnSale(listing?.publishedAt ?? null, listing?.soldAt ?? null);
      next = {
        label: fr.saleDashboard.sold.title,
        text: t.card.sold(listing?.soldAt ? formatDate(listing.soldAt) : null, days),
      };
    } else if (sale?.nextAction) {
      const view = nextActionView(
        sale.nextAction,
        {
          sheet: sheetHref(property.id, "infos"),
          steps: sheetHref(property.id, "etapes"),
          messages: sheetHref(property.id, "contacts"),
          listing:
            listing && property.listingStatus === "published" ? listingHref(listing.slug) : null,
        },
        now,
        property.listingStatus,
      );
      next = { label: t.card.next, text: view.title };
    }
    return {
      property,
      plan: progress ? t.card.plan(PLANS[progress.template] ?? progress.template) : null,
      progress: heading ? { ...heading, title: step?.title ?? "" } : null,
      next,
      counters: sale?.counters ?? null,
      action:
        mode === "draft"
          ? { href: creationHref(property), label: t.card.resume, primary: true }
          : mode === "sold"
            ? { href: sheetHref(property.id), label: t.card.recap, primary: false }
            : { href: sheetHref(property.id), label: t.card.manage, primary: true },
      waits: actionWaitsForSeller(mode, sale?.nextAction ?? null),
    };
  });

  const counts = spaceTabCounts(properties);
  const tab = chooseSpaceTab(counts, one(query.onglet));
  const shown = cards.filter((card) => spaceTabOf(card.property) === tab);
  const tiles = spaceTiles(
    cards.map((card) => ({ listingStatus: card.property.listingStatus, waits: card.waits })),
  );

  return (
    <div className={frame}>
      {top}
      <section aria-label={t.tiles.label}>
        <ul
          className={cn(
            "grid gap-2.5 md:gap-4",
            tiles.sold > 0 ? "grid-cols-3" : "grid-cols-2 md:grid-cols-3",
          )}
        >
          <li className="flex">
            <StatTile
              className="w-full"
              icon={Megaphone}
              value={formatInteger(tiles.online)}
              label={t.tiles.online(tiles.online)}
            />
          </li>
          {tiles.sold > 0 ? (
            <li className="flex">
              <StatTile
                className="w-full"
                icon={CalendarCheck}
                value={formatInteger(tiles.sold)}
                label={t.tiles.sold(tiles.sold)}
              />
            </li>
          ) : null}
          <li className="flex">
            <StatTile
              className="w-full"
              icon={ListChecks}
              value={formatInteger(tiles.actions)}
              label={t.tiles.actions(tiles.actions)}
            />
          </li>
        </ul>
      </section>

      <section aria-labelledby="mes-ventes" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <h2
            id="mes-ventes"
            className="text-lk-h3 font-bold text-wide text-lk-ink lg:text-lk-h3-lg"
          >
            {t.sales.title}
          </h2>
          <Button asChild variant="secondary" size="sm">
            <Link href={ROUTES.newProperty}>
              <Plus aria-hidden="true" className="size-4" />
              {t.sales.create}
            </Link>
          </Button>
        </div>
        <LinkTabs
          label={t.sales.tabsLabel}
          current={spaceTabHref(tab)}
          tabs={SPACE_TABS.filter((item) => item === "en-cours" || counts[item] > 0).map(
            (item) => ({ href: spaceTabHref(item), label: t.sales.tabs[item](counts[item]) }),
          )}
        />
        {/* The counters are a help: without them, the cards still lead to each sale. */}
        {overview.ok ? null : (
          <InlineAlert tone="warning" live={false}>
            {t.sales.loadError}
          </InlineAlert>
        )}
        <ul className="flex flex-col gap-4">
          {shown.map((card) => (
            <li key={card.property.id}>
              <SaleCard data={card} />
            </li>
          ))}
        </ul>
      </section>

      <RecentNotifications profileId={profile.id} />
    </div>
  );
}
