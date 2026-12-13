// Texts of the interface, part « saleDashboard » (CLAUDE.md section 9; lib/i18n/fr.ts gathers them).
// « Ma vente », the dashboard of a sale (L1-24, SPEC-V2 8.7, DESIGN.md 12.3).

// « Message reçu le 18 nov. » or « Message reçu hier. »: a short date takes
// « le » and already ends with its period (audit UX, 2026-12: « 18 nov.. »).
const received = (since: string) =>
  `Message reçu ${/^\d/.test(since) ? "le " : ""}${since}${since.endsWith(".") ? "" : "."}`;

export const frSaleDashboard = {
  title: "Ma vente",
  switch: { trigger: "Changer de bien" },
  figures: (price: string, published: string | null) =>
    published ? `${price} · publié le ${published}` : price,
  step: (position: number, total: number, title: string) =>
    `Étape ${position} sur ${total} · ${title}`,
  // Above the name of the step in the header (2026-11-25).
  stepOf: (position: number, total: number) => `Étape ${position} sur ${total}`,
  next: {
    label: "Prochaine action",
    rejected: {
      title: "Corrigez votre annonce",
      text: "Nous vous indiquons ce qu'il faut modifier avant de la publier.",
      action: "Corriger l'annonce",
      secondary: "Voir le bien",
    },
    // Rule 3 (L1-34): the adviser wrote, the seller has not read it yet.
    advisor: {
      title: "Votre conseiller Leenkey vous a écrit",
      text: (since: string) => received(since),
      action: "Lire le message",
    },
    waiting: {
      title: (firstName: string | null) =>
        firstName ? `Répondez à ${firstName}` : "Répondez à un acquéreur",
      text: (since: string) => `${received(since)} Une réponse rapide garde l'acquéreur intéressé.`,
      action: "Répondre",
      secondary: "Toutes les conversations",
    },
    task: {
      // What to do, for the tasks a seller does (their titles say them done).
      titles: {
        property_complete: "Complétez la fiche du bien",
        photos_min6: "Ajoutez au moins 6 photos",
        listing_written: "Rédigez votre annonce",
        listing_submitted: "Envoyez-nous votre annonce",
        deed_signed: "Indiquez que le bien est vendu",
        price_strategy: "Définissez votre prix de mise en vente",
        notary_chosen: "Choisissez votre notaire",
        notary_file_complete: "Complétez le dossier pour le notaire",
        notary_file_sent: "Transmettez le dossier au notaire",
        precontract_signed: "Déposez l'avant-contrat signé",
        conditions_lifted: "Faites lever les conditions suspensives",
      } as Record<string, string>,
      text: (step: string) => `Étape «\u00A0${step}\u00A0».`,
      action: "Continuer",
      done: "C'est fait",
      secondary: "Toutes les étapes",
    },
    advice: { listing: "Voir l'annonce en ligne", sheet: "Voir le bien" },
    review: {
      title: "Nous relisons votre annonce",
      text: "Nous la relisons sous 24\u00A0h et vous prévenons par email.",
    },
    // DECISIONS.md 2026-12-06: your answers against your documents.
    points: {
      title: (count: number) =>
        count > 1
          ? `${count} points à vérifier dans votre dossier`
          : "1 point à vérifier dans votre dossier",
      text: "Certaines de vos réponses diffèrent de ce qu'indiquent vos documents. Vérifiez-les\u00A0: l'acquéreur et son notaire liront ces documents.",
      action: "Voir les points à vérifier",
    },
    // « Documents périmés ou incomplets » (avenant n° 2, DECISIONS.md 2026-12-08).
    refresh: {
      title: (count: number) =>
        count > 1 ? `${count} documents à actualiser` : "1 document à actualiser",
      text: "D'après les dates lues dans votre dossier, des pièces sont à actualiser ou à compléter avant de les transmettre au notaire.",
      action: "Voir les documents à actualiser",
    },
  },
  stats: {
    label: "Votre annonce en chiffres",
    views: (count: number) => (count > 1 ? "vues · 7 j" : "vue · 7 j"),
    contacts: (count: number) => (count > 1 ? "contacts" : "contact"),
    qualified: (count: number) => (count > 1 ? "qualifiés" : "qualifié"),
  },
  todo: {
    title: "À faire",
    all: "Toutes les étapes",
    // Beside the title (2026-11-25): « 1 tâche sur 4 faite ».
    progress: (done: number, total: number) =>
      done > 1 ? `${done} tâches sur ${total} faites` : `${done} tâche sur ${total} faite`,
    states: { done: "Fait", current: "À faire maintenant", todo: "À venir" },
    leenkey: "Par votre conseiller Leenkey",
    automatic: "Se coche automatiquement",
    manual: "À cocher quand c'est fait",
    // The button of a task (DECISIONS.md 2026-12-13, leenkey/properties/task-buttons.ts):
    // where it is done, the task ticked from what Leenkey then holds.
    actions: {
      complete: "Compléter",
      photos: "Ajouter des photos",
      checklist: "Voir la liste",
      diagnostics: "Voir les diagnostics",
      price: "Définir mon prix",
      write: "Rédiger",
      submit: "Envoyer",
      slots: "Ouvrir des créneaux",
      notary: "Choisir",
      send: "Transmettre",
      upload: "Déposer",
      sold: "Indiquer la vente",
    },
    actionLabel: (label: string, title: string) => `${label}\u00A0: ${title}`,
    markDone: "Fait",
    markUndone: "Annuler",
    markDoneLabel: (title: string) => `Marquer «\u00A0${title}\u00A0» comme fait`,
    markUndoneLabel: (title: string) => `Remettre «\u00A0${title}\u00A0» à faire`,
    error: "Ça n'a pas fonctionné. Réessayez dans un instant.",
  },
  conversations: {
    title: "Conversations",
    all: "Toutes les conversations",
    empty: "Pas encore de message. Les acquéreurs vous écrivent depuis votre annonce.",
  },
  draft: {
    title: "Terminez votre annonce",
    text: "Votre bien est enregistré. Il reste quelques étapes avant de nous l'envoyer.",
    action: "Reprendre la création",
  },
  sold: {
    title: "Vente terminée",
    text: "Félicitations. Voici le bilan de votre vente sur Leenkey.",
    price: "prix de vente",
    askedPrice: "dernier prix affiché",
    days: (count: number) => (count > 1 ? "jours en vente" : "jour en vente"),
    contacts: (count: number) => (count > 1 ? "contacts" : "contact"),
  },
  steps: {
    metaTitle: "Toutes les étapes · Ma vente · Leenkey",
    title: "Toutes les étapes",
    back: "Ma vente",
    current: "Étape en cours",
    done: "Terminée",
    // As « À faire » of the dashboard (audit UX, 2026-12): « 5 tâches sur 6 faites ».
    count: (done: number, total: number) =>
      done > 1 ? `${done} tâches sur ${total} faites` : `${done} tâche sur ${total} faite`,
    // The steps side by side, swiped (Younes, DECISIONS 2026-11-07).
    region: "Étapes de la vente",
    previous: "Voir l'étape précédente",
    next: "Voir l'étape suivante",
  },
} as const;
