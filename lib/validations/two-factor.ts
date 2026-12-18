import { z } from "zod";
import { frTwoFactor } from "@/lib/i18n/sections/twoFactor";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { twoFactor: frTwoFactor } as const;

// Two-factor authentication (DECISIONS.md 2026-12-18): the code of the
// authenticator app, at sign-in and on the page of the account.

const t = fr.twoFactor.errors;

/** Six digits; the spaces an application shows (« 123 456 ») are dropped. */
export const totpCodeField = z
  .string({ required_error: t.codeRequired })
  .transform((value) => value.replace(/\s+/g, ""))
  .pipe(
    z
      .string()
      .min(1, t.codeRequired)
      .regex(/^[0-9]{6}$/, t.codeInvalid),
  );

/** Destination after the form (validated again by mfaNextPath); never blocks it. */
const next = z.string().max(512).optional().catch(undefined);

export const twoFactorCodeSchema = z.object({ code: totpCodeField, next });

export const twoFactorEnrollSchema = z.object({
  factorId: z.string().uuid(t.setupExpired),
  code: totpCodeField,
  next,
});

/** The back office removes the two-factor authentication of an account. */
export const twoFactorRemovalSchema = z.object({ profileId: z.string().uuid() });
export type TwoFactorRemovalInput = z.infer<typeof twoFactorRemovalSchema>;
