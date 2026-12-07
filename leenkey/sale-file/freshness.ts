import {
  DIAGNOSTIC_TYPES,
  FRESHNESS_RULES,
  REFRESH_SOON_DAYS,
  REFRESH_SOON_MIN_MONTHS,
  type DocumentType,
} from "@/lib/config/documents";
import { formatDay } from "@/lib/format";
import { frSaleFile } from "@/lib/i18n/sections/saleFile";
import { Constants } from "@/types/database";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { saleFile: frSaleFile } as const;

const t = fr.saleFile.freshness;

// « Documents périmés ou incomplets » (avenant n° 2, DECISIONS.md
// 2026-12-08), pure and unit-tested: for a line of the sale file, whether
// its document is « À actualiser » (its end passed), « À actualiser
// bientôt » (its end within 30 days), or the file « incomplet » (the minutes
// of the general meetings), from the date the analysis read in its
// documents and the validity of its type (diagnostic_rules.validity_months,
// set by the team), else the rules of lib/config/documents.ts
// (FRESHNESS_RULES). The end is computed once here and shown on the line
// (« valable jusqu'au … »). Then the one list « Documents à actualiser ou à
// compléter » (tab « Documents », dashboard, back office, the seller's
// assistant; never a buyer), and which notices to send the seller (the
// daily task document-freshness): once per document and per event, once
// per file that becomes incomplete. A help only: Leenkey never says a
// document is valid or not.

export type FreshnessState = "expired" | "soon" | "incomplete";

/**
 * Why: the validity of its type (`validity`), the tax notice of a later year
 * expected (`tax_notice`), older than the months of its rule (`months`), the
 * minutes too few (`minutes_count`) or the last one too old (`minutes_age`).
 */
export type FreshnessReason =
  | "validity"
  | "tax_notice"
  | "months"
  | "minutes_count"
  | "minutes_age";

export type LineFreshness = {
  state: FreshnessState;
  reason: FreshnessReason;
  /** The document it is about: the most recent dated of the line (else its last filed). */
  document: { id: string; title: string } | null;
  /** The date read in that document (YYYY-MM-DD); null when none was read. */
  date: string | null;
  /** The last day it is taken as current (YYYY-MM-DD); null for minutes too few. */
  validUntil: string | null;
  /** The months behind `validUntil`; null for the tax notice and minutes too few. */
  months: number | null;
  /** The tax notice expected now (its year), for `tax_notice`. */
  noticeYear: number | null;
  /** The documents of the line filed, and how many are asked (the minutes). */
  filed: number;
  expected: number | null;
};

/** A document of a line, as the checklist has it. */
export type FreshnessDocument = {
  id: string;
  title: string;
  createdAt: string;
  /** The date the analysis read in it (quality « ok »), YYYY-MM-DD. */
  documentDate?: string | null;
};

const DAY_MS = 86_400_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const isDay = (value: string | null | undefined): value is string =>
  typeof value === "string" && DAY.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

/** The day of `now` in Paris (YYYY-MM-DD): a document ends at a day, wherever its reader is. */
export function parisDay(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(now);
}

const utc = (day: string) => new Date(`${day}T00:00:00Z`);
const dayOf = (date: Date) => date.toISOString().slice(0, 10);

/**
 * The last day a document dated `date` is taken as current for `months`
 * months (the day before the same day `months` later: a DPE of 21 November
 * 2016 for 120 months, until 20 November 2026); null without a date.
 */
export function validUntil(date: string | null, months: number): string | null {
  if (!isDay(date)) return null;
  const end = utc(date);
  end.setUTCMonth(end.getUTCMonth() + months);
  return dayOf(new Date(end.getTime() - DAY_MS));
}

/** Days from `from` to `to` (YYYY-MM-DD), negative when `to` is before. */
export function daysBetween(from: string, to: string): number {
  return Math.round((utc(to).getTime() - utc(from).getTime()) / DAY_MS);
}

