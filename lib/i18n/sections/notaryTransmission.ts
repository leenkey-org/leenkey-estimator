// Texts of the interface, part « notaryTransmission » (CLAUDE.md section 9;
// lib/i18n/fr.ts gathers them). The sale file sent to the notary by a secure
// link (DECISIONS.md 2026-12-10 and 2026-12-13): the card of the seller in
// the tab « Documents », the check of the team, the page of the notary, its
// emails, the summary of the sale and the notifications.

const CONTACT = "contact@leenkey.fr";

const pieces = (count: number) => (count === 1 ? "1 pièce" : `${count} pièces`);

export const frNotaryTransmission = {
  contactEmail: CONTACT,
  pieces,
  /** The accepted offer, piece 1 of the file (its name: « 01-Offre-d-achat-acceptee-… »). */
  offerPiece: "Offre d'achat acceptée",
  // The card of the seller (« Ma vente », tab « Documents »).
  seller: {
    title: "Envoyer le dossier à votre notaire",
    intro:
      "Choisissez les pièces à transmettre. Votre notaire reçoit un email avec un lien sécurisé, valable 30 jours, pour les consulter et les télécharger. Vous gardez la main\u00A0: vous voyez quand l'étude l'ouvre et vous pouvez couper l'accès.",
    reviewIntro:
      "Avec votre formule, notre équipe vérifie le dossier avant son envoi\u00A0: choisissez les pièces, demandez la vérification, puis envoyez-le une fois vérifié.",
    noDocument:
      "Déposez d'abord les pièces de votre dossier\u00A0: vous pourrez ensuite les envoyer.",
    noNotary:
      "Indiquez d'abord les coordonnées de votre notaire, avec son email, dans «\u00A0Votre notaire\u00A0» ci-dessus.",
    noNotaryLink: "Indiquer mon notaire",
    choose: "Envoyer au notaire",
    chooseForReview: "Choisir les pièces à faire vérifier",
    changeSelection: "Modifier la sélection",
    send: "Envoyer au notaire",
    selection: {
      title: "Les pièces à envoyer",
      description:
        "Cochez les pièces que votre notaire recevra. Il ne verra que celles-ci, rien d'autre de votre dossier.",
      reviewTitle: "Les pièces à faire vérifier",
      reviewDescription:
        "Cochez les pièces à envoyer à votre notaire. Notre équipe les vérifie avant l'envoi.",
      next: (count: number) => (count === 0 ? "Continuer" : `Continuer (${pieces(count)})`),
      review: (count: number) =>
        count === 0
          ? "Faire vérifier par l'équipe"
          : `Faire vérifier par l'équipe (${pieces(count)})`,
      none: "Cochez au moins une pièce.",
    },
    confirm: {
      title: "Envoyer le dossier à votre notaire\u00A0?",
      description: "Votre notaire reçoit un email avec un lien vers ces pièces, valable 30 jours.",
      recipient: "Destinataire",
      documents: (count: number) => `Pièces envoyées (${count})`,
      action: "Envoyer au notaire",
    },
    status: {
      review_requested: "En cours de vérification par l'équipe",
      checked: "Dossier vérifié par l'équipe",
      missing_piece: "Une pièce manque selon l'équipe",
      draft: "Sélection en préparation",
    },
    reviewRequestedOn: (date: string) =>
      `Vérification demandée le ${date}. Nous vous prévenons dès qu'elle est faite.`,
    teamNote: (note: string) => `Notre remarque\u00A0: ${note}`,
    checkedHelp: "Vous pouvez l'envoyer à votre notaire.",
    missingHelp: "Complétez la sélection, puis demandez une nouvelle vérification.",
    selected: (count: number) => `${pieces(count)} sélectionnée${count > 1 ? "s" : ""}`,
    history: {
      title: "Vos envois",
      sentTo: (name: string, office: string) => `${name}, ${office}`,
      sentOn: (date: string) => `Envoyé le ${date}`,
      count: pieces,
      active: (date: string) => `Lien valable jusqu'au ${date}`,
      revoked: "Accès coupé",
      expired: "Lien expiré",
      opened: (date: string) => `Ouvert par l'étude le ${date}`,
      notOpened: "Pas encore ouvert par l'étude",
      revoke: "Couper l'accès",
      resend: "Renvoyer",
      complete: "Ajouter des pièces",
      completedOn: (date: string) => `Complété le ${date}`,
    },
    // « Ajouter des pièces » to a file sent (DECISIONS.md 2026-12-13).
    complete: {
      title: "Les pièces à ajouter",
      description:
        "Cochez les pièces à ajouter au dossier déjà envoyé. Votre notaire garde le même lien.",
      next: (count: number) => (count === 0 ? "Continuer" : `Continuer (${pieces(count)})`),
      none: "Cochez au moins une pièce.",
      nothingLeft: "Toutes les pièces de votre dossier sont déjà dans cet envoi.",
      confirmTitle: "Compléter le dossier envoyé\u00A0?",
      confirmDescription:
        "Votre notaire reçoit un email «\u00A0Votre dossier a été complété\u00A0» avec les pièces ajoutées. Le lien reste le même et redevient valable 30 jours.",
      added: (count: number) => `Pièces ajoutées (${count})`,
      replaceTitle: "Remplacer une pièce déjà envoyée (facultatif)",
      replaceHelp:
        "La pièce remplacée est retirée du lien\u00A0; la nouvelle prend sa place et son numéro.",
      replace: (title: string) => `Remplacer «\u00A0${title}\u00A0»`,
      action: "Compléter le dossier",
    },
    revokeDialog: {
      title: "Couper l'accès de votre notaire\u00A0?",
      description:
        "Le lien ne fonctionnera plus. Vous pourrez renvoyer le dossier avec un nouveau lien.",
      confirm: "Couper l'accès",
    },
    resendDialog: {
      title: "Renvoyer le dossier\u00A0?",
      description: (email: string) =>
        `Un nouveau lien, valable 30 jours, est envoyé à ${email}. L'ancien lien ne fonctionnera plus.`,
      confirm: "Renvoyer",
    },
    labels: { back: "Retour", close: "Fermer", cancel: "Annuler" },
    done: {
      sent: (email: string) => `Dossier envoyé à ${email}.`,
      completed: (email: string) => `Dossier complété\u00A0: ${email} est prévenu.`,
      completedNotEmailed:
        "Les pièces sont ajoutées au lien, mais l'email à votre notaire n'est pas parti. Prévenez-le ou utilisez «\u00A0Renvoyer\u00A0».",
      review: "Demande envoyée\u00A0: notre équipe vérifie votre dossier.",
      revoked: "Accès coupé.",
      notEmailed:
        "Le dossier est prêt mais l'email n'est pas parti. Utilisez «\u00A0Renvoyer\u00A0» dans quelques instants.",
    },
    errors: {
      closed:
        "Ce lien n'est plus valable\u00A0: utilisez «\u00A0Renvoyer\u00A0» pour envoyer un nouveau lien.",
      no_notary: "Indiquez d'abord les coordonnées de votre notaire.",
      review_needed:
        "Cette sélection n'a pas encore été vérifiée par notre équipe\u00A0: demandez la vérification avant l'envoi.",
      invalid: "Une pièce choisie n'est plus dans votre dossier. Rechargez la page.",
      not_found: "Ce bien ne peut plus être modifié.",
      too_many:
        "Plusieurs emails sont déjà partis à votre notaire. Pour le protéger des envois répétés, nous limitons leur nombre\u00A0: réessayez dans une heure.",
      unavailable: "L'action n'a pas abouti. Réessayez dans un instant.",
    },
  },
  // The check of the team (back office, the page of the listing).
  admin: {
    title: "Dossier pour le notaire",
    empty: "Aucun dossier préparé pour le notaire.",
    status: {
      draft: "En préparation",
      review_requested: "À vérifier",
      checked: "Vérifié",
      missing_piece: "Pièce manquante",
      sent: "Envoyé",
      revoked: "Accès coupé",
      expired: "Lien expiré",
    },
    requestedOn: (date: string) => `Vérification demandée le ${date}`,
    checkedOn: (date: string, name: string | null) =>
      name ? `Vérifié le ${date} par ${name}` : `Vérifié le ${date}`,
    sentTo: (name: string, office: string, email: string, date: string) =>
      `Envoyé le ${date} à ${name} (${office}, ${email})`,
    lastOpened: (date: string) => `Dernière ouverture par l'étude le ${date}`,
    removedDocument: (title: string) => `${title} (retiré du dossier)`,
    note: "Note pour le vendeur",
    noteShown: (note: string) => `Note pour le vendeur\u00A0: ${note}`,
    noteOptional: "Note pour le vendeur (facultatif)",
    noteHelp: "Le vendeur la lit avec la décision.",
    check: "Dossier vérifié",
    missing: "Pièce manquante",
    checkDialog: {
      title: "Marquer le dossier comme vérifié\u00A0?",
      description:
        "Le vendeur est prévenu et pourra l'envoyer à son notaire. Votre note lui est montrée.",
      confirm: "Dossier vérifié",
    },
    missingDialog: {
      title: "Signaler une pièce manquante\u00A0?",
      description: "Le vendeur est prévenu avec votre note, puis complète sa sélection.",
      confirm: "Pièce manquante",
    },
    labels: { back: "Retour", close: "Fermer", cancel: "Annuler" },
    done: {
      checked: "Dossier vérifié\u00A0: le vendeur est prévenu.",
      missing: "Le vendeur est prévenu.",
    },
    errors: {
      note: "Indiquez la pièce qui manque (3 à 1 000 caractères).",
      noteLength: "La note fait 1 000 caractères au plus.",
      stale: "Ce dossier n'attend plus de vérification. Rechargez la page.",
      unavailable: "L'action n'a pas abouti. Réessayez dans un instant.",
    },
    todo: (count: number) => `Dossier notaire · ${pieces(count)}`,
  },
  // The summary of the sale (the model of Cédric, DECISIONS.md 2026-12-13):
  // on the page of the notary and in their emails.
  summary: {
    title: "Récapitulatif de la vente",
    property: "Le bien",
    type: "Type de bien",
    address: "Adresse",
    surface: "Surface habitable",
    carrez: "Surface loi Carrez",
    rooms: "Pièces",
    coownership: "Copropriété",
    coownershipLots: (lots: number) => `Oui, ${lots} lot${lots > 1 ? "s" : ""}`,
    yes: "Oui",
    reference: "Référence Leenkey",
    price: "Le prix",
    acceptedPrice: "Prix accepté",
    financing: "Le financement",
    financingMode: "Mode de financement",
    loanAmount: "Montant du prêt",
    downPayment: "Apport personnel",
    financingStatus: "Financement",
    declared: "Informations déclarées par l'acquéreur dans son offre.",
    conditions: "Conditions suspensives de l'offre",
    noCondition: "Aucune condition suspensive indiquée dans l'offre.",
    offer: "L'offre d'achat",
    offerReference: "Référence de l'offre",
    signedAt: "Envoyée par l'acquéreur le",
    acceptedAt: "Acceptée par le vendeur le",
    signatureNote:
      "L'acquéreur a envoyé son offre en ligne sur Leenkey, déclarations cochées et horodatées\u00A0; le vendeur l'a acceptée sur Leenkey. Ce n'est pas une signature électronique qualifiée.",
    noOffer: "Aucune offre acceptée à ce jour.",
    parties: "Les parties",
    seller: "Vendeur",
    sellerNumber: (index: number) => `Vendeur ${index}`,
    buyer: "Acquéreur",
    coBuyer: (index: number) => `Co-acquéreur ${index}`,
    lastName: "Nom",
    firstName: "Prénom",
    phone: "Téléphone",
    email: "E-mail",
    mode: "Acquisition envisagée",
    sci: "SCI",
    sciName: "Dénomination",
    sciSiren: "SIREN",
    sciRepresentative: "Représentant",
    notary: "Le notaire du vendeur",
    notaryName: "Notaire",
    notaryOffice: "Étude",
    builtOn: (date: string) =>
      `Récapitulatif établi le ${date} à partir des informations saisies sur Leenkey.`,
  },
  // The page of the notary, without an account.
  page: {
    metaTitle: "Dossier de vente",
    title: (seller: string | null, property: string) =>
      seller
        ? `Dossier transmis par ${seller} pour ${property}`
        : `Dossier de vente pour ${property}`,
    intro: (office: string | null, date: string) =>
      office
        ? `Transmis à ${office} par Leenkey. Lien valable jusqu'au ${date}.`
        : `Transmis par Leenkey. Lien valable jusqu'au ${date}.`,
    documents: "Les pièces du dossier",
    filedOn: (date: string) => `Déposé le ${date}`,
    datedOn: (date: string) => `Daté du ${date}`,
    offerAcceptedOn: (date: string) => `Acceptée le ${date}`,
    completedOn: (date: string) => `Dossier complété le ${date}.`,
    download: "Télécharger",
    downloadAbout: (name: string) => `Télécharger ${name}`,
    zip: "Tout télécharger (ZIP)",
    zipTooHeavy: "Le dossier dépasse 100 Mo\u00A0: téléchargez les pièces une par une.",
    empty: "Les pièces de ce dossier ont été retirées par le vendeur.",
    missing: "Une pièce manque\u00A0? Écrivez-nous à",
    invalid: "Ce lien n'est plus valable.",
    invalidContact: "Pour toute pièce, écrivez à",
    tooMany: "Trop de demandes depuis votre connexion. Réessayez dans quelques minutes.",
    unavailable: "Le dossier ne peut pas être affiché pour le moment. Réessayez dans un instant.",
  },
  // The email to the notary.
  email: {
    subject: (address: string) => `Dossier de vente — ${address}`,
    // A name that cannot go in an email (it looks like a link).
    someSeller: "Le vendeur",
    // The layout of Cédric (2026-12-18): one block per category, nothing said
    // twice: the reference in the header, the card of the property (address,
    // key facts, accepted price, button, validity of the link), the accepted
    // offer and its financing, the parties, the pieces.
    header: (reference: string | null) =>
      reference ? `Dossier de vente\u00A0· ${reference}` : "Dossier de vente",
    greeting: (notary: string | null) => (notary ? `Bonjour ${notary},` : "Bonjour,"),
    // The line the inbox shows after the subject.
    text: (seller: string, address: string, count: number) =>
      `${seller} vous transmet, par Leenkey, le dossier de vente de son bien situé ${address}\u00A0: ${pieces(count)} à consulter et à télécharger.`,
    /** « Cédric Da Cunha vous transmet les documents et les conditions de vente de sa maison. » */
    intro: (seller: string, property: string) =>
      `${seller} vous transmet les documents et les conditions de vente de ${property}.`,
    /** The property in the sentence, by its type. */
    nouns: {
      maison: "sa maison",
      appartement: "son appartement",
      terrain: "son terrain",
      autre: "son bien",
    },
    /** « 71 m² habitables » (a house, a flat). */
    habitable: (surface: string) => `${surface} habitables`,
    acceptedPrice: "Prix accepté",
    action: "Consulter le dossier\u00A0→",
    access: (count: number, date: string) =>
      `${count === 1 ? "1 document" : `${count} documents`}\u00A0· Accès jusqu'au ${date}`,
    personal: "Lien personnel valable 30 jours. Merci de ne pas le transférer.",
    doNotForward: "Merci de ne pas le transférer.",
    offer: {
      title: "Offre acceptée et financement",
      /** « Offre LK-2026-00001 », the moments it was sent and accepted at (Paris). */
      sentence: (
        reference: string,
        sent: { day: string; hour: string } | null,
        accepted: { day: string; hour: string } | null,
      ) => {
        const offer = reference ? `Offre ${reference}` : "Offre";
        if (sent && accepted) {
          return sent.day === accepted.day
            ? `${offer} du ${sent.day}, envoyée à ${sent.hour} et acceptée à ${accepted.hour}.`
            : `${offer} envoyée le ${sent.day} à ${sent.hour} et acceptée le ${accepted.day} à ${accepted.hour}.`;
        }
        if (accepted) return `${offer} acceptée le ${accepted.day} à ${accepted.hour}.`;
        if (sent) return `${offer} envoyée le ${sent.day} à ${sent.hour}.`;
        return `${offer} acceptée.`;
      },
      loan: "Prêt immobilier",
      downPayment: "Apport personnel",
      financing: "Financement",
      proof: "Justificatif de financement",
      // Under « Justificatif de financement »: the short words of the model
      // of Cédric (2026-12-18), never « validé » (SPEC-V2 4).
      proofStatus: {
        not_provided: "Non renseigné",
        declared: "Non fourni",
        document_provided: "Fourni, non vérifié",
        document_checked: "Vérifié",
      },
      condition: (count: number) => (count > 1 ? "Conditions suspensives" : "Condition suspensive"),
      conditionLoan: "Obtention du prêt immobilier",
      noCondition: "Aucune",
      note: "L'acquéreur a déclaré ces montants dans son offre. Les déclarations de l'acquéreur et l'acceptation du vendeur ont été horodatées en ligne. Il ne s'agit pas d'une signature électronique qualifiée.",
    },
    parties: {
      title: "Coordonnées des parties",
      seller: (count: number) => (count > 1 ? "Vendeurs" : "Vendeur"),
      /** The buyers, by the way they buy (the words of the offer). */
      buyer: {
        own_name: "Acquéreur en nom propre",
        joint: "Acquéreurs à deux / indivision",
        sci: "Acquéreur\u00A0: SCI",
        other: "Acquéreur",
        unknown: (count: number) => (count > 1 ? "Acquéreurs" : "Acquéreur"),
      },
      siren: (siren: string) => `SIREN ${siren}`,
      representative: (name: string) => `Représentant\u00A0: ${name}`,
    },
    piecesTitle: "Documents transmis",
    replaced: "Remplace la version précédente",
    // « Ajouter des pièces » (DECISIONS.md 2026-12-13): the same link.
    completed: {
      subject: (address: string) => `Votre dossier a été complété — ${address}`,
      title: "Votre dossier a été complété",
      text: (seller: string, address: string, count: number) =>
        `${seller} a complété, par Leenkey, le dossier de vente de son bien situé ${address}\u00A0: ${pieces(count)} ${count > 1 ? "ajoutées" : "ajoutée"}.`,
      intro: (seller: string, count: number) =>
        `${seller} a complété le dossier de vente de son bien par l'intermédiaire de Leenkey\u00A0: ${pieces(count)} ${count > 1 ? "ajoutées" : "ajoutée"}.`,
      added: "Pièces ajoutées",
      // The token is never stored (DECISIONS.md 2026-12-10): the link of the first email.
      sameLink: (sentOn: string) =>
        sentOn
          ? `Retrouvez-les avec le lien personnel de notre email du ${sentOn}.`
          : "Retrouvez-les avec le lien personnel de notre premier email.",
    },
    missing: `Une pièce manque\u00A0? Écrivez-nous à ${CONTACT}.`,
    why: (seller: string) => `${seller} vous a désigné comme notaire pour cette vente.`,
  },
  // The notifications (in the application and by email).
  notifications: {
    reviewRequested: {
      title: "Dossier notaire à vérifier",
      detail: (who: string, reference: string | null, count: number) =>
        [who, reference, pieces(count)].filter(Boolean).join(" · "),
    },
    sent: {
      title: "Dossier envoyé au notaire",
      detail: (who: string, reference: string | null, count: number) =>
        [who, reference, pieces(count)].filter(Boolean).join(" · "),
    },
    completed: {
      title: "Dossier notaire complété",
      detail: (who: string, reference: string | null, count: number) =>
        [who, reference, pieces(count)].filter(Boolean).join(" · "),
    },
    checked: {
      title: "Votre dossier notaire est vérifié",
      detail: (note: string | null) =>
        note ? `Notre remarque\u00A0: ${note}` : "Vous pouvez l'envoyer à votre notaire.",
    },
    missingPiece: {
      title: "Une pièce manque à votre dossier notaire",
      detail: (note: string | null) =>
        note ? `Notre remarque\u00A0: ${note}` : "Complétez votre sélection.",
    },
  },
  // The emails of the notifications.
  emails: {
    reviewRequested: {
      subject: (count: number) =>
        count > 1 ? `${count} dossiers notaire à vérifier` : "Dossier notaire à vérifier",
      title: "Un dossier notaire est à vérifier",
      text: (who: string, reference: string | null, count: number) =>
        `${who} demande la vérification de son dossier notaire${reference ? ` (${reference})` : ""}\u00A0: ${pieces(count)}.`,
      more: (count: number) => (count > 1 ? `Et ${count - 1} autre${count > 2 ? "s" : ""}.` : null),
      action: "Vérifier le dossier",
    },
    sent: {
      subject: (count: number) =>
        count > 1 ? `${count} dossiers envoyés au notaire` : "Dossier envoyé au notaire",
      title: "Un dossier a été envoyé au notaire",
      text: (who: string, reference: string | null, count: number) =>
        `${who} a envoyé son dossier à son notaire${reference ? ` (${reference})` : ""}\u00A0: ${pieces(count)}.`,
      more: (count: number) => (count > 1 ? `Et ${count - 1} autre${count > 2 ? "s" : ""}.` : null),
      action: "Voir le dossier",
    },
    completed: {
      subject: (count: number) =>
        count > 1 ? `${count} dossiers notaire complétés` : "Dossier notaire complété",
      title: "Un dossier envoyé au notaire a été complété",
      text: (who: string, reference: string | null, count: number) =>
        `${who} a ajouté des pièces au dossier envoyé à son notaire${reference ? ` (${reference})` : ""}\u00A0: ${pieces(count)} en tout.`,
      more: (count: number) => (count > 1 ? `Et ${count - 1} autre${count > 2 ? "s" : ""}.` : null),
      action: "Voir le dossier",
    },
    checked: {
      subject: "Votre dossier notaire est vérifié",
      title: "Votre dossier notaire est vérifié",
      text: "Notre équipe a vérifié les pièces que vous avez choisies. Vous pouvez maintenant envoyer le dossier à votre notaire.",
      action: "Envoyer au notaire",
      why: "Vous recevez cet email parce que vous vendez un bien sur Leenkey.",
    },
    missingPiece: {
      subject: "Une pièce manque à votre dossier notaire",
      title: "Une pièce manque à votre dossier notaire",
      text: "Notre équipe a relu les pièces que vous avez choisies\u00A0: il en manque une avant l'envoi à votre notaire.",
      next: "Complétez votre sélection, puis demandez une nouvelle vérification.",
      action: "Compléter mon dossier",
      why: "Vous recevez cet email parce que vous vendez un bien sur Leenkey.",
    },
    note: (note: string) => `Notre remarque\u00A0: ${note}`,
  },
} as const;
