// Texts of the interface, part « adminAssistant » (CLAUDE.md section 9; lib/i18n/fr.ts gathers them).
// L1-30d: the assistant in the back office (SPEC-V2 17).

export const frAdminAssistant = {
  metaTitle: "Assistant · Back office · Leenkey",
  detailMetaTitle: "Conversation · Assistant · Back office · Leenkey",
  title: "Assistant",
  tabs: {
    label: "Rubriques de l'assistant",
    faq: "Base de connaissances",
    journal: "Journal",
    usage: "Consommation",
  },
  retry: "Réessayer",
  environment: {
    local: "Environnement local",
    staging: "Environnement de préprod",
    production: "Environnement de production",
  } as Record<string, string>,
  faq: {
    summary: (cards: number, missing: number) =>
      missing === 0
        ? `${cards}\u00A0fiches, toutes cherchables par le sens.`
        : `${cards}\u00A0fiches, dont ${missing} pas encore cherchable${missing > 1 ? "s" : ""} par le sens.`,
    embed: "Calculer les fiches manquantes",
    embedding: "Calcul en cours…",
    embedDone: (count: number) =>
      `${count}\u00A0fiche${count > 1 ? "s" : ""} calculée${count > 1 ? "s" : ""}\u00A0: la base est à jour.`,
    embedMore: (count: number) =>
      `${count}\u00A0fiche${count > 1 ? "s" : ""} calculée${count > 1 ? "s" : ""}\u00A0; il en reste\u00A0: relancez le calcul.`,
    error: "La base de connaissances n'a pas pu être chargée.",
    empty: "Aucune fiche pour l'instant\u00A0: importez un fichier de la FAQ.",
    list: "Fiches de la base de connaissances",
    toEmbed: "À calculer",
    audience: { seller: "Vendeurs", buyer: "Acquéreurs", both: "Tous" } as Record<string, string>,
    step: (code: string) => `Étape ${code}`,
    search: {
      title: "Recherche test",
      text: "La question telle qu'un vendeur ou un acquéreur la poserait\u00A0: les 5 fiches que l'assistant lirait, la plus proche d'abord.",
      query: "Question",
      audience: "Posée par",
      audiences: { seller: "un vendeur", buyer: "un acquéreur" },
      submit: "Chercher",
      searching: "Recherche…",
      results: "Fiches trouvées",
      none: "Aucune fiche trouvée.",
      score: (similarity: number) => `Proximité ${similarity.toFixed(2).replace(".", ",")}`,
      invalid: "Écrivez une question de 3 caractères au moins.",
    },
    import: {
      title: "Importer un fichier",
      text: "Un fichier Markdown au format de la FAQ\u00A0: «\u00A0## Question\u00A0», la ligne «\u00A0<!-- audience: seller | category: … | step_code: … -->\u00A0», puis la réponse. Les fiches du même fichier sont mises à jour, celles qui n'y sont plus sont retirées.",
      file: "Fichier .md",
      submit: "Importer",
      importing: "Import en cours…",
      done: (file: string, inserted: number, updated: number, removed: number, unchanged: number) =>
        `${file}\u00A0: ${inserted} ajoutée${inserted > 1 ? "s" : ""}, ${updated} modifiée${updated > 1 ? "s" : ""}, ${removed} retirée${removed > 1 ? "s" : ""}, ${unchanged} inchangée${unchanged > 1 ? "s" : ""}.`,
      embedLater:
        "Les fiches nouvelles ou modifiées ne sont pas encore cherchables par le sens\u00A0: relancez le calcul.",
      errors: {
        empty: "Ce fichier ne contient aucune fiche «\u00A0## Question\u00A0».",
        metadata: (question: string) =>
          `La fiche «\u00A0${question}\u00A0» n'a pas sa ligne «\u00A0<!-- audience: … | category: … -->\u00A0».`,
        fileName:
          "Ce nom de fichier n'est pas accepté\u00A0: renommez-le (lettres, chiffres, tirets).",
        invalid:
          "Une fiche est refusée\u00A0: public inconnu, texte trop long, ou question en double dans une catégorie.",
        tooLarge: "Ce fichier dépasse 300\u00A0Ko.",
        noFile: "Choisissez un fichier .md.",
      },
    },
    // « Supprimer » on a card (DECISIONS.md 2026-12-04).
    delete: {
      action: "Supprimer",
      actionLabel: (question: string) => `Supprimer la fiche «\u00A0${question}\u00A0»`,
      title: "Supprimer cette fiche\u00A0?",
      text: (question: string) =>
        `La fiche «\u00A0${question}\u00A0» est retirée de la base de connaissances\u00A0: l'assistant ne s'en servira plus.`,
      reimport: (file: string) =>
        `Si elle figure encore dans le fichier ${file}, elle reviendra au prochain import de ce fichier\u00A0: retirez-la aussi du fichier.`,
      confirm: "Supprimer la fiche",
      labels: { back: "Retour", close: "Fermer", cancel: "Annuler" },
      done: (question: string) => `La fiche «\u00A0${question}\u00A0» est supprimée.`,
      notFound: "Cette fiche n'existe plus\u00A0: la liste est mise à jour.",
    },
    errors: {
      auth: "Votre session a expiré\u00A0: reconnectez-vous.",
      unavailable: "Cela n'a pas fonctionné. Réessayez dans un instant.",
    },
  },
  journal: {
    filters: "Contexte des conversations",
    all: "Toutes",
    contexts: {
      seller: "Vendeurs",
      buyer: "Acquéreurs",
      admin: "Équipe",
      visitor: "Visiteurs",
    } as Record<string, string>,
    context: {
      seller: "Vendeur",
      buyer: "Acquéreur",
      admin: "Équipe",
      visitor: "Visiteur du site",
    } as Record<string, string>,
    kinds: {
      chat: "Conversation",
      reply_suggestion: "Réponse suggérée",
      listing_description: "Description d'annonce",
      rejection_reason: "Motif de refus",
      listing_summary: "Résumé d'annonce",
      document_analysis: "Analyse de document",
      case_summary: "Synthèse avant appel",
      daily_brief: "Résumé du jour",
    } as Record<string, string>,
    search: {
      label: "Rechercher dans le journal",
      placeholder: "Mot d'un message, référence, nom",
      submit: "Rechercher",
    },
    list: "Conversations de l'assistant",
    empty: "Aucune conversation ne correspond.",
    error: "Le journal n'a pas pu être chargé.",
    limited: (count: number) =>
      `Les ${count}\u00A0conversations les plus récentes sont affichées\u00A0: précisez la recherche ou le filtre.`,
    visitor: "Visiteur sans compte",
    noName: "Compte sans nom",
    messages: (count: number) => `${count}\u00A0message${count > 1 ? "s" : ""}`,
    tokens: (input: string, output: string) => `${input} jetons lus · ${output} écrits`,
    noQuestion: "Sans question écrite",
  },
  detail: {
    back: "Journal de l'assistant",
    title: (kind: string) => kind,
    notFound: "Cette conversation n'existe pas ou n'est plus conservée.",
    account: "Compte",
    reference: "Annonce",
    started: "Commencée",
    roles: {
      user: "Question",
      request: "Données envoyées au modèle",
      assistant: "Réponse de l'assistant",
      tool: "Outil",
    },
    tokens: (model: string, input: string, output: string) =>
      `${model} · ${input} jetons lus · ${output} écrits`,
    limited: "Les 300 derniers messages sont affichés.",
    empty: "Aucun message.",
    list: "Messages de la conversation",
  },
  usage: {
    days: (count: number) => `Sur les ${count} derniers jours`,
    answers: "Réponses du modèle",
    input: "Jetons lus",
    output: "Jetons écrits",
    cost: "Coût indicatif",
    costValue: (dollars: number) =>
      `${dollars.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\u00A0$`,
    costUnknown: "—",
    note: "Jetons lus\u00A0: ceux de la question, plus ceux relus ou mis en cache (prompt et FAQ). Coût calculé sur les tarifs publics des modèles, en dollars, cache compris\u00A0: une indication, pas une facture. Chaque environnement a sa base\u00A0: ces chiffres sont ceux de cet environnement.",
    byDay: "Par jour",
    byContext: "Par contexte",
    day: "Jour",
    context: "Contexte",
    model: "Modèle",
    empty: "Aucun appel du modèle sur la période.",
    error: "La consommation n'a pas pu être chargée.",
    table: "Consommation de l'assistant par jour",
    contextTable: "Consommation de l'assistant par contexte",
    // The monthly budget (DECISIONS.md 2026-12-10).
    month: {
      title: "Budget du mois",
      estimate: "Estimation du mois en cours",
      budget: (cap: string, alerts: string) =>
        `Budget\u00A0: ${cap} par mois, plafond réglé dans la console d'Anthropic. L'équipe reçoit un e-mail à ${alerts}.`,
      alertsSent: (thresholds: string) => `Alertes déjà envoyées ce mois-ci\u00A0: ${thresholds}.`,
      error: "L'estimation du mois n'a pas pu être chargée.",
      // The free assistant paused before the cap (DECISIONS.md 2026-12-13).
      pause: {
        rule: (threshold: string) =>
          `À ${threshold} estimés, l'assistant est mis en pause pour les visiteurs du site et les comptes sans formule payante, jusqu'au 1er du mois suivant\u00A0: les vendeurs qui ont une formule payante, l'équipe et les analyses de documents continuent.`,
        paused: (date: string, estimate: string) =>
          `Assistant gratuit en pause depuis le ${date} (${estimate} estimés).`,
        lifted: (date: string) =>
          `Assistant gratuit rétabli pour ce mois le ${date}. Il ne sera plus mis en pause avant le mois prochain.`,
        lift: "Rétablir pour ce mois",
        errors: {
          auth: "Votre session a expiré. Reconnectez-vous pour continuer.",
          unavailable: "L'assistant n'a pas pu être rétabli. Réessayez dans quelques instants.",
        },
      },
    },
  },
} as const;
