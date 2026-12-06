import { AlertTriangle } from "lucide-react";
import { frSaleFile } from "@/lib/i18n/sections/saleFile";
import { cn } from "@/lib/utils";
import { consistencySentence, type ConsistencyPoint } from "../consistency";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { saleFile: frSaleFile } as const;

const t = fr.saleFile.consistency;

type Props = {
  points: readonly ConsistencyPoint[];
  /** The seller (tab « Documents »), or the team (back office, read only). */
  reader: "seller" | "team";
  /** « Modifier ma réponse »: where the seller changes their characteristics and lease. */
  changeHref?: string | null;
  className?: string;
};

/**
 * « Points à vérifier » (DECISIONS.md 2026-12-06): what the seller declared
 * against what the assistant read in the documents, one line per point. The
 * tint of an InlineAlert warning (docs/DESIGN.md 10.8), as a card with a
 * title and a list: a point to check, never a fault. Nothing when there is
 * no point. Never shown to a buyer.
 */
export function ConsistencyPoints({ points, reader, changeHref, className }: Props) {
  if (points.length === 0) return null;
  return (
    <section
      aria-labelledby={`consistency-${reader}`}
      className={cn(
        "flex items-start gap-2 rounded-lk-md bg-lk-warning-bg px-3 py-2.5 text-lk-secondary text-lk-warning-fg",
        className,
      )}
    >
      <AlertTriangle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <h3 id={`consistency-${reader}`} className="font-semibold">
          {t.title}
        </h3>
        <p className="text-pretty">{reader === "seller" ? t.intro : t.teamIntro}</p>
        <ul className="flex list-disc flex-col gap-1.5 pl-4">
          {points.map((point) => (
            <li key={`${point.kind}-${point.documents.map((document) => document.id).join("-")}`}>
              <strong className="font-semibold">{point.field}</strong> :{" "}
              {consistencySentence(point, reader)}
            </li>
          ))}
        </ul>
        {reader === "seller" && changeHref ? (
          <a
            href={changeHref}
            className="inline-flex min-h-11 items-center self-start font-semibold underline underline-offset-2 hover:no-underline"
          >
            {t.change}
          </a>
        ) : null}
      </div>
    </section>
  );
}
