// Texts of the interface, part « twoFactor » (CLAUDE.md section 9; lib/i18n/fr.ts gathers them).
// Two-factor authentication by authenticator app (DECISIONS.md 2026-12-18):
// the code asked at sign-in, the page of the account, the mandatory setup of
// the team, the removal by the back office, the emails.

export const frTwoFactor = {
  name: "Double authentification",
  code: "Code à 6 chiffres",
  codeHelp:
    "Le code affiché par votre application d'authentification. Il change toutes les 30 secondes.",
  errors: {
    codeRequired: "Indiquez le code à 6 chiffres.",
    codeInvalid: "Le code compte 6 chiffres.",
    codeWrong:
      "Ce code n'est pas le bon. Vérifiez que votre téléphone est à l'heure, puis saisissez le code affiché.",
    tooManyAttempts: "Trop de codes incorrects. Réessayez dans un quart d'heure.",
    setupExpired: "La configuration n'a pas abouti. Recommencez depuis le début.",
    alreadyOn: "La double authentification est déjà activée sur votre compte.",
    notOn: "La double authentification n'est pas activée sur votre compte.",
    unavailable:
      "La double authentification n'est pas disponible pour le moment. Réessayez dans un instant.",
  },
  // /connexion/verification: after the password, when the account is protected.
  verify: {
    metaTitle: "Vérification · Leenkey",
    title: "Saisissez votre code",
    lead: "Votre compte est protégé par la double authentification. Ouvrez votre application d'authentification et saisissez le code à 6 chiffres.",
    submit: "Vérifier",
    lost: (email: string) =>
      `Vous n'avez plus accès à votre application\u00A0? Écrivez-nous à ${email}\u00A0: nous retirons la double authentification de votre compte après avoir vérifié votre identité.`,
    other: "Ce n'est pas votre compte\u00A0?",
  },
  // « Mon compte »: the row and the page /compte/double-authentification.
  account: {
    row: "Double authentification",
    rowOn: "Activée",
    rowOff: "Désactivée",
    metaTitle: "Double authentification · Leenkey",
    title: "Double authentification",
    statusOn: "La double authentification est activée.",
    statusOff: "La double authentification est désactivée.",
    intro:
      "En plus de votre mot de passe, nous vous demandons à chaque connexion un code à 6 chiffres donné par une application d'authentification sur votre téléphone (Google Authenticator, Microsoft Authenticator, 1Password…). Sans votre téléphone, personne n'entre dans votre compte, même avec votre mot de passe.",
    mandatory:
      "La double authentification est obligatoire pour l'équipe Leenkey\u00A0: activez-la pour ouvrir le back office.",
    start: "Activer la double authentification",
    steps: {
      scan: "1. Scannez ce QR code avec votre application d'authentification.",
      qrAlt: "QR code à scanner avec votre application d'authentification",
      manual: "Vous ne pouvez pas le scanner\u00A0? Saisissez cette clé dans l'application\u00A0:",
      secret: "Clé de configuration",
      confirm: "2. Saisissez le code à 6 chiffres que l'application affiche.",
    },
    confirm: "Activer",
    cancel: "Annuler",
    keepNote:
      "Gardez votre téléphone à portée de main\u00A0: sans lui, vous ne pourrez plus vous connecter. Si vous le perdez, écrivez-nous\u00A0: nous retirons la double authentification après avoir vérifié votre identité.",
    onNote:
      "À chaque connexion, nous vous demandons votre mot de passe, puis le code de votre application d'authentification.",
    disableTitle: "Désactiver la double authentification",
    disableText:
      "Pour confirmer, saisissez un code de votre application d'authentification. Votre compte ne sera plus protégé que par votre mot de passe.",
    disableStaff:
      "La double authentification est obligatoire pour l'équipe Leenkey\u00A0: si vous la désactivez, vous devrez la configurer de nouveau avant de rouvrir le back office.",
    disable: "Désactiver",
    savedOn:
      "La double authentification est activée. Nous vous demanderons un code à chaque connexion.",
    savedOff: "La double authentification est désactivée.",
  },
  // The sheet of an account in the back office: the removal for a person who lost their phone.
  admin: {
    title: "Double authentification",
    on: "Activée sur ce compte.",
    off: "Ce compte n'a pas activé la double authentification.",
    unknown: "L'état de la double authentification n'a pas pu être lu.",
    self: "C'est votre compte\u00A0: vous gérez votre double authentification depuis «\u00A0Mon compte\u00A0».",
    remove: "Retirer la double authentification",
    dialog: {
      title: "Retirer la double authentification",
      text: (name: string) =>
        `${name} pourra se connecter avec son seul mot de passe, et en est prévenu par email. À ne faire qu'après avoir vérifié son identité (téléphone perdu ou changé).`,
      confirm: "Retirer",
      back: "Retour",
      close: "Fermer",
      cancel: "Annuler",
    },
    done: "La double authentification de ce compte est retirée.",
    emailSent: "Son titulaire est prévenu par email.",
    emailFailed: "L'email à son titulaire n'est pas parti\u00A0: prévenez-le.",
    errors: {
      forbidden: "Vous n'avez pas les droits pour cette action.",
      invalid: "Cette demande n'est pas valide.",
      self: "Vous ne pouvez pas retirer la double authentification de votre propre compte ici.",
      none: "Ce compte n'a pas de double authentification à retirer.",
      team: "La double authentification d'un membre de l'équipe ne se retire pas ici\u00A0: elle se retire depuis le tableau de bord Supabase (Authentication, Users, le compte, ses facteurs MFA).",
      unavailable: "La double authentification n'a pas pu être retirée. Réessayez dans un instant.",
      noAnswer: "Pas de réponse du serveur. Rechargez la page pour voir si le retrait est fait.",
    },
  },
  emails: {
    enabled: {
      subject: "La double authentification est activée sur votre compte Leenkey",
      title: "La double authentification est activée",
      text: "À chaque connexion, nous vous demandons désormais votre mot de passe, puis un code de votre application d'authentification.",
    },
    disabled: {
      subject: "La double authentification est désactivée sur votre compte Leenkey",
      title: "La double authentification est désactivée",
      text: "Vous avez désactivé la double authentification\u00A0: votre compte n'est plus protégé que par votre mot de passe.",
    },
    removed: {
      subject: "La double authentification est retirée de votre compte Leenkey",
      title: "La double authentification est retirée",
      text: "À votre demande, l'équipe Leenkey a retiré la double authentification de votre compte\u00A0: vous vous connectez avec votre seul mot de passe. Vous pouvez la réactiver depuis «\u00A0Mon compte\u00A0».",
    },
    notYou: {
      before:
        "Ce n'est pas vous\u00A0? Changez votre mot de passe sans attendre, puis écrivez-nous à ",
      after: ".",
    },
    action: "Voir mon compte",
  },
} as const;
