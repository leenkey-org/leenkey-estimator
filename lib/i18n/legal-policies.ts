// The legal texts of the V2 published on 9 November 2026: CGU (version 2.0),
// CGV, privacy policy, reporting and moderation policy, notice on the
// artificial intelligence. Written from the legal file of 9 October 2026
// (docs/juridique/), completed with the plans worded on 6 November
// (SPEC-V2 11 bis), the list of providers (docs/juridique/prestataires.md)
// and what the site really does; Younes decided they stand for the launch
// instead of the lawyer's reading (DECISIONS.md 2026-11-09, Q34). Part of
// fr.ts (fr.legal). Every change of the CGU, the CGV or the privacy policy
// is a new version (lib/legal/versions.ts, lib/config/sales.ts).

import type { LegalBlock, LegalSection } from "./legal-texts";
import type { Rich } from "./rich";

const EMAIL = "contact@leenkey.fr";
const S = " ";

const p = (...text: Rich): LegalBlock => ({ kind: "p", text });
const para = (text: string): LegalBlock => ({ kind: "p", text: [text] });
const list = (...items: string[]): LegalBlock => ({
  kind: "list",
  items: items.map((item) => [item]),
});
const sub = (text: string): LegalBlock => ({ kind: "subtitle", text });
const email = { link: EMAIL, href: `mailto:${EMAIL}` } as const;
const write = (before: string, after = "."): LegalBlock => ({
  kind: "p",
  text: [before, email, after],
});

const IDENTITY: LegalBlock = {
  kind: "box",
  lines: [
    [
      { strong: "LEENKEY" },
      `, société par actions simplifiée unipersonnelle au capital de 1${S}000${S}€`,
    ],
    [`Siège\u00A0: 36 rue Pierre Brossolette, 91360 Épinay-sur-Orge, France`],
    [`RCS Évry 107${S}616${S}211 · TVA intracommunautaire FR53${S}107${S}616${S}211`],
    ["Contact\u00A0: ", email],
  ],
};

// ---------------------------------------------------------------------------
// CGU, version 2.0
// ---------------------------------------------------------------------------

