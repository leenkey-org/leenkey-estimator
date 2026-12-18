import type { ReactElement } from "react";
import { propertyLine } from "@/leenkey/properties/property-line";
import { AccountNoticeEmail } from "@/emails/account-notice";
import { AccountSuspendedEmail } from "@/emails/account-suspended";
import { AccountsCreatedEmail } from "@/emails/accounts-created";
import { AlertDigestEmail, SimilarListingsEmail } from "@/emails/alert-digest";
import { CaseRequestsEmail } from "@/emails/case-requests";
import { DocumentAccessRequestedEmail } from "@/emails/document-access-requested";
import { DocumentNeedsAttentionEmail } from "@/emails/document-needs-attention";
import { DocumentsSharedEmail } from "@/emails/documents-shared";
import { DocumentsToRefreshEmail } from "@/emails/documents-to-refresh";
import { ListingDecisionEmail } from "@/emails/listing-decision";
import { ListingReceivedEmail, ListingToReviewEmail } from "@/emails/listing-submitted";
import { ListingsToReviewEmail } from "@/emails/listings-to-review";
import { NewMessagesEmail } from "@/emails/new-messages";
import { OfferAnsweredEmail } from "@/emails/offer-answered";
import { OfferExpiredEmail } from "@/emails/offer-expired";
import { OfferReceivedEmail } from "@/emails/offer-received";
import { OfferWithdrawnEmail } from "@/emails/offer-withdrawn";
import { OffersAcceptedEmail } from "@/emails/offers-accepted";
import { PlanActivatedEmail } from "@/emails/plan-activated";
import { PlanEndingEmail } from "@/emails/plan-ending";
import { PlanPurchasedEmail } from "@/emails/plan-purchased";
import { PlanRefundedEmail } from "@/emails/plan-refunded";
import { ReportsToReviewEmail } from "@/emails/reports-to-review";
import { TwoFactorChangedEmail } from "@/emails/two-factor-changed";
import { UserWarnedEmail } from "@/emails/user-warned";
import { VisitBookedEmail } from "@/emails/visit-booked";
import { VisitCancelledEmail } from "@/emails/visit-cancelled";
import { VisitFeedbackEmail } from "@/emails/visit-feedback";
import { VisitInvitedEmail } from "@/emails/visit-invited";
import { VisitReminderEmail } from "@/emails/visit-reminder";
import { WithdrawalReceivedEmail } from "@/emails/withdrawal-received";
import { WithdrawalsToProcessEmail } from "@/emails/withdrawals-to-process";

// Every template of emails/ with example data (« Refonte des e-mails »,
// avenant n° 2): rendered by email-gallery.test.ts, which checks the common
// blocks of each and, with EMAIL_EXPORT_DIR, writes them as HTML files to
// look at in a browser.

export const SITE = "https://leenkey.fr";
const CONTACT = "contact@leenkey.fr";
/** The title of the listing, as its seller wrote it. */
const PROPERTY = "Bel appartement lumineux avec balcon";
/** « Appartement · 3 pièces · Épinay-sur-Orge » (DECISIONS.md 2026-12-09). */
export const PROPERTY_LINE = propertyLine({
  type: "appartement",
  rooms: 3,
  surfaceM2: 68,
  city: "Épinay-sur-Orge",
});

export const planActivatedSample = {
  firstName: "Bruno",
  planName: "Accompagné",
  property: "LK-0009",
  propertyLine: PROPERTY_LINE,
  amount: "990 €",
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
  invoice: "attached" as const,
  invoicesUrl: `${SITE}/vendeur/formule#factures`,
  planUrl: `${SITE}/vendeur/formule`,
  siteUrl: SITE,
};

export const planRefundedSample = {
  firstName: "Bruno",
  planName: "Accompagné",
  property: "LK-0009",
  propertyLine: PROPERTY_LINE,
  amount: "990 €",
  issuedOn: "9 novembre 2026",
  withdrawnOn: "5 novembre 2026",
  creditNoteNumber: "LK-0001-CN-01",
  creditNoteAttached: true,
  documentsUrl: `${SITE}/vendeur/formule#factures`,
  siteUrl: SITE,
};

export const offerReceivedSample = {
  firstName: "Bruno",
  buyerFirstName: "Chloé",
  property: PROPERTY,
  propertyLine: PROPERTY_LINE,
  price: "338 000 €",
  asking: "350 000 €",
  gap: "−12 000 € · −3,4 %",
  financing: "Justificatif vérifié",
  validUntil: "18/11/2026 à 14:00",
  offerUrl: `${SITE}/vendeur/offres/o1`,
  siteUrl: SITE,
};

