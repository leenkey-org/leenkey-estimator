import type { ReactElement } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { render } from "@react-email/components";
import { FacadeRoot } from "@/components/shared/facade-root";
import { AccountSuspendedEmail, accountSuspendedSubject } from "@/emails/account-suspended";
import {
  AlertDigestEmail,
  SimilarListingsEmail,
  alertDigestSubject,
  similarListingsSubject,
} from "@/emails/alert-digest";
import { ListingDecisionEmail, listingDecisionSubject } from "@/emails/listing-decision";
import {
  ListingReceivedEmail,
  ListingToReviewEmail,
  listingReceivedSubject,
  listingToReviewSubject,
} from "@/emails/listing-submitted";
import { ListingsToReviewEmail, listingsToReviewSubject } from "@/emails/listings-to-review";
import { NewMessagesEmail, newMessagesSubject } from "@/emails/new-messages";
import { NotaryFileEmail, notaryFileSubject } from "@/emails/notary-file";
import { PlanActivatedEmail, planActivatedSubject } from "@/emails/plan-activated";
import { OffersAcceptedEmail, offersAcceptedSubject } from "@/emails/offers-accepted";
import { PlanEndingEmail, planEndingSubject } from "@/emails/plan-ending";
import { PlanRefundedEmail, planRefundedSubject } from "@/emails/plan-refunded";
import { WithdrawalReceivedEmail, withdrawalReceivedSubject } from "@/emails/withdrawal-received";
import {
  WithdrawalsToProcessEmail,
  withdrawalsToProcessSubject,
} from "@/emails/withdrawals-to-process";
import { PlanPurchasedEmail, planPurchasedSubject } from "@/emails/plan-purchased";
import { ReportsToReviewEmail, reportsToReviewSubject } from "@/emails/reports-to-review";
import { AccountsCreatedEmail, accountsCreatedSubject } from "@/emails/accounts-created";
import { UserWarnedEmail, userWarnedSubject } from "@/emails/user-warned";
import { propertyLine } from "@/leenkey/properties/property-line";
import { notaryEmailPieces, notaryEmailView } from "@/leenkey/sale-file/notary-email";
import { readNotarySummary } from "@/leenkey/sale-file/notary-summary";
import { formatPrice, formatSurface } from "@/lib/format";
import { isProduction } from "@/lib/env";
import { frEmails } from "@/lib/i18n/sections/emails";
import { frLegal } from "@/lib/i18n/sections/legal";
import { siteUrl } from "@/lib/site";
import * as content from "../_content";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { emails: frEmails, legal: frLegal } as const;

// Every email of the V2 with example data (SPEC-V2 section 18, « Aperçu de
// tous les emails », L1-22), as they leave: the same templates, the same
// rendering. Local and preprod only, like the catalogue.

const t = content.emails;

export const metadata: Metadata = isProduction()
  ? {}
  : { title: t.metaTitle, robots: { index: false, follow: false } };

type Preview = { name: string; subject: string; element: ReactElement };

