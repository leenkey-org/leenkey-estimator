"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/shared/button";
import { PlanCard } from "@/components/shared/plan-card";
import { SegmentedPicker } from "@/components/shared/segmented-picker";
import type { PlanView } from "@/core/billing/plan-text";
import { ROUTES } from "@/leenkey/navigation/spaces";
import { formatPrice } from "@/lib/format";
import { frSitePricing } from "@/lib/i18n/sections/site/pricing";
import { planOrderHref, savingCents } from "../pricing";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { site: { pricing: frSitePricing } } as const;

const t = fr.site.pricing;
type View = "price" | "savings";

/**
 * The plans of /tarifs (V1 page): their contents from the plans table
 * (SPEC-V2 11 bis), the free plan put forward during the launch, and the
 * switch « Mon économie face à une agence » that shows, for a paid plan, the saving
 * on the example of the home page instead of its price. On the navy of the
 * V1 (L1-50): the glass cards, « Commencer gratuitement » in the gradient
 * with its arrow, the paid plans in a white outline. « Commencer
 * gratuitement » leads to the two ways to start a sale (/vendre); a paid plan
 * to its order on the page of the plans, chosen already (sign-in or sign-up
 * first, then back there). In the mobile application (`inApp`, DECISIONS.md
 * 2026-12-23): the same contents, no button on a paid plan, and one sentence
 * without a link under the plans; « Commencer gratuitement » stays.
 */
export function PricingPlans({
  plans,
  inApp = false,
}: {
  plans: readonly PlanView[];
  /** The page is shown in the mobile application (read by the server from the request). */
  inApp?: boolean;
}) {
  const [view, setView] = useState<View>("price");
  return (
    <div className="flex flex-col gap-10">
      <SegmentedPicker
        label={t.view}
        hideLabel
        tone="dark"
        value={view}
        onValueChange={(value) => setView(value === "savings" ? "savings" : "price")}
        options={[
          { value: "price", label: t.views.price },
          { value: "savings", label: t.views.savings },
        ]}
        className="mx-auto w-full max-w-lk-form"
      />
      <ul className="mx-auto grid w-full max-w-275 gap-6 lg:grid-cols-3">
        {plans.map((plan) => {
          const texts = t.items[plan.code];
          const free = plan.priceCents === 0;
          const saving = view === "savings" ? savingCents(plan.priceCents) : null;
          return (
            <li key={plan.code} className="flex">
              <PlanCard
                className="flex-1"
                nameAs="h2"
                tone="dark"
                name={plan.name}
                price={
                  saving !== null
                    ? t.savings(formatPrice(saving))
                    : free
                      ? t.free
                      : formatPrice(plan.priceCents)
                }
                priceNote={
                  saving !== null ? t.savingsNote : "note" in texts ? texts.note : undefined
                }
                tagline={texts.text}
                featuresIntro={plan.intro ?? undefined}
                features={plan.features}
                featuresOutro={plan.outro ?? undefined}
                badge={"badge" in texts ? texts.badge : undefined}
                action={
                  free ? (
                    <Button
                      asChild
                      size="lg"
                      variant="cta"
                      trailingIcon={ArrowRight}
                      className="focus-visible:outline-white"
                    >
                      <Link href={ROUTES.sell}>{texts.action}</Link>
                    </Button>
                  ) : inApp ? undefined : (
                    <Button
                      asChild
                      size="lg"
                      variant="night"
                      className="focus-visible:outline-white"
                    >
                      <Link href={planOrderHref(plan.code)}>{texts.action}</Link>
                    </Button>
                  )
                }
              />
            </li>
          );
        })}
      </ul>
      {inApp ? (
        <p
          data-testid="plans-not-in-app"
          className="mx-auto max-w-lk-form text-center text-lk-secondary text-white/80"
        >
          {t.notInApp}
        </p>
      ) : null}
    </div>
  );
}