export const visitBookedSample = {
  firstName: "Chloé",
  seller: false,
  buyerFirstName: "Chloé",
  property: PROPERTY,
  propertyLine: PROPERTY_LINE,
  date: "samedi 21 novembre à 10 h 30",
  address: "12 rue des Lilas, 91360 Épinay-sur-Orge",
  sheetUrl: `${SITE}/visites/v1/fiche`,
  visitUrl: `${SITE}/visites/v1`,
  siteUrl: SITE,
};

export const newMessagesSample = {
  firstName: "Bruno",
  senderName: "Chloé",
  listingTitle: PROPERTY,
  propertyLine: PROPERTY_LINE,
  excerpt: "Bonjour, l'appartement est-il toujours disponible ? Je peux visiter samedi matin.",
  count: 2,
  recipient: "seller" as const,
  conversationUrl: `${SITE}/messages/c1`,
  siteUrl: SITE,
};

export const withdrawalReceivedSample = {
  firstName: "Bruno",
  planName: "Sérénité",
  property: "LK-0009",
  propertyLine: PROPERTY_LINE,
  requestedAt: "26 novembre 2026 à 10:05",
  orderedOn: "25 novembre 2026",
  amount: "1 500 €",
  earlyStart: false,
  replaced: null,
  keptPlanName: null,
  stops: [
    "Conseiller dédié",
    "Accompagnement administratif jusqu'à la signature de l'acte authentique",
  ],
  planUrl: `${SITE}/vendeur/formule`,
  siteUrl: SITE,
};

const listings = [
  {
    title: PROPERTY,
    city: "Épinay-sur-Orge",
    line: PROPERTY_LINE,
    price: "239 000 €",
    facts: "68 m² · 3 pièces",
    url: `${SITE}/annonce/appartement-lk0042`,
  },
  {
    title: "Maison familiale avec jardin",
    city: "Savigny-sur-Orge",
    line: propertyLine({ type: "maison", rooms: 5, surfaceM2: 110, city: "Savigny-sur-Orge" }),
    price: "389 000 €",
    facts: "110 m² · 5 pièces",
    url: `${SITE}/annonce/maison-lk0043`,
  },
];

export type EmailSample = { name: string; element: ReactElement };