const termsSections: readonly LegalSection[] = [
  {
    id: "champ",
    title: "1. Champ d'application",
    blocks: [
      p(
        "Les présentes conditions générales d'utilisation (CGU) encadrent l'accès au site ",
        { link: "leenkey.fr", href: "https://leenkey.fr" },
        " et l'utilisation de ses services par les visiteurs, les propriétaires vendeurs et les acquéreurs. Elles s'ajoutent aux ",
        { link: "conditions générales de vente", href: "/cgv" },
        ", qui s'appliquent aux formules payantes.",
      ),
      para(
        "Elles restent consultables à tout moment sur cette page. Leur acceptation expresse est demandée à la création d'un compte\u00A0; la date et la version acceptées sont enregistrées.",
      ),
    ],
  },
  {
    id: "definitions",
    title: "2. Définitions",
    blocks: [
      list(
        "«\u00A0Leenkey\u00A0»\u00A0: l'éditeur du site, identifié dans les mentions légales.",
        "«\u00A0Utilisateur\u00A0»\u00A0: toute personne qui utilise le site.",
        "«\u00A0Vendeur\u00A0»\u00A0: l'utilisateur propriétaire d'un bien, ou autorisé à le présenter à la vente.",
        "«\u00A0Acquéreur\u00A0»\u00A0: la personne qui consulte des annonces, contacte un vendeur ou lui fait une offre.",
        "«\u00A0Annonce\u00A0»\u00A0: la présentation d'un bien publiée par un vendeur.",
        "«\u00A0Service\u00A0»\u00A0: toute fonctionnalité du site, gratuite ou payante.",
        "«\u00A0Assistant\u00A0»\u00A0: l'assistant fondé sur l'intelligence artificielle qui fournit des réponses ou des suggestions.",
      ),
    ],
  },
  {
    id: "nature",
    title: "3. Nature et périmètre de la plateforme",
    blocks: [
      para(
        "Leenkey propose, selon les fonctionnalités disponibles\u00A0: une analyse indicative de la valeur d'un bien\u00A0; des outils pour préparer le dossier de vente\u00A0; la création et la publication d'annonces\u00A0; un espace vendeur et un espace acquéreur\u00A0; la recherche, les favoris, la messagerie, les demandes de visite, les offres, le partage de documents et le suivi de la vente\u00A0; une aide à la compréhension des démarches, par des contenus, un assistant et l'accompagnement d'un conseiller lorsqu'il est prévu par la formule souscrite.",
      ),
      para(
        "Leenkey ne reçoit pas de mandat de vente par l'acceptation des CGU, ne représente ni le vendeur ni l'acquéreur, ne négocie pas et ne formule pas de contre-offre pour leur compte, ne signe aucun document à leur place et ne reçoit ni ne détient les fonds de la vente. Les parties mènent elles-mêmes leurs échanges et prennent elles-mêmes leurs décisions. Cette description ne dispense pas Leenkey du respect de la réglementation applicable à son activité, notamment la loi Hoguet.",
      ),
      para(
        "Les annonces publiées sur Leenkey sont réservées à Leenkey\u00A0: elles ne sont pas diffusées sur d'autres sites d'annonces.",
      ),
    ],
  },
  {
    id: "acces",
    title: "4. Conditions d'accès",
    blocks: [
      para(
        "La consultation des annonces est libre. La création d'un compte est gratuite et réservée aux personnes majeures et capables, ou agissant valablement pour une personne morale. Les informations d'inscription doivent être exactes.",
      ),
      para(
        "L'utilisateur garde ses identifiants confidentiels et signale sans délai toute utilisation de son compte qu'il n'a pas autorisée. Il ne cède pas son compte et n'utilise ni fausse identité ni identité trompeuse.",
      ),
    ],
  },
  {
    id: "formules",
    title: "5. Formules et prix",
    blocks: [
      p(
        "La formule ",
        { strong: "Autonomie" },
        " est gratuite, sans limite de durée, sans carte bancaire et sans obligation de souscrire une formule payante. Elle comprend l'analyse de valeur du bien, la création et la publication de l'annonce avec l'aide de l'assistant, l'espace de suivi de la vente, la messagerie et la gestion des demandes de visite, la réception des offres, les informations communiquées par les acquéreurs, l'assistant, la checklist et la liste des documents à préparer. Elle ne comprend pas d'accompagnement par un conseiller.",
      ),
      p(
        "Les formules ",
        { strong: "Accompagné" },
        ` (990${S}€) et `,
        { strong: "Sérénité" },
        ` (1${S}500${S}€) sont des forfaits fixes par bien, sans commission sur le prix de vente, payés `,
        { strong: "à la souscription" },
        ". Elles couvrent un bien pendant 12 mois, ne sont jamais renouvelées automatiquement et sont régies par les ",
        { link: "conditions générales de vente", href: "/cgv" },
        ", qui précisent leur contenu, leur paiement et le droit de rétractation.",
      ),
      para(
        "Aucune étape essentielle de la vente (publier l'annonce, échanger avec les acquéreurs, organiser les visites, recevoir, accepter ou refuser une offre) n'est réservée aux formules payantes.",
      ),
    ],
  },
  {
    id: "vendeur",
    title: "6. Rôle du vendeur",
    blocks: [
      para(
        "Le vendeur garantit être propriétaire du bien ou disposer des pouvoirs nécessaires pour publier une annonce. Il est seul responsable du contenu de l'annonce, du prix affiché, des diagnostics et des informations obligatoires, de la disponibilité du bien et de la conformité de sa mise en vente. Il met à jour ou retire l'annonce dès qu'elle n'est plus exacte.",
      ),
      para(
        "Il décide seul des personnes avec qui il échange, des visites, des offres et de la vente.",
      ),
    ],
  },
  {
    id: "acquereur",
    title: "7. Rôle de l'acquéreur",
    blocks: [
      para(
        "L'acquéreur donne des informations sincères sur son identité, ses coordonnées, son projet et, s'il le souhaite, son financement. Il n'utilise les informations d'une annonce et de son interlocuteur que pour un projet immobilier réel.",
      ),
      para(
        "Ses demandes de visite et ses offres sont faites en son nom, ou au nom d'une personne qu'il représente valablement. Il répond des conséquences juridiques de ses déclarations et de ses engagements.",
      ),
    ],
  },
  {
    id: "moderation",
    title: "8. Annonces, contenus et modération",
    blocks: [
      para(
        "Chaque annonce est relue par l'équipe Leenkey avant sa publication. Leenkey peut contrôler qu'une annonce est complète et cohérente, et modérer les contenus. Ces contrôles ne valent ni certification de la propriété, ni garantie de l'état du bien, ni vérification complète de sa situation juridique, urbanistique, technique ou financière.",
      ),
      p(
        "Les contenus trompeurs, discriminatoires, frauduleux, contraires aux droits d'autrui ou aux présentes CGU peuvent être refusés, retirés ou suspendus. La procédure de signalement, d'information et de contestation est décrite dans la ",
        { link: "politique de signalement et de modération", href: "/signalement" },
        ".",
      ),
    ],
  },
  {
    id: "echanges",
    title: "9. Échanges, avis consultatifs et visites",
    blocks: [
      para(
        "La messagerie permet aux vendeurs et aux acquéreurs d'échanger directement et d'organiser leurs visites. Dans la limite des prestations prévues, Leenkey peut fournir à l'utilisateur qui le demande des informations factuelles, des synthèses des échanges ou des offres, les points de vigilance à connaître et un avis consultatif, pour l'aider à comprendre sa situation et à décider lui-même.",
      ),
      para(
        "Cet avis ne vaut ni mandat ni intervention au nom d'une partie. Leenkey ne contacte pas l'autre partie pour défendre un prix, ne mène pas de négociation, ne propose pas de contre-offre à la place d'un utilisateur et ne décide pas pour lui. Ses avis et synthèses ne remplacent ni une consultation juridique, ni l'avis d'un notaire, ni une analyse bancaire, ni une expertise.",
      ),
      para(
        "Les demandes et les confirmations de visite relèvent des utilisateurs\u00A0: Leenkey ne garantit ni la présence, ni la ponctualité, ni le comportement des personnes.",
      ),
    ],
  },
  {
    id: "offres",
    title: "10. Offres d'achat",
    blocks: [
      para(
        "La plateforme peut proposer un outil de saisie, de transmission et de suivi des offres d'achat. Chaque partie relit et valide elle-même ses documents\u00A0; Leenkey n'accepte et ne refuse aucune offre à la place d'une partie. Une offre acceptée peut avoir des conséquences juridiques, et les conditions, délais et droits de rétractation propres à un achat immobilier ne sont pas ceux des services Leenkey. Le recours à un notaire est recommandé pour sécuriser la vente.",
      ),
      para(
        "L'outil ne garantit pas la validité ni l'adéquation juridique de chaque offre à une situation particulière. Leenkey ne propose pas de signature électronique\u00A0: les documents se signent en dehors de la plateforme, sous la responsabilité des parties.",
      ),
    ],
  },
  {
    id: "financement",
    title: "11. Projet et financement de l'acquéreur",
    blocks: [
      para(
        "Les informations sur le budget, l'apport ou le crédit sont déclarées par l'acquéreur. L'indication qu'un justificatif a été fourni signifie seulement qu'il a été reçu\u00A0; l'indication qu'il a été vérifié par Leenkey désigne un contrôle de sa présence et de sa cohérence apparente. Aucune de ces indications ne certifie la solvabilité de l'acquéreur, ne vaut décision d'une banque ni ne garantit l'obtention d'un prêt.",
      ),
      para(
        "Leenkey n'est pas intermédiaire en crédit\u00A0: elle ne recueille ni ne transmet de demande de prêt. Le vendeur voit le statut du financement d'un acquéreur qui l'a contacté, jamais ses montants ni ses justificatifs.",
      ),
    ],
  },
  {
    id: "assistant",
    title: "12. Assistant",
    blocks: [
      p(
        "L'assistant produit des réponses et des suggestions automatiques qui peuvent être incomplètes ou inexactes\u00A0; il est toujours présenté comme tel. L'utilisateur vérifie ses propositions avant de s'en servir. Aucun message n'est envoyé et aucune modification n'est faite sans que l'utilisateur l'ait expressément confirmée, et l'assistant ne prend jamais seul de décision sur une offre, un prix ou un compte. Son fonctionnement est décrit sur la page ",
        { link: "Intelligence artificielle", href: "/intelligence-artificielle" },
        ".",
      ),
    ],
  },
  {
    id: "valeur",
    title: "13. Valeur indicative des analyses",
    blocks: [
      para(
        "L'analyse de valeur est une indication automatique, fondée notamment sur les informations fournies et sur les données de ventes publiques disponibles. Elle ne garantit ni un prix de vente, ni un délai de vente, et ne remplace pas une expertise immobilière. Leenkey répond de ses propres obligations et ne s'exonère pas de sa responsabilité en cas de faute qui lui est légalement imputable.",
      ),
    ],
  },
  {
    id: "documents",
    title: "14. Documents et confidentialité des échanges",
    blocks: [
      para(
        "L'utilisateur reste titulaire des droits sur les documents, textes et photos qu'il dépose. Il autorise Leenkey à les héberger, les afficher et les transmettre aux seules personnes concernées par le service, dans les conditions de la politique de confidentialité. Les documents du dossier de vente ne sont visibles par un acquéreur que si le vendeur les lui a partagés.",
      ),
      para(
        "Un utilisateur ne réutilise pas les documents et les coordonnées reçus en dehors du projet pour lequel ils lui ont été communiqués.",
      ),
    ],
  },
  {
    id: "propriete",
    title: "15. Propriété intellectuelle",
    blocks: [
      para(
        "La plateforme, ses marques, ses interfaces et ses contenus propres sont protégés. L'utilisateur dispose d'un droit personnel, non exclusif et non cessible d'accès aux services, pour l'usage prévu. Il lui est interdit de copier massivement les données, d'extraire les annonces, de contourner les protections du site ou de l'exploiter de façon illicite.",
      ),
    ],
  },
  {
    id: "disponibilite",
    title: "16. Disponibilité et maintenance",
    blocks: [
      para(
        "Leenkey fait des efforts raisonnables pour assurer la disponibilité, la maintenance et la sécurité du site. Certains services peuvent être momentanément indisponibles. Les garanties légales, notamment celles des services numériques, restent applicables, et les mises à jour nécessaires au maintien de leur conformité sont fournies dans les conditions prévues par la loi.",
      ),
    ],
  },
  {
    id: "suspension",
    title: "17. Suspension, signalement et clôture",
    blocks: [
      write(
        "L'utilisateur peut demander la clôture de son compte à tout moment en écrivant à ",
        ", sous réserve des obligations contractuelles ou légales encore en cours.",
      ),
      para(
        "Leenkey peut suspendre un service ou un compte en cas de fraude, d'atteinte à la sécurité ou de manquement caractérisé aux présentes CGU, de façon proportionnée, en informant l'utilisateur et en lui indiquant comment contester la décision, sauf lorsque la loi ou la sécurité s'y opposent.",
      ),
    ],
  },
  {
    id: "donnees",
    title: "18. Données personnelles",
    blocks: [
      p(
        "Le traitement des données personnelles est décrit dans la ",
        { link: "politique de confidentialité", href: "/confidentialite" },
        ", et l'usage des cookies dans la ",
        { link: "politique cookies", href: "/cookies" },
        ".",
      ),
    ],
  },
  {
    id: "evolution",
    title: "19. Évolution des CGU",
    blocks: [
      para(
        "Une nouvelle version des CGU est présentée à l'utilisateur à sa connexion suivante, avec sa date d'entrée en vigueur\u00A0; il l'accepte pour continuer à utiliser son compte. Elle ne modifie pas rétroactivement les droits d'un consommateur ni les conditions essentielles d'une formule payante en cours.",
      ),
    ],
  },
  {
    id: "responsabilite",
    title: "20. Responsabilité et règlement des différends",
    blocks: [
      para(
        "Leenkey est responsable de ses propres obligations légales et contractuelles\u00A0; aucune clause n'écarte la responsabilité qu'une disposition impérative lui impose. L'utilisateur répond des actes qu'il accomplit lui-même.",
      ),
      write("Pour toute réclamation\u00A0: "),
      para(
        "Les CGU sont soumises au droit français, sous réserve des règles impératives de protection des consommateurs\u00A0; les juridictions compétentes sont celles que désigne la loi.",
      ),
    ],
  },
];

export const termsV2 = {
  metaTitle: "Conditions générales d'utilisation · Leenkey",
  title: "Conditions générales d'utilisation",
  updated: "En vigueur depuis le 9 novembre 2026 · Version 2.0",
  toc: "Sommaire",
  contact: "Pour toute question relative à ces CGU, écrivez-nous à",
  sections: termsSections,
} as const;

// ---------------------------------------------------------------------------
// CGV
// ---------------------------------------------------------------------------

