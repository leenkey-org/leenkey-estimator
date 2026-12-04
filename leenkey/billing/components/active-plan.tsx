import { BadgeCheck } from "lucide-react";
import { frBilling } from "@/lib/i18n/sections/billing";

// The texts this module shows (lib/i18n/sections, P-06).
const t = frBilling.activePlan;

// The plan in force for the property, at the top of « Ma formule » (Cédric,
// 2026-11-30: « rendre la formule actuellement active plus visible, avec sa
// date de fin de validité »; DECISIONS.md 2026-12-04). A paid plan says until
// when; the free plan has no end. The date is formatted by the page.
export function ActivePlan({
  name,
  endsOn,
  free,
}: {
  name: string;
  endsOn: string | null;
  free: boolean;
}) {
  const detail = endsOn ? t.until(endsOn) : free ? t.free : null;
  return (
    <section
      aria-labelledby="active-plan-title"
      className="flex items-center gap-4 rounded-lk-md border border-lk-blue-line bg-lk-blue-tint p-4 md:p-5"
    >
      <BadgeCheck aria-hidden="true" className="size-7 shrink-0 text-lk-blue" />
      <div className="flex min-w-0 flex-col gap-0.5">
        <p id="active-plan-title" className="text-lk-caption font-semibold text-lk-ink-3">
          {t.label}
        </p>
        <p className="text-lk-h2 font-bold text-wide text-lk-ink">{name}</p>
        {detail ? <p className="text-lk-secondary text-lk-ink-2">{detail}</p> : null}
      </div>
    </section>
  );
}
