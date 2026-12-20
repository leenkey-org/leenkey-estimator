// Texts of the interface, part « properties » (CLAUDE.md section 9; lib/i18n/fr.ts gathers them).
// L1-11: creation of a property in steps (SPEC-V2 section 8.3, DESIGN.md 12.2).

export const frProperties = {
  creation: {
    metaTitle: (step: string) => `${step} · Mon bien · Leenkey`,
    title: "Mon bien",
    // It leads to /vendeur, « Mon espace vendeur » since 2026-12-08 (audit UX).
    leave: "Retour à mon espace vendeur",
    previousStep: "Étape précédente",
    save: "Enregistrer",
    previous: "Précédent",
    next: "Continuer",
    step: (step: number, label: string) => `Étape ${step} sur 4 · ${label}`,
    steps: {
      address: "Adresse",
      characteristics: "Caractéristiques",
      price: "Prix et description",
      preview: "Aperçu",
    },
    error: "L'enregistrement n'a pas pu se faire. Réessayez.",
    signedOut: "Votre session a pris fin\u00A0: reconnectez-vous, puis réessayez.",
    notFound: "Ce bien n'existe plus ou ne peut plus être modifié.",
    loadError: "Votre bien n'a pas pu être chargé.",
    retry: "Réessayer",
  },
  address: {
    title: "Où se trouve votre bien\u00A0?",
    lead: "Son adresse exacte n'est jamais publiée\u00A0: l'annonce montre la commune et une zone approximative.",
    label: "Adresse du bien",
    placeholder: "12 rue de la Gare, Épinay-sur-Orge",
    help: "Tapez le numéro et la rue, puis choisissez l'adresse dans la liste.",
    suggestions: "Adresses proposées",
    searching: "Recherche des adresses…",
    count: (count: number) =>
      count === 1 ? "1\u00A0adresse proposée." : `${count}\u00A0adresses proposées.`,
    noResult: "Aucune adresse trouvée. Vérifiez le numéro et la rue.",
    unavailable: "La recherche d'adresse ne répond pas. Réessayez dans un instant.",
    required: "Choisissez l'adresse dans la liste.",
    chosen: "Adresse choisie",
    chosenStatus: (label: string) => `Adresse choisie\u00A0: ${label}.`,
    change: "Changer d'adresse",
    notFound: "Cette adresse n'a pas été retrouvée. Choisissez-la de nouveau dans la liste.",
  },
  characteristics: {
    title: "Décrivez votre bien",
    required: "Le type, la surface et le nombre de pièces sont nécessaires pour continuer.",
    requiredLand: "Le type et la surface sont nécessaires pour continuer.",
    photosBusy: "Vos photos sont en cours d'envoi\u00A0: patientez un instant, puis réessayez.",
    type: "Type de bien",
    typePlaceholder: "Choisir le type",
    surface: "Surface habitable",
    landSurface: "Surface du terrain",
    carrez: "Surface Carrez",
    rooms: "Pièces",
    bedrooms: "Chambres",
    floor: "Étage",
    floorHelp: "0 pour un rez-de-chaussée.",
    floorsTotal: "Étages de l'immeuble",
    levels: "Niveaux",
    buildYear: "Année de construction",
    dpe: "DPE",
    ges: "GES",
    energyClass: (label: string, letter: string) => `${label} classe ${letter}`,
    heating: "Chauffage",
    heatingPlaceholder: "Choisir",
    orientation: "Exposition",
    orientationPlaceholder: "Choisir",
    features: "Atouts",
    featureLabels: {
      balcony: "Balcon",
      terrace: "Terrasse",
      garden: "Jardin",
      parking: "Parking",
      cellar: "Cave",
      elevator: "Ascenseur",
    },
    details: "Charges et copropriété",
    // DECISIONS.md 2026-11-26: asked for a house or another property (a flat
    // always is in a co-ownership). « Non »: neither charges, nor lots, nor
    // Carrez surface; the property tax stays, without the block above.
    coOwnership: {
      question: "Ce bien est-il en copropriété\u00A0?",
      yes: "Oui",
      no: "Non",
      help: "Par exemple une maison en copropriété horizontale, avec un règlement de copropriété et un syndic. Un lotissement géré par une association syndicale (ASL) n'est pas une copropriété.",
    },
    // Per year (code de la construction L.721-1; DECISIONS.md 2026-12-20):
    // stored per month, shown per year with the monthly equivalent.
    charges: "Charges courantes de copropriété, par an",
    chargesHelp:
      "Montant moyen annuel de votre quote-part du budget prévisionnel (charges courantes), indiqué sur vos appels de charges. Nous affichons aussi l'équivalent par mois.",
    perMonth: "€ / mois",
    tax: "Taxe foncière",
    perYear: "€ / an",
    lots: "Lots de copropriété",
    // DECISIONS.md 2026-12-04 (Cédric): compared with what the minutes of the
    // general meetings say, once analysed.
    coproDispute: {
      question: "Un litige est-il en cours dans la copropriété\u00A0?",
      yes: "Oui",
      no: "Non",
    },
    // DECISIONS.md 2026-12-05 (avenant n° 2): free or rented at the sale, and
    // what the property is for its seller (never public), for every type but
    // land; the lease of a property sold rented. No name of the tenant.
    occupancy: {
      question: "À la vente, le bien sera\u00A0:",
      libre: "Libre",
      loue: "Loué",
      help: "Loué\u00A0: l'acquéreur reprend le bail en cours. Nous l'indiquons sur l'annonce.",
    },
    residence: {
      question: "Pour vous, ce bien est\u00A0:",
      placeholder: "Choisir",
      options: {
        principale: "Résidence principale",
        secondaire: "Résidence secondaire",
        locative: "Bien locatif",
      },
      help: "Votre réponse n'est jamais montrée aux acquéreurs.",
    },
    lease: {
      legend: "Le bail en cours",
      note: "Sur l'annonce, nous indiquons «\u00A0Vendu loué\u00A0», la nature du bail, le loyer hors charges et la prochaine échéance. Le dépôt de garantie et le paiement des loyers ne sont jamais montrés aux acquéreurs. N'indiquez ici ni le nom ni les coordonnées du locataire.",
      kind: "Nature du bail",
      kindPlaceholder: "Choisir",
      kinds: {
        vide: "Location vide",
        meuble: "Location meublée",
        commercial: "Bail commercial",
        professionnel: "Bail professionnel",
        autre: "Autre bail",
      },
      start: "Début du bail",
      end: "Prochaine échéance",
      optional: "Facultatif.",
      rent: "Loyer hors charges",
      // Not « Charges »: the charges of the co-ownership are another field.
      charges: "Charges locatives",
      deposit: "Dépôt de garantie",
      euros: "€",
      payments: "Paiement des loyers",
      paymentOptions: {
        a_jour: "À jour",
        retards: "Retards",
        impayes: "Impayés",
      },
    },
    // L1-65: the DPE, asked to send the listing for review (Cédric, 2026-11-09).
    energy: {
      legend: "Diagnostic de performance énergétique (DPE)",
      note: "Vous pouvez enregistrer votre annonce sans le DPE. Il est demandé pour l'envoyer en validation\u00A0: une annonce de vente doit l'afficher.",
      exempt: "Mon bien n'est pas soumis au DPE",
      // L1-66: the DPE taken from the register of ADEME by its number.
      number: "Numéro du DPE",
      numberHelp:
        "13 caractères, en haut de la première page de votre DPE («\u00A0N°\u00A0ADEME\u00A0»). Exemple\u00A0: 2491E0000001A.",
      retrieve: "Récupérer les informations de mon DPE",
      found: (energyClass: string | null, climateClass: string | null, date: string | null) =>
        `Repris du registre de l'ADEME\u00A0: ${[
          energyClass ? `classe énergie ${energyClass}` : null,
          climateClass ? `classe climat ${climateClass}` : null,
          date ? `DPE du ${date}` : null,
        ]
          .filter(Boolean)
          .join(", ")}. Vérifiez ces informations.`,
      foundCosts:
        "Il reste à indiquer les dépenses annuelles d'énergie\u00A0: le registre ne les donne pas.",
      otherPostalCode: (postalCode: string) =>
        `Ce DPE est enregistré à l'ADEME pour le code postal ${postalCode}, qui n'est pas celui de votre bien. Vérifiez le numéro.`,
      unknown:
        "Ce numéro n'est pas dans le registre de l'ADEME. Vérifiez-le\u00A0: un DPE récent y arrive sous quelques jours. Vous pouvez saisir les informations de votre DPE ci-dessous.",
      unavailable:
        "Le registre de l'ADEME ne répond pas pour l'instant. Saisissez les informations de votre DPE ci-dessous, ou réessayez plus tard.",
      kindLocked: (email: string) =>
        `Ce numéro est celui d'un autre type de DPE que celui de votre annonce (logement ou local professionnel). Une fois l'annonce envoyée, le type de DPE se change avec notre équipe\u00A0: écrivez-nous à ${email}.`,
      premisesNumber:
        "Ce numéro est celui d'un DPE tertiaire, celui d'un local professionnel. Pour un appartement ou une maison, indiquez le DPE du logement\u00A0; pour un local, choisissez le type «\u00A0Autre bien\u00A0».",
      kind: "Type de DPE",
      kinds: {
        logement: "DPE d'un logement",
        tertiaire: "DPE tertiaire (local professionnel)",
      },
      energyUse: "Consommation",
      emissions: "Émissions",
      kwh: "kWh/m²/an",
      kg: "kg CO₂/m²/an",
      figuresHelp:
        "La consommation d'énergie et les émissions de gaz à effet de serre de l'étiquette.",
      figuresOptional: "Recommandées pour un local professionnel.",
      energyClass: "Classe énergie (DPE)",
      climateClass: "Classe climat (GES)",
      date: "Date du DPE",
      dateHelp: "Sur le rapport du diagnostiqueur.",
      costs: "Dépenses annuelles d'énergie",
      costMin: "Minimum",
      costMax: "Maximum",
      costHelp: "La fourchette estimée pour un usage standard, telle qu'elle figure sur le DPE.",
      priceYear: "Année des prix",
      priceYearHelp:
        "Celle des «\u00A0prix moyens des énergies indexés au 1er janvier\u00A0», sur le DPE.",
      priceYearPlaceholder: "Choisir",
      reason: "Motif de l'exemption",
      reasonPlaceholder: "Choisir le motif",
      // The motives proposed are read from the base (dpe_exemption_reasons, L1-66).
      otherReason: "Autre motif",
      otherReasonLabel: "Précisez le motif",
      reasonNote: "Nous relisons le motif avant de publier votre annonce.",
      reasonLocked: (email: string) =>
        `Le motif ne change plus une fois l'annonce envoyée. Pour le corriger, écrivez-nous à ${email}.`,
      // The first day and the years of validity of the rule in force (dpe_rules).
      outdated: (from: string | null, years: number) =>
        `Ce DPE n'est plus valable\u00A0: un DPE doit dater ${from ? `du ${from} au plus tôt et ` : ""}de moins de ${years} ans. Un nouveau DPE sera demandé pour envoyer votre annonce.`,
    },
  },
  errors: {
    required: "À renseigner pour continuer.",
    number: "Saisissez un nombre.",
    outOfRange: "Cette valeur n'est pas possible.",
    carrezAboveSurface: "La surface Carrez ne peut pas dépasser la surface habitable.",
    bedroomsAboveRooms: "Il ne peut pas y avoir plus de chambres que de pièces.",
    floorAboveTotal: "L'étage ne peut pas dépasser le nombre d'étages.",
    roomsAtLeastOne: "Un logement compte au moins une pièce.",
    cents: "Deux chiffres après la virgule au plus.",
    costRange: "Le minimum ne peut pas dépasser le maximum.",
    wholeEuros: "En euros, sans centimes.",
    reasonLength: "Le motif compte au moins 3 caractères.",
    dateFuture: "La date du DPE ne peut pas être dans le futur.",
    dpeNumber: "Le numéro d'un DPE compte 13 caractères, comme 2491E0000001A.",
    dpeNumberPremises:
      "Ce numéro est celui d'un DPE tertiaire (local professionnel)\u00A0: indiquez le numéro du DPE du logement.",
    dpeNumberHome:
      "Ce numéro est celui d'un DPE de logement\u00A0: choisissez «\u00A0DPE d'un logement\u00A0», ou indiquez le numéro du DPE tertiaire.",
    date: "Saisissez une date valide.",
    leaseEndBeforeStart: "L'échéance ne peut pas précéder le début du bail.",
  } as Record<string, string>,
  photos: {
    title: "Photos",
    count: (count: number, max: number) => `${count} / ${max}`,
    countLabel: (count: number, max: number) =>
      `${count} ${count > 1 ? "photos" : "photo"} sur ${max}`,
    add: "Ajouter des photos",
    full: (max: number) => `${max} photos au maximum`,
    help: "JPEG, PNG ou WebP, 10 Mo au plus. La première photo est la photo principale de l'annonce.",
    hint: "Entrée pour les options de la photo, flèches gauche et droite pour la déplacer.",
    main: "Principale",
    sending: "Envoi…",
    tile: (index: number, total: number, caption: string | null, main: boolean) =>
      [`Photo ${index} sur ${total}`, caption, main ? "photo principale" : null]
        .filter(Boolean)
        .join(", "),
    added: (count: number, max: number) => `Photo ajoutée\u00A0: ${count} sur ${max}.`,
    moved: (index: number, total: number) =>
      index === 1
        ? `Photo déplacée en position 1 sur ${total}\u00A0: c'est la photo principale.`
        : `Photo déplacée en position ${index} sur ${total}.`,
    deleted: "Photo supprimée.",
    captionSaved: "Légende enregistrée.",
    errors: {
      format: (name: string) =>
        `«\u00A0${name}\u00A0»\u00A0: ce format n'est pas accepté. Choisissez une photo JPEG, PNG ou WebP.`,
      tooLarge: (name: string) => `«\u00A0${name}\u00A0» dépasse 10 Mo.`,
      tooSmall: (name: string, long: number, short: number) =>
        `«\u00A0${name}\u00A0» est trop petite\u00A0: ${long} × ${short} pixels au minimum.`,
      tooHeavy: (name: string) =>
        `«\u00A0${name}\u00A0» est trop lourde, même réduite. Essayez une autre photo.`,
      unreadable: (name: string) =>
        `«\u00A0${name}\u00A0» n'a pas pu être lue. Essayez une autre photo.`,
      full: (name: string, max: number) =>
        `${max} photos au maximum\u00A0: «\u00A0${name}\u00A0» n'a pas été ajoutée.`,
      unavailable: (name: string) => `«\u00A0${name}\u00A0» n'a pas pu être envoyée. Réessayez.`,
      order: "L'ordre des photos n'a pas pu être enregistré. Réessayez.",
      change: "La photo n'a pas pu être modifiée. Réessayez.",
    },
    sheet: {
      title: (index: number, total: number) => `Photo ${index} sur ${total}`,
      back: "Retour aux caractéristiques",
      close: "Fermer",
      caption: "Légende",
      captionPlaceholder: "Séjour, cuisine, jardin…",
      captionHelp: "Elle décrit la photo pour les personnes qui ne la voient pas.",
      saveCaption: "Enregistrer la légende",
      makeMain: "En faire la photo principale",
      isMain: "C'est la photo principale",
      before: "Déplacer avant",
      after: "Déplacer après",
      delete: "Supprimer la photo",
      confirmDelete: "Supprimer définitivement",
      deleteWarning: "La photo sera supprimée de votre annonce.",
      cancel: "Annuler",
    },
  },
  // L1-13b: a property created from an analysis of value (SPEC-V2 8.3).
  fromEstimation: (date: string) =>
    `Repris de votre analyse de valeur du ${date}. Vérifiez et complétez.`,
  claimingEstimation: "Nous reprenons votre analyse de valeur…",
  // An analysis made before and not used yet (DECISIONS.md 2026-12-02).
  unusedEstimation: {
    text: (date: string, address: string | null) =>
      address
        ? `Vous avez fait une analyse de valeur le ${date} (${address}).`
        : `Vous avez fait une analyse de valeur le ${date}.`,
    action: "Créer le bien à partir de cette analyse",
  },
  // L1-13: step 3 (SPEC-V2 8.3). « Rédiger avec l'assistant » comes with L1-29.
  price: {
    title: "Votre prix et votre annonce",
    price: "Prix de vente",
    priceHelp: "Le prix affiché sur votre annonce.",
    valuation: (date: string | null) =>
      date ? `Votre analyse de valeur du ${date}` : "Votre analyse de valeur",
    valuationValue: (value: string, low: string | null, high: string | null) =>
      low && high ? `${value}, dans une fourchette de ${low} à ${high}.` : `${value}.`,
    gap: (percent: number) =>
      percent === 0
        ? "Votre prix correspond à cette valeur."
        : `Votre prix est ${Math.abs(percent)}\u00A0% ${percent > 0 ? "au-dessus" : "en dessous"} de cette valeur.`,
    listingTitle: "Titre de l'annonce",
    titleHelp: "Proposé d'après votre bien\u00A0: modifiez-le si vous le souhaitez.",
    description: "Description",
    descriptionPlaceholder:
      "La lumière, l'agencement, les travaux récents, le quartier, les écoles, les transports…",
    count: (count: string, max: string) => `${count} / ${max} caractères`,
    required: "Le prix et la description sont nécessaires pour continuer.",
    priceToSave: "Indiquez le prix pour enregistrer votre annonce.",
    errors: {
      required: "À renseigner pour continuer.",
      price: "Saisissez un prix en euros, sans centimes.",
      priceTooHigh: "Ce prix semble trop élevé\u00A0: vérifiez le nombre de zéros.",
      titleLength: "Le titre compte de 3 à 120 caractères.",
      descriptionLength: "La description compte 1\u00A0200 caractères au plus.",
    } as Record<string, string>,
  },
  // Step 4: the listing as buyers will see it, then « Envoyer en validation ».
  preview: {
    title: "Aperçu de votre annonce",
    lead: "Voici votre annonce telle que les acquéreurs la verront. Vérifiez-la, puis envoyez-la\u00A0: nous la relisons sous 24\u00A0h.",
    submit: "Envoyer en validation",
    errors: {
      characteristics:
        "Il manque le type, la surface ou les pièces de votre bien\u00A0: complétez l'étape 2.",
      listing: "Il manque le prix ou la description\u00A0: complétez l'étape 3.",
      // L1-65: what listing_submit refuses (property_dpe_issue).
      dpe: {
        dpe_missing:
          "Il manque le DPE de votre bien, ou une partie\u00A0: numéro, classes énergie et climat, date, consommation et émissions, dépenses d'énergie et année des prix. Une annonce de vente doit l'afficher\u00A0: complétez l'étape 2.",
        dpe_outdated:
          "Le DPE de votre bien n'est plus valable. Un DPE à jour doit figurer sur votre annonce\u00A0: complétez l'étape 2.",
        exemption_reason:
          "Indiquez pourquoi votre bien n'est pas soumis au DPE\u00A0: complétez l'étape 2.",
      },
      // DECISIONS.md 2026-11-27: what listing_submit refuses (LKD01), the
      // diagnostics the rules ask before the sending (the DPE by default).
      // Without the list (it could not be read): what to do still.
      diagnosticsAny:
        "Pour envoyer votre annonce, déposez d'abord les documents demandés ci-dessus. Les informations saisies à l'étape 2 ne suffisent pas.",
      diagnostics: (names: string) =>
        `Pour envoyer votre annonce, déposez d'abord\u00A0: ${names}. Les informations saisies à l'étape 2 ne suffisent pas.`,
      notFound: "Cette annonce a déjà été envoyée, ou ne peut plus être modifiée.",
      unavailable: "L'envoi n'a pas pu se faire. Réessayez.",
    },
    fix: "Compléter",
    fixDpe: "Compléter le DPE",
    fixDocument: "Déposer le document",
    // The diagnostics to deposit before the sending, from the preview
    // (Cédric, DECISIONS.md 2026-11-27): the report of the DPE, or the DDT.
    document: {
      title: "Les documents à déposer avant l'envoi",
      intro: (names: string) =>
        `Avant d'envoyer votre annonce, déposez\u00A0: ${names}. Les informations saisies à l'étape 2 ne suffisent pas\u00A0: nous avons besoin du rapport remis par votre diagnostiqueur. Il reste privé\u00A0: vous choisissez ensuite avec quels acquéreurs le partager.`,
      uploadTitle: "Déposer le rapport",
      ddtTitle: "Vous avez déjà votre DDT\u00A0?",
      ddtIntro:
        "Déposez-le en une fois, à la place du rapport\u00A0: il contient le DPE et vos autres diagnostics.",
      whyTitle: "Pourquoi déposer votre DDT au plus tôt",
      why: "Le diagnostiqueur réalise le plus souvent tous les diagnostics lors d'une même visite. Avec le dossier complet dès la mise en vente, vous connaissez l'état de votre bien avant les premiers échanges et vous évitez les mauvaises surprises en cours de vente. Le DDT est nécessaire avant la première visite.",
      ddtLater:
        "Pensez à déposer votre DDT dans l'onglet Documents de votre bien\u00A0: il est nécessaire avant la première visite, et nous vous conseillons de l'avoir au plus tôt pour éviter les mauvaises surprises.",
      ddtLaterAction: "Ouvrir l'onglet Documents",
      // Only for a document that may be « Non concerné » (EXEMPTIBLE_DOCUMENTS).
      notConcerned:
        "Si votre bien n'est pas concerné par l'un d'eux (par exemple sans installation de gaz), indiquez «\u00A0Non concerné\u00A0» dans l'onglet Documents de votre bien.",
    },
    // A listing refused by Leenkey, corrected through the steps (L1-19).
    rejected: "Votre annonce est à corriger",
    rejectedNext: "Corrigez-la à l'étape qui convient, puis envoyez-la de nouveau.",
  },
  // End of the flow (SPEC-V2 8.3, docs/DESIGN.md 10.8, G8).
  sent: {
    metaTitle: "Annonce envoyée · Leenkey",
    title: "C'est envoyé.",
    text: "Nous relisons votre annonce sous 24\u00A0h et vous prévenons par email.",
    action: "Retour à mon espace vendeur",
    recap: "Votre annonce",
  },
  list: {
    title: "Vos biens",
    create: "Créer mon annonce",
    untitled: "Bien à compléter",
    // On the card of the property shown by « Ma vente » (2026-11-25).
    current: "Vente affichée",
    error: "Vos biens n'ont pas pu être chargés.",
  },
  // L1-14: the page of a property (SPEC-V2 8.3), its tabs and the actions
  // of its status.
  sheet: {
    metaTitle: (name: string) => `${name} · Ma vente · Leenkey`,
    back: "Ma vente",
    reference: (reference: string) => `Réf.\u00A0${reference}`,
    tabs: {
      label: "Rubriques de votre bien",
      infos: "Infos",
      photos: "Photos",
      listing: "Annonce",
      steps: "Étapes",
      offers: "Offres",
      visits: "Visites",
      documents: "Documents",
    },
    pricePerM2: "prix au m²",
    status: {
      draft: {
        title: "Votre annonce n'est pas encore envoyée",
        text: "Reprenez-la là où vous l'avez laissée, puis envoyez-la en validation.",
      },
      pending: {
        title: "Nous relisons votre annonce",
        text: "Nous la relisons sous 24\u00A0h et vous prévenons par email.",
      },
      rejected: {
        title: "Votre annonce est à corriger",
        text: (reason: string) => `Notre remarque\u00A0: ${reason}`,
      },
      published: {
        title: "Votre annonce est en ligne",
        text: (date: string | null) =>
          date
            ? `Elle est visible de tous les acquéreurs depuis le ${date}.`
            : "Elle est visible de tous les acquéreurs.",
      },
      paused: {
        title: "Votre annonce est en pause",
        text: "Elle n'apparaît plus dans les recherches et sa page n'est plus visible. Remettez-la en ligne quand vous le souhaitez.",
      },
      suspended: {
        title: "Leenkey a suspendu votre annonce",
        text: (reason: string) => `Motif\u00A0: ${reason}`,
        readOnly:
          "Elle n'est plus visible et reste en lecture seule\u00A0: vous ne pouvez ni la modifier ni la remettre en ligne vous-même. Pour en parler, écrivez-nous à",
      },
      sold: {
        title: "Votre bien est vendu",
        text: (date: string | null, price: string | null) =>
          `${date ? `Vendu le ${date}` : "Vendu"}${price ? `, au prix de ${price}` : ""}.`,
      },
    },
    actions: {
      label: "Actions sur votre annonce",
      resume: "Reprendre la création",
      fix: "Corriger mon annonce",
      view: "Voir l'annonce en ligne",
      pause: "Mettre en pause",
      publish: "Remettre en ligne",
      sold: "Marquer comme vendu",
      delete: "Supprimer le brouillon",
      remove: "Supprimer l'annonce",
    },
    // DECISIONS.md 2026-11-22: a listing sent, to correct, online or paused.
    removeDialog: {
      title: "Supprimer votre annonce\u00A0?",
      text: "Votre annonce et votre bien disparaissent des recherches et de votre espace\u00A0: vous ne pourrez pas les récupérer. Vos conversations restent lisibles\u00A0; nous annulons les visites à venir en prévenant les acquéreurs, et cessons de partager vos documents.",
      paidPlan:
        "La suppression de l'annonce n'entraîne pas le remboursement de la formule payée pour ce bien.",
      // L1-40: a paid plan that may still be renounced holds the deletion back.
      withdrawal: (date: string) =>
        `Vous pouvez encore renoncer à la formule payée pour ce bien, jusqu'au ${date} inclus. Si vous le souhaitez, faites-le d'abord depuis la page de votre formule\u00A0: la suppression de l'annonce sera possible après votre demande, ou après cette date.`,
      withdrawalLink: "Renoncer au contrat",
      confirm: "Supprimer l'annonce",
    },
    // DECISIONS.md 2026-11-22: the request of the team to bring the listing into line.
    compliance: {
      title: "Nous vous demandons de mettre votre annonce en conformité",
      reason: (reason: string) => `Notre remarque\u00A0: ${reason}`,
      deadline: (date: string) =>
        `Modifiez-la avant le ${date}. Sans modification de votre part à cette date, nous pourrons la supprimer.`,
      overdue: "Le délai est passé\u00A0: notre équipe peut supprimer l'annonce.",
    },
    soldDialog: {
      title: "Marquer votre bien comme vendu\u00A0?",
      text: "L'annonce quitte les recherches et n'est plus visible. Vous ne pourrez pas la remettre en ligne.",
      price: "Prix de vente final",
      priceHelp: "Facultatif. Il reste privé\u00A0: il n'apparaît sur aucune annonce.",
      confirm: "Marquer comme vendu",
    },
    deleteDialog: {
      title: "Supprimer ce brouillon\u00A0?",
      text: "Le bien, ses photos et son annonce en préparation disparaîtront de votre espace. Vous ne pourrez pas les récupérer.",
      confirm: "Supprimer le brouillon",
    },
    dialog: { back: "Retour", close: "Fermer", cancel: "Annuler" },
    done: {
      paused: "Votre annonce est en pause.",
      published: "Votre annonce est de nouveau en ligne.",
      sold: "Votre bien est marqué comme vendu.",
    },
    errors: {
      conflict:
        "Votre annonce a changé entre-temps. La page est à jour\u00A0: vérifiez-la avant de recommencer.",
      suspended: "Leenkey a suspendu cette annonce\u00A0: elle est en lecture seule.",
      notFound: "Ce bien n'existe plus.",
      unavailable: "Votre demande n'a pas pu être enregistrée. Réessayez dans un instant.",
      signedOut: "Votre session a pris fin\u00A0: reconnectez-vous, puis réessayez.",
      price: "Indiquez un prix en euros, sans centimes, ou laissez le champ vide.",
      offersWaiting:
        "Des offres attendent votre réponse\u00A0: répondez-y depuis l'onglet Offres avant de supprimer l'annonce.",
      offerAccepted: (email: string) =>
        `Vous avez accepté une offre\u00A0: la vente est en cours. Pour retirer l'annonce, écrivez-nous à ${email}.`,
      withdrawalOpen: (date: string | null) =>
        `Vous pouvez encore renoncer à la formule payée pour ce bien${date ? `, jusqu'au ${date} inclus` : ""}\u00A0: la suppression de l'annonce sera possible après votre demande de renonciation (page de votre formule), ou après ce délai.`,
    },
    infos: {
      address: "Adresse",
      addressNote:
        "Votre adresse exacte n'est jamais publiée\u00A0: l'annonce montre la commune et une zone approximative.",
      characteristics: "Caractéristiques",
      edit: "Modifier",
      editAddress: "Modifier l'adresse",
      editCharacteristics: "Modifier les caractéristiques",
    },
    // « Mon avis de valeur » (DECISIONS.md 2026-12-02, avenant n° 2): the
    // analysis of value of the property, made again from what is entered.
    valuation: {
      title: "Mon avis de valeur",
      made: (date: string | null) =>
        date ? `Analyse de valeur du ${date}` : "Votre analyse de valeur",
      range: (low: string, high: string) => `Entre ${low} et ${high}`,
      none: "Obtenez une analyse de valeur de ce bien à partir des informations déjà saisies\u00A0: vous vérifiez et complétez, sans tout ressaisir.",
      again:
        "Refaites-la à partir des informations du bien\u00A0: la nouvelle analyse remplace celle-ci.",
      action: "Valoriser ce bien",
      metaTitle: (name: string) => `Valoriser ${name} · Ma vente · Leenkey`,
      result: {
        title: "Votre avis de valeur",
        saved: "Cette analyse de valeur est enregistrée sur la fiche de votre bien.",
        notSaved:
          "Nous n'avons pas pu enregistrer cette analyse sur la fiche de votre bien. Réessayez depuis la fiche dans quelques instants.",
        action: "Retour à mon bien",
      },
    },
    photos: {
      title: "Photos",
      count: (count: number) =>
        count === 0 ? "Aucune photo" : count === 1 ? "1 photo" : `${count} photos`,
      cover: "Photo principale",
      empty: "Votre bien n'a pas encore de photo.",
    },
    listing: {
      title: "Titre",
      price: "Prix",
      pricePerM2: (amount: string) => `soit ${amount} le m²`,
      description: "Description",
      reference: "Référence",
      empty: "Votre annonce n'est pas encore rédigée.",
      write: "Rédiger mon annonce",
      edit: "Modifier l'annonce",
    },
    loadError: "Votre bien n'a pas pu être chargé.",
    retry: "Réessayer",
  },
  // L1-14b: a listing sent for review, online or paused, changed from the
  // page of its property; it stays as it is.
  edit: {
    metaTitle: (part: string) => `${part} · Modifier votre bien · Leenkey`,
    title: "Modifier votre bien",
    back: "Retour à votre bien",
    cancel: "Annuler",
    save: "Enregistrer",
    parts: { characteristics: "Caractéristiques", listing: "Prix et description" },
    note: {
      pending: "Nous relisons votre annonce\u00A0: nous tiendrons compte de vos modifications.",
      published:
        "Votre annonce reste en ligne\u00A0: vos modifications sont visibles dès leur enregistrement.",
      paused:
        "Votre annonce est en pause\u00A0: vos modifications seront visibles quand vous la remettrez en ligne.",
    },
    saved: {
      pending: "Vos modifications sont enregistrées. Nous en tenons compte dans notre relecture.",
      published: "Vos modifications sont enregistrées et visibles sur votre annonce.",
      paused:
        "Vos modifications sont enregistrées. Elles seront visibles quand vous remettrez votre annonce en ligne.",
    },
    addressLocked:
      "Elle ne change plus une fois l'annonce envoyée. Pour la corriger, écrivez-nous à",
    required: {
      characteristics:
        "Le type, la surface et le nombre de pièces restent nécessaires à votre annonce.",
      land: "Le type et la surface restent nécessaires à votre annonce.",
      listing: "Le prix et la description restent nécessaires à votre annonce.",
      field: "À renseigner.",
      // L1-65: properties_keep_dpe.
      dpe: "Le DPE de votre annonce reste nécessaire\u00A0: son numéro, ses classes, une date valable, la consommation et les émissions, les dépenses d'énergie d'un logement, ou le motif de l'exemption.",
      dpeExemption: (email: string) =>
        `Une fois l'annonce envoyée, l'exemption du DPE, le type de DPE (logement ou local professionnel) et le passage en terrain passent par notre équipe, qui les relit\u00A0: écrivez-nous à ${email}.`,
    },
  },
} as const;
