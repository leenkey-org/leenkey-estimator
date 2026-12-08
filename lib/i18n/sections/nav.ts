// Texts of the interface, part « nav » (CLAUDE.md section 9; lib/i18n/fr.ts gathers them).
// L1-10: navigation shells (docs/DESIGN.md 10.6 to 10.8).

export const frNav = {
  label: "Navigation principale",
  adminLabel: "Navigation du back office",
  brand: "Leenkey",
  // The space of the admins (Younes, 2026-10-28: « Back office » for the
  // admins, « Cockpit » for the clients).
  backOffice: "Back office",
  // From the back office, back to the site (DECISIONS 2026-10-26).
  site: "Voir le site",
  links: {
    buy: "Acheter",
    sell: "Vendre",
    // Never « Estimer mon bien » (CLAUDE.md section 16, DESIGN.md 17).
    valuation: "Valoriser mon bien",
  },
  sellCta: "Vendre mon bien",
  signIn: "Mon compte",
  favourites: "Favoris",
  tabs: {
    // « Mon espace vendeur » and « Ma vente » of each property (DECISIONS.md 2026-12-08).
    sales: "Mes ventes",
    messages: "Messages",
    account: "Compte",
    search: "Chercher",
    favourites: "Favoris",
    // The way to the other side, for every account (DECISIONS 2026-10-19).
    buy: "Acheter",
    sell: "Vendre",
    listings: "Annonces",
    cases: "Dossiers",
    users: "Utilisateurs",
    assistant: "Assistant",
  },
  admin: {
    dashboard: "Tableau de bord",
    listings: "Annonces",
    users: "Utilisateurs",
    cases: "Dossiers",
    offers: "Offres",
    reports: "Signalements",
    refunds: "Remboursements",
    diagnostics: "Diagnostics",
    messages: "Messages",
    assistant: "Assistant",
    role: "Administrateur",
  },
  menu: {
    trigger: "Menu du compte",
    // The space of a client, seller or buyer (Younes, 2026-10-28).
    home: "Cockpit",
    // The plans of a seller's properties (/vendeur/formule).
    plans: "Ma formule",
    account: "Mon compte",
    signOut: "Se déconnecter",
  },
  // The column of the signed-in areas from 1 024 px (DECISIONS.md 2026-11-26):
  // the names of its two navigations and the labels no other bar has.
  sidebar: {
    buyerLabel: "Navigation de l'espace acquéreur",
    sellerLabel: "Navigation de l'espace vendeur",
    sellerSpace: "Mon espace vendeur",
    overview: "Vue d'ensemble",
    favourites: "Mes favoris",
    // As the titles of their pages (alerts.ts, buyerSpace.ts, saleFile.ts):
    // written here so that the bars do not load those parts (P-06).
    alerts: "Mes alertes",
    project: "Mon projet d'achat",
    documents: "Documents partagés",
  },
  notifications: {
    bell: "Notifications",
    bellUnread: (count: number) =>
      count === 1 ? "Notifications, 1 nouvelle" : `Notifications, ${count} nouvelles`,
    title: "Notifications",
    close: "Fermer les notifications",
    settings: "Réglages des notifications",
    emptyTitle: "Aucune notification",
    emptySeller:
      "Nous vous prévenons ici des messages, des visites et des offres reçus pour votre bien.",
    completeListing: "Compléter mon annonce",
    createAlert: "Créer une alerte",
    // The new listings of an alert have no notification here (SPEC-V2 10): an email.
    emptyBuyer:
      "Nous vous prévenons ici des réponses des vendeurs. Les nouveaux biens de vos alertes vous arrivent par email.",
    emptyAdmin: "Nous vous prévenons ici des annonces envoyées en relecture.",
    reviewListings: "Voir les annonces à valider",
  },
} as const;
