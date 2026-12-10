// Texts of the interface, part « favorites » (CLAUDE.md section 9; lib/i18n/fr.ts gathers them).
// L1-18: favourites.

export const frFavorites = {
  // The heart says what a tap does, everywhere (audit UX P-02 (b), Cédric
  // 2026-12-10; « Enregistrer » beside the title before).
  add: "Ajouter aux favoris",
  remove: "Retirer des favoris",
  addProperty: (property: string) => `Ajouter aux favoris\u00A0: ${property}`,
  removeProperty: (property: string) => `Retirer des favoris\u00A0: ${property}`,
  added: "Ajouté à vos favoris.",
  removed: "Retiré de vos favoris.",
  error: "Le changement n'a pas pu être enregistré. Réessayez.",
  signedOut: "Votre session a pris fin\u00A0: reconnectez-vous, puis réessayez.",
  page: {
    metaTitle: "Favoris · Leenkey",
    title: "Favoris",
    list: "Biens sauvegardés",
    count: (count: number) =>
      count === 1 ? "1\u00A0bien sauvegardé" : `${count}\u00A0biens sauvegardés`,
    offline: (count: number) =>
      count === 1
        ? "1\u00A0bien de vos favoris n'est plus en ligne\u00A0: vendu, en pause ou retiré."
        : `${count}\u00A0biens de vos favoris ne sont plus en ligne\u00A0: vendus, en pause ou retirés.`,
    clearOffline: "Les retirer de mes favoris",
    clearedOffline: "Les biens qui ne sont plus en ligne sont retirés de vos favoris.",
    clearError: "Ces favoris n'ont pas pu être retirés. Réessayez.",
    emptyTitle: "Aucun favori pour l'instant",
    emptyText: "Sauvegardez une annonce avec le cœur pour la retrouver ici.",
    offlineTitle: "Vos favoris ne sont plus en ligne",
    action: "Voir les biens",
    error: "Vos favoris n'ont pas pu être chargés.",
    retry: "Réessayer",
  },
  // Named lists of favourites (DECISIONS.md 2026-11-26).
  lists: {
    nav: "Listes de favoris",
    all: "Tous",
    none: "Sans liste",
    create: "Nouvelle liste",
    createTitle: "Nouvelle liste",
    createText:
      "Donnez un nom à votre liste\u00A0: une ville, un quartier, «\u00A0À visiter\u00A0». Vous y rangez ensuite vos favoris.",
    createConfirm: "Créer la liste",
    nameLabel: "Nom de la liste",
    nameHelp: (max: number) => `${max}\u00A0caractères au plus.`,
    rename: "Renommer",
    renameTitle: "Renommer la liste",
    renameText: (name: string) => `Choisissez le nouveau nom de la liste «\u00A0${name}\u00A0».`,
    renameConfirm: "Enregistrer",
    remove: "Supprimer la liste",
    removeTitle: (name: string) => `Supprimer la liste «\u00A0${name}\u00A0»\u00A0?`,
    removeText:
      "Les biens de cette liste restent dans vos favoris\u00A0: vous les retrouvez dans «\u00A0Tous\u00A0».",
    dialog: { back: "Retour", close: "Fermer", cancel: "Annuler" },
    errors: {
      required: "Donnez un nom à la liste.",
      tooLong: (max: number) => `Le nom ne peut pas dépasser ${max}\u00A0caractères.`,
      duplicate: "Vous avez déjà une liste de ce nom.",
      // « Tous » and « Sans liste » name the two filters of the page.
      reserved:
        "«\u00A0Tous\u00A0» et «\u00A0Sans liste\u00A0» sont déjà les noms de deux filtres. Choisissez un autre nom.",
      limit: (max: number) =>
        `Vous avez déjà ${max}\u00A0listes. Supprimez-en une pour en créer une nouvelle.`,
      missing: "Cette liste n'existe plus. Actualisez la page.",
      unavailable: "La liste n'a pas pu être enregistrée. Réessayez.",
      removeUnavailable: "La liste n'a pas pu être supprimée. Réessayez.",
    },
    created: (name: string) => `La liste «\u00A0${name}\u00A0» est créée.`,
    renamed: (name: string) => `La liste s'appelle maintenant «\u00A0${name}\u00A0».`,
    removed: (name: string) =>
      `La liste «\u00A0${name}\u00A0» est supprimée. Ses biens restent dans vos favoris.`,
    // Beside the menu of a card, for the eye.
    moveShort: "Liste",
    moveProperty: (property: string) => `Ranger dans une liste\u00A0: ${property}`,
    moved: (name: string) => `Rangé dans «\u00A0${name}\u00A0».`,
    unfiled: "Retiré de sa liste.",
    moveError: "Le bien n'a pas pu être rangé. Réessayez.",
    moveMissing: "Ce favori ou cette liste n'existe plus. Actualisez la page.",
    emptyListTitle: "Cette liste est vide",
    emptyListText:
      "Rangez-y un bien depuis «\u00A0Tous\u00A0», avec le menu «\u00A0Liste\u00A0» sous chaque bien.",
    emptyNoneTitle: "Tous vos favoris sont rangés",
    emptyNoneText: "Chacun de vos favoris est dans une liste.",
    seeAll: "Voir tous mes favoris",
  },
} as const;
