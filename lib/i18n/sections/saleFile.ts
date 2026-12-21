// The sale file (L3-04, SPEC-V2 15): the tab « Documents » of a property, the
// documents shared with a buyer. Leenkey never says a diagnostic is or is
// not due (Cédric, 2026-11-09): the list is a help. The categories, the
// stages and the names of the documents are those of Cédric (2026-11-22,
// DECISIONS.md 2026-11-23).
export const frSaleFile = {
  types: {
    dpe: "DPE",
    amiante: "Diagnostic amiante",
    plomb: "Diagnostic plomb",
    electricite: "Diagnostic électricité",
    gaz: "Diagnostic gaz",
    termites: "État relatif aux termites",
    erp: "État des risques (ERP)",
    carrez: "Mesurage loi Carrez",
    assainissement: "Diagnostic assainissement",
    // DECISIONS.md 2026-11-26 (asked by Cédric).
    audit_energetique: "Audit énergétique",
    titre_propriete: "Titre de propriété",
    taxe_fonciere: "Taxe foncière",
    certificat_urbanisme: "Certificat d'urbanisme ou bornage",
    pv_ag: "PV des assemblées générales des 3 dernières années",
    reglement_copro: "Règlement de copropriété et état descriptif de division",
    appel_charges: "Informations financières et charges de copropriété",
    carnet_entretien: "Carnet d'entretien",
    fiche_synthetique: "Fiche synthétique de copropriété",
    plan_pluriannuel_travaux: "Plan pluriannuel de travaux",
    pre_etat_date: "Pré-état daté",
    etat_date: "État daté fourni par le syndic",
    facture_travaux: "Factures et justificatifs de travaux",
    // Yearly (DECISIONS.md 2026-12-13, asked by Cédric).
    entretien_chaudiere: "Attestation d'entretien chaudière",
    // A property sold rented (DECISIONS.md 2026-12-05, avenant n° 2).
    bail: "Bail et avenants",
    quittances_loyer: "Dernières quittances de loyer",
    etat_des_lieux: "État des lieux d'entrée",
    // Filed once signed by every party: ticks « Avant-contrat signé » (DECISIONS.md 2026-12-13).
    avant_contrat: "Avant-contrat signé (compromis ou promesse)",
    autre: "Documents complémentaires",
    // The one file of the diagnostician, filed at once (DECISIONS.md
    // 2026-11-23): never a line, the name a buyer reads.
    ddt: "Dossier de diagnostics (DDT)",
  },
  categories: {
    property: "Documents du bien",
    coownership: "Documents de copropriété",
    location: "Location",
    notary: "Documents pour le notaire",
  },
  // When a document is needed: on each line, and to filter the list.
  stages: {
    listing: "Dès la mise en vente",
    agreement: "Avant le compromis",
    deed: "Avant la signature",
  },
  // « Détection des incohérences » (DECISIONS.md 2026-12-06, avenant n° 2):
  // what the seller declared against what the assistant read in the
  // documents. A point to check, never a fault; never shown to a buyer.
  consistency: {
    title: "Points à vérifier",
    intro:
      "Nous avons comparé vos réponses aux documents lus par notre assistant. Un écart n'est pas une faute\u00A0: il peut venir d'une réponse à mettre à jour ou d'un document ancien. Vérifiez-le et corrigez votre réponse si besoin\u00A0: l'acquéreur et son notaire liront ces documents.",
    teamIntro:
      "Les réponses du vendeur comparées aux documents lus par l'assistant. Des points à vérifier, pas des fautes\u00A0; le vendeur les voit dans son onglet «\u00A0Documents\u00A0».",
    change: "Modifier ma réponse",
    fields: {
      dpe_class: "Classe énergie (DPE)",
      ges_class: "Classe climat (GES)",
      energy: "Consommation d'énergie",
      emissions: "Émissions de gaz à effet de serre",
      surface: "Surface habitable",
      carrez: "Surface loi Carrez",
      charges: "Charges de copropriété",
      property_tax: "Taxe foncière",
      lease_kind: "Nature du bail",
      rent: "Loyer hors charges",
      deposit: "Dépôt de garantie",
      lease_start: "Début du bail",
      occupancy: "Occupation à la vente",
      dispute: "Litige dans la copropriété",
      coownership: "Copropriété",
    },
    values: {
      kwh: (value: string) => `${value} kWh/m²/an`,
      kg: (value: string) => `${value} kg CO₂/m²/an`,
      monthly: (value: string) => `${value} par mois`,
      yearly: (value: string) => `${value} par an`,
      // The charges declared: per year first (DECISIONS.md 2026-12-20).
      chargesDeclared: (yearly: string, monthly: string) =>
        `${yearly} par an (soit ${monthly} par mois)`,
      taxYear: (value: string, year: number) => `${value} pour ${year}`,
      recurring: (value: string, period: "trimestre" | "an", monthly: string) =>
        `${value} par ${period}, soit ${monthly} par mois`,
      leaseKinds: {
        vide: "une location vide",
        meuble: "une location meublée",
        commercial: "un bail commercial",
        professionnel: "un bail professionnel",
        autre: "un autre bail",
      },
      yes: "«\u00A0Oui\u00A0»",
      no: "«\u00A0Non\u00A0»",
      free: "«\u00A0Libre\u00A0»",
      notCoOwnership: "«\u00A0Non\u00A0» (pas en copropriété)",
      dispute: "une procédure en cours",
      lease: "un bail de location",
      coOwnershipDocument: "un document de copropriété",
    },
    /** « Vous avez indiqué X ; le document « titre » indique Y. » */
    sentence: (
      reader: "seller" | "team",
      kind: string,
      declared: string | null,
      titles: readonly string[],
      found: string | null,
    ) => {
      const many = titles.length > 1;
      const quoted = `«\u00A0${titles.join("\u00A0», «\u00A0")}\u00A0»`;
      const named = `${many ? "les documents" : "le document"} ${quoted}`;
      const seller = reader === "seller";
      const said =
        declared === null
          ? seller
            ? "Vous n'avez pas encore répondu"
            : "Le vendeur n'a pas encore répondu"
          : `${seller ? "Vous avez indiqué" : "Le vendeur a indiqué"} ${declared}`;
      switch (kind) {
        case "dispute_mentioned":
          return `${said}\u00A0; ${named} ${many ? "mentionnent" : "mentionne"} ${found ?? ""}.${seller ? " Vérifiez auprès de votre syndic." : ""}`;
        case "dispute_not_found":
          return `${said}\u00A0; aucun procès-verbal d'assemblée générale analysé n'en parle (${quoted}).${seller ? " Ajoutez le document qui le mentionne (procès-verbal, courrier du syndic) pour que votre dossier soit complet." : ""}`;
        case "occupancy":
        case "coownership":
          return `${said}\u00A0; ${named} ${many ? "sont" : "est"} ${found ?? ""}.`;
        default:
          return `${said}\u00A0; ${named} ${many ? "indiquent" : "indique"} ${found ?? ""}.`;
      }
    },
    rentRevision: "À vérifier (révision du loyer\u00A0?)",
  },
  // « Documents périmés ou incomplets » (avenant n° 2, DECISIONS.md
  // 2026-12-08): the documents to bring up to date or to complete, from the
  // dates read by the assistant. A help, never a verdict on the validity of
  // a document; never shown to a buyer.
  freshness: {
    title: "Documents à actualiser ou à compléter",
    intro:
      "D'après les dates lues par notre assistant dans vos documents. Le notaire demande des pièces à jour\u00A0: vérifiez avec le professionnel qui a établi chaque document.",
    teamIntro:
      "D'après les dates lues par l'assistant dans les documents du vendeur. Le vendeur voit cette liste dans son onglet «\u00A0Documents\u00A0».",
    states: {
      expired: "À actualiser",
      soon: "À actualiser bientôt",
      incomplete: "Incomplet",
    },
    // Why, in one sentence.
    validity: (date: string, until: string, age: string) =>
      `Daté du ${date}, valable jusqu'au ${until} (${age}).`,
    taxNotice: (date: string, until: string, noticeYear: number) =>
      `Avis daté du ${date}, à jour jusqu'au ${until}\u00A0: l'avis de ${noticeYear} est attendu à partir du 1er\u00A0octobre ${noticeYear}.`,
    minutesCount: (filed: number, expected: number) =>
      `${filed} ${filed > 1 ? "procès-verbaux déposés" : "procès-verbal déposé"} sur les ${expected} que demande le notaire.`,
    minutesAge: (date: string, age: string) =>
      `Le plus récent est daté du ${date}, il y a plus de ${age}.`,
    // The piece to provide.
    piece: (piece: string) => `Pièce à fournir\u00A0: ${piece}.`,
    pieces: {
      update: "une version à jour",
      taxNotice: (year: number) => `l'avis de taxe foncière ${year}`,
      appel_charges: "le dernier appel de charges",
      minutesCount: (expected: number) =>
        `les procès-verbaux des ${expected} dernières assemblées générales`,
      minutesAge: "le procès-verbal de la dernière assemblée générale",
    },
    sources: {
      diagnostiqueur: "à demander à votre diagnostiqueur",
      syndic: "à demander à votre syndic",
      notaire: "à demander à votre notaire",
      impots: "dans votre espace particulier sur impots.gouv.fr",
    },
    upload: "Déposer la pièce",
    uploadAbout: (type: string) => `Déposer la pièce\u00A0: ${type}`,
  },
  seller: {
    metaTitle: "Documents · Ma vente · Leenkey",
    title: "Documents",
    // One sentence, the explanations under « En savoir plus » (audit UX
    // P-05, Cédric 2026-12-10).
    intro:
      "Rassemblez ici les pièces de votre vente, puis choisissez ce que vous partagez et avec qui.",
    learnMore: "En savoir plus",
    sharing: "Un acquéreur ne voit un document que si vous le partagez avec lui.",
    disclaimer:
      "Cette liste est une aide\u00A0: les pièces à fournir dépendent de votre bien. Faites-la confirmer par votre diagnostiqueur certifié et votre notaire.",
    // Under « En savoir plus », when a document is asked for after the notary file.
    notaryScope:
      "Le dossier notaire compte les pièces à réunir avant le compromis. L'état daté vient ensuite, avant la signature.",
    stagesTitle: "Les étapes de votre dossier",
    stagesIntro:
      "Vous n'avez pas à tout réunir d'emblée\u00A0: chaque pièce est demandée au moment où elle sert.",
    stageStates: { done: "Complet", current: "En cours", todo: "À venir" },
    stageProgress: (done: number, total: number) =>
      `${done} sur ${total} ${total > 1 ? "pièces" : "pièce"}`,
    // The documents to file of a stage, three named at most: « DPE,
    // Diagnostic amiante, Diagnostic plomb et 4 autres ».
    missingNames: (names: readonly string[]) => {
      const more = names.length - 3;
      return more > 0
        ? `${names.slice(0, 3).join(", ")} et ${more} ${more > 1 ? "autres" : "autre"}`
        : names.join(", ");
    },
    // « maintenant » up to the agreement only: the « état daté » comes after it.
    stageMissing: (progress: string, names: string, now: boolean) =>
      `${progress} · ${now ? "À déposer maintenant" : "À déposer"}\u00A0: ${names}`,
    categoryProgress: (done: number, total: number) => `${done} sur ${total}`,
    filter: {
      label: "Filtrer les pièces par étape",
      all: "Toutes",
      // The pieces the notary file still waits for (DECISIONS.md 2026-12-13).
      missing: "À fournir",
      missingEmpty: "Toutes les pièces du dossier notaire sont fournies.",
    },
    // Under the title of a category.
    categoryHelp: {
      coownership:
        "Votre syndic vous remet la plupart de ces pièces. Si votre bien n'est pas en copropriété, indiquez «\u00A0Non concerné\u00A0».",
      // DECISIONS.md 2026-12-05: asked because the seller said « Loué ».
      location:
        "Demandées parce que votre bien sera vendu loué\u00A0: l'acquéreur et son notaire en ont besoin. Si votre bien sera libre à la vente, changez votre réponse dans les caractéristiques.",
    },
    // A word on a line, after the stage it is needed for.
    lineHelp: {
      carrez: "Pour un lot de copropriété.",
      // When the law asks for it, as a help: the diagnostician confirms.
      audit_energetique:
        "Pour une maison ou un immeuble hors copropriété dont le DPE est classé E, F ou G.",
      plan_pluriannuel_travaux: "S'il existe.",
      appel_charges: "Vos appels de charges des 2 dernières années, par exemple.",
      // A property sold rented (DECISIONS.md 2026-12-05).
      bail: "Le bail signé et, s'il y en a, ses avenants.",
      quittances_loyer: "Les quittances des 3 derniers mois, par exemple.",
      autre: "Ce que votre notaire vous demande en plus (hors pièces d'identité).",
    },
    // Never filed on Leenkey: an information, no deposit (DECISIONS.md 2026-11-23).
    identity: {
      title: "À préparer pour votre notaire",
      text: "Pièces d'identité et situation des vendeurs (état civil, régime matrimonial). Ces pièces ne se déposent pas sur Leenkey\u00A0: vous les remettez directement à votre notaire.",
    },
    // The contact of the notary of the seller (DECISIONS.md 2026-12-02).
    notaryContact: {
      title: "Votre notaire",
      intro:
        "Ses coordonnées, pour lui transmettre votre dossier. Elles ne sont jamais montrées aux acquéreurs.",
      empty: "Vous n'avez pas encore indiqué votre notaire.",
      add: "Indiquer mon notaire",
      edit: "Modifier",
      remove: "Retirer",
      removeDialog: {
        title: "Retirer les coordonnées de votre notaire\u00A0?",
        description: "Elles sont effacées de votre dossier. Vous pourrez les indiquer de nouveau.",
        confirm: "Retirer",
        back: "Retour",
        close: "Fermer",
        cancel: "Annuler",
      },
      cancel: "Annuler",
      save: "Enregistrer",
      saving: "Enregistrement…",
      saved: "Coordonnées du notaire enregistrées.",
      removed: "Coordonnées du notaire retirées.",
      write: "Écrire à votre notaire",
      labels: {
        name: "Nom du notaire",
        office: "Étude",
        email: "Email",
        phone: "Téléphone",
        address: "Adresse de l'étude",
      },
      placeholders: {
        name: "Maître Claire Durand",
        office: "Étude Durand et associés",
      },
      errors: {
        name: "Indiquez le nom du notaire (2 à 120 caractères).",
        office: "Indiquez le nom de l'étude (2 à 160 caractères).",
        email: "Indiquez une adresse email valide.",
        phone: "Indiquez un numéro de téléphone valide.",
        address: "Indiquez une adresse de 5 à 300 caractères, ou laissez le champ vide.",
        summary: (count: number) =>
          count === 1 ? "1 champ est à corriger." : `${count} champs sont à corriger.`,
        not_found: "Ce bien ne peut plus être modifié.",
        unavailable: "L'enregistrement n'a pas abouti. Réessayez dans un instant.",
      },
    },
    // The DDT filed at once (DECISIONS.md 2026-11-23, level A): the seller
    // files the one file and ticks the diagnostics it holds. Nothing is said
    // of what a DDT must hold: the disclaimer of the tab stays.
    ddt: {
      title: "Diagnostics",
      intro:
        "Le dossier de diagnostics techniques (DDT) est le fichier unique que votre diagnostiqueur vous a remis\u00A0: il regroupe vos diagnostics. Déposez-le une seule fois, puis cochez les diagnostics qu'il contient.",
      action: "Déposer mon DDT (un seul fichier)",
      formTitle: "Déposer mon DDT",
      file: "Fichier de votre DDT",
      fileHelp: "PDF, JPEG ou PNG, 20 Mo au plus.",
      covers: "Diagnostics contenus dans ce fichier",
      // The lines « Non concerné » are not ticked at first.
      coversHelp:
        "Cochez les diagnostics que contient votre DDT, décochez les autres. Vous pourrez modifier ce choix plus tard.",
      submit: "Déposer mon DDT",
      cancel: "Annuler",
      sending: "Envoi du fichier…",
      alone:
        "Vous pouvez aussi déposer un diagnostic seul, avec «\u00A0Déposer un document\u00A0».",
      filedCovers: (names: readonly string[]) => `Diagnostics couverts\u00A0: ${names.join(", ")}`,
      edit: "Modifier les diagnostics couverts",
      save: "Enregistrer",
      saved: "Diagnostics couverts mis à jour.",
      // On a diagnostic line the DDT covers.
      provided: "Fourni dans votre DDT",
      // The name of the link holds what it shows (accessible name).
      openAbout: (label: string) => `Fourni dans votre DDT\u00A0: ouvrir le fichier (${label})`,
      removeDescription:
        "Il disparaît de votre dossier\u00A0: les diagnostics qu'il couvrait repassent «\u00A0À déposer\u00A0» ou «\u00A0Non concerné\u00A0», et les acquéreurs avec qui vous l'aviez partagé ne le voient plus.",
      errors: {
        auth: "Votre session a expiré. Reconnectez-vous.",
        invalid: "Choisissez le fichier de votre DDT et cochez au moins un diagnostic.",
        none: "Cochez au moins un diagnostic.",
        // The coverage of a DDT filed, refused by the server.
        coverage: "Cochez au moins un diagnostic, parmi ceux demandés pour ce bien.",
        already: "Votre dossier contient déjà un DDT. Retirez-le pour en déposer un nouveau.",
        unsupported: "Ce fichier n'est pas un PDF, un JPEG ou un PNG lisible.",
        too_heavy: "Ce fichier dépasse 20 Mo.",
        unavailable: "Ça n'a pas fonctionné. Réessayez.",
      },
    },
    loadError: "Les documents n'ont pas pu être chargés. Rechargez la page.",
    progress: (done: number, total: number) => `Dossier notaire\u00A0: ${done} / ${total} pièces`,
    complete: "Dossier notaire complet",
    states: {
      filed: "Déposé",
      exempt: "Non concerné",
      missing: "À déposer",
      optional: "Facultatif",
    },
    optional: "En plus des pièces demandées",
    filedOn: (date: string) => `Déposé le ${date}`,
    open: "Ouvrir",
    openAbout: (title: string) => `Ouvrir ${title}`,
    remove: "Retirer",
    removeAbout: (title: string) => `Retirer ${title}`,
    removeDialog: {
      title: "Retirer ce document\u00A0?",
      description:
        "Il disparaît de votre dossier et les acquéreurs avec qui vous l'aviez partagé ne le voient plus.",
      confirm: "Retirer le document",
      back: "Retour",
      close: "Fermer",
      cancel: "Annuler",
    },
    reason: (reason: string) => `Motif\u00A0: ${reason}`,
    exempt: {
      action: "Non concerné",
      actionAbout: (label: string) => `Non concerné\u00A0: ${label}`,
      undo: "Annuler «\u00A0Non concerné\u00A0»",
      undoAbout: (label: string) => `Annuler «\u00A0Non concerné\u00A0»\u00A0: ${label}`,
      title: (label: string) => `${label}\u00A0: non concerné\u00A0?`,
      description:
        "Indiquez pourquoi ce document ne s'applique pas à votre bien. Il comptera comme présent dans votre dossier. En cas de doute, demandez à votre diagnostiqueur.",
      reasonLabel: "Motif",
      reasonHelp: "Par exemple\u00A0: «\u00A0Pas d'installation de gaz\u00A0».",
      confirm: "Enregistrer",
      back: "Retour",
      close: "Fermer",
      cancel: "Annuler",
      reasonError: "Indiquez un motif de 3 à 300 caractères.",
    },
    upload: {
      title: "Déposer un document",
      file: "Fichier",
      fileHelp: "PDF, JPEG ou PNG, 20 Mo au plus.",
      type: "Type de document",
      typePlaceholder: "Choisir",
      name: "Nom du document",
      nameHelp: "Tel que vous et les acquéreurs le verrez.",
      submit: "Déposer le document",
      sending: "Envoi du fichier…",
      added: "Document déposé.",
      // The avant-contrat (DECISIONS.md 2026-12-13): filed once signed.
      signed: "Je confirme que cet avant-contrat est signé par toutes les parties",
      signedHelp:
        "Une fois déposé, l'étape «\u00A0Avant-contrat signé\u00A0» de votre vente est cochée.",
      unsigned: "Confirmez que l'avant-contrat est signé par toutes les parties.",
      errors: {
        auth: "Votre session a expiré. Reconnectez-vous.",
        invalid: "Choisissez un fichier, son type et son nom.",
        unsupported: "Ce fichier n'est pas un PDF, un JPEG ou un PNG lisible.",
        too_heavy: "Ce fichier dépasse 20 Mo.",
        unavailable: "Le document n'a pas pu être déposé. Réessayez.",
      },
    },
    requests: {
      title: "Demandes d'accès",
      asks: (name: string | null) =>
        name
          ? `${name} demande à consulter vos documents`
          : "Un acquéreur demande à consulter vos documents",
      grant: "Accorder",
      grantAbout: (name: string) => `Accorder l'accès à ${name}`,
      decline: "Refuser",
      declineAbout: (name: string) => `Refuser l'accès à ${name}`,
      // Selective (Cédric, DECISIONS.md 2026-12-09): the seller ticks the documents first.
      grantHelp:
        "Avant d'accorder l'accès, vous choisissez les documents que cet acquéreur pourra consulter.",
      dialogTitle: (name: string) => `Accorder l'accès à ${name}`,
      dialogText: (name: string) =>
        `Cochez les documents que ${name} pourra consulter. Les autres restent privés.`,
      dialogEmpty:
        "Votre dossier ne contient encore aucun document. Vous les partagerez une fois déposés.",
      confirm: (count: number) =>
        count === 0
          ? "Accorder l'accès"
          : count === 1
            ? "Accorder et partager 1 document"
            : `Accorder et partager ${count} documents`,
      granted: (count: number) =>
        count > 1
          ? `${count} documents partagés.`
          : count === 1
            ? "1 document partagé."
            : "Accès accordé.",
      declined: "Demande refusée.",
      errors: {
        auth: "Votre session a expiré. Reconnectez-vous.",
        invalid: "Ça n'a pas fonctionné. Réessayez.",
        answered: "Cette demande a déjà reçu une réponse.",
        unavailable: "Ça n'a pas fonctionné. Réessayez.",
      },
    },
    share: {
      title: "Partager avec un acquéreur",
      intro:
        "Vous choisissez, document par document, ce que chaque acquéreur peut consulter. Rien n'est partagé sans votre accord.",
      empty:
        "Aucun acquéreur ne vous a encore écrit ni fait d'offre. Vous pourrez partager vos documents avec ceux qui le feront.",
      noDocument: "Déposez d'abord un document.",
      someone: "Un acquéreur",
      shared: (count: number, total: number) =>
        count === 0
          ? "Aucun document partagé"
          : `${count} ${count > 1 ? "documents partagés" : "document partagé"} sur ${total}`,
      // Selective (Cédric, DECISIONS.md 2026-12-09): the seller ticks each
      // document, « Tout le dossier » and « Les diagnostics » tick them at once.
      choose: "Choisir les documents à partager",
      chooseAbout: (name: string) => `Choisir les documents à partager avec ${name}`,
      dialogTitle: (name: string) => `Partager avec ${name}`,
      dialogText: (name: string) =>
        `Cochez les documents que ${name} pourra consulter. Les autres restent privés.`,
      presets: "Sélection rapide",
      all: "Tout le dossier",
      diagnostics: "Les diagnostics",
      alreadyShared: "Déjà partagé",
      confirm: (count: number) =>
        count === 1 ? "Partager 1 document" : `Partager ${count} documents`,
      noneChosen: "Cochez au moins un document qui n'est pas encore partagé.",
      noneGranted: "Cochez au moins un document.",
      cancel: "Annuler",
      close: "Fermer",
      back: "Retour",
      // The list of what a buyer can read, opened from its count.
      sharedList: (name: string) => `Documents partagés avec ${name}`,
      unshare: "Retirer le partage",
      unshareAbout: (title: string, name: string) =>
        `Retirer le partage de «\u00A0${title}\u00A0» avec ${name}`,
      unshared: (title: string, name: string) =>
        `«\u00A0${title}\u00A0» n'est plus partagé avec ${name}.`,
      stop: "Ne plus rien partager",
      stopAbout: (name: string) => `Ne plus rien partager avec ${name}`,
      done: (count: number, name: string) =>
        count === 0
          ? `Ces documents sont déjà partagés avec ${name}.`
          : count === 1
            ? `1 document partagé avec ${name}.`
            : `${count} documents partagés avec ${name}.`,
      stopped: (name: string) => `Plus aucun document n'est partagé avec ${name}.`,
      errors: {
        auth: "Votre session a expiré. Reconnectez-vous.",
        invalid: "Ça n'a pas fonctionné. Réessayez.",
        noRelation: "Cet acquéreur ne vous a ni écrit ni fait d'offre sur ce bien.",
        unavailable: "Ça n'a pas fonctionné. Réessayez.",
      },
    },
    errors: { generic: "Ça n'a pas fonctionné. Réessayez." },
  },
  // L3-05 (SPEC-V2 15, « Analyse IA »): the reading aid written by the
  // assistant from a document. Never a word on the validity of a document,
  // never an advice: what the document says, to be checked with a
  // professional. The mention stays under every summary.
  analysis: {
    mention:
      "Aide à la lecture générée automatiquement. Elle ne remplace ni le diagnostiqueur ni le notaire.",
    notice:
      "Les documents déposés sont lus par notre assistant (modèle d'Anthropic, États-Unis) pour produire une aide à la lecture. Elle ne remplace ni le diagnostiqueur ni le notaire.",
    title: "Aide à la lecture",
    pending: "Analyse en cours… Elle s'affiche ici dans quelques minutes.",
    delayed:
      "L'analyse de ce document est indisponible pour le moment. Elle reprendra dès que possible.",
    failed: {
      not_started: "Ce document n'a pas encore été lu par notre assistant.",
      unavailable: "L'analyse de ce document n'a pas pu être faite.",
      invalid: "L'analyse de ce document n'a pas pu être faite.",
      refused: "Notre assistant n'a pas analysé ce document.",
      unreadable:
        "Notre assistant n'a pas pu lire ce fichier. Vérifiez qu'il s'ouvre sans mot de passe.",
      // A long PDF with a text is read from its text (DECISIONS.md 2026-12-07): only a long scan stays here.
      too_long:
        "Ce document est trop long pour être analysé tel quel (plus de 100 pages) et son texte ne peut pas être lu (document numérisé). Déposez les diagnostics un par un pour qu'ils soient analysés.",
      too_heavy: "Ce fichier est trop lourd pour être analysé.",
      limit: "25 documents de ce bien sont déjà analysés\u00A0: celui-ci ne l'est pas.",
    },
    retry: "Relancer l'analyse",
    retryAbout: (title: string) => `Relancer l'analyse\u00A0: ${title}`,
    start: "Lancer l'analyse",
    startAbout: (title: string) => `Lancer l'analyse\u00A0: ${title}`,
    retryErrors: {
      auth: "Votre session a expiré. Reconnectez-vous.",
      invalid: "Ça n'a pas fonctionné. Réessayez.",
      limit: "Vous avez déjà relancé cette analyse 3 fois en 24 heures. Réessayez demain.",
      unavailable: "Ça n'a pas fonctionné. Réessayez.",
    },
    documentDate: (date: string) => `Document daté du ${date}`,
    facts: "Points clés",
    // Cédric, 2026-12-06: the synthesis first, the detail folded.
    details: "Voir le détail",
    points: "Points d'attention",
    levels: { info: "À noter", attention: "Attention" },
    quality: {
      illegible: "Document à vérifier\u00A0: illisible.",
      incomplete: "Document à vérifier\u00A0: incomplet.",
      wrong_type: (label: string) =>
        `Document à vérifier\u00A0: il ne semble pas correspondre au type «\u00A0${label}\u00A0».`,
      help: "Vérifiez le fichier, puis retirez-le et déposez-le à nouveau si besoin.",
      // A whole DDT filed on the line of one diagnostic.
      ddtHint:
        "S'il s'agit du fichier unique de votre diagnostiqueur, retirez-le et utilisez «\u00A0Déposer mon DDT\u00A0».",
    },
    buyerSummary: "Ce que lit un acquéreur avec qui vous partagez ce document",
    // The quick read of a property without the full analysis (DECISIONS.md 2026-12-10).
    quick: {
      title: "Lecture rapide",
      intro:
        "Notre assistant a lu le début de ce document pour le ranger dans votre dossier\u00A0: son type, sa date et sa validité.",
      type: (label: string) => `Type reconnu\u00A0: ${label}`,
      validUntil: (date: string) => `Fin de validité indiquée dans le document\u00A0: ${date}`,
      included: "Analyse complète incluse avec Accompagné et Sérénité.",
      seeExample: "Voir un exemple",
      // After an upgrade: the full analysis is on its way.
      upgrading: "Analyse complète en cours… Elle s'affiche ici dans quelques minutes.",
    },
    // A static example of a full analysis, for a fictitious DPE (Cédric,
    // 2026-12-10): never the document of the seller.
    example: {
      badge: "Exemple",
      title: "Exemple d'analyse complète",
      intro:
        "Voici ce que l'analyse complète donne pour un document fictif. Ce n'est pas l'un de vos documents.",
      document: "DPE fictif d'un appartement de 3 pièces, daté du 12 mars 2024",
      summary:
        "Le logement est classé D pour l'énergie et C pour le climat. Le diagnostic recommande d'isoler les murs par l'intérieur et de remplacer les fenêtres en simple vitrage du séjour.",
      facts: [
        { label: "Classe énergie", value: "D, 198 kWh/m²/an" },
        { label: "Classe climat", value: "C, 28 kg CO₂/m²/an" },
        { label: "Coûts annuels d'énergie indiqués", value: "Entre 1 100 € et 1 500 € par an" },
        { label: "Fin de validité", value: "11 mars 2034" },
      ],
      points: [
        {
          level: "attention",
          text: "Les fenêtres en simple vitrage du séjour sont signalées comme la principale source de déperdition.",
        },
        {
          level: "info",
          text: "Le diagnostic indique qu'une isolation des murs par l'intérieur permettrait d'atteindre la classe C.",
        },
      ],
      blurred: "La suite de l'exemple est floutée.",
      included: "Analyse complète incluse avec Accompagné et Sérénité",
      text: "Synthèse, points clés, points d'attention, informations affichables sur votre annonce, et réponses de l'assistant à vos acquéreurs à partir des documents que vous leur partagez.",
      action: "Choisir une formule",
    },
    publicFacts: {
      title: "Informations affichables sur votre annonce",
      help: "Vous décidez\u00A0: ces informations n'apparaissent sur votre annonce que si vous le choisissez. Relisez-les avant de les afficher.",
      show: "Afficher sur l'annonce",
      showAbout: (title: string) => `Afficher sur l'annonce\u00A0: ${title}`,
      hide: "Retirer de l'annonce",
      hideAbout: (title: string) => `Retirer de l'annonce\u00A0: ${title}`,
      shown: "Affiché sur votre annonce",
      error: "Ça n'a pas fonctionné. Réessayez.",
      labels: {
        amiante: "Amiante",
        plomb: "Plomb",
        termites: "Termites",
        electricite: "Installation électrique",
        gaz: "Installation de gaz",
        assainissement: "Assainissement",
        surface_carrez: "Surface Carrez",
        travaux_votes: "Travaux votés par la dernière assemblée lue",
        procedure_en_cours: "Procédure en cours mentionnée par l'assemblée lue",
        destination: "Destination de l'immeuble",
        charges: "Charges de copropriété appelées",
        fonds_travaux: "Fonds de travaux appelé",
        taxe_fonciere: "Taxe foncière",
      },
      // Our own words for each value: a public fact is never a text of the assistant.
      values: {
        presence: {
          presence: "Présence indiquée par le diagnostic",
          absence: "Absence indiquée par le diagnostic",
        },
        anomalies: {
          anomalies: "Anomalies indiquées par le diagnostic",
          sans_anomalie: "Aucune anomalie indiquée par le diagnostic",
        },
        yesNo: { oui: "Oui", non: "Non" },
        destination: {
          habitation: "Habitation",
          mixte: "Mixte (habitation et activités)",
          professionnelle: "Professionnelle",
        },
        periods: { mois: "mois", trimestre: "trimestre", an: "an" },
        surface: (value: string) => `${value}\u00A0m²`,
        recurring: (amount: string, period: string) => `${amount}\u00A0€ par ${period}`,
        yearly: (amount: string, year: number) => `${amount}\u00A0€ (${year})`,
      },
    },
    refresh: {
      state: "À actualiser",
      text: (date: string, age: string, who: "diagnostiqueur" | "syndic" | "notaire") =>
        `Document daté du ${date}, soit plus de ${age}\u00A0: à vérifier avec votre ${who}.`,
      age: (months: number) =>
        months % 12 === 0
          ? months === 12
            ? "1\u00A0an"
            : `${months / 12}\u00A0ans`
          : `${months}\u00A0mois`,
    },
    // The public page of a listing: the facts its seller chose to show.
    listing: {
      title: "D'après les documents du vendeur",
      intro:
        "Informations relevées par notre assistant dans des documents du dossier de vente, affichées à la demande du vendeur.",
      source: (label: string) => `Source\u00A0: ${label}`,
    },
  },
  buyer: {
    metaTitle: "Documents partagés · Leenkey",
    title: "Documents partagés",
    intro:
      "Les documents que les vendeurs ont choisi de partager avec vous. Ils sont transmis par le vendeur\u00A0: Leenkey ne garantit ni leur contenu ni leur exhaustivité.",
    loadError: "Vos documents n'ont pas pu être chargés. Rechargez la page.",
    empty: {
      title: "Aucun document partagé pour l'instant",
      text: "Quand un vendeur partage des documents avec vous, vous les retrouvez ici.",
      action: "Voir mes messages",
    },
    offline: "Bien retiré",
    sharedOn: (date: string) => `Partagé le ${date}`,
    // Under a shared DDT: the diagnostics its seller says it holds.
    // What its seller ticked: Leenkey does not check what the file holds.
    covers: (names: readonly string[]) =>
      `Diagnostics indiqués par le vendeur\u00A0: ${names.join(", ")}`,
    open: "Ouvrir",
    openAbout: (title: string) => `Ouvrir ${title}`,
    listing: "Voir l'annonce",
    // To the assistant, about the documents of this property (L3-07).
    question: "Poser une question sur les documents",
    questionAbout: (title: string) => `Poser une question sur les documents\u00A0: ${title}`,
    ask: {
      title: "Demander des documents",
      intro:
        "Vous pouvez demander au vendeur d'un bien avec lequel vous êtes en contact de partager ses documents.",
      action: "Demander l'accès",
      actionAbout: (title: string) => `Demander l'accès aux documents\u00A0: ${title}`,
      pending: "Demande envoyée, en attente de la réponse du vendeur.",
      declined: "Le vendeur n'a pas donné suite à votre demande.",
      sent: "Votre demande est envoyée au vendeur.",
      errors: {
        auth: "Votre session a expiré. Reconnectez-vous.",
        invalid: "Ça n'a pas fonctionné. Réessayez.",
        contactFirst: "Écrivez d'abord au vendeur de ce bien.",
        unavailable: "Ça n'a pas fonctionné. Réessayez.",
      },
    },
    homeLink: "Documents partagés avec moi",
    back: "Mon espace acquéreur",
  },
  size: (bytes: number) =>
    bytes >= 1_048_576
      ? `${(bytes / 1_048_576).toFixed(1).replace(".", ",")} Mo`
      : `${Math.max(1, Math.round(bytes / 1024))} ko`,
} as const;
