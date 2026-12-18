"use client";

import { useActionState } from "react";
import { verifyTwoFactor } from "@/leenkey/auth/actions";
import { Button } from "@/components/shared/button";
import { InlineAlert } from "@/components/shared/inline-alert";
import { TwoFactorCodeInput } from "@/leenkey/account/components/two-factor-code-input";
import { frTwoFactor } from "@/lib/i18n/sections/twoFactor";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { twoFactor: frTwoFactor } as const;

/** The 6-digit code of the authenticator app, then on to where the sign-in was going. */
export function VerifyForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(verifyTwoFactor, null);
  const failed = state?.ok === false ? state : null;
  return (
    <form action={action} noValidate className="flex flex-col gap-3.5">
      <div aria-live="polite" className="empty:hidden">
        {failed ? <InlineAlert tone="danger">{failed.error}</InlineAlert> : null}
      </div>
      <input type="hidden" name="next" value={next ?? ""} />
      <TwoFactorCodeInput error={failed?.fieldErrors?.code} autoFocus />
      <Button type="submit" size="lg" loading={pending} className="mt-2 w-full">
        {fr.twoFactor.verify.submit}
      </Button>
    </form>
  );
}