function previews(): Preview[] {
  const site = siteUrl();
  const s = t.sample;
  const price = formatPrice(48_900_000);
  // DECISIONS.md 2026-12-09: the property in one line in the key facts.
  const line = propertyLine({
    type: "maison",
    rooms: 5,
    surfaceM2: 124,
    city: "Savigny-sur-Orge",
  });
  // L3-06: the listings of the emails of the alerts.
  const notaryPieces = notaryEmailPieces(s.notary.offer, s.notary.documents);
  const alertListings = [
    { title: s.title, city: "Savigny-sur-Orge", priceCents: 48_900_000, surface: 124, rooms: 5 },
    {
      title: s.alertTitles[0],
      city: "Savigny-sur-Orge",
      priceCents: 41_500_000,
      surface: 98,
      rooms: 4,
    },
    {
      title: s.alertTitles[1],
      city: "Épinay-sur-Orge",
      priceCents: 39_900_000,
      surface: 105,
      rooms: 5,
    },
  ].map((item, index) => ({
    title: item.title,
    city: item.city,
    line: propertyLine({
      type: "maison",
      rooms: item.rooms,
      surfaceM2: item.surface,
      city: item.city,
    }),
    price: formatPrice(item.priceCents),
    facts: fr.emails.alerts.listingFacts(formatSurface(item.surface), item.rooms),
    url: `${site}/annonce/maison-lk004${index + 2}`,
  }));
  const decision = {
    firstName: s.seller,
    title: s.title,
    propertyLine: line,
    reference: s.reference,
    listingUrl: `${site}/annonce/maison-5-pieces-lk0042`,
    sellerUrl: `${site}/vendeur`,
    contactEmail: fr.legal.contactEmail,
    siteUrl: site,
  };
  const message = {
    firstName: s.seller,
    senderName: s.buyer,
    listingTitle: s.title,
    propertyLine: line,
    count: 1,
    recipient: "seller" as const,
    conversationUrl: `${site}/messages`,
    siteUrl: site,
  };
  return [
    {
      name: t.names.received,
      subject: listingReceivedSubject(s.reference),
      element: ListingReceivedEmail({
        firstName: s.seller,
        title: s.title,
        propertyLine: line,
        reference: s.reference,
        sellerUrl: `${site}/vendeur`,
        siteUrl: site,
      }),
    },
    {
      name: t.names.toReview,
      subject: listingToReviewSubject(s.reference),
      element: ListingToReviewEmail({
        title: s.title,
        reference: s.reference,
        propertyLine: line,
        place: s.place,
        price,
        sellerName: s.seller,
        adminUrl: `${site}/admin/annonces`,
        siteUrl: site,
      }),
    },
    {
      name: t.names.toReviewMany,
      subject: listingsToReviewSubject(s.others.length + 1),
      element: ListingsToReviewEmail({
        items: [{ title: s.title, reference: s.reference, place: s.place }, ...s.others].map(
          (item) => ({
            title: item.title,
            details: fr.emails.listingToReview.details(item.reference, item.place, price, null),
            adminUrl: `${site}/admin/annonces?ref=${item.reference}`,
          }),
        ),
        listUrl: `${site}/admin/annonces?statut=a-valider`,
        siteUrl: site,
      }),
    },
    {
      name: t.names.published,
      subject: listingDecisionSubject("published", s.reference),
      element: ListingDecisionEmail({ ...decision, decision: "published" }),
    },
    {
      name: t.names.rejected,
      subject: listingDecisionSubject("rejected", s.reference),
      element: ListingDecisionEmail({ ...decision, decision: "rejected", reason: s.reason }),
    },
    {
      name: t.names.suspended,
      subject: listingDecisionSubject("suspended", s.reference),
      element: ListingDecisionEmail({ ...decision, decision: "suspended", reason: s.reason }),
    },
    {
      name: t.names.accountSuspended,
      subject: accountSuspendedSubject(),
      element: AccountSuspendedEmail({
        firstName: s.buyer,
        reason: s.reason,
        contactEmail: fr.legal.contactEmail,
        siteUrl: site,
      }),
    },
    {
      name: t.names.userWarned,
      subject: userWarnedSubject(),
      element: UserWarnedEmail({
        firstName: s.buyer,
        reason: s.warning,
        contactEmail: fr.legal.contactEmail,
        siteUrl: site,
      }),
    },
    {
      name: t.names.reportsToReview,
      subject: reportsToReviewSubject(1, s.reference),
      element: ReportsToReviewEmail({
        items: [{ reason: s.reportReason, reference: s.reference }],
        url: `${site}/admin/signalements`,
        siteUrl: site,
      }),
    },
    {
      name: t.names.accountsCreated,
      subject: accountsCreatedSubject(1),
      element: AccountsCreatedEmail({
        items: [{ name: "Alice M.", roles: "Vendeur" }],
        url: `${site}/admin/utilisateurs`,
        siteUrl: site,
      }),
    },
    {
      name: t.names.planActivated,
      subject: planActivatedSubject("Accompagné", s.reference),
      element: PlanActivatedEmail({
        firstName: "Bruno",
        planName: "Accompagné",
        property: s.reference,
        propertyLine: line,
        amount: formatPrice(99000),
        orderedOn: "2 novembre 2026",
        endsOn: "2 novembre 2027",
        contactFrom: "mardi 17 novembre",
        earlyStart: false,
        features: [
          "Un conseiller Leenkey dédié",
          "Aide à la compréhension de votre rapport de valeur et des données du marché immobilier",
          "Relecture et optimisation de votre annonce",
        ],
        cguVersion: "28 juin 2026",
        cgvVersion: "17 octobre 2026",
        withdrawalUntil: "16 novembre 2026",
        mediator: null,
        invoice: "attached",
        invoicesUrl: `${site}/vendeur/formule#factures`,
        planUrl: `${site}/vendeur/formule`,
        siteUrl: site,
      }),
    },
    {
      name: t.names.planRefunded,
      subject: planRefundedSubject("Accompagné", s.reference),
      element: PlanRefundedEmail({
        firstName: "Bruno",
        planName: "Accompagné",
        property: s.reference,
        propertyLine: line,
        amount: formatPrice(99000),
        issuedOn: "9 novembre 2026",
        withdrawnOn: "5 novembre 2026",
        creditNoteNumber: "LK-0001-CN-01",
        creditNoteAttached: true,
        documentsUrl: `${site}/vendeur/formule#factures`,
        siteUrl: site,
      }),
    },
    {
      name: t.names.withdrawalReceived,
      subject: withdrawalReceivedSubject("Accompagné"),
      element: WithdrawalReceivedEmail({
        firstName: "Bruno",
        planName: "Accompagné",
        property: s.reference,
        propertyLine: line,
        requestedAt: "5 novembre 2026 à 14:05",
        orderedOn: "2 novembre 2026",
        amount: formatPrice(99000),
        earlyStart: false,
        replaced: null,
        keptPlanName: null,
        stops: [
          "Conseiller dédié",
          "Aide à la compréhension du rapport de valeur et des données du marché",
          "Relecture et optimisation de l'annonce",
        ],
        planUrl: `${site}/vendeur/formule`,
        siteUrl: site,
      }),
    },
    {
      name: t.names.withdrawalsToProcess,
      subject: withdrawalsToProcessSubject([
        {
          planName: "Accompagné",
          property: s.reference,
          amount: formatPrice(99000),
          requestedAt: "5 novembre 2026 à 14:05",
          earlyStart: false,
        },
      ]),
      element: WithdrawalsToProcessEmail({
        items: [
          {
            planName: "Accompagné",
            property: s.reference,
            amount: formatPrice(99000),
            requestedAt: "5 novembre 2026 à 14:05",
            earlyStart: false,
          },
        ],
        casesUrl: `${site}/admin/dossiers`,
        siteUrl: site,
      }),
    },
    {
      name: t.names.planEnding,
      subject: planEndingSubject("Sérénité", "2 décembre 2026"),
      element: PlanEndingEmail({
        firstName: "Bruno",
        planName: "Sérénité",
        property: s.reference,
        propertyLine: line,
        endsOn: "2 décembre 2026",
        // Through « /souscrire », which the mobile application never opens (DECISIONS.md 2026-12-23).
        planUrl: `${site}/souscrire`,
        siteUrl: site,
      }),
    },
    {
      name: t.names.offersAccepted,
      subject: offersAcceptedSubject(1, s.reference),
      element: OffersAcceptedEmail({
        items: [
          {
            reference: "LK-2026-00012",
            property: `${s.reference} · Savigny-sur-Orge`,
            price: formatPrice(33800000),
          },
        ],
        url: `${site}/admin/offres`,
        siteUrl: site,
      }),
    },
    {
      name: t.names.planPurchased,
      subject: planPurchasedSubject("Sérénité", s.reference, true),
      element: PlanPurchasedEmail({
        planName: "Sérénité",
        upgrade: true,
        property: s.reference,
        propertyLine: line,
        seller: "Bruno Lefèvre",
        amount: formatPrice(51000),
        earlyStart: true,
        casesUrl: `${site}/admin/dossiers`,
        siteUrl: site,
      }),
    },
    {
      name: t.names.messageSeller,
      subject: newMessagesSubject(s.buyer, 1),
      element: NewMessagesEmail({ ...message, excerpt: s.excerpt }),
    },
    {
      name: t.names.messagesBuyer,
      subject: newMessagesSubject(s.seller, 3),
      element: NewMessagesEmail({
        ...message,
        firstName: s.buyer,
        senderName: s.seller,
        excerpt: s.reply,
        count: 3,
        recipient: "buyer",
      }),
    },
    {
      name: t.names.messageLink,
      subject: newMessagesSubject(s.buyer, 1),
      element: NewMessagesEmail({ ...message, excerpt: null, excerptHidden: true }),
    },
    {
      name: t.names.alertDigest,
      subject: alertDigestSubject(8),
      element: AlertDigestEmail({
        firstName: s.buyer,
        listings: alertListings,
        total: 8,
        alerts: [
          {
            name: s.alerts[0],
            count: 5,
            url: `${site}/acheter?ville=savigny-sur-orge&type=maison`,
          },
          { name: s.alerts[1], count: 4, url: `${site}/acheter?ville=epinay-sur-orge&rayon=5` },
        ],
        alertsUrl: `${site}/acquereur/alertes`,
        siteUrl: site,
      }),
    },
    {
      name: t.names.similarListings,
      subject: similarListingsSubject("Savigny-sur-Orge"),
      element: SimilarListingsEmail({
        firstName: s.buyer,
        soldTitle: s.title,
        city: "Savigny-sur-Orge",
        listings: alertListings.slice(0, 2),
        searchUrl: `${site}/acheter?ville=savigny-sur-orge`,
        alertsUrl: `${site}/acquereur/alertes`,
        siteUrl: site,
      }),
    },
    {
      name: t.names.notaryFile,
      subject: notaryFileSubject("63 rue du Mauregard, Épinay-sur-Orge"),
      element: NotaryFileEmail({
        notaryName: s.notary.notaryName,
        sellerName: s.notary.sellerName,
        address: "63 rue du Mauregard, 91360 Épinay-sur-Orge",
        view: notaryEmailView(readNotarySummary(s.notary.summary)),
        count: notaryPieces.length,
        validUntil: s.notary.validUntil,
        url: `${site}/notaire/exemple`,
        siteUrl: site,
        pieces: notaryPieces,
      }),
    },
  ];
}

