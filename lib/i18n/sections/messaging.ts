// Texts of the interface, part « messaging » (CLAUDE.md section 9; lib/i18n/fr.ts gathers them).
// L1-21: messaging (SPEC-V2 8.6, DESIGN.md 10.5 and 12.9).

export const frMessaging = {
  metaTitle: "Messages · Leenkey",
  title: "Messages",
  conversationMetaTitle: (title: string) => `${title} · Messages · Leenkey`,
  newMetaTitle: "Contacter le vendeur · Leenkey",
  // The other party without a first name.
  someone: { buyer: "l'acquéreur", seller: "le vendeur" },
  list: {
    label: "Vos conversations",
    unread: "Non lu",
    you: "Vous\u00A0:",
    // Group of the conversations of an account that also sells.
    buying: "Annonces contactées",
    error: "Vos conversations n'ont pas pu être chargées. Réessayez dans un instant.",
    empty: {
      title: "Aucune conversation pour l'instant",
      buyer: "Écrivez à un vendeur depuis son annonce\u00A0: votre échange apparaîtra ici.",
      seller: "Les acquéreurs qui vous écrivent depuis votre annonce apparaîtront ici.",
      action: "Voir les annonces",
    },
    choose: {
      title: "Choisissez une conversation",
      text: "Ses messages s'affichent ici, à côté de la liste.",
    },
  },
  thread: {
    back: "Toutes les conversations",
    label: "Messages de la conversation",
    with: (name: string) => `Avec ${name}`,
    withFinancing: (name: string, financing: string) => `Avec ${name}\u00A0· ${financing}`,
    // L1-25: the financing of the buyer, for the seller.
    // Its mention, once, folded under the header (audit UX P-08, Cédric 2026-12-10).
    financingAbout: "À propos du statut de financement",
    you: "Vous",
    menu: "Plus d'actions",
    report: "Signaler la conversation",
    reported: "Votre signalement est transmis à l'équipe Leenkey.",
    // DECISIONS.md 2026-12-09: removed from one's own list, not for the adviser.
    hide: "Supprimer la conversation",
    closed: "Cette conversation est close\u00A0: vous ne pouvez plus y écrire.",
    // Back to what the conversation is about (DECISIONS 2026-10-26).
    listing: "Voir l'annonce",
    property: "Voir mon bien",
  },
  composer: {
    label: "Votre message",
    send: "Envoyer",
  },
  // L1-34: the conversation with the Leenkey adviser (SPEC-V2 8.6).
  advisor: {
    name: "Mon conseiller Leenkey",
    team: "L'équipe Leenkey",
    // An admin who answered: their first name (SPEC 8.6).
    member: (firstName: string) => `${firstName}, équipe Leenkey`,
    avatar: "LK",
    // The header of the seller: the plan of the property, then the delay (SPEC 8.13).
    reply: "Réponse sous 2\u00A0jours ouvrés",
    // No immediate start (SPEC 11): the first contact after the withdrawal.
    from: (date: string) => `Accompagnement à partir du ${date}`,
    closed:
      "Votre formule ne comprend plus de conseiller\u00A0: cette conversation est fermée. Choisissez une formule pour échanger de nouveau avec l'équipe Leenkey.",
    closedTeam:
      "La formule de ce bien ne comprend plus de conseiller\u00A0: la conversation est fermée.",
    write: "Écrire à mon conseiller",
    // Autonomie (SPEC 8.6, decision of 2026-11-11): the adviser shown greyed, with the way
    // to the plans that have one.
    invite: {
      locked: "Accessible avec la formule Accompagné",
      text: "Un conseiller Leenkey vous répond sous 2\u00A0jours ouvrés, avec les formules Accompagné et Sérénité.",
      action: "Voir les formules",
    },
    // Its link in the header: the plan of the property.
    plan: "Voir ma formule",
    // A question passed on by the assistant (contact_advisor), signed by its author.
    handoff: (author: string) => `${author}, via l'assistant`,
    // The team's view: the case of the property, in the back office.
    case: "Voir le dossier",
  },
  start: {
    back: "Retour à l'annonce",
    intro: (name: string) =>
      `Présentez-vous et posez vos questions\u00A0: ${name} vous répond ici.`,
    visit: "Bonjour, je souhaiterais visiter votre bien. Quelles sont vos disponibilités\u00A0?",
  },
  report: {
    title: "Signaler la conversation",
    text: "Dites-nous ce qui ne va pas\u00A0: l'équipe Leenkey examine chaque signalement.",
    reason: "Motif du signalement",
    confirm: "Envoyer le signalement",
    tooShort: "Indiquez le motif du signalement, en 3 caractères au moins.",
    tooLong: "Le motif dépasse 2\u00A0000 caractères.",
    unavailable: "Le signalement n'est pas parti. Réessayez dans un instant.",
  },
  // « Supprimer la conversation » (DECISIONS.md 2026-12-09): from one's own list only.
  hide: {
    title: "Supprimer cette conversation ?",
    text: "Elle disparaît de vos messages. Votre interlocuteur la garde, et elle revient ici s'il vous écrit de nouveau.",
    confirm: "Supprimer",
    unavailable: "La conversation n'a pas été supprimée. Réessayez dans un instant.",
    advisor: "La conversation avec votre conseiller ne peut pas être supprimée.",
    // On /messages after it (?supprimee=1).
    done: "La conversation est supprimée de vos messages.",
  },
  errors: {
    empty: "Écrivez votre message.",
    tooLong: "Votre message dépasse 4\u00A0000 caractères.",
    auth: "Votre session a expiré\u00A0: reconnectez-vous pour envoyer votre message.",
    messagesPerHour:
      "Vous avez envoyé 20 messages en une heure\u00A0: c'est la limite. Réessayez un peu plus tard.",
    conversationsPerDay:
      "Vous avez contacté 5 nouveaux vendeurs en 24\u00A0h\u00A0: c'est la limite. Réessayez demain.",
    closed: "Cette conversation est close\u00A0: vous ne pouvez plus y écrire.",
    inactive:
      "Votre compte ne permet plus d'envoyer de messages\u00A0: écrivez-nous depuis le formulaire de contact.",
    subjectUnavailable:
      "Cette annonce n'est plus en ligne\u00A0: son vendeur ne peut plus être contacté.",
    unavailable: "Votre message n'est pas parti. Vérifiez votre connexion et réessayez.",
  },
  dialog: { back: "Retour", close: "Fermer", cancel: "Annuler" },
  // A conversation that could not be read (SPEC-V2 section 6, « Erreur »).
  error: {
    title: "Ça n'a pas fonctionné.",
    text: "Vos messages n'ont pas pu être chargés. Réessayez dans un instant\u00A0; si le problème continue, écrivez-nous.",
    retry: "Réessayer",
    back: "Toutes les conversations",
  },
} as const;