const salesSections: readonly LegalSection[] = [
  {
    id: "objet",
    title: "1. Prestataire et objet",
    blocks: [
      IDENTITY,
      para(
        "Leenkey propose aux particuliers des forfaits de services numériques et d'accompagnement pour préparer et mener la vente de leur bien immobilier. Les présentes conditions générales de vente (CGV) fixent les conditions de souscription, d'exécution, de paiement, de rétractation et de réclamation de ces forfaits. Elles complètent les conditions générales d'utilisation.",
      ),
    ],
  },
  {
    id: "mandat",
    title: "2. Absence de mandat et nature du service",
    blocks: [
      para(
        "La souscription n'emporte aucun mandat de vente, aucun pouvoir de représentation et aucune instruction de négocier pour le compte du client. Le vendeur échange directement avec les acquéreurs et reste maître de ses décisions. Leenkey n'encaisse aucune somme liée à la vente immobilière et ne perçoit aucune commission sur le prix de vente. Ses services sont limités aux prestations permises à son activité. La vente du bien n'est pas une obligation de résultat à sa charge.",
      ),
    ],
  },
  {
    id: "formules",
    title: "3. Les formules",
    blocks: [
      // Section 3 as Cédric reviewed it on 2026-12-13 (DECISIONS.md 2026-12-13):
      // AI by plan, daily limits, notary link, his wording of the adviser's
      // services (loi Hoguet). The same as the plans (supabase/seed/01_plans.sql).
      sub("Autonomie, gratuite"),
      para(
        "Tous les outils pour gérer sa vente soi-même\u00A0: rapport de valeur du bien\u00A0; création et publication de l'annonce sur Leenkey avec l'aide de l'assistant\u00A0; espace personnel et suivi de la vente\u00A0; messagerie et gestion des demandes de visite\u00A0; réception des offres d'achat\u00A0; accès aux informations communiquées par les acquéreurs\u00A0; assistant disponible à chaque étape, dans la limite de 10 questions par jour\u00A0; checklist et liste des documents à préparer, avec la lecture automatique du type et de la date de validité des documents déposés\u00A0; envoi sécurisé du dossier au notaire. Sans carte bancaire, sans durée limitée et sans obligation de passer à une formule payante. Elle ne comprend pas d'appel ni d'accompagnement par un conseiller, ni l'analyse complète des documents par l'assistant.",
      ),
      sub(`Accompagné, 990${S}€ par bien, pour 12 mois`),
      para("Tout Autonomie, plus\u00A0:"),
      list(
        "un conseiller Leenkey dédié\u00A0;",
        "une aide à la compréhension du rapport de valeur et des données du marché immobilier\u00A0;",
        "la relecture et l'optimisation de l'annonce\u00A0;",
        "des recommandations pour valoriser le bien et préparer les visites\u00A0;",
        "le suivi des performances de l'annonce et des pistes d'amélioration\u00A0;",
        "des outils et des conseils méthodologiques pour organiser les échanges avec les acquéreurs\u00A0;",
        "une aide à la compréhension des informations figurant dans les offres reçues\u00A0;",
        "une aide à la préparation et à l'organisation des documents\u00A0;",
        "l'assistant étendu\u00A0: l'analyse complète des documents déposés (synthèse, points d'attention, incohérences entre les pièces) et des réponses aux questions des acquéreurs à partir des documents que le client a choisi de leur partager\u00A0;",
        "l'assistant, dans la limite de 100 questions par jour pour ce bien\u00A0;",
        "un rendez-vous initial de 30 minutes et 4 interventions personnalisées de 20 minutes.",
      ),
      sub(`Sérénité, 1${S}500${S}€ par bien, pour 12 mois`),
      para("Tout Accompagné, plus\u00A0:"),
      list(
        "6 interventions personnalisées de 20 minutes au lieu de 4\u00A0;",
        "2 vérifications de complétude du dossier documentaire\u00A0: présence des pièces, lisibilité et documents manquants, sans validation juridique\u00A0;",
        "la préparation du dossier de vente\u00A0: organisation des documents, diagnostics et identification des pièces manquantes\u00A0;",
        "la relecture des documents par l'équipe Leenkey\u00A0: lecture des pièces disponibles et signalement des éventuels points de vigilance, en plus de l'analyse automatique\u00A0;",
        "la vérification du dossier par l'équipe avant son envoi au notaire, en plus des 2 vérifications de complétude, le client validant lui-même l'envoi\u00A0;",
        "un accompagnement administratif et organisationnel après l'acceptation de l'offre, comprenant le rappel des échéances importantes et une aide à la préparation des échanges avec le notaire, jusqu'à la signature de l'acte authentique, dans la limite de la durée du forfait souscrit.",
      ),
      sub("Le conseiller\u00A0: rôle, disponibilité et interventions"),
      para(
        "Le conseiller accompagne le client dans la préparation et la bonne conduite de sa vente\u00A0: aide à la compréhension du rapport de valeur, des données du marché immobilier et des étapes de la vente\u00A0; relecture et optimisation de l'annonce\u00A0; conseils de présentation du bien et de préparation des visites\u00A0; outils et conseils méthodologiques pour organiser les échanges avec les acquéreurs\u00A0; aide à la compréhension des informations figurant dans les offres reçues\u00A0; aide à la préparation et à l'organisation des documents\u00A0; en formule Sérénité, accompagnement administratif et organisationnel après l'acceptation de l'offre, jusqu'à la signature de l'acte authentique. Il ne contacte pas les acquéreurs, ne sélectionne pas les candidats, ne négocie pas et ne prend aucune décision commerciale à la place du client.",
      ),
      para(
        `Il est disponible du lundi au vendredi, de 9${S}h à 18${S}h, hors jours fériés, par messagerie ou par téléphone sur rendez-vous. Il répond ou propose un rendez-vous sous 2 jours ouvrés. L'assistant est accessible 24${S}h/24 et 7${S}j/7, dans la limite des quotas associés à la formule souscrite, sous réserve des opérations de maintenance et des éventuelles interruptions techniques. Leenkey s'engage à mettre en œuvre les moyens nécessaires au rétablissement du service dans les meilleurs délais.`,
      ),
      para(
        "Les interventions comprises dans la formule sont utilisables pendant ses 12 mois. L'assistance technique et les prestations déjà comprises dans la formule, comme la relecture de l'annonce, ne sont pas décomptées.",
      ),
      sub("L'assistant\u00A0: analyse des documents et limites d'utilisation"),
      para(
        "L'analyse automatique des documents est une aide à la lecture\u00A0: elle peut être incomplète ou inexacte, et ne remplace ni le diagnostiqueur, ni le notaire, ni un conseil juridique. En formule Autonomie, chaque document déposé fait l'objet d'une lecture rapide (type, date, fin de validité)\u00A0; l'analyse complète est comprise dans les formules Accompagné et Sérénité. Les analyses déjà réalisées restent consultables si la formule change. Aucune pièce d'identité n'est transmise à l'assistant.",
      ),
      // The daily limits per property, as written by Cédric (DECISIONS.md 2026-12-17), word for word.
      para(
        "À la date des présentes CGV, les limites quotidiennes d'utilisation de l'assistant sont définies selon la formule associée à chaque bien immobilier.",
      ),
      sub("Formule Autonomie"),
      para(
        "Le client bénéficie de 10 questions par jour pour l'ensemble de ses biens relevant de la formule Autonomie. Cette limite est portée à 20 questions par jour lorsque le client dispose également d'un espace acquéreur.",
      ),
      sub("Formules Accompagné et Sérénité"),
      para(
        "Chaque bien bénéficiant d'une formule payante dispose d'un quota individuel de 100 questions par jour, pendant toute la durée de la formule souscrite.",
      ),
      para(
        "Lorsqu'un client souscrit plusieurs formules payantes pour des biens distincts, chaque bien conserve son propre quota, indépendamment des autres biens rattachés au même compte.",
      ),
      para(
        "Les quotas ne sont ni transférables entre les biens ni reportables d'un jour sur l'autre. Les fonctionnalités d'analyse approfondie des documents restent exclusivement accessibles pour les biens bénéficiant d'une formule payante.",
      ),
      para(
        "Les limites d'utilisation applicables aux formules payantes sont celles présentées au client lors de sa souscription. Elles sont maintenues pendant toute la durée de la formule souscrite. Toute modification des quotas s'applique aux nouvelles souscriptions et aux renouvellements, sous réserve des dispositions légales applicables.",
      ),
      sub("Envoi du dossier au notaire"),
      para(
        "Dans toutes les formules, le client choisit les documents qu'il transmet et le notaire destinataire. Leenkey envoie au notaire un email accompagné d'un lien personnel, valable 30 jours, qui lui permet de consulter et de télécharger les pièces, une à une ou ensemble. Lorsqu'une offre a été acceptée, elle est jointe automatiquement au dossier et cet email résume la vente\u00A0: le bien, le prix accepté, le financement, les conditions suspensives et les coordonnées des parties. Le client peut compléter le dossier après l'envoi\u00A0; le notaire en est alors informé, et le même lien reste valable 30 jours à compter de chaque ajout. En formule Sérénité, l'envoi suit la vérification du dossier par l'équipe Leenkey.",
      ),
      para(
        "Le client peut couper l'accès à tout moment et voit quand le dossier a été consulté. La révocation du lien interrompt immédiatement les accès ultérieurs au dossier. Les documents déjà téléchargés par le destinataire restent en sa possession. Le client demeure responsable de la sélection des documents transmis et de l'exactitude des coordonnées du destinataire. Leenkey ne transmet pas de pièce sans l'accord du client et n'intervient pas dans le travail du notaire.",
      ),
      sub("Ce que les formules ne comprennent pas"),
      para(
        "Aucune formule ne comprend la représentation du client, une négociation menée en son nom, la réalisation des visites par Leenkey, un reportage photographique, ni une prestation réservée à une profession réglementée, notamment aux notaires et aux avocats.",
      ),
      para(
        "La fiche de la formule, telle qu'elle est présentée au moment de la commande, fait partie du contrat\u00A0: elle est conservée et reprise dans l'email de confirmation de la commande. Aucune description générale ne donne droit à une prestation qu'elle ne comprend pas.",
      ),
    ],
  },
  {
    id: "prix",
    title: "4. Prix et absence de commission",
    blocks: [
      para(
        "Les prix sont exprimés en euros et sont les prix définitifs à payer\u00A0: Leenkey bénéficie de la franchise en base de TVA, TVA non applicable, article 293 B du code général des impôts. Les forfaits sont fixes, attachés au bien désigné lors de la commande, et indépendants du prix de vente comme de la réussite de la vente. Aucun frais caché n'est appliqué\u00A0; tout service payant supplémentaire ferait l'objet d'une information complète et d'une commande distincte.",
      ),
      para(
        `Le passage de la formule Accompagné à la formule Sérénité coûte la différence entre les deux prix, soit 510${S}€\u00A0; il fait repartir la durée de 12 mois.`,
      ),
    ],
  },
  {
    id: "commande",
    title: "5. Commande et preuve",
    blocks: [
      para(
        "Avant de payer, le client voit un récapitulatif de sa commande\u00A0: la formule, le bien concerné, le contenu exact de la formule, le prix, la durée de 12 mois sans renouvellement automatique, le retour en formule Autonomie à l'échéance, le droit de rétractation de 14 jours et les coordonnées du médiateur de la consommation. Il peut revenir sur son choix avant de confirmer.",
      ),
      para(
        "Il coche lui-même la case d'acceptation des CGU et des CGV, dont les versions sont affichées et enregistrées avec la date et l'heure, et, s'il le souhaite, la case de demande de démarrage immédiat de l'accompagnement du conseiller. Aucune case n'est cochée d'avance. Le bouton «\u00A0Commander et payer\u00A0», suivi du prix, indique l'obligation de paiement.",
      ),
      para(
        "Après le paiement, le client reçoit par email la confirmation de sa commande\u00A0: la formule, le prix, le bien, la date, la durée, le début de l'accompagnement du conseiller, la fiche de la formule, les conditions acceptées, les informations sur la rétractation et le formulaire de rétractation.",
      ),
    ],
  },
  {
    id: "paiement",
    title: "6. Paiement",
    blocks: [
      para(
        "Le prix est payé à la souscription, par carte bancaire, sur la page de paiement sécurisée de notre prestataire Stripe. Les données de carte sont traitées par Stripe\u00A0; Leenkey ne les reçoit pas et ne les conserve pas. Le reçu et la facture sont envoyés par email.",
      ),
      // Younes, 2026-12-13 (DECISIONS.md): the automated tools at once, only
      // the adviser waits for the end of the withdrawal period.
      para(
        "La souscription à la formule est confirmée dès la validation du paiement. Les outils automatiques de la formule, dont l'assistant étendu, sont disponibles dès cette validation. L'accompagnement du conseiller débute à l'expiration du délai légal de rétractation, sauf demande expresse du client de bénéficier d'un démarrage immédiat lors de sa commande.",
      ),
    ],
  },
  {
    id: "duree",
    title: "7. Durée, échéance et renouvellement",
    blocks: [
      para(
        "Chaque formule Accompagné ou Sérénité est fournie pendant 12 mois à compter du début de l'accompagnement du conseiller\u00A0: le jour de la souscription lorsque le démarrage immédiat a été demandé, sinon le lendemain de l'expiration du délai légal de rétractation. Les outils automatiques de la formule sont disponibles dès la validation du paiement et jusqu'au terme de ces 12 mois. La vente du bien ou l'arrêt du projet n'allongent ni ne réduisent cette durée.",
      ),
      para(
        "Elle n'est jamais renouvelée automatiquement. Le client est prévenu 30 jours avant l'échéance\u00A0; il peut la renouveler pour 12 mois, au tarif en vigueur, ou choisir l'autre formule payante, par une nouvelle commande expresse. Sans renouvellement, le bien repasse en formule Autonomie\u00A0: l'annonce reste en ligne et les outils restent disponibles\u00A0; l'accompagnement du conseiller s'arrête.",
      ),
    ],
  },
  {
    id: "leenkey",
    title: "8. Obligations de Leenkey",
    blocks: [
      para(
        "Leenkey fournit avec diligence les services décrits dans la fiche de la formule. Le conseiller accompagne le client dans un rôle d'information et de conseil strictement délimité\u00A0: il n'agit pas au nom du vendeur et n'accomplit aucun acte réservé à une profession réglementée.",
      ),
      para(
        "Le conseiller prend un premier contact avec le client dans un délai d'un jour ouvré suivant la souscription lorsque le démarrage immédiat a été demandé, ou dans un délai d'un jour ouvré suivant l'expiration du délai légal de rétractation dans le cas contraire.",
      ),
    ],
  },
  {
    id: "client",
    title: "9. Obligations du client",
    blocks: [
      para(
        "Le client fournit des informations et des documents exacts, dispose des droits nécessaires sur son bien et sur les contenus qu'il publie, accomplit les démarches qui lui reviennent et participe raisonnablement à l'exécution des prestations. Il prend lui-même ses décisions sur le prix, les visites, les offres, leur acceptation et la signature des documents, et informe Leenkey de tout changement utile.",
      ),
    ],
  },
  {
    id: "retractation",
    title: "10. Droit de rétractation de 14 jours",
    blocks: [
      para(
        "Le client consommateur peut se rétracter sans motif pendant 14 jours à compter de la souscription. Le délai court à partir du lendemain de la commande\u00A0; s'il expire un samedi, un dimanche ou un jour férié, il est prolongé jusqu'au premier jour ouvrable suivant.",
      ),
      para("Pour se rétracter, il peut, au choix\u00A0:"),
      {
        kind: "list",
        items: [
          [
            "utiliser le bouton «\u00A0Renoncer au contrat\u00A0», sur la page de sa formule dans son espace, visible pendant tout le délai, sans autre formalité préalable\u00A0;",
          ],
          ["écrire une déclaration dénuée d'ambiguïté à ", email, "\u00A0;"],
          ["envoyer le formulaire de rétractation ci-dessous, par email ou par courrier."],
        ],
      },
      para(
        "Un accusé de réception lui est envoyé aussitôt par email. Les prestations payantes auxquelles le client renonce cessent dès l'enregistrement de sa demande, sans attendre le remboursement. Leenkey rembourse les sommes correspondantes au plus tard 14 jours après la demande, par le moyen de paiement utilisé lors de la commande, sans frais.",
      ),
      para(
        "Le client qui se rétracte sans avoir demandé le démarrage immédiat ne doit aucune somme au titre des outils automatiques de la formule, dont l'assistant étendu, qu'il a utilisés pendant le délai de rétractation\u00A0: le prix payé lui est intégralement remboursé.",
      ),
      para(
        "La rétractation ne met pas fin à la vente\u00A0: le compte du client, son annonce, ses documents, ses échanges et l'avancement de sa vente sont conservés, et son bien repasse en formule Autonomie, ou en formule Accompagné dans le cas prévu ci-dessous.",
      ),
      para(
        "Après un passage de la formule Accompagné à la formule Sérénité, chaque commande a son propre délai de 14 jours. Tant que les deux délais courent, le client peut, au choix, renoncer au passage seul et revenir à la formule Accompagné (remboursement du prix du passage), ou renoncer aux deux commandes et revenir à la formule Autonomie (remboursement des deux sommes payées). Lorsque le délai de la formule Accompagné est expiré, seul le passage à la formule Sérénité peut encore faire l'objet d'une rétractation. Le client qui revient à la formule Accompagné en conserve la durée initiale et l'historique de son accompagnement\u00A0; les interventions du conseiller déjà réalisées restent décomptées.",
      ),
    ],
  },
  {
    id: "execution",
    title: "11. Démarrage immédiat",
    blocks: [
      para(
        "Si le client souhaite que l'accompagnement du conseiller commence avant la fin des 14 jours, il le demande expressément, par une case distincte de l'acceptation des CGV, au moment de la commande. En l'absence de cette demande, l'accompagnement du conseiller débute à l'expiration du délai légal de rétractation\u00A0; les outils automatiques de la formule restent disponibles dès le paiement.",
      ),
      para(
        "En cas de rétractation dans le délai de 14 jours, Leenkey rembourse l'intégralité du prix payé, même lorsque les prestations ont commencé à la demande du client.",
      ),
    ],
  },
  {
    id: "retrait",
    title: "12. Retrait de l'annonce et résiliation",
    blocks: [
      para(
        "Le client peut retirer son annonce et interrompre la vente à tout moment\u00A0; ce retrait ne met pas fin automatiquement à la formule souscrite. Une résiliation anticipée ne donne pas droit, à elle seule, à un remboursement intégral ou proportionnel, sauf disposition légale, manquement de Leenkey, accord particulier ou exercice du droit de rétractation. Les recours prévus par la loi, notamment la résolution du contrat ou la réduction du prix, restent ouverts.",
      ),
    ],
  },
  {
    id: "resultat",
    title: "13. Absence de vente et absence d'engagement de résultat",
    blocks: [
      para(
        "Les forfaits rémunèrent les prestations prévues, non la vente du bien. Leenkey ne garantit ni l'obtention d'une offre, ni le financement d'un acquéreur, ni une vente dans un délai donné. L'absence de vente ne justifie pas, à elle seule, un remboursement lorsque les prestations ont été correctement fournies, sous réserve des droits que la loi reconnaît au client.",
      ),
    ],
  },
  {
    id: "conformite",
    title: "14. Garantie légale de conformité",
    blocks: [
      sub("14.1. Champ d'application"),
      para(
        "Conformément aux articles L. 224-25-1 à L. 224-25-31 du Code de la consommation, le client consommateur bénéficie de la garantie légale de conformité applicable aux contenus et services numériques fournis par LEENKEY dans le cadre des formules Accompagné et Sérénité.",
      ),
      para(
        "Cette garantie couvre notamment les fonctionnalités numériques comprises dans la formule souscrite, les outils de gestion de la vente, l'assistant d'intelligence artificielle, l'analyse automatisée des documents et les services de transmission sécurisée du dossier au notaire.",
      ),
      para(
        "Elle s'applique sans préjudice des autres droits reconnus au consommateur par les dispositions légales en vigueur.",
      ),
      sub("14.2. Garantie légale de conformité des contenus et services numériques"),
      // The box as written by Cédric (2026-12-17, DECISIONS.md Q110): his text, word for word.
      {
        kind: "box",
        lines: [
          [{ strong: "GARANTIE LÉGALE DE CONFORMITÉ" }],
          [
            "Le consommateur bénéficie de la garantie légale de conformité en cas de défaut apparaissant pendant une durée de 12 mois, augmentée, le cas échéant, de la période comprise entre la validation du paiement et le début de l'accompagnement du conseiller, conformément à l'article 7 des présentes conditions générales de vente.",
          ],
          [
            "Cette garantie prend effet dès la mise à disposition des services numériques. Pendant cette période, le consommateur doit uniquement établir l'existence du défaut de conformité, sans avoir à démontrer sa date d'apparition.",
          ],
          [
            "LEENKEY est tenue de fournir les mises à jour nécessaires au maintien de la conformité des contenus et services numériques pendant toute la période contractuelle de fourniture des services numériques définie au premier alinéa du présent encadré.",
          ],
          [
            "Le consommateur est en droit d'obtenir gratuitement la mise en conformité du contenu ou du service numérique, sans retard injustifié ni inconvénient majeur.",
          ],
          [
            "Il peut obtenir une réduction du prix tout en conservant le contenu ou le service numérique, ou demander la résolution du contrat et le remboursement des sommes auxquelles il a droit, dans les situations suivantes.",
          ],
          ["1. LEENKEY refuse de procéder à la mise en conformité."],
          ["2. La mise en conformité intervient avec un retard injustifié."],
          ["3. La mise en conformité occasionne des frais pour le consommateur."],
          ["4. La mise en conformité entraîne un inconvénient majeur pour le consommateur."],
          ["5. Le défaut persiste malgré une tentative de mise en conformité de LEENKEY."],
          [
            "Lorsque le défaut présente une gravité suffisante, le consommateur peut immédiatement demander une réduction du prix ou la résolution du contrat, sans solliciter préalablement une mise en conformité.",
          ],
          [
            "Lorsque le contrat prévoit le paiement d'un prix, un défaut de conformité mineur ne permet pas d'obtenir sa résolution.",
          ],
          [
            "Toute indisponibilité du contenu ou du service numérique liée à sa remise en conformité suspend la durée de garantie restant à courir jusqu'au rétablissement de sa conformité.",
          ],
          [
            "Ces droits résultent des articles L. 224-25-1 à L. 224-25-31 du Code de la consommation.",
          ],
          [
            "Le professionnel qui entrave de mauvaise foi l'exercice de la garantie légale de conformité s'expose à une amende civile pouvant atteindre 300\u00A0000 euros, dont le montant peut être porté à 10\u00A0% du chiffre d'affaires annuel moyen, conformément à l'article L. 242-18-1 du Code de la consommation.",
          ],
          [
            "Le consommateur bénéficie également de la garantie légale des vices cachés prévue aux articles 1641 à 1649 du Code civil. Il dispose d'un délai de deux ans à compter de la découverte du vice pour exercer ses droits. Il peut obtenir une réduction du prix en conservant le contenu ou le service numérique, ou un remboursement intégral en renonçant à celui-ci.",
          ],
        ],
      },
      sub("14.3. Modalités de mise en œuvre des garanties légales"),
      para(
        "Pour toute demande relative à la mise en œuvre des garanties légales, le consommateur peut contacter LEENKEY aux coordonnées suivantes.",
      ),
      {
        kind: "box",
        lines: [
          [{ strong: "LEENKEY – SASU" }],
          ["36 rue Pierre Brossolette"],
          ["91360 Épinay-sur-Orge – France"],
          ["Téléphone\u00A0: 06\u00A013\u00A084\u00A054\u00A051"],
          ["Courriel\u00A0: ", email],
        ],
      },
      para(
        "Afin de faciliter le traitement de sa demande, le consommateur est invité à préciser la formule souscrite, le bien immobilier concerné et la nature du dysfonctionnement rencontré.",
      ),
      para(
        "Aucune disposition des présentes conditions générales de vente ne peut avoir pour effet de supprimer, de restreindre ou d'écarter les garanties légales dont bénéficie le consommateur.",
      ),
    ],
  },
  {
    id: "reclamations",
    title: "15. Réclamations",
    blocks: [
      write(
        "Toute réclamation peut être adressée à LEENKEY, 36 rue Pierre Brossolette, 91360 Épinay-sur-Orge, ou par email à ",
        ". Leenkey y répond dans un délai raisonnable.",
      ),
    ],
  },
  {
    id: "mediation",
    title: "16. Médiation de la consommation",
    blocks: [
      para(
        "Conformément aux articles L. 611-1 et suivants du Code de la consommation, après une réclamation écrite adressée à Leenkey et restée sans solution, le client consommateur peut recourir gratuitement au médiateur de la consommation dont Leenkey relève\u00A0: le Centre de la Médiation de la Consommation de Conciliateurs de Justice (CM2C), 49 rue de Ponthieu, 75008 Paris, téléphone 01 89 47 00 14, site internet https://www.cm2c.net/. La demande de médiation est présentée au médiateur dans un délai d'un an à compter de la réclamation écrite adressée à Leenkey. Les coordonnées du médiateur figurent aussi dans le récapitulatif de chaque commande.",
      ),
    ],
  },
  {
    id: "droit",
    title: "17. Droit applicable et litiges",
    blocks: [
      para(
        "Le contrat est soumis au droit français, sans préjudice des règles impératives qui protègent le consommateur. Les litiges relèvent des juridictions désignées par la loi\u00A0; aucune clause n'en réserve la connaissance à un tribunal particulier.",
      ),
    ],
  },
  {
    id: "formulaire",
    title: "Annexe\u00A0: formulaire de rétractation",
    blocks: [
      para(
        "À compléter et à renvoyer uniquement si vous souhaitez vous rétracter. Vous pouvez aussi utiliser le bouton «\u00A0Renoncer au contrat\u00A0» dans votre espace.",
      ),
      {
        kind: "box",
        lines: [
          [
            "À l'attention de LEENKEY, 36 rue Pierre Brossolette, 91360 Épinay-sur-Orge\u00A0; ",
            email,
            ".",
          ],
          [
            "Je vous notifie par la présente ma rétractation du contrat de prestation de services ci-dessous\u00A0:",
          ],
          ["Formule souscrite\u00A0: ____________________"],
          ["Référence du bien\u00A0: ____________________"],
          ["Commandée le\u00A0: ____________________"],
          ["Nom et prénom\u00A0: ____________________"],
          ["Adresse\u00A0: ____________________"],
          ["Adresse électronique\u00A0: ____________________"],
          ["Date\u00A0: ____________________"],
          ["Signature (uniquement en cas d'envoi sur papier)\u00A0: ____________________"],
        ],
      },
    ],
  },
];

