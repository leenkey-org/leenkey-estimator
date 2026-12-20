import { DPE_CLASSES, type DpeClass } from "./dpe-badge";
import { frDpe } from "@/lib/i18n/sections/dpe";
import { cn } from "@/lib/utils";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { dpe: frDpe } as const;

const t = fr.dpe.scales;

// docs/DESIGN.md 2.1: the colours of the official labels, one background and
// one text token per class (the letter reaches 4.5:1 on each).
const energyTone: Record<DpeClass, string> = {
  A: "bg-lk-energy-a-bg text-lk-energy-a-fg",
  B: "bg-lk-energy-b-bg text-lk-energy-b-fg",
  C: "bg-lk-energy-c-bg text-lk-energy-c-fg",
  D: "bg-lk-energy-d-bg text-lk-energy-d-fg",
  E: "bg-lk-energy-e-bg text-lk-energy-e-fg",
  F: "bg-lk-energy-f-bg text-lk-energy-f-fg",
  G: "bg-lk-energy-g-bg text-lk-energy-g-fg",
};

const gesTone: Record<DpeClass, string> = {
  A: "bg-lk-ges-a-bg text-lk-ges-a-fg",
  B: "bg-lk-ges-b-bg text-lk-ges-b-fg",
  C: "bg-lk-ges-c-bg text-lk-ges-c-fg",
  D: "bg-lk-ges-d-bg text-lk-ges-d-fg",
  E: "bg-lk-ges-e-bg text-lk-ges-e-fg",
  F: "bg-lk-ges-f-bg text-lk-ges-f-fg",
  G: "bg-lk-ges-g-bg text-lk-ges-g-fg",
};

/**
 * One scale from A to G: seven segments in the colours of the label, thin
 * bars with their letter under them, the class of the property a taller and
 * wider block that carries its letter. Read as one image (« Classe énergie D
 * sur une échelle de A à G »); the figure of the label under it, as text.
 */
function Scale({
  title,
  value,
  alt,
  tones,
  figure,
}: {
  title: string;
  value: DpeClass | null;
  alt: (letter: string) => string;
  tones: Record<DpeClass, string>;
  figure?: string | null;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <p className="text-lk-compact font-semibold text-lk-ink">{title}</p>
      {value ? (
        <div role="img" aria-label={alt(value)} className="flex items-end gap-1">
          {DPE_CLASSES.map((letter) =>
            letter === value ? (
              <span
                key={letter}
                data-active="true"
                className={cn(
                  "flex h-12 min-w-0 flex-[1.75] items-center justify-center rounded-lk-sm text-lk-title font-bold",
                  tones[letter],
                )}
              >
                {letter}
              </span>
            ) : (
              <span key={letter} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                <span className={cn("h-2.5 w-full rounded-full", tones[letter])} />
                <span className="text-lk-micro leading-4 font-semibold text-lk-ink-3">
                  {letter}
                </span>
              </span>
            ),
          )}
        </div>
      ) : null}
      {/* The class unknown and no figure: said, never a scale without a class. */}
      {figure ? (
        <p className="tabular text-lk-compact font-semibold text-lk-ink">{figure}</p>
      ) : value ? null : (
        <p className="text-lk-compact text-lk-ink-3">{t.notProvided}</p>
      )}
    </div>
  );
}

export type EnergyScalesProps = {
  /** Energy class of the DPE; null when the listing does not give it. */
  dpe: DpeClass | null;
  /** Climate class (GES) of the DPE. */
  ges: DpeClass | null;
  /** « 182 kWh/m²/an », when the DPE gives it and its rule makes it public. */
  energyFigure?: string | null;
  /** « 38 kg CO₂/m²/an », under the same conditions. */
  gesFigure?: string | null;
  className?: string;
};

/**
 * The two scales of the DPE of a listing (DECISIONS.md 2026-12-20; docs/
 * DESIGN.md 10.2): energy and climate, side by side from 768 px. Nothing
 * without any class nor figure (a property not subject to the DPE, land).
 */
export function EnergyScales({ dpe, ges, energyFigure, gesFigure, className }: EnergyScalesProps) {
  if (!dpe && !ges && !energyFigure && !gesFigure) return null;
  return (
    <div className={cn("grid gap-6 md:grid-cols-2 md:gap-10", className)}>
      <Scale
        title={t.energyTitle}
        value={dpe}
        alt={t.energyAlt}
        tones={energyTone}
        figure={energyFigure}
      />
      <Scale title={t.gesTitle} value={ges} alt={t.gesAlt} tones={gesTone} figure={gesFigure} />
    </div>
  );
}
