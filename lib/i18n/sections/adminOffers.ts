// Texts of the interface, part « adminOffers » (CLAUDE.md section 9; lib/i18n/fr.ts gathers them).
// L2-07: the offers of the back office (SPEC-V2 section 17).

export const frAdminOffers = {
  metaTitle: "Offres · Back office · Leenkey",
  detailMetaTitle: (reference: string) => `${reference} · Offres · Back office · Leenkey`,
  title: "Offres",
  summary: {
    waiting: (count: number) =>
      `${count}\u00A0${count > 1 ? "offres en attente de réponse" : "offre en attente de réponse"}`,
    accepted: (count: number) => `${count}\u00A0${count > 1 ? "acceptées" : "acceptée"}`,
    total: (count: number) => `${count}\u00A0au total`,
  },
  filters: {
    label: "Statut des offres",
    all: "Toutes",
    waiting: "En attente",
    accepted: "Acceptées",
    declined: "Refusées",
    ended: "Terminées",
  },
  search: {
    label: "Rechercher une offre",
    placeholder: "Référence, ville, acquéreur ou vendeur",
    submit: "Rechercher",
  },
  // The list read from the sheet of an account.
  account: {
    note: "Offres envoyées ou reçues par ce compte.",
    clear: "Voir toutes les offres",
  },
  limited: (count: number) =>
    `Les ${count}\u00A0premières offres sont affichées\u00A0: précisez la recherche ou le filtre.`,
  table: {
    label: "Offres",
    offer: "Offre",
    property: "Bien",
    plan: "Formule",
    price: "Prix proposé",
    status: "Statut",
    sent: "Envoyée",
  },
  parties: (buyer: string, seller: string) => `${buyer} → ${seller}`,
  noName: "Compte sans nom",
  noProperty: "Annonce retirée",
  noGap: "Au prix affiché",
  openLabel: (reference: string) => `Ouvrir l'offre ${reference}`,
  sentOn: (date: string) => `Envoyée le ${date}`,
  empty: {
    title: "Aucune offre",
    text: "Les offres d'achat envoyées par les acquéreurs apparaissent ici.",
    search: (query: string) => `Aucune offre ne correspond à «\u00A0${query}\u00A0».`,
    filter: "Aucune offre avec ce statut.",
    action: "Voir toutes les offres",
  },
  retry: "Réessayer",
  error: "Les offres n'ont pas pu être chargées.",
  back: "Toutes les offres",
  detail: {
    error: "Cette offre n'a pas pu être chargée.",
    version: (version: number) => `Version ${version}`,
    facts: "Offre",
    buyer: "Acquéreur",
    seller: "Vendeur",
    property: "Bien",
    sent: "Envoyée le",
    answered: "Réponse du vendeur le",
    pdf: "Ouvrir le PDF de l'offre",
    summary: "Synthèse lue par le vendeur",
    summaryTitle: (reference: string) => `Offre ${reference}`,
    document: "Document de l'offre",
    history: "Historique",
    readOnly:
      "Lecture seule\u00A0: l'offre appartient à son acquéreur et à son vendeur. L'équipe ne l'accepte, ne la refuse et ne la modifie jamais à leur place.",
  },
  // « Marquer comme analysée »: the task of the team of the sale.
  analysis: {
    title: "Analyse avec le conseiller",
    intro:
      "La formule de ce bien comprend des explications du conseiller sur ses offres. Une fois l'offre expliquée au vendeur, sans recommandation ni négociation, cochez la tâche de sa vente.",
    mark: "Marquer comme analysée",
    doneOn: (date: string) => `Offre analysée avec le conseiller le ${date}.`,
    done: "La tâche «\u00A0Offre analysée avec le conseiller\u00A0» est cochée sur la vente.",
    stale: "La tâche était déjà cochée\u00A0: la fiche est à jour.",
    noRight:
      "La formule de ce bien ne comprend plus l'analyse de ses offres\u00A0: la fiche est à jour.",
    failed: "La tâche n'a pas pu être cochée. Réessayez dans un instant.",
  },
  precontract: {
    title: "Avant-contrat",
    intro:
      "La formule de ce bien comprend le suivi jusqu'à la signature\u00A0: vous pouvez enregistrer les dates de l'avant-contrat à la place du vendeur. La saisie est tracée.",
    none: "Aucun avant-contrat enregistré pour cette offre.",
    indicative: "Date indicative\u00A0: le notaire fait foi.",
    // An acquisition by an SCI (answer of Cédric of 2026-11-19): said to the team, plainly.
    noPeriod:
      "Acquisition par une SCI\u00A0: aucun délai de rétractation n'est affiché, ni au vendeur ni à l'acquéreur.",
  },
} as const;
