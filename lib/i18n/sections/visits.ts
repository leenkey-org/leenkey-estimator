// Visits on invitation (L3-02, SPEC-V2 14): the tab « Visites » of a
// property, the invitation from a conversation, the booking page, the page
// of a visit, the visits of the buyer home.
export const frVisits = {
  seller: {
    metaTitle: "Visites · Ma vente · Leenkey",
    title: "Visites",
    intro:
      "Ouvrez des créneaux, puis invitez les acquéreurs qui vous ont écrit ou fait une offre. Personne ne réserve sans votre invitation.",
    loadError: "Les visites n'ont pas pu être chargées. Rechargez la page.",
    offline:
      "Vous pourrez ouvrir des créneaux et inviter des acquéreurs quand votre annonce sera en ligne.",
    // The DDT before the first visit (Cédric, DECISIONS.md 2026-11-27): the
    // diagnostics the rules ask before it (LKD02), in a list under a short
    // sentence (audit UX P-05, Cédric 2026-12-10).
    ddt: {
      missing: "Déposez vos diagnostics avant la première visite\u00A0:",
      missingList: "Diagnostics à déposer",
      missingAfter:
        "Votre dossier de diagnostics techniques (DDT) peut tous les réunir. Vous pourrez ensuite ouvrir des créneaux et inviter des acquéreurs.",
      slotsKept:
        "Vos créneaux déjà ouverts sont conservés\u00A0: ils pourront être réservés une fois vos diagnostics déposés.",
      action: "Déposer mes diagnostics",
      // Only when one of them may be « Non concerné » (EXEMPTIBLE_DOCUMENTS).
      notConcerned:
        "Si votre bien n'est pas concerné par l'un d'eux (par exemple sans installation de gaz), indiquez «\u00A0Non concerné\u00A0» dans l'onglet Documents.",
    },
    slots: {
      title: "Créneaux",
      empty: "Aucun créneau à venir. Ajoutez-en un pour pouvoir inviter un acquéreur.",
      free: "Libre",
      bookedBy: (name: string) => (name ? `Réservé par ${name}` : "Réservé"),
      remove: "Retirer",
      removeAbout: (label: string) => `Retirer le créneau du ${label}`,
      form: {
        title: "Ajouter un créneau",
        day: "Date",
        time: "Heure de début",
        duration: "Durée",
        minutes: (count: number) => `${count} min`,
        submit: "Ajouter le créneau",
        added: "Créneau ajouté.",
      },
      errors: {
        auth: "Votre session a expiré. Reconnectez-vous.",
        invalid: "Indiquez une date et une heure valides.",
        tooSoon: "Un créneau commence au plus tôt dans une heure, et dans 90 jours au plus tard.",
        overlap: "Ce créneau en chevauche un autre.",
        offline: "Votre annonce n'est pas en ligne.",
        ddt: "Déposez d'abord vos diagnostics (DDT) dans l'onglet Documents de votre bien.",
        booked: "Une visite est réservée sur ce créneau\u00A0: annulez-la d'abord.",
        unavailable: "Ça n'a pas fonctionné. Réessayez.",
      },
    },
    contacts: {
      title: "Inviter un acquéreur",
      empty:
        "Aucun acquéreur ne vous a encore écrit ni fait d'offre. Vous pourrez inviter ici ceux qui le feront.",
      noSlot: "Ajoutez d'abord un créneau libre.",
      someone: "Un acquéreur",
      invite: "Inviter",
      inviteAgain: "Inviter de nouveau",
      inviteAbout: (name: string, again: boolean) =>
        again ? `Inviter de nouveau ${name}` : `Inviter ${name} à visiter`,
      invitedUntil: (date: string) => `Invité, lien valable jusqu'au ${date}`,
      hasVisit: "Visite réservée",
      sent: (name: string) =>
        `Invitation envoyée à ${name}. Son lien de réservation est valable 7 jours.`,
      errors: {
        auth: "Votre session a expiré. Reconnectez-vous.",
        invalid: "Ça n'a pas fonctionné. Réessayez.",
        noRelation: "Cet acquéreur ne vous a ni écrit ni fait d'offre sur ce bien.",
        noSlot: "Ajoutez d'abord un créneau libre.",
        offline: "Votre annonce n'est pas en ligne.",
        ddt: "Déposez d'abord vos diagnostics (DDT) dans l'onglet Documents de votre bien.",
        unavailable: "Ça n'a pas fonctionné. Réessayez.",
      },
    },
    visits: {
      upcoming: "Visites à venir",
      past: "Visites passées et annulées",
      emptyUpcoming: "Aucune visite à venir.",
      with: (name: string | null) => (name ? `Avec ${name}` : "Avec un acquéreur"),
      cancel: "Annuler la visite",
      cancelAbout: (label: string) => `Annuler la visite du ${label}`,
      // L3-03: what the buyer said of a past visit, as given (never a score).
      open: "Voir la visite",
      openAbout: (label: string) => `Voir la visite du ${label}`,
    },
  },
  status: {
    requested: "Demandée",
    confirmed: "Confirmée",
    done: "Effectuée",
    cancelled: "Annulée",
    past: "Passée",
  },
  cancelDialog: {
    title: "Annuler cette visite\u00A0?",
    seller: "L'acquéreur est prévenu. Le créneau redevient libre.",
    buyer:
      "Le vendeur est prévenu. Vous pourrez réserver un autre créneau tant que votre invitation est valide.",
    confirm: "Annuler la visite",
    back: "Retour",
    close: "Fermer",
    cancel: "Garder la visite",
    errors: {
      auth: "Votre session a expiré. Reconnectez-vous.",
      tooLate: "Il est trop tard pour annuler cette visite.",
      unavailable: "Ça n'a pas fonctionné. Réessayez.",
    },
  },
  conversation: {
    invite: "Inviter à une visite",
    invited: "Invitation envoyée. L'acquéreur peut réserver un créneau pendant 7 jours.",
    book: "Réserver un créneau",
    manage: "Gérer les créneaux",
    dialog: {
      title: (name: string) => `Inviter ${name} à visiter\u00A0?`,
      description:
        "L'acquéreur reçoit un lien pour réserver l'un de vos créneaux libres, valable 7 jours. L'adresse exacte ne lui est donnée qu'une fois la visite confirmée.",
      confirm: "Envoyer l'invitation",
      back: "Retour",
      close: "Fermer",
      cancel: "Annuler",
    },
    errors: {
      auth: "Votre session a expiré. Reconnectez-vous.",
      invalid: "L'invitation n'a pas pu être envoyée. Réessayez.",
      noRelation: "L'invitation n'a pas pu être envoyée. Réessayez.",
      offline: "Votre annonce n'est pas en ligne\u00A0: l'invitation n'est pas partie.",
      noSlot: "Ajoutez d'abord un créneau libre dans l'onglet Visites de votre bien.",
      ddt: "Déposez d'abord vos diagnostics (DDT) dans l'onglet Documents de votre bien\u00A0: ils sont nécessaires avant la première visite.",
      unavailable: "L'invitation n'a pas pu être envoyée. Réessayez.",
    },
  },
  booking: {
    metaTitle: "Réserver une visite · Leenkey",
    title: "Réserver une visite",
    about: (title: string, city: string) => [title, city].filter(Boolean).join(" · "),
    intro: "Choisissez un créneau. L'adresse exacte vous est donnée une fois la visite confirmée.",
    validUntil: (date: string) => `Invitation valable jusqu'au ${date}.`,
    slotsLabel: (day: string) => `Créneaux du ${day}`,
    submit: "Réserver ce créneau",
    choose: "Choisissez un créneau.",
    empty:
      "Aucun créneau n'est libre pour l'instant. Écrivez au vendeur pour lui en demander d'autres.",
    writeToSeller: "Mes messages",
    none: {
      title: "Cette invitation n'est plus valable",
      text: "Le lien a expiré ou a été remplacé par une invitation plus récente. Demandez au vendeur de vous inviter de nouveau.",
    },
    offline: {
      title: "Ce bien n'est plus en ligne",
      text: "L'annonce a été retirée ou mise en pause\u00A0: il n'est plus possible de réserver une visite.",
    },
    // The DDT of the property is missing (DECISIONS.md 2026-11-27): nothing the buyer can do.
    notReady: {
      title: "La réservation n'est pas encore ouverte",
      text: "Le vendeur finalise le dossier de son bien. Vous pourrez réserver un créneau avec ce même lien dès qu'il sera prêt, tant que votre invitation est valable.",
    },
    already: {
      text: "Vous avez déjà une visite réservée pour ce bien.",
      action: "Voir ma visite",
    },
    loadError: "L'invitation n'a pas pu être chargée. Rechargez la page.",
    errors: {
      auth: "Votre session a expiré. Reconnectez-vous.",
      invalid: "Choisissez un créneau.",
      expired: "Cette invitation n'est plus valable.",
      full: "Ce créneau vient d'être réservé. Choisissez-en un autre.",
      tooLate: "Ce créneau commence dans moins de 2 h\u00A0: il n'est plus réservable.",
      already: "Vous avez déjà une visite réservée pour ce bien.",
      offline: "Ce bien n'est plus en ligne.",
      notReady:
        "Le vendeur finalise le dossier de son bien\u00A0: la réservation n'est pas encore ouverte.",
      // The identity check before a visit (DECISIONS.md 2026-11-23).
      identity: "Déposez d'abord une pièce d'identité pour réserver ce créneau.",
      unavailable: "Ça n'a pas fonctionné. Réessayez.",
    },
  },
  visit: {
    metaTitle: "Ma visite · Leenkey",
    title: "Visite",
    booked: "Votre visite est réservée. Vous la retrouvez ici et dans «\u00A0Mes visites\u00A0».",
    when: "Date et heure",
    where: "Adresse",
    addressLater: "L'adresse exacte est donnée à l'acquéreur d'une visite confirmée.",
    listing: "Voir l'annonce",
    calendar: "Ajouter à mon agenda",
    cancel: "Annuler la visite",
    cancelUntil: "Vous pouvez annuler jusqu'à 2 h avant la visite.",
    cancelTooLate:
      "La visite commence dans moins de 2 h\u00A0: elle ne peut plus être annulée ici.",
    cancelled: "Cette visite est annulée.",
    past: "Cette visite est passée.",
    // The visits of the buyer (Cédric, DECISIONS.md 2026-12-09).
    back: "Mes visites",
    sellerBack: "Visites du bien",
    loadError: "La visite n'a pas pu être chargée. Rechargez la page.",
    icsSummary: (title: string) => `Visite\u00A0: ${title}`,
    icsDescription: "Visite organisée avec Leenkey.",
    property: "le bien",
    sheet: "Fiche technique du bien (PDF)",
  },
  // The technical sheet of the property, for a booked visit (DECISIONS.md
  // 2026-11-24): a PDF drawn from the listing online, nothing more than it shows.
  sheet: {
    title: "FICHE TECHNIQUE DU BIEN",
    referenceLine: (reference: string) => `Référence de l'annonce\u00A0: ${reference}`,
    // Said by the seller at step 2; on the sheet, never on the listing (DECISIONS.md 2026-12-05).
    dispute: "Litige en cours dans la copropriété",
    issued: (date: string) => `Fiche établie le ${date}`,
    sections: { property: "Le bien", visit: "La visite" },
    listing: "Annonce",
    price: "Prix",
    town: "Commune",
    at: "à",
    source:
      "Cette fiche reprend les informations de l'annonce en ligne sur Leenkey à la date indiquée en tête de page.",
    footer: (reference: string) => `${reference} · Fiche technique`,
  },
  // L3-03: the feedback after a visit (SPEC-V2 14). The buyer: an interest
  // from 1 to 5 and a comment, read by the seller as given. The seller: a
  // note for themselves. Each for 7 days after the visit.
  feedback: {
    interestValue: (interest: number) => `Intérêt ${interest} / 5`,
    interestLabels: {
      1: "Pas intéressé",
      2: "Peu intéressé",
      3: "À réfléchir",
      4: "Intéressé",
      5: "Très intéressé",
    },
    none: "Retour non donné",
    /** « Modifiable jusqu'au samedi 28 novembre à 10 h 30. » */
    until: (date: string) => `Modifiable jusqu'au ${date}.`,
    buyer: {
      title: "Votre retour sur la visite",
      intro: "Le vendeur lit votre retour tel que vous l'écrivez.",
      interest: "Votre intérêt pour ce bien",
      option: (interest: number, label: string) => `${interest} sur 5\u00A0: ${label}`,
      scale: "De 1 (pas intéressé) à 5 (très intéressé).",
      comment: "Commentaire",
      commentHelp: "Ce qui vous a plu, ce qui vous retient. 2 000 caractères au plus.",
      submit: "Envoyer mon retour",
      update: "Modifier mon retour",
      saved: "Votre retour est enregistré.",
      closed: "Le délai de 7 jours pour donner votre retour sur cette visite est passé.",
      closedGiven:
        "Votre retour ne peut plus être modifié\u00A0: 7 jours ont passé depuis la visite.",
    },
    seller: {
      buyerTitle: "Retour de l'acquéreur",
      buyerPending: "L'acquéreur n'a pas encore donné son retour.",
      title: "Votre note sur la visite",
      intro: "Cette note reste privée\u00A0: l'acquéreur ne la lit pas.",
      comment: "Note",
      commentHelp: "2 000 caractères au plus.",
      submit: "Enregistrer ma note",
      saved: "Votre note est enregistrée.",
      closed: "Le délai de 7 jours pour écrire une note sur cette visite est passé.",
      closedGiven:
        "Votre note ne peut plus être modifiée\u00A0: 7 jours ont passé depuis la visite.",
    },
    errors: {
      auth: "Votre session a expiré. Reconnectez-vous.",
      interest: "Choisissez votre intérêt, de 1 à 5.",
      note: "Écrivez votre note.",
      invalid: "Vérifiez votre retour\u00A0: 2 000 caractères au plus.",
      notYet: "Le retour se donne une fois la visite terminée.",
      closed: "Le délai de 7 jours après la visite est passé.",
      unavailable: "Ça n'a pas fonctionné. Réessayez.",
    },
  },
  home: {
    title: "Vos visites",
    label: "Vos visites à venir",
    open: "Voir",
    about: (title: string) => `la visite\u00A0: ${title}`,
    offline: "Bien retiré",
  },
} as const;
