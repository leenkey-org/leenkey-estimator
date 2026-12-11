import "server-only";
import type { TextCall } from "@/core/ai/generate";
import { mockAnswer } from "@/leenkey/ai/mock";
import type { DocumentType } from "@/lib/config/documents";
import {
  readCheckedFacts,
  readPublicFacts,
  type DocumentAnalysis,
  type DocumentQuality,
} from "@/lib/validations/document-analysis";
import type { QuickRead } from "@/lib/validations/document-quick-read";

// The analysis of the end-to-end tests (AI_MOCK=1, L3-05): the same analysis
// for the same type and title, no call to the API, the file not read. The
// title of the document plays the scenarios: « illisible », « incomplet »,
// « mauvais type » give a document to check; « ancien » a document dated
// 2012 (« À actualiser » for a type that ages). The values read agree with
// LK-0001 of seller_a (a flat of 68 m², DPE D / D, 215 kWh and 40 kg, 210 €
// of charges a month, 1 150 € of property tax); a title with « ecart » gives
// values that differ from it (« Détection des incohérences », DECISIONS.md
// 2026-12-06).

const plain = (value: string) =>
  value.toLocaleLowerCase("fr-FR").normalize("NFD").replace(/[̀-ͯ]/g, "");

function mockQuality(title: string): DocumentQuality {
  const words = plain(title);
  if (words.includes("illisible")) return "illegible";
  if (words.includes("incomplet")) return "incomplete";
  if (words.includes("mauvais type")) return "wrong_type";
  return "ok";
}

const NOTES: Record<Exclude<DocumentQuality, "ok">, string> = {
  illegible: "Le fichier de test est illisible.",
  incomplete: "Le fichier de test semble incomplet.",
  wrong_type: "Le fichier de test ne correspond pas au type annoncé.",
};

/** A value for every public fact: the model of the tests keeps those of the type. */
const MOCK_PUBLIC_FACTS = {
  amiante: "absence",
  plomb: "absence",
  termites: "absence",
  electricite: "anomalies",
  gaz: "sans_anomalie",
  assainissement: "sans_anomalie",
  surface_carrez: 66.5,
  travaux_votes: "oui",
  procedure_en_cours: "non",
  destination: "habitation",
  charges: { montant: 630, periode: "trimestre" },
  fonds_travaux: { montant: 60, periode: "trimestre" },
  taxe_fonciere: { montant: 1150, annee: 2025 },
} as const;

/** A value for every checked fact (never public): the model of the tests keeps those of the type. */
const MOCK_CHECKED_FACTS = {
  classe_energie: "D",
  classe_ges: "D",
  conso_kwh_m2: 215,
  emissions_kg_m2: 40,
  surface_m2: 68,
  nature: "vide",
  loyer_mensuel: 850,
  depot_garantie: 850,
  date_effet: "2024-09-01",
} as const;

/** The same, with values that differ from LK-0001 beyond every tolerance (a title with « ecart »). */
const MOCK_CHECKED_FACTS_APART = {
  classe_energie: "E",
  classe_ges: "E",
  conso_kwh_m2: 290,
  emissions_kg_m2: 60,
  surface_m2: 61,
  nature: "meuble",
  loyer_mensuel: 920,
  depot_garantie: 1840,
  date_effet: "2023-07-01",
} as const;

/** The public facts that differ too with « ecart » (the Carrez surface, the charges, the tax). */
const MOCK_PUBLIC_FACTS_APART = {
  surface_carrez: 61.2,
  charges: { montant: 900, periode: "trimestre" },
  taxe_fonciere: { montant: 1480, annee: 2025 },
} as const;

/** The analysis the model of the tests writes for a document. */
export function mockAnalysis(type: DocumentType, title: string): DocumentAnalysis {
  const quality = mockQuality(title);
  const apart = plain(title).includes("ecart");
  const checked =
    quality === "ok"
      ? readCheckedFacts(type, apart ? MOCK_CHECKED_FACTS_APART : MOCK_CHECKED_FACTS)
      : {};
  return {
    type_detected: quality === "wrong_type" ? "autre" : type,
    date: plain(title).includes("ancien") ? "2012-01-10" : "2025-03-14",
    key_facts: [
      { label: "Document", value: `Document de test de type ${type}` },
      { label: "Conclusion", value: "Relevée par l'assistant de test" },
    ],
    points_of_attention:
      quality === "ok" ? [{ level: "info", text: "Point relevé par l'assistant de test." }] : [],
    summary_seller: `Résumé de l'assistant de test pour le vendeur (${type}).`,
    summary_buyer: `Résumé de l'assistant de test pour l'acquéreur (${type}).`,
    public_facts:
      quality === "ok"
        ? readPublicFacts(type, {
            ...MOCK_PUBLIC_FACTS,
            ...(apart ? MOCK_PUBLIC_FACTS_APART : {}),
            // A title with « litige »: minutes that mention a dispute (DECISIONS.md 2026-12-04).
            procedure_en_cours: plain(title).includes("litige") ? "oui" : "non",
          })
        : {},
    ...(Object.keys(checked).length > 0 ? { checked_facts: checked } : {}),
    quality,
    quality_note: quality === "ok" ? null : NOTES[quality],
  };
}

/** The model of the tests for one document: its analysis, as the JSON the real one writes. */
export function mockDocumentAnalysis(document: { type: DocumentType; title: string }): TextCall {
  return async () => mockAnswer(JSON.stringify(mockAnalysis(document.type, document.title)));
}

/**
 * The quick read the model of the tests writes (DECISIONS.md 2026-12-10):
 * the type, the date and the quality its full analysis would give, the end
 * of validity of a DPE (10 years), nothing else.
 */
export function mockQuickRead(type: DocumentType, title: string): QuickRead {
  const { type_detected, date, quality, quality_note } = mockAnalysis(type, title);
  return {
    type_detected,
    date,
    valid_until:
      quality === "ok" && type === "dpe" && date
        ? `${Number(date.slice(0, 4)) + 10}${date.slice(4)}`
        : null,
    quality,
    quality_note,
  };
}

/** The model of the tests for the quick read of one document, as the JSON the real one writes. */
export function mockDocumentQuickRead(document: { type: DocumentType; title: string }): TextCall {
  return async () => mockAnswer(JSON.stringify(mockQuickRead(document.type, document.title)));
}