/**
 * The year of the property tax notice expected on `today` (YYYY-MM-DD): the
 * notice of year N is expected from 1 October of N; before, N - 1 is current.
 */
export function taxNoticeYear(today: string, from = { month: 10, day: 1 }): number {
  const year = Number(today.slice(0, 4));
  const start = `${year}-${String(from.month).padStart(2, "0")}-${String(from.day).padStart(2, "0")}`;
  return today >= start ? year : year - 1;
}

/** The last day of the tax notice of `year`: the day before the next one is expected. */
function taxNoticeUntil(year: number, from: { month: number; day: number }): string {
  const next = `${year + 1}-${String(from.month).padStart(2, "0")}-${String(from.day).padStart(2, "0")}`;
  return dayOf(new Date(utc(next).getTime() - DAY_MS));
}

/** The most recent document of a line: by the date read, then by its filing. */
function latestOf(documents: readonly FreshnessDocument[]): FreshnessDocument | null {
  const key = (document: FreshnessDocument) =>
    `${isDay(document.documentDate) ? document.documentDate : "0000-00-00"}|${document.createdAt}`;
  return [...documents].sort((a, b) => key(b).localeCompare(key(a)))[0] ?? null;
}

/** The end passed, or within the days of « bientôt » (when `soonAllowed`). */
function endState(today: string, until: string, soonAllowed: boolean): "expired" | "soon" | null {
  if (today > until) return "expired";
  return soonAllowed && daysBetween(today, until) < REFRESH_SOON_DAYS ? "soon" : null;
}

/**
 * The freshness of a line of the sale file on `today` (YYYY-MM-DD, Paris),
 * null when nothing is to say: no document, no date read, a type that does
 * not age, a recent document. `validityMonths` is the validity the rules of
 * the team give the type; `required`, whether the line is asked of the
 * property (the minutes are counted only then).
 */
export function lineFreshness(
  line: {
    type: DocumentType;
    documents: readonly FreshnessDocument[];
    validityMonths: number | null;
    required: boolean;
  },
  today: string,
): LineFreshness | null {
  const { type, documents, validityMonths, required } = line;
  if (documents.length === 0) return null;
  const rule = FRESHNESS_RULES[type];
  const latest = latestOf(documents);
  const dated = latest && isDay(latest.documentDate) ? latest : null;
  const base = {
    document: latest ? { id: latest.id, title: latest.title } : null,
    date: dated?.documentDate ?? null,
    noticeYear: null,
    filed: documents.length,
    expected: rule?.kind === "minutes" ? rule.count : null,
  };

  // The minutes of the last general meetings: too few is incomplete, dated or not.
  if (rule?.kind === "minutes" && required && documents.length < rule.count) {
    return {
      ...base,
      state: "incomplete",
      reason: "minutes_count",
      validUntil: null,
      months: null,
    };
  }
  if (!dated?.documentDate) return null;
  const date = dated.documentDate;

  // The validity the team gives the type wins over the rules of the code.
  if (validityMonths !== null) {
    const until = validUntil(date, validityMonths);
    const state = until && endState(today, until, validityMonths >= REFRESH_SOON_MIN_MONTHS);
    return until && state
      ? { ...base, state, reason: "validity", validUntil: until, months: validityMonths }
      : null;
  }
  switch (rule?.kind) {
    case "tax_notice": {
      const year = Number(date.slice(0, 4));
      const until = taxNoticeUntil(year, rule);
      const state = endState(today, until, true);
      return state
        ? {
            ...base,
            state,
            reason: "tax_notice",
            validUntil: until,
            months: null,
            noticeYear: state === "expired" ? taxNoticeYear(today, rule) : year + 1,
          }
        : null;
    }
    case "months": {
      const until = validUntil(date, rule.months);
      const state = until && endState(today, until, rule.months >= REFRESH_SOON_MIN_MONTHS);
      return until && state
        ? { ...base, state, reason: "months", validUntil: until, months: rule.months }
        : null;
    }
    case "minutes": {
      if (!required) return null;
      const until = validUntil(date, rule.months);
      return until && today > until
        ? {
            ...base,
            state: "incomplete",
            reason: "minutes_age",
            validUntil: until,
            months: rule.months,
          }
        : null;
    }
    default:
      return null;
  }
}

