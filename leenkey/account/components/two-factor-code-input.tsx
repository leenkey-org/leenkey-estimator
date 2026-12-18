import { Input } from "@/components/shared/input";
import { frTwoFactor } from "@/lib/i18n/sections/twoFactor";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { twoFactor: frTwoFactor } as const;

/**
 * The 6-digit code of an authenticator app (DECISIONS.md 2026-12-18): the
 * numeric keyboard of a phone, the code proposed by the system when it knows
 * it (one-time-code), never kept by the browser.
 */
export function TwoFactorCodeInput({
  error,
  autoFocus = false,
  help = fr.twoFactor.codeHelp,
}: {
  error?: string;
  autoFocus?: boolean;
  help?: string;
}) {
  return (
    <Input
      name="code"
      type="text"
      label={fr.twoFactor.code}
      help={help}
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9 ]*"
      maxLength={7}
      autoFocus={autoFocus}
      error={error}
      required
      className="font-semibold tracking-[0.3em] tabular-nums"
    />
  );
}