export const salesTermsText = {
  updated: "En vigueur depuis le 17 décembre 2026",
  toc: "Sommaire",
  sections: salesSections,
} as const;

// ---------------------------------------------------------------------------
// Privacy policy
// ---------------------------------------------------------------------------

const privacySections: readonly LegalSection[] = [
  {
    id: "responsable",
    title: "1. Responsable du traitement",
    blocks: [
      para(
        "LEENKEY, société dont les coordonnées figurent dans les mentions légales, décide de l'usage des données personnelles traitées pour ses services.",
      ),
      write("Pour toute question sur vos données ou pour exercer vos droits\u00A0: "),
    ],
  },
  {
    id: "personnes",
    title: "2. À qui s'adresse cette politique",
    blocks: [
      para(
        "Aux visiteurs du site, aux personnes qui demandent une analyse de valeur, aux vendeurs, aux acquéreurs et à toute personne en contact avec Leenkey. Des informations plus courtes sont aussi données au moment de chaque collecte.",
      ),
    ],
  },
  {
    id: "donnees",
    title: "3. Les données que nous traitons",
    blocks: [
      list(
        "Compte\u00A0: prénom, nom, adresse email, téléphone s'il est donné, rôle (vendeur, acquéreur), date et version des conditions acceptées.",
        "Analyse de valeur\u00A0: les réponses au questionnaire sur le bien, le prénom, le nom, l'adresse email et, s'il est donné, le numéro de téléphone.",
        "Formulaire de contact\u00A0: le motif, le prénom, le nom, l'adresse email, le téléphone s'il est donné et le message.",
        "Bien et annonce\u00A0: adresse et caractéristiques du bien, photos, description, prix, documents du dossier de vente, état d'avancement de la vente.",
        "Analyse des documents\u00A0: la lecture rapide ou l'analyse complète, par l'assistant, des documents déposés dans le dossier de vente, et les remarques de l'équipe Leenkey sur ces documents.",
        "Envoi du dossier au notaire\u00A0: le notaire choisi par le vendeur (nom, étude, adresse email), les documents sélectionnés, le résumé de la vente transmis avec eux, les dates d'envoi, de consultation et de révocation du lien.",
        "Projet acquéreur\u00A0: critères de recherche, favoris, demandes de visite, offres, budget, apport et mode de financement déclarés, justificatif de financement s'il est déposé.",
        "Échanges\u00A0: messages entre utilisateurs et avec Leenkey, signalements, demandes d'aide.",
        "Formules et paiements\u00A0: formule choisie, historique des commandes, références et statut des paiements transmis par Stripe (jamais les numéros de carte).",
        "Assistant\u00A0: questions posées, réponses et suggestions produites, actions confirmées.",
        "Données techniques\u00A0: adresse IP, journaux de sécurité, cookies et stockage du navigateur décrits dans la politique cookies.",
      ),
    ],
  },
  {
    id: "finalites",
    title: "4. Pourquoi, et sur quelle base légale",
    blocks: [
      list(
        "Produire l'analyse de valeur demandée et y répondre\u00A0: mesures précontractuelles prises à votre demande.",
        "Créer et gérer votre compte, publier une annonce, faire fonctionner la messagerie, les visites, les offres et le suivi de la vente\u00A0: exécution des CGU.",
        "Vendre et fournir les formules payantes, facturer\u00A0: exécution du contrat et obligations comptables et fiscales.",
        "Faire fonctionner l'assistant que vous utilisez et analyser automatiquement les documents que vous déposez, par une lecture rapide ou une analyse complète selon la formule du bien\u00A0: exécution du service demandé (CGU et CGV).",
        "Relire les documents et leurs analyses, en formule Sérénité (relecture des documents, vérification du dossier avant son envoi au notaire), et répondre aux demandes d'assistance\u00A0: exécution du contrat de la formule, ou intérêt légitime de Leenkey à assister ses utilisateurs.",
        "Transmettre au notaire choisi par le vendeur les documents qu'il a sélectionnés et un résumé de la vente\u00A0: exécution du service demandé par le vendeur\u00A0; pour les informations de l'acquéreur qui figurent dans ce résumé après l'acceptation de son offre, intérêt légitime du vendeur et de l'acquéreur à la bonne conduite de la vente.",
        "Relire les annonces, modérer les contenus, prévenir la fraude, limiter les abus et sécuriser le site\u00A0: intérêt légitime de Leenkey et de ses utilisateurs, ou obligation légale.",
        "Répondre à vos demandes sur vos données\u00A0: obligation légale.",
        "Mesurer l'audience du site sans cookie, avec Vercel Web Analytics (pages vues, données agrégées)\u00A0: intérêt légitime de Leenkey.",
        "Mesurer l'audience du site avec Google Analytics\u00A0: votre consentement, que vous pouvez retirer à tout moment.",
      ),
      para(
        "Nous n'envoyons pas de prospection commerciale par email sans votre accord, et vous pouvez vous y opposer à tout moment.",
      ),
    ],
  },
  {
    id: "obligatoire",
    title: "5. Données obligatoires et facultatives",
    blocks: [
      para(
        "Les champs nécessaires à l'inscription, au paiement ou à une fonctionnalité sont signalés\u00A0; les autres sont facultatifs. Sans une donnée obligatoire, le service concerné ne peut pas être rendu, sans empêcher les autres.",
      ),
    ],
  },
  {
    id: "visibilite",
    title: "6. Ce que voient les autres utilisateurs",
    blocks: [
      list(
        "Une annonce publiée montre le bien, ses photos, son prix et le prénom du vendeur. Son adresse exacte n'est jamais publiée\u00A0: la carte montre une position approximative.",
        "Le vendeur voit le prénom d'un acquéreur qui le contacte et le statut de son financement, jamais ses montants ni ses justificatifs.",
        "Lorsqu'une offre est faite, les coordonnées complètes de l'acquéreur ne sont transmises au vendeur qu'une fois l'offre acceptée.",
        "Les documents du dossier de vente ne sont visibles que par les acquéreurs à qui le vendeur les a partagés.",
        "L'équipe Leenkey accède aux données nécessaires à la relecture des annonces, à l'accompagnement des formules, à la modération et à l'assistance. Elle consulte les documents déposés et leurs analyses lorsque c'est nécessaire\u00A0: relecture des documents et vérification du dossier avant son envoi au notaire en formule Sérénité, assistance demandée par l'utilisateur, traitement d'un signalement.",
      ),
    ],
  },
  {
    id: "prestataires",
    title: "7. Destinataires et prestataires",
    blocks: [
      para(
        "Vos données sont traitées par l'équipe Leenkey et par les prestataires techniques suivants, qui n'en font usage que pour nous rendre leur service\u00A0:",
      ),
      list(
        "Vercel Inc. (États-Unis)\u00A0: hébergement du site, serveurs de calcul à Paris, et mesure d'audience sans cookie (Vercel Web Analytics).",
        "Supabase Inc. (États-Unis)\u00A0: base de données, comptes et fichiers\u00A0; données hébergées en France (région de Paris), au sein de l'Union européenne.",
        "GitHub Inc. (États-Unis)\u00A0: sauvegardes quotidiennes de la base de données, chiffrées avant leur dépôt et conservées 14 jours.",
        "Stripe Payments Europe (Irlande)\u00A0: paiement des formules et factures.",
        "Anthropic PBC (États-Unis)\u00A0: modèle d'intelligence artificielle de l'assistant, de l'analyse des documents et de l'analyse de valeur rédigée.",
        "Resend (États-Unis)\u00A0: envoi des emails.",
        "Google (Gmail)\u00A0: boîte de réception de l'équipe Leenkey, qui reçoit les demandes d'analyse de valeur, les rapports demandés et les messages du formulaire de contact.",
        "Google (Google Maps Platform)\u00A0: affichage des cartes, qui reçoit l'adresse IP du visiteur et la zone affichée, jamais l'adresse exacte d'un bien.",
        "IGN, Géoplateforme (France)\u00A0: suggestion et localisation des adresses saisies par les vendeurs, sans nom, email ni adresse IP.",
        "Google (Google Analytics)\u00A0: mesure d'audience, seulement après votre accord.",
        // The mobile application (DECISIONS.md 2026-12-25, to be confirmed by Cédric).
        "Expo (650 Industries Inc., États-Unis), Google (Firebase Cloud Messaging) et Apple (Apple Push Notification service)\u00A0: acheminement des notifications de l'application mobile, si vous les avez autorisées. Ils reçoivent l'identifiant de notification de votre téléphone, le titre de la notification (par exemple «\u00A0Nouveau message de Chloé\u00A0») et la page à ouvrir, jamais le texte d'un message, un montant ni une adresse.",
      ),
      sub("Le notaire choisi par le vendeur"),
      para(
        "Lorsque le vendeur envoie son dossier à son notaire, celui-ci reçoit par email un lien personnel, valable 30 jours, vers les seuls documents que le vendeur a sélectionnés. Lorsqu'une offre a été acceptée, elle est jointe automatiquement au dossier et l'email résume la vente\u00A0: le bien, le prix accepté, le financement, les conditions suspensives et les coordonnées du vendeur et des acquéreurs. Lorsque le vendeur ajoute des documents après l'envoi, le même lien reste valable 30 jours à compter de chaque ajout. Chaque ouverture du lien est enregistrée avec sa date, sans adresse IP\u00A0; le vendeur la voit et peut couper l'accès à tout moment. Les documents déjà téléchargés par le notaire restent en sa possession\u00A0; il les traite sous sa propre responsabilité.",
      ),
      para(
        "Vos données ne sont jamais vendues. Elles peuvent être communiquées aux autorités dans les cas prévus par la loi.",
      ),
    ],
  },
  {
    id: "ia",
    title: "8. Intelligence artificielle",
    blocks: [
      p(
        "Les fonctionnalités qui utilisent l'intelligence artificielle sont signalées comme telles. Les questions posées à l'assistant et les textes nécessaires à sa réponse (par exemple la description d'une annonce) sont transmis à Anthropic pour produire la réponse. Les documents déposés dans le dossier de vente lui sont aussi transmis pour leur lecture automatique\u00A0: en formule Autonomie, une lecture rapide du début du document, qui en reconnaît le type, la date et la fin de validité\u00A0; dans les formules Accompagné et Sérénité, une analyse complète du document (synthèse, points d'attention, incohérences entre les pièces). Aucun justificatif de financement ni aucune pièce d'identité ne lui est jamais transmis. Les échanges avec l'assistant sont enregistrés\u00A0; la dernière conversation reste affichée dans votre espace, et l'équipe Leenkey peut les relire pour la qualité du service. Le détail figure sur la page ",
        { link: "Intelligence artificielle", href: "/intelligence-artificielle" },
        ".",
      ),
    ],
  },
  {
    id: "durees",
    title: "9. Durées de conservation",
    blocks: [
      // Text of Cédric, word for word (DECISIONS.md 2026-11-20).
      para(
        "Leenkey conserve les données personnelles uniquement pendant la durée nécessaire aux finalités pour lesquelles elles sont collectées, sous réserve des obligations légales et des nécessités de conservation de preuves.",
      ),
      list(
        "Comptes utilisateurs\u00A0: les informations du profil sont conservées pendant l'utilisation du compte. En cas d'inactivité prolongée, Leenkey pourra procéder à sa suppression après information préalable de l'utilisateur, selon une durée maximale de 3 ans d'inactivité, sauf justification particulière.",
        "Biens, annonces, photos, messages, visites et conversations avec l'assistant IA dans l'espace personnel\u00A0: les données sont conservées pendant la gestion du dossier immobilier, puis pendant une durée maximale de 12 mois après sa clôture, sauf suppression anticipée demandée par l'utilisateur ou nécessité justifiée de conservation.",
        "Offres d'achat et réponses\u00A0: conservées pendant la gestion du dossier. Les éléments nécessaires à la preuve d'une opération ou à la défense des droits pourront ensuite faire l'objet d'un archivage à accès restreint, pendant une durée maximale de 5 ans, sous réserve des délais légaux applicables.",
        "Documents immobiliers\u00A0: conservés pendant la gestion du dossier, puis supprimés dans un délai maximal de 6 mois après sa clôture, sauf obligation légale ou nécessité particulière dûment justifiée.",
        "Envois du dossier au notaire (destinataire, documents sélectionnés, résumé de la vente transmis, dates d'envoi, de consultation et de révocation)\u00A0: conservés avec le bien, comme trace de ce qui a été transmis au notaire, et supprimés avec lui ou avec le compte du vendeur. Les coordonnées de l'acquéreur figurant dans ce résumé y restent jusqu'à cette suppression, même si l'acquéreur ferme son compte entre-temps. Le lien lui-même cesse de fonctionner 30 jours après son envoi, ou après le dernier ajout de pièces, ou dès sa révocation.",
        "Pièces d'identité et justificatifs financiers éventuellement collectés\u00A0: conservés uniquement pendant la durée nécessaire à la finalité annoncée. Ils sont supprimés dès qu'ils ne sont plus nécessaires, selon une procédure spécifique de suppression.",
        "Analyses de valeur réalisées sans compte\u00A0: 12 mois après leur création.",
        "Conversations avec l'assistant du site sans compte\u00A0: 30 jours. L'empreinte d'adresse IP utilisée pour limiter le nombre de questions est effacée le lendemain.",
        "Empreintes d'adresses IP utilisées pour limiter les tentatives abusives\u00A0: 48 heures au maximum.",
        "Demandes de contact et échanges avec Leenkey\u00A0: conservés pendant le traitement de la demande. Les données nécessaires à la prospection commerciale peuvent être conservées jusqu'à 3 ans après le dernier contact volontaire de la personne concernée, sous réserve de son droit d'opposition. Les échanges contractuels ou les réclamations peuvent être conservés plus longtemps lorsque cela est justifié.",
        "Factures et pièces comptables\u00A0: 10 ans conformément aux obligations légales.",
        "Preuves de commande et conditions contractuelles acceptées\u00A0: conservées pendant la durée nécessaire à l'exécution du contrat, puis archivées lorsque cela est justifié par les obligations légales ou la défense des droits de Leenkey, dans les limites des délais de prescription applicables.",
        "Cookies et autres traceurs\u00A0: selon les durées précisées dans la politique de cookies.",
      ),
      para(
        "À l'expiration de ces durées, les données sont supprimées ou anonymisées. Lorsque leur conservation reste nécessaire pour respecter une obligation légale ou défendre un droit, elles sont placées en archivage à accès restreint.",
      ),
      para(
        "La clôture d'un dossier correspond notamment à la déclaration de la vente du bien, à son retrait définitif ou à l'abandon du projet de vente par le propriétaire.",
      ),
    ],
  },
  {
    id: "transferts",
    title: "10. Transferts hors de l'Union européenne",
    blocks: [
      para(
        "Certains prestataires sont établis aux États-Unis ou peuvent y accéder aux données. Ces transferts sont encadrés par les garanties prévues par le RGPD\u00A0: décision d'adéquation de la Commission européenne pour les entreprises certifiées au cadre de protection des données UE–États-Unis, ou clauses contractuelles types de la Commission européenne.",
      ),
    ],
  },
  {
    id: "securite",
    title: "11. Sécurité",
    blocks: [
      para(
        "Nous protégeons vos données par des mesures adaptées\u00A0: connexions chiffrées, mots de passe jamais stockés en clair, accès limité selon le rôle de chacun et vérifié par la base de données, liens temporaires pour les fichiers privés et limitation des tentatives répétées. En cas de violation de données présentant un risque pour vous, nous vous en informons dans les conditions prévues par la loi.",
      ),
    ],
  },
  {
    id: "droits",
    title: "12. Vos droits",
    blocks: [
      para(
        "Vous pouvez accéder à vos données, les faire rectifier ou effacer, en limiter le traitement, vous opposer à leur traitement, en demander la portabilité et retirer votre consentement à tout moment. Aucune décision produisant des effets juridiques à votre égard n'est prise sur le seul fondement d'un traitement automatisé.",
      ),
      write(
        "Vous pouvez exercer vos droits, y compris la modification de vos informations, en écrivant à ",
        ". Nous vous répondons dans un délai d'un mois, et pouvons vous demander un justificatif d'identité en cas de doute raisonnable.",
      ),
      p(
        "Vous pouvez adresser une réclamation à la CNIL\u00A0: ",
        { link: "cnil.fr", href: "https://www.cnil.fr" },
        ".",
      ),
    ],
  },
  {
    id: "cookies",
    title: "13. Cookies",
    blocks: [
      p(
        "Les cookies et le stockage du navigateur sont décrits dans la ",
        { link: "politique cookies", href: "/cookies" },
        ". Ceux qui demandent votre accord ne sont déposés qu'après celui-ci.",
      ),
    ],
  },
  {
    id: "mineurs",
    title: "14. Mineurs",
    blocks: [
      para(
        "Les comptes sont réservés aux personnes majeures. Un bien appartenant à un mineur est présenté par son représentant légal.",
      ),
    ],
  },
  {
    id: "mise-a-jour",
    title: "15. Mise à jour",
    blocks: [
      para(
        "Toute modification importante de cette politique vous est présentée à votre connexion suivante. La date de la version en vigueur figure en tête de la page.",
      ),
    ],
  },
];