/** A line of « Documents à actualiser ou à compléter ». */
export type RefreshItem = LineFreshness & { type: DocumentType };

const STATE_ORDER: Record<FreshnessState, number> = { expired: 0, incomplete: 0, soon: 1 };

/**
 * The list « Documents à actualiser ou à compléter » from the lines of a
 * checklist: what is to do now (expired, incomplete) first, then what is to
 * do soon, each in the order of the checklist.
 */
export function refreshList(
  lines: readonly { type: DocumentType; freshness: LineFreshness | null }[],
): RefreshItem[] {
  return lines
    .flatMap((line) => (line.freshness ? [{ ...line.freshness, type: line.type }] : []))
    .map((item, index) => ({ item, index }))
    .sort((a, b) => STATE_ORDER[a.item.state] - STATE_ORDER[b.item.state] || a.index - b.index)
    .map(({ item }) => item);
}

/** « N documents à actualiser »: what is to do now (not what is to do soon). */
export function refreshCount(items: readonly RefreshItem[]): number {
  return items.filter((item) => item.state !== "soon").length;
}

/** Who issues a new one: the diagnostician, the managing agent, else the notary (the tax office for the tax). */
export type RefreshSource = "diagnostiqueur" | "syndic" | "notaire" | "impots";

export function refreshSource(type: DocumentType): RefreshSource {
  if (DIAGNOSTIC_TYPES.includes(type)) return "diagnostiqueur";
  if (type === "taxe_fonciere") return "impots";
  if (
    [
      "pre_etat_date",
      "etat_date",
      "pv_ag",
      "appel_charges",
      "fiche_synthetique",
      "carnet_entretien",
      "reglement_copro",
      "plan_pluriannuel_travaux",
    ].includes(type)
  ) {
    return "syndic";
  }
  return "notaire";
}

/** A line of the list in words: its state, why, and the piece to provide. */
export function refreshText(item: LineFreshness & { type: DocumentType }): {
  state: string;
  why: string | null;
  piece: string;
} {
  const age = fr.saleFile.analysis.refresh.age;
  const date = item.date ? formatDay(item.date) : null;
  const until = item.validUntil ? formatDay(item.validUntil) : null;
  const source = t.sources[refreshSource(item.type)];
  let why: string | null = null;
  let piece: string = t.pieces.update;
  switch (item.reason) {
    case "validity":
    case "months":
      why =
        date && until && item.months !== null ? t.validity(date, until, age(item.months)) : null;
      piece = item.type === "appel_charges" ? t.pieces.appel_charges : t.pieces.update;
      break;
    case "tax_notice":
      why =
        date && until && item.noticeYear !== null
          ? t.taxNotice(date, until, item.noticeYear)
          : null;
      piece = item.noticeYear !== null ? t.pieces.taxNotice(item.noticeYear) : t.pieces.update;
      break;
    case "minutes_count":
      why = t.minutesCount(item.filed, item.expected ?? item.filed);
      piece = t.pieces.minutesCount(item.expected ?? item.filed);
      break;
    case "minutes_age":
      why = date && item.months !== null ? t.minutesAge(date, age(item.months)) : null;
      piece = t.pieces.minutesAge;
      break;
  }
  return { state: t.states[item.state], why, piece: t.piece(`${piece}, ${source}`) };
}

// ---------------------------------------------------------------------------
// The notices to the seller (the daily task document-freshness)
// ---------------------------------------------------------------------------

export type FreshnessEvent = "expiring" | "expired" | "incomplete";

