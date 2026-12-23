import Link from "next/link";
import { Sparkles } from "lucide-react";
import { buttonVariants } from "@/components/shared/button";
import { InlineAlert } from "@/components/shared/inline-alert";
import { ROUTES } from "@/leenkey/navigation/spaces";
import type { DocumentType } from "@/lib/config/documents";
import { formatDay } from "@/lib/format";
import { frSaleFile } from "@/lib/i18n/sections/saleFile";
import { cn } from "@/lib/utils";
import type { QuickRead } from "@/lib/validations/document-quick-read";
import {
  publicFactLines,
  type BuyerSummary,
  type PublicFactLine,
  type SellerAnalysis,
} from "../analysis-view";
import type { PublicDocumentFacts as PublicFacts } from "../public-facts";
import { PublicFactsButton, RetryAnalysisButton } from "./analysis-controls";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { saleFile: frSaleFile } as const;

const t = fr.saleFile.analysis;

// The reading aid of a document (L3-05, SPEC-V2 15) as its seller, a buyer
// it is shared with and the visitors of the listing read it. Plain text
// only: what the assistant wrote is never rendered as markup. The permanent
// mention stays under every summary.

const box = "flex flex-col gap-2.5 rounded-lk-md border border-lk-line px-3.5 py-3";
const caption = "text-lk-caption text-pretty text-lk-ink-3";

function Mention() {
  return <p className={caption}>{t.mention}</p>;
}

function Heading() {
  return (
    <p className="flex items-center gap-1.5 text-lk-secondary font-semibold text-lk-ink">
      <Sparkles aria-hidden="true" className="size-4 shrink-0 text-lk-blue" />
      {t.title}
    </p>
  );
}

