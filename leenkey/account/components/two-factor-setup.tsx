"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/shared/button";
import { InfoNote } from "@/components/shared/info-note";
import { InlineAlert } from "@/components/shared/inline-alert";
import { frTwoFactor } from "@/lib/i18n/sections/twoFactor";
import {
  confirmTwoFactorSetup,
  startTwoFactorSetup,
  type TwoFactorSetup,
} from "../two-factor-actions";
import { TwoFactorCodeInput } from "./two-factor-code-input";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { twoFactor: frTwoFactor } as const;

const t = fr.twoFactor.account;

/**
 * The setup of an authenticator app (DECISIONS.md 2026-12-18): what it is,
 * then the QR code and its key, then the first code that confirms it. The
 * QR code is the SVG Supabase Auth draws, shown as an image.
 */
export function TwoFactorSetupForm({ next }: { next?: string }) {
  const [setup, setSetup] = useState<TwoFactorSetup | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const [starting, startTransition] = useTransition();
  const [state, action, pending] = useActionState(confirmTwoFactorSetup, null);
  const failed = state?.ok === false ? state : null;
  const steps = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The steps replace the introduction: read from their start.
    if (setup) steps.current?.focus();
  }, [setup]);

  const start = () => {
    setStartError(null);
    startTransition(async () => {
      try {
        const result = await startTwoFactorSetup();
        if (result.ok) setSetup(result.data);
        else setStartError(result.error);
      } catch (error) {
        console.error("[account] two-factor setup request failed", error);
        setStartError(fr.twoFactor.errors.unavailable);
      }
    });
  };

  if (!setup) {
    return (
      <div className="mt-4 flex flex-col gap-4">
        <p className="text-lk-secondary text-pretty text-lk-ink-2">{t.intro}</p>
        <InfoNote>
          <p>{t.keepNote}</p>
        </InfoNote>
        <div aria-live="polite" className="empty:hidden">
          {startError ? <InlineAlert tone="danger">{startError}</InlineAlert> : null}
        </div>
        <div>
          <Button size="lg" loading={starting} onClick={start} className="mt-2 w-full md:w-auto">
            {t.start}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div ref={steps} tabIndex={-1} className="mt-6 flex flex-col gap-5 outline-none">
      <div className="flex flex-col gap-3">
        <p className="text-lk-label font-semibold text-lk-ink">{t.steps.scan}</p>
        {/* A data URI drawn by Supabase Auth: nothing for next/image to optimise. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={setup.qrCode}
          alt={t.steps.qrAlt}
          width={200}
          height={200}
          className="size-50 rounded-lk-md border border-lk-line bg-white p-2"
        />
        <p className="text-lk-secondary text-lk-ink-2">{t.steps.manual}</p>
        <p className="flex flex-col gap-1">
          <span className="text-lk-caption text-lk-ink-3">{t.steps.secret}</span>
          <code
            data-two-factor-secret=""
            className="rounded-lk-md bg-lk-stone-2 px-3 py-2 font-mono text-lk-secondary break-all text-lk-ink select-all"
          >
            {setup.secret}
          </code>
        </p>
      </div>
      <form action={action} noValidate className="flex flex-col gap-4">
        <p className="text-lk-label font-semibold text-lk-ink">{t.steps.confirm}</p>
        <div aria-live="polite" className="empty:hidden">
          {failed ? <InlineAlert tone="danger">{failed.error}</InlineAlert> : null}
        </div>
        <input type="hidden" name="factorId" value={setup.factorId} />
        <input type="hidden" name="next" value={next ?? ""} />
        <TwoFactorCodeInput error={failed?.fieldErrors?.code} />
        <div className="flex flex-col gap-2.5 md:flex-row">
          <Button type="submit" size="lg" loading={pending} className="w-full md:w-auto">
            {t.confirm}
          </Button>
          <Button
            type="button"
            size="lg"
            variant="secondary"
            disabled={pending}
            onClick={() => setSetup(null)}
            className="w-full md:w-auto"
          >
            {t.cancel}
          </Button>
        </div>
      </form>
    </div>
  );
}