/**
 * A notice: about a document (expiring, expired), or about the file of a
 * property for a type (incomplete, `documentId` null).
 */
export type FreshnessNotice = {
  propertyId: string;
  documentId: string | null;
  documentType: DocumentType;
  event: FreshnessEvent;
};

/** What a notice is told once for. */
export function noticeKey(notice: FreshnessNotice): string {
  return notice.event === "incomplete"
    ? `${notice.propertyId}|${notice.documentType}|incomplete`
    : `${notice.documentId}|${notice.event}`;
}

/**
 * The notices a list calls for: a document expired, a document within 30
 * days of its end (only « bientôt » when its validity is of 3 months at
 * least: lineFreshness), a file incomplete by its minutes.
 */
export function wantedNotices(
  propertyId: string,
  items: readonly RefreshItem[],
): FreshnessNotice[] {
  return items.flatMap((item): FreshnessNotice[] => {
    if (item.state === "incomplete") {
      return [{ propertyId, documentId: null, documentType: item.type, event: "incomplete" }];
    }
    if (!item.document) return [];
    return [
      {
        propertyId,
        documentId: item.document.id,
        documentType: item.type,
        event: item.state === "expired" ? "expired" : "expiring",
      },
    ];
  });
}

/**
 * What to do with the notices already sent (`sent`, of the properties read
 * in this run): send those wanted and never sent; forget a file incomplete
 * that no longer is, so that it is told again if it becomes so again. A
 * document is told once per event, ever.
 */
export function planNotices(
  wanted: readonly FreshnessNotice[],
  sent: readonly FreshnessNotice[],
): { send: FreshnessNotice[]; clear: FreshnessNotice[] } {
  const sentKeys = new Set(sent.map(noticeKey));
  const wantedKeys = new Set(wanted.map(noticeKey));
  const seen = new Set<string>();
  const send = wanted.filter((notice) => {
    const key = noticeKey(notice);
    if (sentKeys.has(key) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const clear = sent.filter(
    (notice) => notice.event === "incomplete" && !wantedKeys.has(noticeKey(notice)),
  );
  return { send, clear };
}

const REASONS: readonly FreshnessReason[] = [
  "validity",
  "tax_notice",
  "months",
  "minutes_count",
  "minutes_age",
];
const STATES_OF_EVENTS: Record<FreshnessEvent, FreshnessState> = {
  expired: "expired",
  expiring: "soon",
  incomplete: "incomplete",
};

const isDocumentType = (value: unknown): value is DocumentType =>
  typeof value === "string" &&
  Constants.public.Enums.document_type.some((candidate) => candidate === value);
const dayOrNull = (value: unknown) => (typeof value === "string" && isDay(value) ? value : null);
const integerOrNull = (value: unknown, max: number) =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= max ? value : null;

/**
 * A line of the list from the facts a notice carries (its notification, its
 * email), checked again: null when they are not those of a notice.
 */
export function refreshItemOfFacts(data: Record<string, unknown>): RefreshItem | null {
  const type = data.document_type;
  const reason = REASONS.find((candidate) => candidate === data.reason);
  const event = (["expired", "expiring", "incomplete"] as const).find(
    (candidate) => candidate === data.event,
  );
  if (!isDocumentType(type) || !reason || !event) return null;
  const id = typeof data.document_id === "string" ? data.document_id : null;
  const title = typeof data.document_title === "string" ? data.document_title : null;
  return {
    type,
    state: STATES_OF_EVENTS[event],
    reason,
    document: id && title ? { id, title } : null,
    date: dayOrNull(data.date),
    validUntil: dayOrNull(data.valid_until),
    months: integerOrNull(data.months, 1200),
    noticeYear: integerOrNull(data.notice_year, 9999),
    filed: integerOrNull(data.filed, 1000) ?? 0,
    expected: integerOrNull(data.expected, 1000),
  };
}
