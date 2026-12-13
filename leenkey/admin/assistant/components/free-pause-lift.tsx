"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/shared/button";
import { InlineAlert } from "@/components/shared/inline-alert";
import { frAdminAssistant } from "@/lib/i18n/sections/adminAssistant";
import { liftFreePause, type FreePauseLiftResult } from "../actions";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { adminAssistant: frAdminAssistant } as const;

const t = fr.adminAssistant.usage.month.pause;

/**
 * « Rétablir pour ce mois » (DECISIONS.md 2026-12-13): the free assistant
 * answers again until the end of the month. The page reads the new state
 * once lifted.
 */
export function FreePauseLift() {
  const router = useRouter();
  const [failed, setFailed] = useState<string | null>(null);
  const [working, start] = useTransition();
  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        type="button"
        variant="secondary"
        size="sm"
        loading={working}
        onClick={() =>
          start(async () => {
            let result: FreePauseLiftResult | null = null;
            try {
              result = await liftFreePause();
            } catch {
              // The message below.
            }
            if (result?.ok) {
              setFailed(null);
              router.refresh();
              return;
            }
            setFailed(result?.error === "auth" ? t.errors.auth : t.errors.unavailable);
          })
        }
      >
        {t.lift}
      </Button>
      {failed ? <InlineAlert tone="danger">{failed}</InlineAlert> : null}
    </div>
  );
}