export const privacyText = {
  // 2026-12-25: the push notifications of the mobile application (Expo,
  // Google, Apple) among the providers (DECISIONS.md 2026-12-25). The version
  // accepted (lib/legal/versions.ts) is unchanged: a provider added, as on
  // 2026-12-17.
  // 2026-12-17: hosting in France (Paris), the backups (GitHub), the accepted
  // offer joined to the notary file (DECISIONS.md 2026-12-17).
  // 2026-12-14: the analysis of the documents, the team's access to them, the
  // sending to the notary (DECISIONS.md 2026-12-13).
  updated: "En vigueur depuis le 25 décembre 2026",
  toc: "Sommaire",
  sections: privacySections,
} as const;

// ---------------------------------------------------------------------------
// Reporting and moderation
// ---------------------------------------------------------------------------

const reportingSections: readonly LegalSection[] = [
  {
    id: "objet",
    title: "1. Objet",
    blocks: [
      para(
        "Cette politique présente les règles qui s'appliquent aux annonces, photos, descriptions, messages et autres contenus publiés par les utilisateurs, et la façon dont Leenkey traite les signalements.",
      ),
    ],
  },
  {
    id: "interdits",
    title: "2. Contenus interdits",
    blocks: [
      para(
        "Sont notamment interdits\u00A0: les annonces fictives, les contenus frauduleux ou trompeurs, l'usurpation d'identité, les annonces ou messages discriminatoires, la diffusion de données personnelles d'autrui sans droit, les atteintes au droit d'auteur, les fichiers malveillants, les messages menaçants ou injurieux, le démarchage et la publicité dans la messagerie, et tout contenu contraire à la loi. Une information immobilière inexacte ou dépassée doit être corrigée sans délai par son auteur.",
      ),
    ],
  },
  {
    id: "controles",
    title: "3. Contrôles et décisions",
    blocks: [
      para(
        "Chaque annonce est relue par l'équipe Leenkey avant sa publication. Leenkey examine aussi les signalements reçus et peut repérer des incohérences. Ces contrôles ne garantissent pas la conformité de tous les contenus.",
      ),
      para(
        "Selon la gravité, les mesures peuvent être\u00A0: une demande de correction, le refus de publier une annonce, sa suspension ou son retrait, un avertissement adressé à l'auteur d'un message, la suspension de son compte. Elles restent proportionnées.",
      ),
    ],
  },
  {
    id: "signaler",
    title: "4. Signaler un contenu",
    blocks: [
      para(
        "Depuis une conversation, le menu de la conversation propose «\u00A0Signaler la conversation\u00A0»\u00A0: indiquez le motif, il est transmis à l'équipe Leenkey avec la conversation.",
      ),
      write(
        "Pour une annonce ou tout autre contenu, écrivez à ",
        " en indiquant la référence de l'annonce (par exemple LK-0042) ou l'adresse de la page, le motif de votre signalement et, si possible, ce qui le rend selon vous illicite.",
      ),
      para(
        "Les signalements sont examinés avec diligence et objectivité, et leur auteur est informé de la suite donnée lorsqu'il a laissé ses coordonnées.",
      ),
    ],
  },
  {
    id: "information",
    title: "5. Information des personnes concernées",
    blocks: [
      para(
        "Lorsqu'une mesure est prise, la personne concernée en est informée par email, avec ses motifs, la mesure décidée et la façon de la contester, sauf lorsque la loi ou la sécurité s'y opposent. Une annonce à corriger peut aussi être modifiée puis envoyée de nouveau en relecture.",
      ),
    ],
  },
  {
    id: "contester",
    title: "6. Contester une décision",
    blocks: [
      write(
        "Vous pouvez contester une décision en écrivant à ",
        ", avec la référence concernée et vos raisons. Votre demande est réexaminée par une autre personne de l'équipe lorsque c'est possible, et vous recevez une réponse motivée.",
      ),
    ],
  },
  {
    id: "automatise",
    title: "7. Outils automatiques",
    blocks: [
      para(
        "Aucun outil automatique ne prend de décision de modération\u00A0: toute décision de refus, de retrait ou de suspension est prise par une personne de l'équipe Leenkey.",
      ),
    ],
  },
  {
    id: "contact",
    title: "8. Point de contact",
    blocks: [
      write("Pour les signalements, les contestations et les demandes des autorités\u00A0: "),
    ],
  },
  {
    id: "mise-a-jour",
    title: "9. Mise à jour",
    blocks: [
      para(
        "Cette politique évolue avec les fonctionnalités du site et les obligations qui s'appliquent à Leenkey.",
      ),
    ],
  },
];

