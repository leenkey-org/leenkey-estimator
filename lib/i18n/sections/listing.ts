// Texts of the interface, part « listing » (CLAUDE.md section 9; lib/i18n/fr.ts gathers them).
// L1-17: listing page /annonce/[slug] (SPEC-V2 8.5, docs/DESIGN.md 10.2, 10.3, 12.7, 12.8).

export const frListing = {
  photoAlt: (index: number, total: number, subject: string) =>
    `Photo ${index} sur ${total}, ${subject}`,
  metaTitle: (summary: string, place: string, price: string) =>
    `${summary} ${place} · ${price} · Leenkey`,
  breadcrumb: "Fil d'Ariane",
  breadcrumbRoot: "Acheter",
  // The back link of a listing, the button over the mobile gallery included.
  backToListings: "Retour aux annonces",
  // L1-60, in the way of Airbnb: the actions beside the title, over the
  // mobile photo; the type and the place, the facts in one line; the seller;
  // the strong points, from the data of the listing only.
  share: {
    label: "Partager",
    copied: "Lien de l'annonce copié.",
    error: "Le lien n'a pas pu être copié. Copiez l'adresse de la page.",
  },
  overview: (kind: string, place: string) => `${kind} ${place}`,
  host: {
    title: (firstName: string) => `Proposé par ${firstName}`,
    unknown: "Proposé par le propriétaire",
    owner: "Propriétaire",
  },
  highlights: {
    label: "Points forts",
    commission: {
      title: "Sans commission d'agence",
      text: "Vous achetez directement au propriétaire.",
    },
    garden: "Jardin",
    terrace: "Terrasse",
    balcony: "Balcon",
    outdoorText: "Un espace extérieur avec le bien.",
    parking: { title: "Parking", text: "Stationnement avec le bien." },
    elevator: {
      title: "Ascenseur",
      text: (floor: string) => `${floor} étage, immeuble avec ascenseur.`,
    },
    energy: {
      title: (dpe: string) => `Classe énergie ${dpe}`,
      text: "Diagnostic de performance énergétique (DPE).",
    },
    newBuild: {
      title: "Logement neuf",
      text: (year: number | null) => (year ? `Construit en ${year}.` : "Un bien neuf."),
    },
  },
  summary: {
    rooms: (rooms: number) => (rooms === 1 ? "1 pièce" : `${rooms} pièces`),
  },
  // L1-16: the area of the listing, never its address (docs/DESIGN.md 8).
  // L2-05: the summary of the listing written by the assistant.
  assistantNote: { title: "Résumé par l'assistant" },
  map: {
    title: "Où se situe le bien",
    region: "Carte du secteur du bien",
    sector: (place: string) => `Secteur approximatif, ${place}`,
    streetView: "Voir la rue",
    backToMap: "Revenir à la carte",
    noStreetView: "Pas de vue de la rue dans ce secteur.",
    streetViewError: "La vue de la rue n'a pas pu s'ouvrir. Réessayez dans un instant.",
  },
  gallery: {
    none: "Pas encore de photo pour ce bien.",
    counter: (index: number, total: number) => `${index} / ${total}`,
    open: (index: number, total: number) => `Agrandir la photo ${index} sur ${total}`,
    // The button over the desktop mosaic (L1-60).
    all: "Afficher toutes les photos",
    viewer: "Photos du bien",
    close: "Fermer",
    previous: "Photo précédente",
    next: "Photo suivante",
  },
  priceBlock: {
    perSquareMetre: (value: string) => `${value}, sans commission`,
  },
  keyFigures: {
    surface: "surface",
    land: "terrain",
    rooms: (rooms: number) => (rooms === 1 ? "pièce" : "pièces"),
    bedrooms: (bedrooms: number) => (bedrooms === 1 ? "chambre" : "chambres"),
    floor: "étage",
    levels: (levels: number) => (levels === 1 ? "niveau" : "niveaux"),
    orientation: "exposition",
    buildYear: "construction",
    groundFloor: "RDC",
    basement: "sous-sol",
  },
  ordinal: (value: number) => (value === 1 ? "1er" : `${value}e`),
  contact: {
    owner: (firstName: string) => `${firstName}, propriétaire`,
    ownerUnknown: "Le propriétaire",
    accompanied: "Vente accompagnée par Leenkey",
  },
  description: {
    title: "Le bien",
    more: "Lire la suite",
    less: "Réduire",
  },
  facts: {
    title: "Ce que vous savez avant de visiter",
    // The first ones, then all of them in a dialog (L1-60).
    all: (count: number) => `Afficher les ${count} caractéristiques`,
    close: "Fermer",
    // Groups of the grid of the listing page (L1-55).
    sections: {
      property: "Caractéristiques",
      energy: "Énergie",
      costs: "Coûts et copropriété",
      /** Without a co-ownership: the property tax alone. */
      costsOnly: "Coûts",
    },
    notProvided: "Non renseigné",
    yes: "Oui",
    no: "Non",
    none: "Aucun",
    charges: "Charges de copropriété",
    // The yearly amount first (code de la construction L.721-1), then its
    // monthly equivalent (DECISIONS.md 2026-12-20).
    chargesValue: (yearly: string, monthly: string) => `${yearly} / an (soit ${monthly} / mois)`,
    propertyTax: "Taxe foncière",
    propertyTaxValue: (amount: string) => `${amount} / an`,
    dpe: "Classe énergie (DPE)",
    ges: "Émissions (GES)",
    notSubject: "Non soumis au DPE",
    // L1-66: the figures of the label, beside its classes.
    classWithFigure: (letter: string, figure: string) => `${letter} · ${figure}`,
    energyUseValue: (value: string) => `${value} kWh/m²/an`,
    gesEmissionsValue: (value: string) => `${value} kg CO₂/m²/an`,
    heating: "Chauffage",
    type: "Type de bien",
    surface: "Surface habitable",
    landSurface: "Surface du terrain",
    carrez: "Surface Carrez",
    rooms: "Pièces",
    bedrooms: "Chambres",
    floor: "Étage",
    floorOf: (floor: string, total: number) => `${floor} sur ${total}`,
    groundFloor: "Rez-de-chaussée",
    basement: "Sous-sol",
    levels: "Niveaux",
    elevator: "Ascenseur",
    orientation: "Exposition",
    construction: "Construction",
    newBuild: "Neuf",
    buildYearNew: (year: number) => `${year}, neuf`,
    outdoor: "Extérieur",
    parking: "Stationnement",
    cellar: "Cave",
    coproLots: "Lots de copropriété",
    votedWorks: "Travaux votés",
    procedures: "Procédures en cours",
    // DECISIONS.md 2026-12-05 (avenant n° 2): a buyer knows a property is
    // sold with a tenant; never the deposit nor the payments of the rent.
    occupancy: "Occupation",
    free: "Libre à la vente",
    rented: "Vendu loué",
    leaseKinds: {
      vide: "location vide",
      meuble: "location meublée",
      commercial: "bail commercial",
      professionnel: "bail professionnel",
      autre: "autre bail",
    },
    rentValue: (amount: string) => `loyer ${amount} / mois hors charges`,
    leaseEndValue: (day: string) => `échéance le ${day}`,
    // The seller's own page only: never public.
    residenceUse: "Pour vous, ce bien est",
    residenceUses: {
      principale: "Résidence principale",
      secondaire: "Résidence secondaire",
      locative: "Bien locatif",
    },
  },
  // L1-65: the mentions a listing for sale carries (code de la construction
  // L126-33 ; Géorisques: Cédric, 2026-11-09). Wordings: DECISIONS Q77.
  energy: {
    // The block of the two scales of the DPE (DECISIONS.md 2026-12-20).
    title: "Performance énergétique",
    label: "Informations réglementaires",
    exempt: "Non soumis au DPE.",
    exemptFor: (reason: string) => `Non soumis au DPE (motif\u00A0: ${reason}).`,
    excessive: "Logement à consommation énergétique excessive.",
    costs: (min: string, max: string, year: number) =>
      `Montant estimé des dépenses annuelles d'énergie pour un usage standard\u00A0: entre ${min} et ${max} par an. Prix moyens des énergies indexés au 1er janvier ${year} (abonnements compris).`,
    risks:
      "Les informations sur les risques auxquels ce bien est exposé sont disponibles sur le site Géorisques\u00A0:",
    risksLink: "www.georisques.gouv.fr",
  },
  actions: {
    contact: "Contacter le vendeur",
    // The mobile bar, beside the price (L1-60).
    contactShort: "Contacter",
    visit: "Demander une visite",
    offer: "Faire une offre",
    // Under the two icons of the mobile bar (audit UX P-09, Cédric 2026-12-10).
    visitShort: "Visite",
    offerShort: "Offre",
    accountRequired:
      "Un compte acquéreur est nécessaire pour contacter le vendeur, demander une visite ou faire une offre.",
    // The preview of the seller before sending (L1-13).
    inactive: "Dans l'aperçu, ces boutons sont inactifs.",
  },
  // The title and the action of errors.notFound.
  notFound: {
    metaTitle: "Annonce introuvable · Leenkey",
    text: "L'annonce a peut-être été vendue ou retirée par son propriétaire.",
  },
} as const;
