// Texts of the interface, part « replySources » (CLAUDE.md section 9; lib/i18n/fr.ts gathers them).
// The sources of a suggested reply (DECISIONS.md 2026-11-27, asked by
// Cédric): what the assistant calls each of them, written on the server
// (leenkey/ai/property-knowledge.ts). Apart from « assistant »: no screen
// imports these labels, the server sends the ones a reply uses.

export const frReplySources = {
  // What the model calls the declarations of the seller, and what the seller reads.
  declared: "Déclaration du vendeur (annonce)",
  declaredShown: "vos déclarations (annonce)",
  // A document of the sale file: its short name, agreed with « déposé le ».
  filed: {
    dpe: "DPE déposé le",
    amiante: "Diagnostic amiante déposé le",
    plomb: "Diagnostic plomb déposé le",
    electricite: "Diagnostic électricité déposé le",
    gaz: "Diagnostic gaz déposé le",
    termites: "État relatif aux termites déposé le",
    erp: "État des risques (ERP) déposé le",
    carrez: "Mesurage loi Carrez déposé le",
    assainissement: "Diagnostic assainissement déposé le",
    audit_energetique: "Audit énergétique déposé le",
    titre_propriete: "Titre de propriété déposé le",
    taxe_fonciere: "Avis de taxe foncière déposé le",
    certificat_urbanisme: "Certificat d'urbanisme ou bornage déposé le",
    pv_ag: "PV d'assemblée générale déposé le",
    reglement_copro: "Règlement de copropriété déposé le",
    appel_charges: "Appel de charges déposé le",
    carnet_entretien: "Carnet d'entretien déposé le",
    fiche_synthetique: "Fiche synthétique de copropriété déposée le",
    plan_pluriannuel_travaux: "Plan pluriannuel de travaux déposé le",
    pre_etat_date: "Pré-état daté déposé le",
    etat_date: "État daté déposé le",
    facture_travaux: "Factures de travaux déposées le",
    autre: "Document complémentaire déposé le",
    ddt: "Dossier de diagnostics (DDT) déposé le",
  },
  // The same when the day it was filed cannot be read.
  filedUndated: {
    dpe: "DPE déposé",
    amiante: "Diagnostic amiante déposé",
    plomb: "Diagnostic plomb déposé",
    electricite: "Diagnostic électricité déposé",
    gaz: "Diagnostic gaz déposé",
    termites: "État relatif aux termites déposé",
    erp: "État des risques (ERP) déposé",
    carrez: "Mesurage loi Carrez déposé",
    assainissement: "Diagnostic assainissement déposé",
    audit_energetique: "Audit énergétique déposé",
    titre_propriete: "Titre de propriété déposé",
    taxe_fonciere: "Avis de taxe foncière déposé",
    certificat_urbanisme: "Certificat d'urbanisme ou bornage déposé",
    pv_ag: "PV d'assemblée générale déposé",
    reglement_copro: "Règlement de copropriété déposé",
    appel_charges: "Appel de charges déposé",
    carnet_entretien: "Carnet d'entretien déposé",
    fiche_synthetique: "Fiche synthétique de copropriété déposée",
    plan_pluriannuel_travaux: "Plan pluriannuel de travaux déposé",
    pre_etat_date: "Pré-état daté déposé",
    etat_date: "État daté déposé",
    facture_travaux: "Factures de travaux déposées",
    autre: "Document complémentaire déposé",
    ddt: "Dossier de diagnostics (DDT) déposé",
  },
} as const;