export const reportingText = {
  updated: "En vigueur depuis le 9 novembre 2026",
  sections: reportingSections,
} as const;

// ---------------------------------------------------------------------------
// Artificial intelligence
// ---------------------------------------------------------------------------

const aiSections: readonly LegalSection[] = [
  {
    id: "quoi",
    title: "1. Ce que fait l'assistant",
    blocks: [
      para(
        "Dans votre espace vendeur, l'assistant Leenkey répond à vos questions sur la vente de votre bien, à partir de notre base de questions fréquentes et des informations de votre espace. Il peut aussi vous proposer un texte\u00A0: une description d'annonce, une réponse à un message.",
      ),
      para(
        "Dans votre espace acquéreur et depuis une annonce, il cherche des annonces à partir de votre demande, répond à vos questions à partir de ce que l'annonce publie et de notre base de questions fréquentes, et peut préparer le brouillon de votre offre d'achat avec le prix que vous lui indiquez\u00A0: vous complétez, relisez et envoyez votre offre vous-même.",
      ),
      para(
        "Chaque document déposé dans le dossier de vente d'un bien est lu automatiquement. En formule Autonomie, une lecture rapide en reconnaît le type, la date et la fin de validité, pour la liste des pièces et les documents à actualiser. Dans les formules Accompagné et Sérénité, l'assistant étendu en fait une analyse complète\u00A0: synthèse, points d'attention, incohérences entre les pièces\u00A0; il répond aussi aux questions des acquéreurs à partir des documents que le vendeur a choisi de leur partager. Cette analyse est une aide à la lecture\u00A0: elle peut être incomplète ou inexacte et ne remplace ni le diagnostiqueur, ni le notaire, ni un conseil juridique. Pour cela, les documents sont transmis à Anthropic (article 4)\u00A0; l'équipe Leenkey peut consulter ces documents et leurs analyses lorsque c'est nécessaire (relecture en formule Sérénité, vérification du dossier avant son envoi au notaire, assistance).",
      ),
      para(
        "Sur la page d'une annonce, le «\u00A0Résumé par l'assistant\u00A0» reprend en deux phrases ce que le vendeur a publié.",
      ),
      para(
        "L'assistant répond, par jour, à 100 questions pour chaque bien sous formule Accompagné ou Sérénité, chaque bien ayant sa propre limite\u00A0; à 10 questions d'un vendeur pour l'ensemble de ses biens en formule Autonomie (20 lorsque le compte est aussi acquéreur)\u00A0; à 20 questions d'un acquéreur. Sans compte, 10 questions par jour.",
      ),
      para(
        "Sur le site, sans compte, il répond à vos questions sur nos formules et vous aide à souscrire, à partir de nos formules et de notre FAQ seulement.",
      ),
      para(
        "L'analyse de valeur d'un bien est calculée par notre moteur, sans intelligence artificielle\u00A0; l'assistant n'en rédige que le commentaire.",
      ),
    ],
  },
  {
    id: "jamais",
    title: "2. Ce qu'il ne fait jamais seul",
    // Articles 2 to 4: texts of Cédric, word for word (DECISIONS.md 2026-11-20).
    blocks: [
      list(
        "L'assistant n'envoie aucun message, ne publie aucune annonce et ne modifie aucune information sans confirmation de l'utilisateur.",
        "Il ne fixe aucun prix, ne choisit aucun acquéreur et ne décide pas d'accepter ou de refuser une offre d'achat.",
        "Lorsqu'il prépare un brouillon d'offre, il utilise les informations indiquées par l'acquéreur. Celui-ci reste responsable de la vérification des informations et de l'envoi de son offre.",
        "Il fournit des informations générales et pédagogiques, sans délivrer de consultation juridique, fiscale ou financière personnalisée.",
        "Il ne contacte pas les vendeurs ou les acquéreurs à la place des utilisateurs et ne conduit aucune négociation.",
      ),
    ],
  },
  {
    id: "limites",
    title: "3. Ses limites",
    blocks: [
      para(
        "Les réponses de l'assistant sont générées automatiquement et peuvent comporter des erreurs, des omissions ou des informations inadaptées à une situation particulière.",
      ),
      para(
        "L'utilisateur doit vérifier les informations importantes, notamment celles relatives au prix, aux diagnostics, au financement et aux offres d'achat, avant de prendre une décision.",
      ),
      para(
        "L'assistant constitue une aide à l'information et à la préparation d'un projet immobilier. Il ne remplace pas les vérifications réalisées par les professionnels compétents.",
      ),
      para(
        "Un service d'assistance Leenkey peut être sollicité selon les modalités prévues par la formule souscrite.",
      ),
    ],
  },
  {
    id: "donnees",
    title: "4. Vos données",
    blocks: [
      para(
        "L'assistant Leenkey utilise un modèle d'intelligence artificielle fourni par Anthropic PBC, société établie aux États-Unis.",
      ),
      para(
        "Les questions posées à l'assistant ainsi que les informations nécessaires pour y répondre peuvent être transmises à Anthropic.",
      ),
      para(
        "Les pièces d'identité et justificatifs de financement déposés dans les espaces dédiés de Leenkey ne sont pas transmis à Anthropic dans le cadre du fonctionnement de l'assistant.",
      ),
      para(
        "Les conversations sont enregistrées afin de permettre la continuité du service. La dernière conversation reste accessible depuis l'espace utilisateur.",
      ),
      para(
        "Certaines conversations peuvent être consultées par les personnes habilitées au sein de Leenkey, dans la mesure nécessaire au traitement des demandes d'assistance, à la résolution d'incidents et au contrôle de la qualité du service.",
      ),
      p(
        "Les modalités de conservation, de protection des données et les informations relatives aux prestataires sont détaillées dans notre ",
        { link: "politique de confidentialité", href: "/confidentialite" },
        ".",
      ),
      para(
        "Sans compte, les questions et réponses sont conservées pendant 30 jours. Pour limiter les utilisations abusives, une empreinte technique de l'adresse IP est conservée jusqu'au lendemain, sans conservation de l'adresse IP elle-même dans ce mécanisme.",
      ),
    ],
  },
];

export const aiText = {
  // 2026-12-17: the daily limits per paid property (DECISIONS.md 2026-12-17).
  // 2026-12-14: the analysis of the documents by plan, the daily limits (DECISIONS.md 2026-12-13).
  updated: "En vigueur depuis le 17 décembre 2026",
  sections: aiSections,
} as const;
