// Texts of the interface, part « assistant » (CLAUDE.md section 9; lib/i18n/fr.ts gathers them).
// The assistant (L1-28, SPEC-V2 section 12, DESIGN.md 10.5 and 12).

export const frAssistant = {
  name: "Assistant Leenkey",
  metaTitle: "Assistant · Leenkey",
  close: "Fermer l'assistant",
  newConversation: "Nouvelle conversation",
  thread: "Conversation avec l'assistant",
  you: "Vous",
  intro:
    "Posez vos questions sur votre vente\u00A0: les étapes, votre annonce, vos contacts. L'assistant peut aussi modifier la description ou le prix de votre annonce, toujours après votre confirmation.",
  suggestionsLabel: "Exemples de questions",
  suggestions: [
    "Que dois-je faire maintenant\u00A0?",
    "Améliore la description de mon annonce",
    "Combien de personnes ont vu mon annonce\u00A0?",
  ],
  disclaimer: "L'assistant peut se tromper\u00A0: vérifiez les informations importantes.",
  howItWorks: "Comment fonctionne l'assistant",
  field: "Votre question",
  // Near the field (Cédric, DECISIONS.md 2026-12-13); at 0, errors.quota.
  remaining: (count: number) =>
    count > 1
      ? `${count}\u00A0messages restants aujourd'hui`
      : `${count}\u00A0message restant aujourd'hui`,
  // A property under a paid plan has its own count (DECISIONS.md 2026-12-17),
  // named when the account has several.
  remainingFor: (count: number, property: string) =>
    count > 1
      ? `${count}\u00A0messages restants aujourd'hui pour ${property}`
      : `${count}\u00A0message restant aujourd'hui pour ${property}`,
  quotaProperty: "Questions comptées sur le bien",
  send: "Envoyer",
  writing: "L'assistant écrit…",
  reading: "L'assistant consulte votre dossier…",
  // The actions to confirm (ConfirmActionCard).
  action: {
    descriptionTitle: "Modifier la description de l'annonce",
    priceTitle: "Modifier le prix de l'annonce",
    property: (name: string) => `Bien\u00A0: ${name}`,
    before: "Actuellement",
    after: "Proposé",
    valuation: (value: string) => `Analyse de valeur\u00A0: ${value}`,
    gap: (gap: string) => `Écart avec l'analyse de valeur\u00A0: ${gap}`,
    unknown: "L'assistant propose une modification de votre annonce.",
    confirm: "Confirmer",
    cancel: "Annuler",
    states: {
      confirmed: "Modification enregistrée.",
      declined: "Modification annulée\u00A0: rien n'a changé.",
      superseded: "Proposition non confirmée\u00A0: rien n'a changé.",
      error: "La modification n'a pas pu être faite\u00A0: rien n'a changé.",
    },
    // contact_advisor (L1-34): the question passed on to the adviser.
    handoff: {
      title: "Écrire à mon conseiller",
      // The message cannot be read again (the conversation opened later).
      unknown: "L'assistant propose d'écrire à votre conseiller Leenkey.",
      message: "Message à votre conseiller",
      confirm: "Envoyer",
      states: {
        confirmed:
          "Message envoyé à votre conseiller Leenkey\u00A0: sa réponse arrivera dans la messagerie.",
        declined: "Message annulé\u00A0: rien n'a été envoyé.",
        superseded: "Message non confirmé\u00A0: rien n'a été envoyé.",
        error: "Le message n'a pas pu être envoyé.",
      },
    },
    // prefill_offer (L2-06): the price of the draft of an offer; nothing is sent.
    offer: {
      title: "Préparer mon offre d'achat",
      unknown: "L'assistant propose de préparer votre offre d'achat.",
      listing: (title: string, city: string) => `${title}, ${city}`,
      asking: "Prix affiché",
      offered: "Votre prix",
      gap: (gap: string) => `Écart avec le prix affiché\u00A0: ${gap}`,
      draft: (price: string) => `Votre brouillon indique ${price}\u00A0: ce prix sera remplacé.`,
      note: "Rien n'est envoyé au vendeur\u00A0: vous complétez et relisez votre offre avant de l'envoyer.",
      confirm: "Préparer mon offre",
      open: "Continuer mon offre",
      states: {
        confirmed:
          "Votre offre est préparée avec ce prix. Complétez-la, puis envoyez-la vous-même.",
        declined: "Préparation annulée\u00A0: rien n'a changé.",
        superseded: "Proposition non confirmée\u00A0: rien n'a changé.",
        error: "Votre offre n'a pas pu être préparée.",
      },
    },
    // create_alert (L3-06): a search kept as an alert, its new listings by email.
    alert: {
      title: "Créer une alerte",
      // The alert cannot be read again (the conversation opened later).
      unknown: "L'assistant propose de créer une alerte à partir de votre recherche.",
      name: "Nom de l'alerte",
      criteria: "Critères",
      note: "Nous vous envoyons par email, une fois par jour au plus, les nouveaux biens qui correspondent. Vous gérez vos alertes depuis votre espace.",
      confirm: "Créer l'alerte",
      open: "Voir mes alertes",
      states: {
        confirmed: "Votre alerte est créée\u00A0: vous recevrez les nouveaux biens par email.",
        declined: "Alerte annulée\u00A0: rien n'a été créé.",
        superseded: "Proposition non confirmée\u00A0: rien n'a été créé.",
        error: "L'alerte n'a pas pu être créée.",
      },
    },
    // propose_visit_slot (L3-02): a buyer invited to visit, on the slots of the seller.
    visit: {
      title: (firstName: string) => `Inviter ${firstName} à visiter`,
      // The invitation cannot be read again (the conversation opened later).
      titleUnknown: "Inviter un acquéreur à visiter",
      unknown: "L'assistant propose d'inviter un acquéreur à visiter votre bien.",
      slots: "Créneaux proposés",
      newSlot: "Nouveau créneau",
      more: (count: number) =>
        count === 1 ? "et 1 autre créneau libre" : `et ${count} autres créneaux libres`,
      replaces: (firstName: string) =>
        `${firstName} a déjà une invitation en cours\u00A0: celle-ci la remplace.`,
      note: "L'invitation est valable 7\u00A0jours. L'acquéreur choisit son créneau\u00A0; l'adresse exacte ne lui est donnée qu'une fois la visite confirmée.",
      confirm: "Envoyer l'invitation",
      states: {
        confirmed:
          "Invitation envoyée\u00A0: l'acquéreur la reçoit dans votre conversation et choisit son créneau.",
        declined: "Invitation annulée\u00A0: rien n'a été envoyé.",
        superseded: "Invitation non confirmée\u00A0: rien n'a été envoyé.",
        error: "L'invitation n'a pas pu être envoyée.",
      },
    },
    // create_case (L1-31): the request passed on to the team, without an adviser in the plan.
    request: {
      title: "Écrire à l'équipe Leenkey",
      unknown: "L'assistant propose de transmettre votre demande à l'équipe Leenkey.",
      subject: "Objet",
      message: "Votre demande",
      confirm: "Envoyer",
      states: {
        confirmed:
          "Demande transmise à l'équipe Leenkey\u00A0: nous vous répondons par email sous 48\u00A0h, 7\u00A0j/7.",
        declined: "Demande annulée\u00A0: rien n'a été envoyé.",
        superseded: "Demande non confirmée\u00A0: rien n'a été envoyé.",
        error: "La demande n'a pas pu être envoyée.",
      },
    },
  },
  // The request written by the person (L1-31), where the assistant cannot sum it up: its
  // daily limit reached.
  request: {
    label: "Votre demande",
    help: "Décrivez votre question en quelques phrases. Un membre de l'équipe Leenkey vous répond par email sous 48\u00A0h, 7\u00A0j/7.",
    send: "Envoyer ma demande",
    cancel: "Annuler",
    sent: "Votre demande est transmise à l'équipe Leenkey. Nous vous répondons par email sous 48\u00A0h, 7\u00A0j/7.",
    // The plan of the property has an adviser: the request is theirs.
    advisor:
      "La formule de ce bien comprend un conseiller Leenkey\u00A0: écrivez-lui directement dans la messagerie.",
    advisorLink: "Écrire à mon conseiller",
    errors: {
      invalid: (min: number) =>
        `Décrivez votre demande en quelques mots (${min}\u00A0caractères au moins).`,
      limit:
        "Vous avez déjà 5\u00A0demandes en cours de traitement. Nous y répondons au plus vite.",
      unavailable: "Votre demande n'a pas pu être envoyée. Réessayez dans quelques instants.",
    },
  },
  errors: {
    unavailable: "L'assistant ne répond pas pour le moment. Réessayez dans quelques instants.",
    refused:
      "L'assistant ne peut pas répondre à cette demande. Un conseiller Leenkey peut vous aider.",
    // Decision of 2026-11-11: the team answers every seller (after-sales); the adviser
    // belongs to the paid plans, shown greyed without one.
    quota:
      "Vous avez atteint la limite de messages de l'assistant pour aujourd'hui. Elle se renouvelle à minuit. Besoin d'aide maintenant\u00A0? Écrivez à l'équipe Leenkey.",
    quotaAction: "Écrire à l'équipe Leenkey",
    quotaAdvisor: "Écrire à mon conseiller",
    quotaAdvisorLocked: "Accessible avec la formule Accompagné",
    auth: "Votre session a expiré. Reconnectez-vous pour continuer.",
    conditions:
      "Acceptez les conditions d'utilisation mises à jour pour continuer\u00A0: rechargez la page.",
    cut: "La réponse de l'assistant a été interrompue. Reformulez votre question si besoin.",
    // The free assistant paused at 85 $ estimated in the month (DECISIONS.md 2026-12-13).
    paused:
      "L'assistant est momentanément indisponible. Il revient le 1er du mois prochain, ou plus tôt si nous le rétablissons.",
    retry: "Réessayer",
  },
  // The suggestions (L1-29, AssistantSuggestion): a reply in the messaging,
  // a description at the price step. Nothing is sent nor saved by them.
  suggestion: {
    replyTitle: "Réponse suggérée par l'assistant",
    descriptionTitle: "Proposition de l'assistant",
    suggestReply: "Suggérer une réponse",
    draftDescription: "Rédiger avec l'assistant",
    writing: "L'assistant rédige…",
    use: "Utiliser",
    edit: "Modifier",
    dismiss: "Ignorer",
    nothing: "Il n'y a pas encore de message de l'acquéreur auquel répondre.",
    // Under a suggested reply (DECISIONS.md 2026-11-27, asked by Cédric):
    // where its facts come from, written from our own labels.
    sourcesLine: (labels: string) => `Sources\u00A0: ${labels}`,
    notShared: (labels: readonly string[]) =>
      labels.length === 1
        ? `Ce document n'est pas partagé avec cet acquéreur\u00A0: ${labels[0]}.`
        : `Ces documents ne sont pas partagés avec cet acquéreur\u00A0: ${labels.join(", ")}.`,
    detailsLabel: "Sources et note de l'assistant",
    givenNotShared: (labels: string) =>
      `Cette suggestion peut reprendre des documents que vous n'avez pas partagés avec cet acquéreur\u00A0: ${labels}.`,
    noteTitle: "À vérifier avant d'envoyer",
    noteHelp: "Cette note vous est destinée\u00A0: elle n'est pas envoyée à l'acquéreur.",
  },
  // It leads to /vendeur, « Mon espace vendeur » since 2026-12-08 (audit UX).
  back: "Retour à mon espace vendeur",
  // The assistant of the buyer (L2-06): what differs from the one of the seller.
  buyer: {
    intro:
      "Décrivez le bien que vous cherchez, posez vos questions sur une annonce ou sur les étapes d'un achat. L'assistant peut aussi préparer votre offre d'achat, toujours après votre confirmation.",
    suggestions: [
      "Je cherche un 3\u00A0pièces à Savigny-sur-Orge",
      "Comment se passe une offre d'achat\u00A0?",
      "Que vérifier avant de visiter un bien\u00A0?",
    ],
    // Opened from a listing: about it.
    listingSuggestions: [
      "Que faut-il savoir sur ce bien\u00A0?",
      "Comment faire une offre sur ce bien\u00A0?",
      "Quelles questions poser au vendeur\u00A0?",
    ],
    // Opened from « Documents partagés » (L3-07): about the documents shared with the buyer.
    documentSuggestions: [
      "Que disent les documents partagés sur ce bien\u00A0?",
      "Y a-t-il des points d'attention dans les documents\u00A0?",
      "Quelle est la surface indiquée dans les documents\u00A0?",
    ],
    reading: "L'assistant consulte les annonces…",
    readingDocuments: "L'assistant consulte les documents partagés…",
    back: "Retour à mon espace",
    backToListing: "Retour à l'annonce",
    backToDocuments: "Retour aux documents partagés",
    // On the page of a listing, for a buyer signed in.
    ask: "Une question sur ce bien\u00A0?",
    askAction: "Demander à l'assistant",
    refused: "L'assistant ne peut pas répondre à cette demande. L'équipe Leenkey peut vous aider.",
  },
  // The listings a search of the assistant found (search_listings, L2-06).
  listings: {
    label: "Biens trouvés par l'assistant",
    count: (total: number) => (total > 1 ? `${total}\u00A0biens trouvés` : "1\u00A0bien trouvé"),
    all: (total: number) => `Voir les ${total}\u00A0biens`,
    search: "Ouvrir la recherche",
  },
  // The documents an answer was written from (summarize_shared_documents, L3-07).
  sources: {
    title: "Documents consultés pour cette réponse",
    note: "Réponse rédigée automatiquement à partir des documents que le vendeur a partagés avec vous. Elle ne certifie rien et ne remplace ni le diagnostiqueur ni le notaire.",
  },
  unavailable:
    "Votre conversation avec l'assistant n'a pas pu être lue. Réessayez dans quelques instants.",
} as const;
