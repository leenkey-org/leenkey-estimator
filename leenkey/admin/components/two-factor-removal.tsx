"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/shared/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { frTwoFactor } from "@/lib/i18n/sections/twoFactor";
import { removeTwoFactor, type TwoFactorRemovalResult } from "../actions";
import { twoFactorRemovalFeedback } from "../feedback";
import { useModerationFeedback } from "./listing-moderation";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { twoFactor: frTwoFactor } as const;

const t = fr.twoFactor.admin;

/**
 * « Retirer la double authentification » on the sheet of an account
 * (DECISIONS.md 2026-12-18): asked again in a dialog, since the account is
 * then protected by its password alone. The outcome shows at the top of the
 * sheet (ModerationFeedback) and takes the focus; a refusal stays in the
 * dialog.
 */
export function TwoFactorRemoval({ profileId, name }: { profileId: string; name: string }) {
  const report = useModerationFeedback();
  const router = useRouter();
  const [working, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const decided = useRef(false);

  const remove = () => {
    startTransition(async () => {
      let result: TwoFactorRemovalResult | null = null;
      try {
        result = await removeTwoFactor({ profileId });
      } catch (failure) {
        // The removal may have been done all the same: the message says so.
        console.error("[admin] two-factor removal request failed", failure);
      }
      const feedback = twoFactorRemovalFeedback(result);
      if (result && !result.ok) {
        setError(feedback.text);
        return;
      }
      decided.current = true;
      setOpen(false);
      report(feedback);
      router.refresh();
    });
  };

  return (
    <>
      <Button
        variant="danger"
        disabled={working}
        onClick={(event) => {
          opener.current = event.currentTarget;
          decided.current = false;
          setError(null);
          setOpen(true);
        }}
      >
        {t.remove}
      </Button>
      <ConfirmDialog
        open={open}
        title={t.dialog.title}
        description={t.dialog.text(name)}
        confirmLabel={t.dialog.confirm}
        confirmVariant="danger"
        labels={t.dialog}
        working={working}
        error={error}
        onConfirm={remove}
        onClose={() => setOpen(false)}
        onCloseAutoFocus={(event) => {
          // After the removal, the outcome takes the focus (ModerationFeedback).
          event.preventDefault();
          if (!decided.current && opener.current?.isConnected) opener.current.focus();
        }}
      />
    </>
  );
}
