"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/shared/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { InlineAlert } from "@/components/shared/inline-alert";
import { pillClassName } from "@/components/shared/status-badge";
import { Textarea } from "@/components/shared/textarea";
import { decideNotaryFile } from "@/leenkey/sale-file/notary-transmission-actions";
import type { NotaryStatus } from "@/leenkey/sale-file/notary-link";
import type { DocumentType } from "@/lib/config/documents";
import { frNotaryTransmission } from "@/lib/i18n/sections/notaryTransmission";
import { frSaleFile } from "@/lib/i18n/sections/saleFile";
import { cn } from "@/lib/utils";
import { NOTARY_MISSING_NOTE_MIN, NOTARY_NOTE_MAX } from "@/lib/validations/notary-transmission";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { notaryTransmission: frNotaryTransmission, saleFile: frSaleFile } as const;

const t = fr.notaryTransmission.admin;

/** A transmission as the card of the team shows it (dates already written). */
export type NotaryReviewItem = {
  id: string;
  status: NotaryStatus;
  documents: { id: string; type: DocumentType; title: string; removed: boolean }[];
  requestedOn: string | null;
  checkedOn: string | null;
  checkedBy: string | null;
  teamNote: string | null;
  sent: { name: string; office: string; email: string; on: string } | null;
  lastOpenedOn: string | null;
};

const tone: Record<NotaryStatus, string> = {
  draft: "bg-lk-stone-2 text-lk-ink-2",
  review_requested: "bg-lk-warning-bg text-lk-warning-fg",
  checked: "bg-lk-success-bg text-lk-success-fg",
  missing_piece: "bg-lk-warning-bg text-lk-warning-fg",
  sent: "bg-lk-success-bg text-lk-success-fg",
  revoked: "bg-lk-stone-2 text-lk-ink-2",
  expired: "bg-lk-stone-2 text-lk-ink-2",
};

/**
 * « Dossier pour le notaire » on the page of a listing in the back office
 * (DECISIONS.md 2026-12-10): each transmission of the property, its pieces
 * (each opened by /documents/vente/[id], as the team opens any document),
 * and, on a check asked (the plan with the check of the team), « Dossier
 * vérifié » (a note, facultative) or « Pièce manquante » (a note, required).
 * The database checks the role, writes audit_log and tells the seller.
 */
export function NotaryReview({ items }: { items: readonly NotaryReviewItem[] }) {
  const router = useRouter();
  const [deciding, setDeciding] = useState<{ id: string; decision: "checked" | "missing" } | null>(
    null,
  );
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (items.length === 0) return <p className="text-lk-secondary text-lk-ink-3">{t.empty}</p>;

  const confirm = () => {
    if (!deciding) return;
    const text = note.trim();
    if (text.length > NOTARY_NOTE_MAX) return setError(t.errors.noteLength);
    if (deciding.decision === "missing" && text.length < NOTARY_MISSING_NOTE_MIN) {
      return setError(t.errors.note);
    }
    setError(null);
    start(async () => {
      const result = await decideNotaryFile({
        transmissionId: deciding.id,
        decision: deciding.decision,
        note: text,
      }).catch(() => null);
      if (!result?.ok) {
        return setError(
          result?.error === "stale"
            ? t.errors.stale
            : result?.error === "invalid"
              ? t.errors.note
              : t.errors.unavailable,
        );
      }
      setNotice(deciding.decision === "checked" ? t.done.checked : t.done.missing);
      setDeciding(null);
      setNote("");
      router.refresh();
    });
  };

  const dialog = deciding?.decision === "missing" ? t.missingDialog : t.checkDialog;

  return (
    <div className="flex flex-col gap-4">
      {notice ? <InlineAlert tone="success">{notice}</InlineAlert> : null}
      <ul className="flex flex-col gap-3">
        {items.map((item) => (
          <li
            key={item.id}
            className="flex flex-col gap-3 rounded-lk-md border border-lk-line bg-lk-surface p-4"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  pillClassName,
                  "px-2.5 py-1.25 text-lk-micro font-semibold",
                  tone[item.status],
                )}
              >
                {t.status[item.status]}
              </span>
              {item.requestedOn ? (
                <span className="text-lk-caption text-lk-ink-3">
                  {t.requestedOn(item.requestedOn)}
                </span>
              ) : null}
            </div>
            <ul className="flex flex-col gap-1">
              {item.documents.map((document) => (
                <li key={document.id} className="text-lk-secondary">
                  {document.removed ? (
                    <span className="text-lk-ink-3">{t.removedDocument(document.title)}</span>
                  ) : (
                    <a
                      href={`/documents/vente/${document.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-lk-blue underline underline-offset-2 hover:no-underline"
                    >
                      {document.title}
                    </a>
                  )}{" "}
                  <span className="text-lk-caption text-lk-ink-3">
                    {fr.saleFile.types[document.type]}
                  </span>
                </li>
              ))}
            </ul>
            {item.checkedOn ? (
              <p className="text-lk-caption text-lk-ink-3">
                {t.checkedOn(item.checkedOn, item.checkedBy)}
              </p>
            ) : null}
            {item.teamNote ? (
              <p className="text-lk-secondary whitespace-pre-line text-lk-ink-2">
                {t.noteShown(item.teamNote)}
              </p>
            ) : null}
            {item.sent ? (
              <p className="text-lk-caption break-words text-lk-ink-3">
                {t.sentTo(item.sent.name, item.sent.office, item.sent.email, item.sent.on)}
              </p>
            ) : null}
            {item.lastOpenedOn ? (
              <p className="text-lk-caption text-lk-ink-3">{t.lastOpened(item.lastOpenedOn)}</p>
            ) : null}
            {item.status === "review_requested" ? (
              <div className="flex flex-wrap gap-2.5">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setNotice(null);
                    setError(null);
                    setNote("");
                    setDeciding({ id: item.id, decision: "checked" });
                  }}
                >
                  {t.check}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setNotice(null);
                    setError(null);
                    setNote("");
                    setDeciding({ id: item.id, decision: "missing" });
                  }}
                >
                  {t.missing}
                </Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={deciding !== null}
        title={dialog.title}
        description={dialog.description}
        confirmLabel={dialog.confirm}
        labels={t.labels}
        working={pending}
        error={error}
        onConfirm={confirm}
        onClose={() => {
          setDeciding(null);
          setError(null);
        }}
      >
        <Textarea
          label={deciding?.decision === "missing" ? t.note : t.noteOptional}
          help={t.noteHelp}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={NOTARY_NOTE_MAX}
          rows={4}
        />
      </ConfirmDialog>
    </div>
  );
}