/** The facts and the points read in a document, the same for its seller and for a buyer. */
function Findings({
  date,
  summary,
  keyFacts,
  points,
}: {
  date: string | null;
  summary: string;
  keyFacts: readonly { label: string; value: string }[];
  points: readonly { level: "info" | "attention"; text: string }[];
}) {
  return (
    <>
      {date ? <p className={caption}>{t.documentDate(formatDay(date))}</p> : null}
      <p className="text-lk-secondary text-pretty text-lk-ink-2">{summary}</p>
      {keyFacts.length > 0 || points.length > 0 ? (
        // The synthesis is what is read; the detail stays at hand (Cédric, 2026-12-06).
        <details className="group">
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-lk-caption font-semibold text-lk-blue-dark underline-offset-4 hover:underline">
            {t.details}
          </summary>
          <div className="flex flex-col gap-2 pb-1">
            {keyFacts.length > 0 ? (
              <div className="flex flex-col gap-1">
                <p className="text-lk-caption font-semibold text-lk-ink">{t.facts}</p>
                <dl className="flex flex-col gap-1 text-lk-caption">
                  {keyFacts.map((fact, index) => (
                    <div key={index} className="flex flex-col sm:flex-row sm:gap-2">
                      <dt className="shrink-0 text-lk-ink-3 sm:w-2/5">{fact.label}</dt>
                      <dd className="min-w-0 text-lk-ink">{fact.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : null}
            {points.length > 0 ? (
              <div className="flex flex-col gap-1">
                <p className="text-lk-caption font-semibold text-lk-ink">{t.points}</p>
                <ul className="flex flex-col gap-1 text-lk-caption text-lk-ink-2">
                  {points.map((point, index) => (
                    <li key={index}>
                      <span
                        className={cn(
                          "font-semibold",
                          point.level === "attention" ? "text-lk-warning-fg" : "text-lk-ink",
                        )}
                      >
                        {t.levels[point.level]} :
                      </span>{" "}
                      {point.text}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </details>
      ) : null}
    </>
  );
}

function FactLines({ lines }: { lines: readonly PublicFactLine[] }) {
  return (
    <dl className="flex flex-col gap-1 text-lk-caption">
      {lines.map((line) => (
        <div key={line.key} className="flex flex-col sm:flex-row sm:gap-2">
          <dt className="shrink-0 text-lk-ink-3 sm:w-2/5">{line.label}</dt>
          <dd className="min-w-0 text-lk-ink">{line.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A document « à vérifier », read by the full analysis or by the quick read. */
function QualityAlert({
  read,
  type,
}: {
  read: Pick<QuickRead, "quality" | "quality_note" | "type_detected">;
  type: DocumentType;
}) {
  if (read.quality === "ok") return null;
  return (
    <InlineAlert tone="warning" live={false}>
      {read.quality === "wrong_type"
        ? t.quality.wrong_type(fr.saleFile.types[type])
        : t.quality[read.quality]}{" "}
      {read.quality_note ? `${read.quality_note} ` : null}
      {read.quality === "wrong_type" && read.type_detected === "ddt" && type !== "ddt"
        ? t.quality.ddtHint
        : t.quality.help}
    </InlineAlert>
  );
}

/**
 * The quick read of a document (DECISIONS.md 2026-12-10): its type, its
 * date, its validity when it writes one; the full analysis included with
 * the paid plans (the example, once on the tab: AnalysisExample), or on its
 * way after an upgrade. In the mobile application, neither that sentence nor
 * the example: no plan is proposed there (DECISIONS.md 2026-12-23).
 */
function QuickReadBox({
  read,
  type,
  upgrading,
  inApp,
}: {
  read: QuickRead;
  type: DocumentType;
  upgrading: boolean;
  inApp: boolean;
}) {
  const facts = [
    read.type_detected !== type && read.type_detected !== "autre"
      ? t.quick.type(fr.saleFile.types[read.type_detected])
      : null,
    read.date ? t.documentDate(formatDay(read.date)) : null,
    read.valid_until ? t.quick.validUntil(formatDay(read.valid_until)) : null,
  ].filter((fact) => fact !== null);
  return (
    <div className={box}>
      <QualityAlert read={read} type={type} />
      <p className="flex items-center gap-1.5 text-lk-secondary font-semibold text-lk-ink">
        <Sparkles aria-hidden="true" className="size-4 shrink-0 text-lk-blue" />
        {t.quick.title}
      </p>
      <p className={caption}>{t.quick.intro}</p>
      {facts.length > 0 ? (
        <ul className="flex flex-col gap-0.5 text-lk-caption text-lk-ink-2">
          {facts.map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
      ) : null}
      {upgrading ? (
        <p className={caption}>{t.quick.upgrading}</p>
      ) : inApp ? null : (
        <p className={caption}>
          {t.quick.included}{" "}
          <a
            href={`#${EXAMPLE_ID}`}
            className="font-semibold text-lk-blue-dark underline-offset-4 hover:underline"
          >
            {t.quick.seeExample}
          </a>
        </p>
      )}
      <Mention />
    </div>
  );
}

/** The anchor of the example on the tab. */
export const EXAMPLE_ID = "exemple-analyse";

/**
 * Where a property without the full analysis would read it (Cédric,
 * 2026-12-10): a static example for a fictitious DPE, labelled « Exemple »,
 * its detail partly blurred, with the plans that include the analysis and
 * the way to choose one. Never a document of the seller, never their data.
 */
export function AnalysisExample({ propertyId }: { propertyId: string }) {
  const example = t.example;
  return (
    <section
      id={EXAMPLE_ID}
      aria-labelledby="exemple-analyse-titre"
      className="flex scroll-mt-24 flex-col gap-3 rounded-lk-md border border-dashed border-lk-line bg-lk-surface px-4 py-4"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-lk-stone-2 px-2.5 py-1 text-lk-micro font-semibold text-lk-ink">
          {example.badge}
        </span>
        <h3 id="exemple-analyse-titre" className="text-lk-secondary font-semibold text-lk-ink">
          {example.title}
        </h3>
      </div>
      <p className={caption}>{example.intro}</p>
      <div className={box}>
        <Heading />
        <p className={caption}>{example.document}</p>
        <p className="text-lk-secondary text-pretty text-lk-ink-2">{example.summary}</p>
        <p className="sr-only">{example.blurred}</p>
        {/* The detail, blurred: it shows what an analysis holds, not what it says. */}
        <div
          aria-hidden="true"
          className="pointer-events-none flex flex-col gap-2 blur-[3px] select-none"
        >
          <dl className="flex flex-col gap-1 text-lk-caption">
            {example.facts.map((fact) => (
              <div key={fact.label} className="flex flex-col sm:flex-row sm:gap-2">
                <dt className="shrink-0 text-lk-ink-3 sm:w-2/5">{fact.label}</dt>
                <dd className="min-w-0 text-lk-ink">{fact.value}</dd>
              </div>
            ))}
          </dl>
          <ul className="flex flex-col gap-1 text-lk-caption text-lk-ink-2">
            {example.points.map((point) => (
              <li key={point.text}>
                <span className="font-semibold text-lk-ink">{t.levels[point.level]} :</span>{" "}
                {point.text}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-lk-secondary font-semibold text-lk-ink">{example.included}</p>
        <p className={caption}>{example.text}</p>
        <Link
          href={`${ROUTES.plan}?bien=${propertyId}`}
          className={cn(
            buttonVariants({ variant: "secondary", size: "sm" }),
            "inline-flex items-center justify-center self-start",
          )}
        >
          {example.action}
        </Link>
      </div>
    </section>
  );
}

/** Under a document of the seller: its analysis being written, written, or why there is none. */
export function SellerDocumentAnalysis({
  propertyId,
  document,
  inApp = false,
}: {
  propertyId: string;
  document: { id: string; type: DocumentType; title: string; analysis: SellerAnalysis | null };
  /** The page is shown in the mobile application: no plan proposed. */
  inApp?: boolean;
}) {
  const state = document.analysis;
  if (!state) return null;
  if (state.status === "pending") {
    // The page reads itself again while an analysis is being written (one
    // AnalysisRefresher for the whole tab); after a while, it says so plainly.
    return <p className={caption}>{state.delayed ? t.delayed : t.pending}</p>;
  }
  if (state.status === "done" && state.quick) {
    return (
      <QuickReadBox
        read={state.quick}
        type={document.type}
        upgrading={state.upgrading}
        inApp={inApp}
      />
    );
  }
  if (state.status === "failed" || !state.analysis) {
    return (
      <InlineAlert
        tone={state.error === "not_started" ? "info" : "warning"}
        live={false}
        action={
          state.retriesLeft > 0 ? (
            <RetryAnalysisButton
              propertyId={propertyId}
              documentId={document.id}
              title={document.title}
              first={state.error === "not_started"}
            />
          ) : null
        }
      >
        {t.failed[state.error ?? "unavailable"]}
      </InlineAlert>
    );
  }
  const { analysis } = state;
  const lines =
    analysis.quality === "ok" ? publicFactLines(document.type, analysis.public_facts) : [];
  return (
    <div className={box}>
      <QualityAlert read={analysis} type={document.type} />
      <Heading />
      <Findings
        date={analysis.date}
        summary={analysis.summary_seller}
        keyFacts={analysis.key_facts}
        points={analysis.points_of_attention}
      />
      <details className="text-lk-caption text-lk-ink-2">
        <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-lk-blue-dark underline-offset-4 hover:underline">
          {t.buyerSummary}
        </summary>
        <p className="text-pretty">{analysis.summary_buyer}</p>
      </details>
      {lines.length > 0 ? (
        <div className="flex flex-col gap-2 border-t border-lk-line pt-2.5">
          <p className="text-lk-caption font-semibold text-lk-ink">
            {state.publicFactsShown ? t.publicFacts.shown : t.publicFacts.title}
          </p>
          <FactLines lines={lines} />
          <p className={caption}>{t.publicFacts.help}</p>
          <PublicFactsButton
            propertyId={propertyId}
            documentId={document.id}
            title={document.title}
            shown={state.publicFactsShown}
          />
        </div>
      ) : null}
      <Mention />
    </div>
  );
}

/** Under a document shared with a buyer: the summary meant for them. */
export function BuyerDocumentSummary({ summary }: { summary: BuyerSummary }) {
  return (
    <div className={box}>
      <Heading />
      <Findings
        date={summary.date}
        summary={summary.summary}
        keyFacts={summary.keyFacts}
        points={summary.points}
      />
      <Mention />
    </div>
  );
}

/**
 * On the public page of a listing, in « Ce que vous savez avant de visiter »:
 * the facts its seller chose to show, by document. Nothing without a fact.
 */
export function PublicDocumentFacts({ groups }: { groups: readonly PublicFacts[] }) {
  if (groups.length === 0) return null;
  return (
    <div className="mt-6 flex flex-col gap-3">
      <h3 className="text-lk-body font-semibold text-lk-ink">{t.listing.title}</h3>
      <p className={caption}>{t.listing.intro}</p>
      <ul className="flex flex-col divide-y divide-lk-line overflow-hidden rounded-lk-md border border-lk-line">
        {groups.map((group, index) => (
          <li key={index} className="flex flex-col gap-1.5 px-3.5 py-3">
            <FactLines lines={group.lines} />
            <p className={caption}>{t.listing.source(fr.saleFile.types[group.type])}</p>
          </li>
        ))}
      </ul>
      <Mention />
    </div>
  );
}
