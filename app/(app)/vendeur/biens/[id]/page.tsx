import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  CalendarCheck,
  CalendarDays,
  ChevronRight,
  Eye,
  FolderOpen,
  HandCoins,
  Headset,
  Lightbulb,
  ListChecks,
  MessageCircle,
  MessageSquare,
  Tag,
  TriangleAlert,
  UserCheck,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/shared/button";
import { FinancingMention } from "@/components/shared/financing-badge";
import { InlineAlert } from "@/components/shared/inline-alert";
import { NextActionCard } from "@/components/shared/next-action-card";
import { StatTile } from "@/components/shared/stat-tile";
import { TaskList } from "@/components/shared/task-list";
import { isAppRequest } from "@/core/native/request";
import { currentStep } from "@/core/steps/progress";
import { ROUTES } from "@/leenkey/navigation/spaces";
import { interventionsHref } from "@/leenkey/advisor/interventions";
import { propertyInterventions } from "@/leenkey/advisor/queries";
import { hasEntitlement } from "@/leenkey/billing/entitlements";
import { UpgradePromptSlot } from "@/leenkey/billing/components/upgrade-prompt-slot";
import { propertyUpgradePrompt } from "@/leenkey/billing/upgrade-queries";
import { AdvisorCard } from "@/leenkey/messaging/components/advisor-card";
import { RecentConversations } from "@/leenkey/messaging/components/recent-conversations";
import { OfferReceivedCard } from "@/leenkey/offers/components/offer-received-card";
import { OfferSellerActions } from "@/leenkey/offers/components/offer-seller-actions";
import { awaitingAnswer, buyerConversationHref, propertyOffers } from "@/leenkey/offers/seller";
import { DashboardListingNotices } from "@/leenkey/properties/components/property-sheet";
import { TaskActionLink } from "@/leenkey/properties/components/task-action-link";
import { TaskDoneButton } from "@/leenkey/properties/components/task-done-button";
import {
  advisorConversation,
  dashboardMode,
  daysOnSale,
  nextActionView,
  propertyConversations,
  saleEditable,
  saleFigures,
  taskLines,
} from "@/leenkey/properties/dashboard";
import { listingViews } from "@/leenkey/properties/dashboard-data";
import { propertyForSheet } from "@/leenkey/properties/load";
import { listingDeletionFacts } from "@/leenkey/properties/queries";
import { propertySaleOverview } from "@/leenkey/properties/sale-overview";
import { creationHref, editHref, propertyName, sheetHref } from "@/leenkey/properties/sheet";
import { ConsistencyPoints } from "@/leenkey/sale-file/components/consistency-points";
import { RefreshList } from "@/leenkey/sale-file/components/refresh-list";
import { listingHref } from "@/leenkey/search/cards";
import { formatInteger, formatPrice } from "@/lib/format";
import { frOffer } from "@/lib/i18n/sections/offer";
import { frProperties } from "@/lib/i18n/sections/properties";
import { frSaleDashboard } from "@/lib/i18n/sections/saleDashboard";
import { frSellerSpace } from "@/lib/i18n/sections/sellerSpace";
import { cn } from "@/lib/utils";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = {
  offer: frOffer,
  properties: frProperties,
  saleDashboard: frSaleDashboard,
  sellerSpace: frSellerSpace,
} as const;

const t = fr.saleDashboard;
const s = fr.sellerSpace;
const list = fr.properties.list;

const ICONS = {
  rejected: TriangleAlert,
  message: MessageCircle,
  task: ListChecks,
  advice: Lightbulb,
} as const;

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const property = await propertyForSheet((await params).id);
  const name = property ? propertyName(property) : fr.properties.creation.title;
  return { title: s.sale.metaTitle(s.dashboard.title, name) };
}

/**
 * A section of the dashboard, its title (a note in a pill beside it, as « 1
 * tâche sur 4 faite ») and an optional link on its right.
 */
