// Texts of the interface, part « dpe » (CLAUDE.md section 9; lib/i18n/fr.ts gathers them).

export const frDpe = {
  label: "DPE",
  // The two scales of a listing (EnergyScales; DECISIONS.md 2026-12-20).
  scales: {
    energyTitle: "Diagnostic de performance énergétique (DPE)",
    gesTitle: "Émissions de gaz à effet de serre (GES)",
    // What a screen reader says of a scale: the letter, never the colour alone.
    energyAlt: (letter: string) => `Classe énergie ${letter} sur une échelle de A à G`,
    gesAlt: (letter: string) => `Classe climat ${letter} sur une échelle de A à G`,
    notProvided: "Non renseigné",
  },
} as const;
