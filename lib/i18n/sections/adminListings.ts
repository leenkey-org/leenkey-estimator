// Texts of the interface, part « adminListings » (CLAUDE.md section 9; lib/i18n/fr.ts gathers them).
// L1-19: back office v0 of the listings (SPEC-V2 section 17, DESIGN.md 12.12, 12.13).

export const frAdminListings = {
  metaTitle: "Annonces · Back office · Leenkey",
  detailMetaTitle: (reference: string) => `${reference} · Annonces · Back office · Leenkey`,
  title: "Annonces",
  summary: {
    pending: (count: number) => `${count}\u00A0en attente de validation`,
    published: (count: number) => `${count}\u00A0en ligne`,
    suspended: (count: number) =>
      count <= 1 ? `${count}\u00A0suspendue` : `${count}\u00A0suspendues`,
  },
  filters: {
    label: "Statut des annonces",
    all: "Toutes",
  },
  limited: (count: number) =>
    `Les ${count}\u00A0premières annonces sont affichées\u00A0: précisez la recherche ou le filtre.`,
  outOfZone: "Hors zone",
  search: {
    label: "Rechercher une annonce",
    placeholder: "Référence, ville ou vendeur",
    submit: "Rechercher",
  },
  table: {
    label: "Annonces",
    property: "Bien",
    seller: "Vendeur",
    price: "Prix",
    plan: "Formule",
    received: "Reçue",
    status: "Statut",
  },
  notReceived: "Pas envoyée",
  // L1-30d: the pre-analysis, computed by rules (not by the assistant).
  review: {
    column: "Pré-analyse",
    title: "Pré-analyse",
    ok: "Conforme",
    check: "À vérifier",
    unavailable: "Pré-analyse indisponible",
    okSentence: (facts: string[]) => `Rien à signaler\u00A0: ${facts.join(", ")}.`,
    checkSentence: (issues: string[]) => `À vérifier\u00A0: ${issues.join(", ")}.`,
    issues: {
      dpe: "DPE manquant ou plus valable",
      dpeExemption: "exemption de DPE à vérifier",
      photos: (count: number, min: number) =>
        count === 0
          ? "aucune photo"
          : `${count}\u00A0photo${count > 1 ? "s" : ""} sur ${min} conseillées`,
      priceHigh: (gap: number) => `prix ${gap}\u00A0% au-dessus de l'analyse de valeur`,
      priceLow: (gap: number) => `prix ${Math.abs(gap)}\u00A0% sous l'analyse de valeur`,
      description: (length: number) =>
        length === 0 ? "pas de description" : `description courte (${length}\u00A0caractères)`,
    },
    facts: {
      price: (gap: number) =>
        `prix cohérent avec l'analyse de valeur (${gap > 0 ? "+" : gap < 0 ? "−" : ""}${Math.abs(gap)}\u00A0%)`,
      noValue: "sans analyse de valeur pour comparer le prix",
      photos: (count: number) => `${count}\u00A0photos`,
      dpe: "DPE renseigné",
      noDpe: "sans DPE à fournir",
    },
    detail: {
      completeness: "Complétude",
      photos: "Photos",
      photosValue: (count: number, min: number) => `${count} (${min} conseillées)`,
      description: "Description",
      descriptionValue: (length: number, min: number) =>
        `${length}\u00A0caractères (${min} au moins conseillés)`,
      price: "Prix et analyse de valeur",
      priceValue: (gap: number, value: string) =>
        `${gap > 0 ? "+" : gap < 0 ? "−" : ""}${Math.abs(gap)}\u00A0% par rapport à ${value}`,
      noValue: "Pas d'analyse de valeur pour ce bien",
      dpe: "DPE",
      dpeValue: {
        ok: "Renseigné et valable",
        missing: "Manquant ou plus valable",
        exempt: "Non soumis selon le vendeur\u00A0: motif à vérifier",
        none: "Sans DPE à fournir",
      },
      note: (gap: number) =>
        `Calculée par des règles fixes (photos, description, DPE, écart de prix de plus de ${gap}\u00A0%)\u00A0: elle aide à décider, elle ne décide pas.`,
    },
    draftClosed: "Cette annonce n'attend plus de décision\u00A0: rechargez la page.",
  },
  export: "Exporter CSV",
  csv: {
    fileName: (day: string) => `leenkey-annonces-${day}.csv`,
    limited: (count: number) =>
      `Liste coupée aux ${count} premières annonces\u00A0: précisez la recherche ou le filtre.`,
    header: [
      "Référence",
      "Titre",
      "Statut",
      "Ville",
      "Code postal",
      "Vendeur",
      "Formule",
      "Prix (€)",
      "Reçue le",
      "Publiée le",
      "Pré-analyse",
      "Points à vérifier",
      "Complétude (%)",
      "Écart à l'analyse de valeur (%)",
      "Photos",
      "Lien",
    ],
  },
  empty: {
    title: "Aucune annonce",
    text: "Aucune annonce ne correspond à ce filtre.",
    search: (query: string) => `Aucune annonce ne correspond à «\u00A0${query}\u00A0».`,
    action: "Voir toutes les annonces",
  },
  error: "Les annonces n'ont pas pu être chargées.",
  retry: "Réessayer",
  open: "Aperçu",
  openLabel: (reference: string) => `Aperçu de l'annonce ${reference}`,
  sellerUnknown: "Vendeur",
  back: "Toutes les annonces",
  detail: {
    seller: "Vendeur",
    plan: "Formule",
    received: "Reçue",
    published: "Publiée le",
    rejection: "Motif du refus",
    suspension: "Motif de la suspension",
    // L1-65: to read before publishing.
    dpeExemption: "Non soumis au DPE, selon le vendeur",
    dpeExemptionToCheck:
      "Non soumis au DPE, selon le vendeur\u00A0: motif à vérifier avant de publier",
    dpeMissing:
      "Le DPE de cette annonce manque ou n'est plus valable\u00A0: elle ne peut pas être publiée. Refusez-la avec le motif «\u00A0Une information obligatoire manque\u00A0».",
    preview: "Aperçu de l'annonce",
    summary: "Résumé par l'assistant, affiché sur l'annonce",
    history: "Historique",
    historyEmpty: "Aucune décision pour l'instant.",
    publicPage: "Voir la page publique",
  },
  // L1-66: the DPE of a listing against the register of ADEME.
  dpe: {
    title: (number: string) => `DPE n° ${number} au registre de l'ADEME`,
    register: "Ouvrir l'observatoire DPE de l'ADEME",
    validUntil: (date: string) => `Valable jusqu'au ${date}.`,
    field: "Information",
    entered: "Saisi par le vendeur",
    registered: "Registre de l'ADEME",
    energyClass: "Classe énergie",
    climateClass: "Classe climat",
    date: "Date du DPE",
    energyUse: "Consommation",
    emissions: "Émissions",
    postalCode: "Code postal",
    kwh: "kWh/m²/an",
    kg: "kg CO₂/m²/an",
    none: "Non renseigné",
    differs: "(différent de la saisie)",
    caption: "Saisie du vendeur et enregistrement du DPE à l'ADEME",
    otherProperty:
      "Ce DPE est enregistré à l'ADEME pour un autre code postal\u00A0: c'est peut-être celui d'un autre bien. À vérifier avec le vendeur avant de publier.",
    expired: (date: string) =>
      `Pour l'ADEME, ce DPE n'est plus valable depuis le ${date}\u00A0: demandez un DPE à jour au vendeur, ou refusez l'annonce.`,
    same: "La saisie du vendeur correspond au registre de l'ADEME.",
    different:
      "La saisie diffère du registre de l'ADEME. Un DPE actualisé en 2024 ou en 2026 a une nouvelle étiquette\u00A0: demandez au vendeur son attestation avant de publier, ou refusez l'annonce.",
    kindDiffers: {
      logement:
        "Ce numéro est celui d'un DPE de logement, l'annonce déclare un local professionnel (DPE tertiaire)\u00A0: à corriger avant de publier.",
      tertiaire:
        "Ce numéro est celui d'un DPE tertiaire (local professionnel), l'annonce déclare un logement\u00A0: à corriger avant de publier.",
    },
    unknown: (number: string) =>
      `Le DPE n° ${number} n'est pas dans les données ouvertes de l'ADEME. Un DPE récent y arrive sous quelques jours\u00A0: vérifiez le numéro sur l'observatoire, ou demandez le DPE au vendeur.`,
    unavailable: (number: string) =>
      `Le registre de l'ADEME ne répond pas\u00A0: vérifiez le DPE n° ${number} sur l'observatoire.`,
    pending: (number: string) => `Vérification du DPE n° ${number} au registre de l'ADEME…`,
  },
  history: {
    actions: {
      "listing.publish": "Validée et publiée",
      "listing.reject": "Refusée",
      "listing.suspend": "Suspendue",
      "listing.unsuspend": "Remise en ligne",
      // DECISIONS.md 2026-11-22.
      "listing.compliance_request": "Mise en conformité demandée",
      "listing.compliance_clear": "Demande de mise en conformité levée",
      "listing.delete": "Supprimée",
      // L1-30e.
      "listing.admin_edit": "Modifiée par l'équipe",
    } as Record<string, string>,
    other: "Modifiée",
    by: (name: string) => `par ${name}`,
    reason: (reason: string) => `Motif\u00A0: ${reason}`,
    // L1-66: the motive of an exemption of DPE read at the publication.
    dpeExemption: (reason: string) => `Non soumis au DPE, motif vérifié\u00A0: ${reason}`,
  },
  actions: {
    label: (reference: string) => `Décisions sur l'annonce ${reference}`,
    publish: "Valider et publier",
    reject: "Refuser avec motif",
    suspend: "Suspendre",
    unsuspend: "Remettre en ligne",
    // Mobile cards (AdminAnnonces): the motive is asked in the dialog anyway.
    publishShort: "Valider",
    rejectShort: "Refuser",
  },
  reasonDialog: {
    rejectTitle: "Refuser l'annonce",
    rejectText: "Le vendeur reçoit ce motif par email, corrige son annonce et nous la renvoie.",
    suspendTitle: "Suspendre l'annonce",
    suspendText:
      "L'annonce n'est plus visible des acquéreurs. Le vendeur reçoit ce motif par email\u00A0; il ne peut pas la remettre en ligne lui-même.",
    templates: "Motifs fréquents",
    reason: "Motif envoyé au vendeur",
    reasonHint: "Au moins 3 caractères, envoyé tel quel.",
    cancel: "Annuler",
    back: "Retour",
    close: "Fermer",
    confirmReject: "Refuser l'annonce",
    confirmSuspend: "Suspendre l'annonce",
  },
  // Provisional wording, to be validated by Cédric (DECISIONS 2026-10-17).
  rejectTemplates: [
    "La description est incomplète\u00A0: précisez l'état du bien, ses pièces et ses points forts.",
    "Le prix ne correspond pas au bien décrit\u00A0: vérifiez-le ou expliquez-le dans la description.",
    "Une information obligatoire manque\u00A0: classe énergie (DPE), surface ou nombre de pièces.",
    "L'annonce contient des coordonnées personnelles\u00A0: retirez-les, les échanges passent par la messagerie Leenkey.",
  ],
  suspendTemplates: [
    "Un signalement d'acquéreur est en cours de vérification.",
    "Des informations de l'annonce semblent inexactes.",
    "Le bien semble déjà vendu ou n'est plus disponible.",
    "Le contenu de l'annonce ne respecte pas nos conditions d'utilisation.",
  ],
  // DECISIONS.md 2026-11-22: ask the seller to bring the listing into line,
  // then delete it once the deadline passed without a change.
  compliance: {
    title: "Mise en conformité",
    intro:
      "Si l'annonce n'est pas conforme, demandez au vendeur de la modifier. Il reçoit votre motif dans son espace et par email, avec une date limite, et un rappel deux jours avant. Sans modification à cette date, vous pourrez supprimer l'annonce.",
    request: "Demander une mise en conformité",
    renew: "Renouveler la demande",
    clear: "Lever la demande",
    delete: "Supprimer l'annonce",
    label: (reference: string) => `Mise en conformité de l'annonce ${reference}`,
    reason: "Motif",
    requestedAt: "Demandée le",
    dueAt: "Date limite",
    remindedAt: "Rappel envoyé le",
    changed:
      "Le vendeur a modifié son annonce depuis la demande\u00A0: vérifiez-la, puis levez la demande ou renouvelez-la.",
    waiting: (date: string) =>
      `La suppression sera possible après le ${date}, si l'annonce n'est pas modifiée d'ici là.`,
    ready: "Le délai est écoulé sans modification\u00A0: vous pouvez supprimer l'annonce.",
    error: "La demande de mise en conformité n'a pas pu être chargée.",
    dialog: {
      title: "Demander une mise en conformité",
      text: "Le vendeur reçoit ce motif dans son espace et par email, avec une date limite pour modifier son annonce.",
      reason: "Motif envoyé au vendeur",
      confirm: "Envoyer la demande",
    },
    deleteDialog: {
      title: "Supprimer l'annonce\u00A0?",
      text: "L'annonce et le bien quittent les recherches et l'espace du vendeur, qui reçoit un dernier avis avec le motif de la demande. Les visites à venir sont annulées et leurs acquéreurs prévenus. Cette suppression est définitive.",
      confirm: "Supprimer l'annonce",
    },
    result: {
      requested: "Demande envoyée\u00A0: le vendeur est prévenu dans son espace et par email.",
      cleared: "Demande levée.",
    },
    errors: {
      deadline: "Le délai n'est pas encore écoulé\u00A0: l'annonce ne peut pas être supprimée.",
      changed:
        "L'annonce a été modifiée depuis la demande\u00A0: elle ne peut pas être supprimée. Vérifiez-la, puis levez ou renouvelez la demande.",
      offersWaiting:
        "Des offres attendent la réponse du vendeur\u00A0: l'annonce ne peut pas être supprimée avant leur réponse ou leur expiration.",
      offerAccepted:
        "Une offre est acceptée\u00A0: la vente est en cours, l'annonce ne peut pas être supprimée.",
      withdrawalOpen:
        "Le vendeur peut encore renoncer à la formule payée pour ce bien\u00A0: l'annonce pourra être supprimée après sa demande de renonciation ou après ce délai.",
    },
  },
  // L1-30e (DECISIONS.md 2026-11-24): « Modifier » the listing from the back office.
  edit: {
    title: "Modifier l'annonce",
    intro:
      "Corrigez le titre, la description ou le prix. Le vendeur est prévenu dans son espace et par email, avec votre motif\u00A0; la modification s'inscrit dans l'historique de l'annonce.",
    open: "Modifier l'annonce",
    label: (reference: string) => `Modifier l'annonce ${reference}`,
    dialog: {
      title: "Modifier l'annonce",
      text: "L'annonce garde son statut. Le vendeur reçoit votre motif dans son espace et par email.",
      price: "Prix",
      listingTitle: "Titre",
      description: "Description",
      count: (count: string, max: string) => `${count} / ${max} caractères`,
      reason: "Motif envoyé au vendeur",
      reasonHint: "Au moins 3 caractères, envoyé tel quel.",
      confirm: "Enregistrer la modification",
    },
    errors: {
      title: "Le titre doit faire entre 3 et 120 caractères.",
      price: "Indiquez un prix en euros, sans centimes.",
      priceTooHigh: "Ce prix semble trop élevé\u00A0: vérifiez le nombre de zéros.",
      description: "La description est obligatoire, 1 200 caractères au plus.",
      reason: "Le motif doit faire au moins 3 caractères.",
      unchanged: "Rien n'a changé\u00A0: modifiez le titre, la description ou le prix.",
      conflict:
        "Cette annonce a changé de statut entre-temps\u00A0: elle ne peut plus être modifiée ici. Rechargez la page.",
    },
    result: "Annonce modifiée\u00A0: le vendeur est prévenu dans son espace et par email.",
  },
  result: {
    published: "Annonce publiée.",
    rejected: "Annonce refusée.",
    suspended: "Annonce suspendue.",
    unsuspended: "Annonce remise en ligne.",
    emailSent: "Le vendeur est prévenu par email.",
    emailTest: "Email envoyé à la boîte de test (hors production).",
    emailLogged: "Email non envoyé\u00A0: environnement local.",
    emailFailed: "L'email au vendeur n'a pas pu partir\u00A0: prévenez-le autrement.",
  },
  errors: {
    invalid: "Le motif doit faire au moins 3 caractères.",
    conflict:
      "Cette annonce a changé de statut entre-temps\u00A0: la page montre maintenant son statut.",
    notFound: "Cette annonce n'existe plus.",
    forbidden: "Cette action est réservée à l'équipe Leenkey.",
    unavailable: "La décision n'a pas pu être enregistrée. Réessayez.",
    // L1-65: listing_publish.
    dpe: "Cette annonce n'a pas de DPE valable\u00A0: elle ne peut pas être publiée. Refusez-la avec le motif «\u00A0Une information obligatoire manque\u00A0»\u00A0: le vendeur le complètera.",
    network:
      "Pas de réponse du serveur\u00A0: la décision a peut-être été enregistrée. Rechargez la page pour vérifier le statut de l'annonce avant de recommencer.",
    reload: "Recharger la page",
  },
} as const;
