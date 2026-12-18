"use client";

import { useActionState } from "react";
import { Button } from "@/components/shared/button";
import { InfoNote } from "@/components/shared/info-note";
import { InlineAlert } from "@/components/shared/inline-alert";
import { SectionTitle } from "@/components/shared/section-title";
import { frTwoFactor } from "@/lib/i18n/sections/twoFactor";
import { disableTwoFactor } from "../two-factor-actions";
import { TwoFactorCodeInput } from "./two-factor-code-input";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { twoFactor: frTwoFactor } as const;

const t = fr.twoFactor.account;

/**
 * The two-factor authentication switched off (DECISIONS.md 2026-12-18): a
 * current code of the authenticator app confirms it. `staff`: an account of
 * the team, for which it is mandatory, is told what follows.
 */
export function TwoFactorDisable({ staff }: { staff: boolean }) {
  const [state, action, pending] = useActionState(disableTwoFactor, null);
  const failed = state?.ok === false ? state : null;
  return (
    <div className="mt-4 flex flex-col gap-6">
      <p className="text-lk-secondary text-pretty text-lk-ink-2">{t.onNote}</p>
      <section aria-labelledby="double-authentification-retrait" className="flex flex-col gap-4">
        <SectionTitle id="double-authentification-retrait">{t.disableTitle}</SectionTitle>
        <p className="text-lk-secondary text-pretty text-lk-ink-2">{t.disableText}</p>
        {staff ? (
          <InfoNote>
            <p>{t.disableStaff}</p>
          </InfoNote>
        ) : null}
        <form action={action} noValidate className="flex flex-col gap-4">
          <div aria-live="polite" className="empty:hidden">
            {failed ? <InlineAlert tone="danger">{failed.error}</InlineAlert> : null}
          </div>
          <TwoFactorCodeInput error={failed?.fieldErrors?.code} />
          <div>
            <Button type="submit" variant="danger" loading={pending} className="w-full md:w-auto">
              {t.disable}
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}