export default async function EmailsPage() {
  if (isProduction()) notFound();
  const rendered = await Promise.all(
    previews().map(async (preview) => ({ ...preview, html: await render(preview.element) })),
  );
  return (
    <FacadeRoot className="min-h-dvh bg-lk-bg">
      <main className="lk-frame flex flex-col gap-8 py-10">
        <div className="flex flex-col gap-2">
          <Link href="/design" className="text-lk-secondary font-semibold text-lk-blue underline">
            {t.back}
          </Link>
          <h1 className="text-lk-h1 font-bold text-wide text-lk-ink lg:text-lk-h1-lg">{t.title}</h1>
          <p className="max-w-lk-prose text-lk-body text-lk-ink-2">{t.lead}</p>
        </div>
        {rendered.map((preview) => (
          <section key={preview.name} className="flex flex-col gap-2">
            <h2 className="text-lk-h3 font-bold text-wide text-lk-ink">{preview.name}</h2>
            <p className="text-lk-secondary text-lk-ink-2">
              {t.subject} : {preview.subject}
            </p>
            <iframe
              title={t.frame(preview.name)}
              srcDoc={preview.html}
              sandbox=""
              className="h-200 w-full max-w-150 rounded-lk-md border border-lk-line bg-lk-surface"
            />
          </section>
        ))}
      </main>
    </FacadeRoot>
  );
}
