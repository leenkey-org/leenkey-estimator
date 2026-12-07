import { CalendarClock } from "lucide-react";
import type { DocumentType } from "@/lib/config/documents";
import { frSaleFile } from "@/lib/i18n/sections/saleFile";
import { cn } from "@/lib/utils";
import { refreshText, type RefreshItem } from "../freshness";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { saleFile: frSaleFile } as const;

const t = fr.saleFile.freshness;

type Props = {
  items: readonly RefreshItem[];
  /** The seller (tab « Documents »), or the team (back office, read only). */
  reader: "seller" | "team";
  /** « Déposer la pièce »: the upload form of the tab, its type chosen (seller only). */
  uploadHref?: ((type: DocumentType) => string) | null;
  className?: string;
};

/**
 * « Documents à actualiser ou à compléter » (avenant n° 2, DECISIONS.md
 * 2026-12-08): each document, why, and the piece to provide, with a link to
 * the upload form for the seller. The card of « Points à vérifier »
 * (DECISIONS.md 2026-12-06): the tint of an InlineAlert warning (docs/DESIGN.md
 * 10.8), a title and a list. Nothing when the list is empty. Never shown to a
 * buyer.
 */
export function RefreshList({ items, reader, uploadHref, className }: Props) {
  if (items.length === 0) return null;
  return (
    <section
      aria-labelledby={`refresh-${reader}`}
      className={cn(
        "flex items-start gap-2 rounded-lk-md bg-lk-warning-bg px-3 py-2.5 text-lk-secondary text-lk-warning-fg",
        className,
      )}
    >
      <CalendarClock aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <h3 id={`refresh-${reader}`} className="font-semibold">
          {t.title}
        </h3>
        <p className="text-pretty">{reader === "seller" ? t.intro : t.teamIntro}</p>
        <ul className="flex list-disc flex-col gap-2 pl-4">
          {items.map((item) => {
            const text = refreshText(item);
            const label = fr.saleFile.types[item.type];
            return (
              <li key={`${item.type}-${item.document?.id ?? "file"}`}>
                <div className="flex flex-col gap-0.5">
                  <span>
                    <strong className="font-semibold">{label}</strong>
                    {/* The minutes too few: the file, not one of them. */}
                    {item.document && item.reason !== "minutes_count" ? (
                      <> · «&nbsp;{item.document.title}&nbsp;»</>
                    ) : null}{" "}
                    : {text.state}
                  </span>
                  {text.why ? <span className="text-pretty">{text.why}</span> : null}
                  <span className="text-pretty">{text.piece}</span>
                  {reader === "seller" && uploadHref ? (
                    <a
                      href={uploadHref(item.type)}
                      aria-label={t.uploadAbout(label)}
                      className="inline-flex min-h-11 items-center self-start font-semibold underline underline-offset-2 hover:no-underline"
                    >
                      {t.upload}
                    </a>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
