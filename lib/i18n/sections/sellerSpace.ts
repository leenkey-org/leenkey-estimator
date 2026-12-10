// Texts of the interface, part « sellerSpace » (CLAUDE.md section 9; lib/i18n/fr.ts gathers them).
// « Espace vendeur à deux niveaux » (avenant n° 2, DECISIONS.md 2026-11-27 and
// 2026-12-08): « Mon espace vendeur », the list of the sales, then « Ma vente »,
// the space of one property, its sections.

const plural = (count: number, one: string, many: string) => (count > 1 ? many : one);

export const frSellerSpace = {
  metaTitle: "Mon espace vendeur · Leenkey",
  title: "Mon espace vendeur",
  intro: "Retrouvez et pilotez l'ensemble de vos ventes.",
  tiles: {
    label: "Vos ventes en chiffres",
    online: (count: number) => plural(count, "bien en ligne", "biens en ligne"),
    sold: (count: number) => plural(count, "bien vendu", "biens vendus"),
    actions: (count: number) => plural(count, "action à faire", "actions à faire"),
  },
  sales: {
    title: "Mes ventes",
    create: "Vendre un bien",
    tabsLabel: "Mes ventes par état",
    tabs: {
      "en-cours": (count: number) => `En cours (${count})`,
      brouillons: (count: number) => `Brouillons (${count})`,
      terminees: (count: number) => `Terminées (${count})`,
    },
    loadError: "Le détail de vos ventes n'a pas pu être chargé. Réessayez dans un instant.",
  },
  card: {
    plan: (name: string) => `Formule ${name}`,
    next: "Prochaine action",
    manage: "Gérer ma vente",
    resume: "Reprendre la création",
    recap: "Voir le bilan de ma vente",
    // « Vente terminée le 12 octobre 2026, en 64 jours. »
    sold: (date: string | null, days: number | null) =>
      `Vente terminée${date ? ` le ${date}` : ""}${
        days !== null ? `, en ${days} ${plural(days, "jour", "jours")}` : ""
      }.`,
    // The name of the property after the link, for screen readers.
    manageLabel: (action: string, name: string) => `${action}\u00A0: ${name}`,
    countersLabel: "En attente",
    counters: {
      unread: (count: number) =>
        `${count} ${plural(count, "conversation non lue", "conversations non lues")}`,
      offers: (count: number) => `${count} ${plural(count, "offre à traiter", "offres à traiter")}`,
      visits: (count: number) => `${count} ${plural(count, "visite à venir", "visites à venir")}`,
      missing: (count: number) =>
        `${count} ${plural(count, "document manquant", "documents manquants")}`,
      refresh: (count: number) =>
        `${count} ${plural(count, "document à actualiser", "documents à actualiser")}`,
    },
  },
  notifications: {
    title: "Mes dernières notifications",
    fresh: (count: number) => `${count} ${plural(count, "nouvelle", "nouvelles")}`,
  },
  // « Ma vente »: the frame of the sections of one property.
  sale: {
    label: "Ma vente",
    back: "Mon espace vendeur",
    another: "Vendre un autre bien",
    all: "Toutes mes ventes",
    sectionsLabel: "Rubriques de votre bien",
    sections: {
      dashboard: "Tableau de bord",
      steps: "Étapes",
      infos: "Informations du bien",
      listing: "Annonce et photos",
      contacts: "Contacts",
      visits: "Visites",
      offers: "Offres",
      documents: "Documents",
      advisor: "Conseiller Leenkey",
      plan: "Formule",
    },
    // Read after the number of a section by screen readers (« Contacts, 2 non lues »).
    badges: {
      contacts: (count: number) => plural(count, `${count} non lue`, `${count} non lues`),
      visits: (count: number) => `${count} à venir`,
      offers: (count: number) => `${count} à traiter`,
    },
    listingTabs: { label: "Annonce et photos", listing: "Annonce", photos: "Photos" },
    metaTitle: (section: string, name: string) => `${section} · ${name} · Ma vente · Leenkey`,
  },
  dashboard: {
    title: "Tableau de bord",
    pending: {
      title: "Démarches en attente",
      empty: "Aucune démarche en attente pour le moment.",
      offers: (count: number) => `${count} ${plural(count, "offre à traiter", "offres à traiter")}`,
      visits: (count: number) => `${count} ${plural(count, "visite à venir", "visites à venir")}`,
      unread: (count: number) =>
        `${count} ${plural(count, "conversation non lue", "conversations non lues")}`,
      interventions: (count: number) =>
        `${count} ${plural(count, "demande d'intervention en cours", "demandes d'intervention en cours")}`,
    },
    documents: {
      title: "Documents",
      missing: (count: number) =>
        count > 1
          ? `${count} documents à fournir pour le dossier notaire`
          : "1 document à fournir pour le dossier notaire",
      complete: "Votre dossier notaire est complet.",
      link: "Voir mes documents",
      error: "L'état de vos documents n'a pas pu être chargé.",
    },
  },
  contacts: {
    title: "Contacts",
    intro:
      "Les acquéreurs qui vous ont écrit au sujet de ce bien. Chaque conversation s'ouvre dans la messagerie.",
    empty: "Pas encore de message. Les acquéreurs vous écrivent depuis votre annonce.",
    all: "Toute la messagerie",
    error: "Vos conversations n'ont pas pu être chargées.",
  },
  advisor: {
    title: "Conseiller Leenkey",
    intro: "Votre conseiller Leenkey vous accompagne du lundi au vendredi.",
    waiting:
      "Votre conseiller Leenkey vous écrit ici dès le début de votre formule. Il prend contact avec vous sous 1 jour ouvré.",
    interventions: "Mes demandes d'intervention",
    error: "Votre conseiller n'a pas pu être chargé.",
  },
} as const;