export function emailSamples(): EmailSample[] {
  const site = SITE;
  return [
    {
      name: "account-notice",
      element: AccountNoticeEmail({
        firstName: "Chloé",
        title: "Votre justificatif est vérifié",
        paragraphs: ["Nous avons contrôlé votre justificatif de financement (offre de prêt)."],
        more: ["Les vendeurs voient ce statut, jamais le document."],
        notes: ["Ce contrôle ne garantit pas l'obtention de votre financement."],
        action: { href: `${site}/acquereur/profil`, label: "Voir mon projet d'achat" },
        why: "Vous recevez cet email parce que vous avez déposé un justificatif sur Leenkey.",
        siteUrl: site,
      }),
    },
    {
      name: "account-suspended",
      element: AccountSuspendedEmail({
        firstName: "Chloé",
        reason: "Messages répétés hors de la plateforme.",
        contactEmail: CONTACT,
        siteUrl: site,
      }),
    },
    ...(["enabled", "disabled", "removed"] as const).map((change) => ({
      name: `two-factor-${change}`,
      element: TwoFactorChangedEmail({
        firstName: "Chloé",
        change,
        contactEmail: CONTACT,
        siteUrl: site,
      }),
    })),
    {
      name: "accounts-created",
      element: AccountsCreatedEmail({
        items: [
          { name: "Alice M.", roles: "Vendeur" },
          { name: "Chloé D.", roles: "Acquéreur" },
        ],
        url: `${site}/admin/utilisateurs`,
        siteUrl: site,
      }),
    },
    {
      name: "alert-digest",
      element: AlertDigestEmail({
        firstName: "Chloé",
        listings,
        total: 5,
        alerts: [
          { name: "Épinay-sur-Orge, appartement", count: 3, url: `${site}/acheter?ville=epinay` },
          { name: "Savigny-sur-Orge, maison", count: 2, url: `${site}/acheter?ville=savigny` },
        ],
        alertsUrl: `${site}/acquereur/alertes`,
        siteUrl: site,
      }),
    },
    {
      name: "similar-listings",
      element: SimilarListingsEmail({
        firstName: "Chloé",
        soldTitle: "Maison 5 pièces",
        city: "Savigny-sur-Orge",
        listings,
        searchUrl: `${site}/acheter?ville=savigny`,
        alertsUrl: `${site}/acquereur/alertes`,
        siteUrl: site,
      }),
    },
    {
      name: "case-requests",
      element: CaseRequestsEmail({
        items: [{ name: "Alice D.", reference: "LK-0003", subject: "Litige avec un acquéreur" }],
        url: `${site}/admin/dossiers`,
        siteUrl: site,
      }),
    },
    {
      name: "document-access-requested",
      element: DocumentAccessRequestedEmail({
        firstName: "Bruno",
        buyerFirstName: "Chloé",
        property: PROPERTY,
        propertyLine: PROPERTY_LINE,
        financing: "Justificatif vérifié",
        requestUrl: `${site}/vendeur/biens/p1/documents`,
        siteUrl: site,
      }),
    },
    {
      name: "document-needs-attention",
      element: DocumentNeedsAttentionEmail({
        firstName: "Bruno",
        property: PROPERTY,
        propertyLine: PROPERTY_LINE,
        documents: [
          { title: "PV 2024", problem: "illisible" },
          { title: null, problem: "ne semble pas correspondre au type choisi" },
        ],
        documentsUrl: `${site}/vendeur/biens/p1/documents`,
        siteUrl: site,
      }),
    },
    {
      name: "documents-shared",
      element: DocumentsSharedEmail({
        firstName: "Chloé",
        count: 3,
        property: PROPERTY,
        city: "Épinay-sur-Orge",
        propertyLine: PROPERTY_LINE,
        documentsUrl: `${site}/acquereur/documents`,
        siteUrl: site,
      }),
    },
    {
      name: "documents-to-refresh",
      element: DocumentsToRefreshEmail({
        firstName: "Bruno",
        property: PROPERTY,
        propertyLine: PROPERTY_LINE,
        documents: [
          {
            label: "DPE",
            title: "DPE 2016",
            state: "À actualiser",
            why: "Daté du 10 janvier 2016, valable jusqu'au 31 décembre 2024.",
            piece: "Un DPE récent.",
          },
        ],
        documentsUrl: `${site}/vendeur/biens/p1/documents`,
        siteUrl: site,
      }),
    },
    ...(["published", "rejected", "suspended"] as const).map((decision) => ({
      name: `listing-${decision}`,
      element: ListingDecisionEmail({
        decision,
        firstName: "Bruno",
        title: PROPERTY,
        propertyLine: PROPERTY_LINE,
        reference: "LK-0042",
        reason: decision === "published" ? undefined : "Les photos sont floues : à remplacer.",
        listingUrl: `${site}/annonce/appartement-lk0042`,
        sellerUrl: `${site}/vendeur`,
        contactEmail: CONTACT,
        siteUrl: site,
      }),
    })),
    {
      name: "listing-received",
      element: ListingReceivedEmail({
        firstName: "Bruno",
        title: PROPERTY,
        propertyLine: PROPERTY_LINE,
        reference: "LK-0042",
        sellerUrl: `${site}/vendeur`,
        siteUrl: site,
      }),
    },
    {
      name: "listing-to-review",
      element: ListingToReviewEmail({
        title: PROPERTY,
        reference: "LK-0042",
        propertyLine: PROPERTY_LINE,
        place: "Épinay-sur-Orge (91360)",
        price: "239 000 €",
        sellerName: "Bruno",
        adminUrl: `${site}/admin/annonces/l1`,
        siteUrl: site,
      }),
    },
    {
      name: "listings-to-review",
      element: ListingsToReviewEmail({
        items: [
          {
            title: PROPERTY,
            details: "LK-0042 · Épinay-sur-Orge (91360) · 239 000 €",
            adminUrl: `${site}/admin/annonces/l1`,
          },
          {
            title: "Maison 5 pièces",
            details: "LK-0043 · Savigny-sur-Orge (91600) · 389 000 €",
            adminUrl: `${site}/admin/annonces/l2`,
          },
        ],
        listUrl: `${site}/admin/annonces?statut=a-valider`,
        siteUrl: site,
      }),
    },
    { name: "new-messages", element: NewMessagesEmail(newMessagesSample) },
    {
      name: "offer-answered",
      element: OfferAnsweredEmail({
        firstName: "Chloé",
        accepted: true,
        property: PROPERTY,
        propertyLine: PROPERTY_LINE,
        price: "338 000 €",
        message: "Merci pour votre offre, nous en parlons avec notre notaire.",
        offerUrl: `${site}/offres/o1`,
        siteUrl: site,
      }),
    },
    {
      name: "offer-expired",
      element: OfferExpiredEmail({
        firstName: "Chloé",
        seller: false,
        property: PROPERTY,
        propertyLine: PROPERTY_LINE,
        price: "338 000 €",
        expiredAt: "18/11/2026 à 14:00",
        offerUrl: `${site}/offres/o1`,
        siteUrl: site,
      }),
    },
    { name: "offer-received", element: OfferReceivedEmail(offerReceivedSample) },
    {
      name: "offer-withdrawn",
      element: OfferWithdrawnEmail({
        firstName: "Bruno",
        buyerFirstName: "Chloé",
        property: PROPERTY,
        propertyLine: PROPERTY_LINE,
        price: "338 000 €",
        withdrawnAt: "14/11/2026 à 10:12",
        offerUrl: `${site}/vendeur/offres/o1`,
        siteUrl: site,
      }),
    },
    {
      name: "offers-accepted",
      element: OffersAcceptedEmail({
        items: [
          { reference: "LK-2026-00012", property: "LK-0042 · Épinay-sur-Orge", price: "338 000 €" },
        ],
        url: `${site}/admin/offres`,
        siteUrl: site,
      }),
    },
    { name: "plan-activated", element: PlanActivatedEmail(planActivatedSample) },
    {
      name: "plan-ending",
      element: PlanEndingEmail({
        firstName: "Bruno",
        planName: "Sérénité",
        property: "LK-0009",
        propertyLine: PROPERTY_LINE,
        endsOn: "2 décembre 2026",
        planUrl: `${site}/vendeur/formule`,
        siteUrl: site,
      }),
    },
    {
      name: "plan-purchased",
      element: PlanPurchasedEmail({
        planName: "Sérénité",
        upgrade: true,
        property: "LK-0009",
        propertyLine: PROPERTY_LINE,
        seller: "Bruno Lefèvre",
        amount: "510 €",
        earlyStart: true,
        casesUrl: `${site}/admin/dossiers`,
        siteUrl: site,
      }),
    },
    { name: "plan-refunded", element: PlanRefundedEmail(planRefundedSample) },
    {
      name: "reports-to-review",
      element: ReportsToReviewEmail({
        items: [{ reason: "Propos déplacés", reference: "LK-0042" }],
        url: `${site}/admin/signalements`,
        siteUrl: site,
      }),
    },
    {
      name: "user-warned",
      element: UserWarnedEmail({
        firstName: "Chloé",
        reason: "Merci de garder un ton courtois dans vos échanges.",
        contactEmail: CONTACT,
        siteUrl: site,
      }),
    },
    { name: "visit-booked", element: VisitBookedEmail(visitBookedSample) },
    {
      name: "visit-booked-seller",
      element: VisitBookedEmail({
        ...visitBookedSample,
        firstName: "Bruno",
        seller: true,
        address: null,
        sheetUrl: null,
      }),
    },
    {
      name: "visit-cancelled",
      element: VisitCancelledEmail({
        firstName: "Chloé",
        seller: false,
        buyerFirstName: "Chloé",
        property: PROPERTY,
        propertyLine: PROPERTY_LINE,
        date: "samedi 21 novembre à 10 h 30",
        visitUrl: `${site}/visites/v1`,
        siteUrl: site,
      }),
    },
    {
      name: "visit-feedback",
      element: VisitFeedbackEmail({
        firstName: "Chloé",
        seller: false,
        buyerFirstName: "Chloé",
        property: PROPERTY,
        propertyLine: PROPERTY_LINE,
        date: "samedi 21 novembre à 10 h 30",
        visitUrl: `${site}/visites/v1`,
        siteUrl: site,
      }),
    },
    {
      name: "visit-invited",
      element: VisitInvitedEmail({
        firstName: "Chloé",
        sellerFirstName: "Bruno",
        property: PROPERTY,
        city: "Épinay-sur-Orge",
        propertyLine: PROPERTY_LINE,
        validUntil: "mercredi 25 novembre à 18 h",
        bookingUrl: `${site}/visites/invitation/t1`,
        siteUrl: site,
      }),
    },
    {
      name: "visit-reminder",
      element: VisitReminderEmail({
        firstName: "Chloé",
        seller: false,
        buyerFirstName: "Chloé",
        property: PROPERTY,
        propertyLine: PROPERTY_LINE,
        date: "samedi 21 novembre à 10 h 30",
        address: "12 rue des Lilas, 91360 Épinay-sur-Orge",
        visitUrl: `${site}/visites/v1`,
        siteUrl: site,
      }),
    },
    { name: "withdrawal-received", element: WithdrawalReceivedEmail(withdrawalReceivedSample) },
    {
      name: "withdrawals-to-process",
      element: WithdrawalsToProcessEmail({
        items: [
          {
            planName: "Accompagné",
            property: "LK-0009",
            amount: "990 €",
            requestedAt: "5 novembre 2026 à 14:05",
            earlyStart: false,
            backTo: "Autonomie",
          },
        ],
        casesUrl: `${site}/admin/remboursements`,
        siteUrl: site,
      }),
    },
  ];
}
