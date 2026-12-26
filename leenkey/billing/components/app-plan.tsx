import { Check } from "lucide-react";
import type { PlanView } from "@/core/billing/plan-text";
import { frBilling } from "@/lib/i18n/sections/billing";

// The texts this module shows (lib/i18n/sections, P-06).
const t = frBilling.inApp;

/**
 * The plans page in the mobile application (DECISIONS.md 2026-12-23), under
 * the plan in force: what that plan includes and since when it runs; then
 * one sentence, without a link nor a call to action, in place of the plans
 * to choose. Never the price of a plan not bought, never an order: a plan is
 * bought on the website (App Store Review Guidelines 3.1.1 and 3.1.3, Google
 * Play Payments policy).
 */
export function AppPlan({
  plan,
  activeNote,
}: {
  /** The plan in force, as the plans table describes it; null when the property is sold. */
  plan: Pick<PlanView, "intro" | "features" | "outro"> | null;
  /** « Active depuis le 3 nov., jusqu'au 3 nov. 2027. » for a paid plan. */
  activeNote: string | null;
}) {
  return (
    <div className="flex flex-col gap-6">
      {plan && plan.features.length > 0 ? (
        <section aria-labelledby="formule-contenu" className="flex flex-col gap-2">
          <h2 id="formule-contenu" className="text-lk-label font-semibold text-lk-ink">
            {t.includes}
          </h2>
          {activeNote ? <p className="text-lk-caption text-lk-ink-3">{activeNote}</p> : null}
          {plan.intro ? <p className="text-lk-secondary text-lk-ink-2">{plan.intro}</p> : null}
          <ul className="flex flex-col gap-2">
            {plan.features.map((feature) => (
              <li key={feature} className="flex gap-2 text-lk-secondary text-lk-ink">
                <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-lk-blue" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>
          {plan.outro ? <p className="text-lk-secondary text-lk-ink-2">{plan.outro}</p> : null}
        </section>
      ) : null}
      <p
        data-testid="plans-not-in-app"
        className="rounded-lk-md border border-lk-line bg-lk-surface px-4 py-3.5 text-lk-secondary text-lk-ink-2"
      >
        {t.notice}
      </p>
    </div>
  );
}
