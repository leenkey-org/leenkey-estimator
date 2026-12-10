import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export type PlanCardProps = {
  name: string;
  /** « 990 € » (formatPrice), « Gratuit », or « −14 010 € face à une agence ». */
  price: string;
  /** « TTC » after a paid price. */
  priceSuffix?: string;
  /** Under the head line: « Forfait fixe TTC · payé à la souscription ». */
  priceNote?: string;
  /** Short text of the plan (Cédric's texts, SPEC-V2 section 11 bis). */
  tagline?: string;
  /** First line of the list, in bold: « Tout Autonomie, plus : ». */
  featuresIntro?: string;
  /** Checked list of what the plan includes. */
  features?: readonly string[];
  /** After the list: « Le propriétaire continue de gérer sa vente… ». */
  featuresOutro?: string;
  /** Last line: « Sans engagement · sans carte bancaire ». */
  note?: string;
  /** Recommended plan: 2 px blue border and this badge over the top edge. */
  badge?: string;
  /** Full width action at the end. */
  action?: ReactNode;
  /** HTML level of the plan name, set by the page outline. */
  nameAs?: "h2" | "h3" | "h4";
  /**
   * large: the price in display size at the bottom of the card, above the
   * note, as the price cards of the V1 home page (#tarifs, L1-48); else on
   * the head line. A priceNote stays under the name (not used in large).
   */
  priceSize?: "default" | "large";
  /**
   * dark: the glass card of the V1 home page on its navy section (#tarifs,
   * L1-49), white text on white at 4.5 %, a white line at 10 %, 16 px
   * corners; else the white card.
   */
  tone?: "light" | "dark";
  className?: string;
};

/**
 * PlanCard (docs/DESIGN.md 10.4): white card, 1.5 px border, radius 6,
 * padding 16, gap 10. Head line: name 16 px 600, price 20 px 700 wide and
 * « TTC » 11 px (large: the price 36 px at the bottom, « TTC » 12 px);
 * tagline 13 px; checked list (Check 16 px blue, 13 px). The
 * recommended plan has a 2 px blue border and a blue badge over the top edge.
 * No shadow. Dark (home page, L1-49): the V1 glass card on navy.
 */
export function PlanCard({
  name,
  price,
  priceSuffix,
  priceNote,
  tagline,
  featuresIntro,
  features,
  featuresOutro,
  note,
  badge,
  action,
  nameAs: Name = "h3",
  priceSize = "default",
  tone = "light",
  className,
}: PlanCardProps) {
  const large = priceSize === "large";
  const dark = tone === "dark";
  // Text colours: white on navy (72 % for the secondary, 60 % for the notes).
  const ink = dark ? "text-white" : "text-lk-ink";
  const ink2 = dark ? "text-white/72" : "text-lk-ink-2";
  const muted = dark ? "text-white/60" : "text-lk-ink-2";
  const suffix = priceSuffix ? (
    <span
      className={cn(
        "ml-1 font-medium",
        dark ? "text-white/60" : "text-lk-ink-3",
        large ? "text-lk-caption" : "text-lk-micro",
      )}
    >
      {priceSuffix}
    </span>
  ) : null;
  return (
    <article
      className={cn(
        "relative flex flex-col gap-2.5",
        dark
          ? "rounded-lk-xl border border-white/10 bg-white/[0.045] px-6 py-7 lg:px-7 lg:py-8"
          : "rounded-lk-md bg-lk-surface p-4 lg:p-5",
        // The recommended plan keeps its frame on navy, in the light blue.
        dark
          ? badge && "border-2 border-lk-blue-light"
          : badge
            ? "border-2 border-lk-blue"
            : "border-[1.5px] border-lk-line",
        className,
      )}
    >
      {badge ? (
        <span className="lk-gradient absolute -top-3 left-4 rounded-full px-2.5 py-1 text-lk-micro font-semibold text-white">
          {badge}
        </span>
      ) : null}
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <Name className={cn("font-semibold", ink, dark ? "text-lk-h2" : "text-lk-h3")}>{name}</Name>
        {large ? null : (
          <p className={cn("whitespace-nowrap", ink)}>
            <span className="text-lk-h2 font-bold text-wide tabular-nums">{price}</span>
            {suffix}
          </p>
        )}
      </div>
      {priceNote ? <p className={cn("-mt-1 text-lk-caption", muted)}>{priceNote}</p> : null}
      {tagline ? (
        <p
          className={cn("text-lk-secondary text-pretty", dark ? "text-white/72" : "text-lk-ink-3")}
        >
          {tagline}
        </p>
      ) : null}
      {featuresIntro ? (
        <p className={cn("mt-1 text-lk-secondary font-semibold", ink)}>{featuresIntro}</p>
      ) : null}
      {features && features.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {features.map((feature) => (
            <li key={feature} className={cn("flex gap-2 text-lk-secondary", ink)}>
              <Check
                aria-hidden="true"
                className={cn(
                  "mt-0.5 size-4 shrink-0",
                  dark ? "text-lk-blue-light" : "text-lk-blue",
                )}
              />
              <span>{feature}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {featuresOutro ? (
        <p className={cn("text-lk-secondary text-pretty", ink2)}>{featuresOutro}</p>
      ) : null}
      {large ? (
        // At the bottom: the prices of cards side by side stay on one line.
        <div className={cn("mt-auto flex flex-col pt-3", dark ? "gap-3" : "gap-1")}>
          <p className={cn("whitespace-nowrap", ink)}>
            <span className="text-lk-display font-bold text-wide tabular-nums">{price}</span>
            {suffix}
          </p>
          {note ? <p className={cn("text-lk-caption", muted)}>{note}</p> : null}
        </div>
      ) : note ? (
        <p className={cn("mt-auto pt-1 text-lk-caption", muted)}>{note}</p>
      ) : null}
      {action ? (
        <div className={cn("flex flex-col pt-2", !note && !large && "mt-auto")}>{action}</div>
      ) : null}
    </article>
  );
}