function Section({
  id,
  title,
  note,
  link,
  children,
}: {
  id: string;
  title: string;
  note?: string;
  link?: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
          <h2 id={id} className="text-lk-h3 font-bold text-wide text-lk-ink lg:text-lk-h3-lg">
            {title}
          </h2>
          {note ? (
            <span className="rounded-full bg-lk-blue-tint px-2.5 py-0.5 text-lk-micro font-semibold tabular text-lk-blue-dark">
              {note}
            </span>
          ) : null}
        </div>
        {link ? (
          <Link
            href={link.href}
            // 44 px of target (DESIGN.md 15), the text on the line of the title.
            className="-my-3 inline-flex min-h-11 items-center rounded-lk-sm text-lk-label font-semibold text-lk-blue underline underline-offset-2 hover:no-underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-lk-brand-blue focus-visible:outline-solid"
          >
            {link.label}
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

/** A row of « Démarches en attente »: what waits, and the section where it is done. */
function PendingRow({
  icon: Icon,
  label,
  href,
}: {
  icon: LucideIcon;
  label: string;
  href: string;
}) {
  return (
    <li>
      <Link
        href={href}
        className="flex min-h-12 items-center gap-3 px-4 py-2.5 text-lk-compact font-medium text-lk-ink transition-colors duration-140 ease-out-lk hover:bg-lk-sand focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-lk-brand-blue focus-visible:outline-solid"
      >
        <span
          aria-hidden="true"
          className="flex size-8 shrink-0 items-center justify-center rounded-lk-sm bg-lk-blue-tint"
        >
          <Icon strokeWidth={1.75} className="lk-icon-gradient size-4" />
        </span>
        <span className="min-w-0 flex-1">{label}</span>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-lk-ink-3" />
      </Link>
    </li>
  );
}

/** A block of the dashboard: the column it takes from 1 280 px (the sale by default). */
type Slot = { key: string; side?: boolean; after?: boolean; node: ReactNode };

/**
 * The dashboard (the cockpit of 2026-11-25, Younes: « refais le cockpit »,
 * inside « Ma vente » since DECISIONS.md 2026-12-08): one column below
 * 1 280 px; from 1 280 px, two columns, the sale on the left (next action,
 * offers, what waits, tasks, documents), its adviser, figures and
 * conversations on the right (320 px, 360 px from 1 536 px), then across the
 * proposal of a plan (always after the useful content, DESIGN 10.4). The
 * page order is the order on the screen at every width (no CSS order: the
 * keyboard and a screen reader follow what is shown); each column is a box
 * from 1 280 px only (display: contents below).
 */
function Dashboard({ slots }: { slots: readonly Slot[] }) {
  const main = slots.filter((slot) => !slot.side && !slot.after);
  const side = slots.filter((slot) => slot.side);
  const after = slots.filter((slot) => slot.after);
  // empty: a block that renders nothing (a proposal put away) leaves no gap.
  const block = (slot: Slot) => (
    <div key={slot.key} className="empty:hidden">
      {slot.node}
    </div>
  );
  return (
    <div className="flex flex-col gap-7 lg:gap-8">
      <h2 className="text-lk-h2 font-bold text-wide text-lk-ink">{s.dashboard.title}</h2>
      <div className="flex flex-col gap-7 lg:gap-8 xl:flex-row xl:items-start">
        <div className="contents xl:flex xl:min-w-0 xl:flex-1 xl:flex-col xl:gap-8">
          {main.map(block)}
        </div>
        {side.length ? (
          <div className="contents xl:flex xl:w-80 xl:shrink-0 xl:flex-col xl:gap-7 2xl:w-90">
            {side.map(block)}
          </div>
        ) : null}
      </div>
      {after.map(block)}
    </div>
  );
}

// « Ma vente », Tableau de bord (L1-24, SPEC-V2 8.7, docs/DESIGN.md 12.3;
// avenant n° 2, DECISIONS.md 2026-12-08): the cockpit that /vendeur showed
// until « Mon espace vendeur », for one property. Its next action
// (getNextAction, L1-23) and its tasks (« actions prioritaires »), the
// offers to answer, what waits (« démarches en attente »: offers, visits,
// unread conversations, interventions of the adviser), its documents
// (missing, to refresh, points to check: « documents manquants »), the
// figures of the listing, the adviser and the last conversations; its step
// in the header of the frame (« avancement »). A draft: the way back to its
// creation; sold: the recap of the sale (« Voir le bilan de ma vente »), read only.
export default async function SaleDashboardPage({ params }: Props) {
  const { id } = await params;
  const property = await propertyForSheet(id);
  if (!property) return null;
  const mode = dashboardMode(property);
  const now = new Date();
  const listing = property.listing;
  // No way to the plans in the mobile application (DECISIONS.md 2026-12-23).
  const inApp = await isAppRequest();
  // The frame read it already (one read per request).
  const [overview, views, prompt, deletion] = await Promise.all([
    propertySaleOverview(property),
    listingViews(property, now),
    mode === "draft" || mode === "sold"
      ? Promise.resolve(null)
      : propertyUpgradePrompt(property.id, { kind: "dashboard" }, now),
    listing ? listingDeletionFacts(property.id, listing.id) : Promise.resolve(null),
  ]);
  const retry = (
    <Button asChild variant="ghost" size="sm">
      <Link href={sheetHref(property.id)}>{fr.properties.sheet.retry}</Link>
    </Button>
  );
  const sale = overview?.sale ?? null;
  const progress = sale?.progress ?? null;
  const step = progress ? currentStep(progress) : null;
  const editable = saleEditable(property.listingStatus);
  const conversations = overview ? propertyConversations(overview.conversations, property.id) : [];
  const links = {
    sheet: sheetHref(property.id, "infos"),
    steps: sheetHref(property.id, "etapes"),
    messages: sheetHref(property.id, "contacts"),
    listing: listing && property.listingStatus === "published" ? listingHref(listing.slug) : null,
  };

  // The blocks of the dashboard, by their rank on a phone (Dashboard).
  const slots: Slot[] = [
    {
      key: "notices",
      node: <DashboardListingNotices property={property} deletion={deletion} />,
    },
  ];
  if (!overview || !views.ok) {
    slots.push({
      key: "error",
      node: (
        <InlineAlert tone="danger" live={false} action={retry}>
          {list.error}
        </InlineAlert>
      ),
    });
  } else if (mode === "draft") {
    slots.push({
      key: "next",
      node: (
        <NextActionCard
          label={t.next.label}
          icon={ListChecks}
          title={t.draft.title}
          detail={t.draft.text}
          actions={
            <Button asChild>
              <Link href={creationHref(property)}>{t.draft.action}</Link>
            </Button>
          }
        />
      ),
    });
  } else if (mode === "sold") {
    const days = daysOnSale(listing?.publishedAt ?? null, listing?.soldAt ?? null);
    const contacts = conversations.length;
    slots.push({
      key: "sold",
      node: (
        <section aria-labelledby="bilan" className="flex flex-col gap-3">
          <div className="flex items-start gap-3.5 rounded-lk-2xl border border-lk-line bg-lk-surface p-4 shadow-lk-d-field md:p-5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lk-sm bg-lk-blue-tint">
              <CalendarCheck
                aria-hidden="true"
                strokeWidth={1.8}
                className="lk-icon-gradient size-5"
              />
            </span>
            <div className="flex flex-col gap-1">
              <h2 id="bilan" className="text-lk-title font-semibold text-lk-ink">
                {t.sold.title}
              </h2>
              <p className="text-lk-compact text-lk-ink-3">{t.sold.text}</p>
            </div>
          </div>
          {/* The price across the tile row: « 1 250 000 € » would not fit a third of 390 px. */}
          <div className="grid grid-cols-2 gap-2.5">
            {listing ? (
              <StatTile
                className="col-span-2"
                icon={Tag}
                value={formatPrice(listing.soldPriceCents ?? listing.priceCents)}
                // The final price when the seller gave it, otherwise the last one shown.
                label={listing.soldPriceCents !== null ? t.sold.price : t.sold.askedPrice}
              />
            ) : null}
            {days !== null ? (
              <StatTile icon={CalendarDays} value={formatInteger(days)} label={t.sold.days(days)} />
            ) : null}
            <StatTile
              icon={MessageSquare}
              value={formatInteger(contacts)}
              label={t.sold.contacts(contacts)}
            />
          </div>
        </section>
      ),
    });
  } else {
    const action = sale?.nextAction ?? null;
    const view = action ? nextActionView(action, links, now, property.listingStatus) : null;
    const figures = saleFigures(conversations, views.data);
    const lines = step ? taskLines(step, property, editable) : [];
    const recent = conversations.slice(0, 3);
    // The adviser (L1-34): the open conversation; without the right, the invitation.
    const found = advisorConversation(overview.conversations, property.id);
    const advisor = found && !found.closed ? found : null;
    const advisorRight = advisor !== null || (await hasEntitlement(property.id, "advisor"));
    // The interventions the plan sells (DECISIONS.md 2026-11-23); unread: the card without them.
    const interventions = advisor ? await propertyInterventions(property.id) : null;
    const interventionSummary = interventions?.ok && interventions.data ? interventions.data : null;
    // The offers that wait for an answer (L2-04a), each with its conversation.
    const offers = await propertyOffers(property.id);
    const awaiting = offers.ok ? awaitingAnswer(offers.data) : [];
    const discussHrefs = await Promise.all(
      awaiting.map((item) => buyerConversationHref(item.offer.listingId, item.buyerId)),
    );
    const doneLines = lines.filter((line) => line.state === "done").length;
    const counters = sale?.counters ?? null;
    const review = sale?.review ?? null;
    slots.push({
      key: "next",
      node: view ? (
        <NextActionCard
          label={t.next.label}
          icon={ICONS[view.icon]}
          title={view.title}
          detail={view.detail}
          actions={
            <>
              {view.primary && "href" in view.primary ? (
                <Button asChild>
                  <Link href={view.primary.href}>{view.primary.label}</Link>
                </Button>
              ) : view.primary && editable ? (
                <TaskDoneButton
                  propertyId={property.id}
                  taskId={view.primary.taskId}
                  title={view.primary.taskTitle}
                  done={false}
                  label={view.primary.label}
                  variant="primary"
                  size="md"
                  stretch
                />
              ) : null}
              {view.secondary ? (
                <Button asChild variant="secondary">
                  <Link href={view.secondary.href}>{view.secondary.label}</Link>
                </Button>
              ) : null}
            </>
          }
        />
      ) : null,
    });
    slots.push({
      key: "offers",
      node: (
        <>
          {/* An offer may wait for an answer: its absence is never said by silence. */}
          {offers.ok ? null : (
            <InlineAlert tone="danger" live={false}>
              {fr.offer.seller.dashboard.loadError}
            </InlineAlert>
          )}
          {awaiting.length > 0 ? (
            <section aria-labelledby="offres-recues" className="flex flex-col gap-3">
              <h2 id="offres-recues" className="sr-only">
                {fr.offer.seller.dashboard.title}
              </h2>
              {awaiting.map((item, index) => (
                <OfferReceivedCard
                  key={item.offer.id}
                  item={item}
                  now={now}
                  title={fr.offer.seller.received}
                  actions={
                    <OfferSellerActions
                      offerId={item.offer.id}
                      reference={item.offer.reference}
                      discussHref={discussHrefs[index]}
                      full
                    />
                  }
                />
              ))}
            </section>
          ) : null}
        </>
      ),
    });
    // « Démarches en attente » (avenant n° 2): what waits, each to its section.
    const pending = counters
      ? [
          counters.offersToAnswer > 0
            ? {
                icon: HandCoins,
                label: s.dashboard.pending.offers(counters.offersToAnswer),
                href: sheetHref(property.id, "offres"),
              }
            : null,
          counters.visitsToCome > 0
            ? {
                icon: CalendarDays,
                label: s.dashboard.pending.visits(counters.visitsToCome),
                href: sheetHref(property.id, "visites"),
              }
            : null,
          counters.unread > 0
            ? {
                icon: MessageCircle,
                label: s.dashboard.pending.unread(counters.unread),
                href: sheetHref(property.id, "contacts"),
              }
            : null,
          interventionSummary && interventionSummary.pending > 0
            ? {
                icon: Headset,
                label: s.dashboard.pending.interventions(interventionSummary.pending),
                href: sheetHref(property.id, "conseiller"),
              }
            : null,
        ].filter((row) => row !== null)
      : [];
    slots.push({
      key: "pending",
      node: (
        <Section id="demarches" title={s.dashboard.pending.title}>
          {pending.length ? (
            <ul className="flex flex-col divide-y divide-lk-line overflow-hidden rounded-lk-2xl border border-lk-line bg-lk-surface shadow-lk-d-field">
              {pending.map((row) => (
                <PendingRow key={row.href} {...row} />
              ))}
            </ul>
          ) : (
            <p className="text-lk-compact text-lk-ink-3">{s.dashboard.pending.empty}</p>
          )}
        </Section>
      ),
    });
    slots.push({
      key: "advisor",
      side: true,
      node:
        advisor || !advisorRight ? (
          <AdvisorCard
            conversation={advisor}
            plansHref={inApp ? null : `${ROUTES.plan}?bien=${property.id}`}
            interventions={
              interventionSummary
                ? { summary: interventionSummary, href: interventionsHref(property.id) }
                : null
            }
            now={now}
          />
        ) : null,
    });
    slots.push({
      key: "stats",
      side: true,
      node: (
        <Section id="chiffres" title={t.stats.label}>
          <div className="grid grid-cols-3 gap-2.5">
            <StatTile
              icon={Eye}
              value={formatInteger(figures.views)}
              label={t.stats.views(figures.views)}
            />
            <StatTile
              icon={MessageSquare}
              value={formatInteger(figures.contacts)}
              label={t.stats.contacts(figures.contacts)}
            />
            <StatTile
              icon={UserCheck}
              value={formatInteger(figures.qualified)}
              label={t.stats.qualified(figures.qualified)}
            />
          </div>
        </Section>
      ),
    });
    slots.push({
      key: "todo",
      node: step ? (
        <Section
          id="a-faire"
          title={t.todo.title}
          note={lines.length ? t.todo.progress(doneLines, lines.length) : undefined}
          link={{ href: links.steps, label: t.todo.all }}
        >
          <TaskList
            className="rounded-lk-2xl shadow-lk-d-field"
            stateLabels={t.todo.states}
            items={lines.map((line) => ({
              ...line,
              detail: line.detail ?? undefined,
              control: line.manual ? (
                <TaskDoneButton
                  propertyId={property.id}
                  taskId={line.id}
                  title={line.title}
                  done={line.state === "done"}
                />
              ) : line.action ? (
                <TaskActionLink
                  href={line.action.href}
                  label={line.action.label}
                  title={line.title}
                />
              ) : undefined,
            }))}
          />
        </Section>
      ) : null,
    });
    // « Documents manquants » (avenant n° 2): the notary file, what is to
    // refresh, the points to check, as the tab « Documents » says them.
    const documentsHref = sheetHref(property.id, "documents");
    slots.push({
      key: "documents",
      node: (
        <Section
          id="documents-bilan"
          title={s.dashboard.documents.title}
          link={{ href: documentsHref, label: s.dashboard.documents.link }}
        >
          {review ? (
            <>
              <div className="flex items-start gap-3.5 rounded-lk-2xl border border-lk-line bg-lk-surface p-4 shadow-lk-d-field">
                <span
                  aria-hidden="true"
                  className="flex size-10 shrink-0 items-center justify-center rounded-lk-sm bg-lk-blue-tint"
                >
                  <FolderOpen strokeWidth={1.75} className="lk-icon-gradient size-5" />
                </span>
                <p
                  className={cn(
                    "pt-2 text-lk-compact",
                    review.missing > 0 ? "font-semibold text-lk-ink" : "text-lk-ink-2",
                  )}
                >
                  {review.missing > 0
                    ? s.dashboard.documents.missing(review.missing)
                    : s.dashboard.documents.complete}
                </p>
              </div>
              <ConsistencyPoints
                points={review.points}
                reader="seller"
                changeHref={editHref(property, "characteristics")}
              />
              <RefreshList
                items={review.refresh}
                reader="seller"
                uploadHref={(type) => `${documentsHref}?piece=${type}#deposer`}
              />
            </>
          ) : (
            <p className="text-lk-compact text-lk-ink-3">{s.dashboard.documents.error}</p>
          )}
        </Section>
      ),
    });
    slots.push({
      key: "conversations",
      side: true,
      node: (
        <Section
          id="conversations"
          title={t.conversations.title}
          link={recent.length ? { href: links.messages, label: t.conversations.all } : undefined}
        >
          {recent.length ? (
            <>
              <RecentConversations conversations={recent} now={now} />
              <FinancingMention />
            </>
          ) : (
            // Nothing yet: a clear empty state, where the messages will come from.
            <div className="flex items-start gap-3.5 rounded-lk-2xl border border-dashed border-lk-line-strong bg-lk-surface px-4 py-4">
              <span
                aria-hidden="true"
                className="lk-gradient-soft flex size-10 shrink-0 items-center justify-center rounded-full"
              >
                <MessageCircle strokeWidth={1.75} className="lk-icon-gradient size-5" />
              </span>
              <p className="pt-1 text-lk-compact text-lk-ink-2">{t.conversations.empty}</p>
            </div>
          )}
        </Section>
      ),
    });
    // A plan proposed in context (L2-09, SPEC 11 bis): at most one, after the useful content.
    slots.push({ key: "upgrade", after: true, node: <UpgradePromptSlot prompt={prompt} /> });
  }

  return <Dashboard slots={slots.filter((slot) => slot.node !== null)} />;
}
