"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/shared/button";
import { Checkbox } from "@/components/shared/checkbox";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { InlineAlert } from "@/components/shared/inline-alert";
import { pillClassName } from "@/components/shared/status-badge";
import { frNotaryTransmission } from "@/lib/i18n/sections/notaryTransmission";
import { frSaleFile } from "@/lib/i18n/sections/saleFile";
import { cn } from "@/lib/utils";
import {
  completeNotaryFile,
  requestNotaryReview,
  resendNotaryFile,
  revokeNotaryFile,
  sendNotaryFile,
} from "../notary-transmission-actions";
import { shareGroups, type ShareableDocument } from "../share-selection";
import { ShareDialog } from "./share-dialog";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { notaryTransmission: frNotaryTransmission, saleFile: frSaleFile } as const;

const t = fr.notaryTransmission.seller;

/** The preparation in progress, as the card shows it. */
export type NotaryOpenItem = {
  id: string;
  status: "draft" | "review_requested" | "checked" | "missing_piece";
  documentIds: string[];
  teamNote: string | null;
  /** « 10 déc. », when a check was asked. */
  requestedOn: string | null;
};

/** A file sent, as the card shows it (dates already written). */
export type NotarySentItem = {
  id: string;
  status: "sent" | "revoked" | "expired";
  notaryName: string;
  notaryOffice: string;
  notaryEmail: string;
  count: number;
  /** The documents in its link (« Ajouter des pièces »: the others). */
  documentIds: string[];
  sentOn: string;
  validUntil: string | null;
  openedOn: string | null;
  /** « 13 déc. », when pieces were added to it. */
  completedOn: string | null;
};

type Notary = { name: string; office: string; email: string };

type Step =
  | { kind: "select" }
  | { kind: "confirm"; documentIds: string[] }
  | { kind: "revoke"; item: NotarySentItem }
  | { kind: "resend"; item: NotarySentItem }
  | { kind: "add"; item: NotarySentItem }
  | { kind: "addConfirm"; item: NotarySentItem; documentIds: string[] };

const statusTone = {
  sent: "bg-lk-success-bg text-lk-success-fg",
  revoked: "bg-lk-stone-2 text-lk-ink-2",
  expired: "bg-lk-stone-2 text-lk-ink-2",
} as const;

/**
 * « Envoyer le dossier à votre notaire » in the tab « Documents »
 * (DECISIONS.md 2026-12-10): the seller ticks the pieces (the dialog of the
 * selective share), sees the recipient and the pieces, then sends; their
 * notary gets an email with a link of 30 days. For every plan. On a plan
 * with the check of the team (`reviewRequired`), the selection is checked
 * first: « Faire vérifier par l'équipe », then « Envoyer au notaire » once
 * checked; a selection changed goes back to the team. Below, the files
 * sent: opened by the office or not, « Couper l'accès », « Renvoyer »,
 * « Ajouter des pièces » (DECISIONS.md 2026-12-13: the same link, 30 days
 * again, a piece optionally replaced by a newer one of its type).
 */
export function NotaryTransmissionCard({
  propertyId,
  documents,
  notary,
  reviewRequired,
  open,
  sent,
  readOnly,
}: {
  propertyId: string;
  documents: readonly ShareableDocument[];
  notary: Notary | null;
  reviewRequired: boolean;
  open: NotaryOpenItem | null;
  sent: readonly NotarySentItem[];
  /** A property that no longer changes (suspended): its files sent only. */
  readOnly: boolean;
}) {
  const router = useRouter();
  const [step, setStep] = useState<Step | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "warning"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [replaced, setReplaced] = useState<string[]>([]);
  const kept = open?.documentIds.filter((id) => documents.some((d) => d.id === id)) ?? [];

  const close = () => {
    if (pending) return;
    setStep(null);
    setError(null);
  };
  const begin = (next: Step) => {
    setNotice(null);
    setError(null);
    setStep(next);
  };

  const send = (documentIds: string[]) =>
    start(async () => {
      const result = await sendNotaryFile({ propertyId, documentIds }).catch(() => null);
      if (!result) return setError(t.errors.unavailable);
      if (!result.ok)
        return setError(result.error === "auth" ? t.errors.not_found : t.errors[result.error]);
      setStep(null);
      setNotice(
        result.data.emailed
          ? { tone: "success", text: t.done.sent(result.data.email) }
          : { tone: "warning", text: t.done.notEmailed },
      );
      router.refresh();
    });

  // The pieces of a selection, in the order of the file (« Documents du bien » first).
  const piecesOf = (ids: readonly string[]) =>
    shareGroups(
      documents.filter((document) => ids.includes(document.id)),
      [],
    ).flatMap((group) => group.documents);

  const complete = (item: NotarySentItem, documentIds: string[]) =>
    start(async () => {
      const result = await completeNotaryFile({
        propertyId,
        transmissionId: item.id,
        documentIds,
        replacedIds: replaced,
      }).catch(() => null);
      if (!result) return setError(t.errors.unavailable);
      if (!result.ok)
        return setError(result.error === "auth" ? t.errors.not_found : t.errors[result.error]);
      setStep(null);
      setNotice(
        result.data.emailed
          ? { tone: "success", text: t.done.completed(result.data.email) }
          : { tone: "warning", text: t.done.completedNotEmailed },
      );
      router.refresh();
    });

  // The pieces of a file sent that a document added may replace: of its type.
  const replaceable = (item: NotarySentItem, added: readonly string[]) => {
    const types = new Set(documents.filter((d) => added.includes(d.id)).map((d) => d.type));
    return piecesOf(item.documentIds).filter((document) => types.has(document.type));
  };

  const canAct = !readOnly && documents.length > 0 && notary !== null;
  const reviewing = reviewRequired && open !== null && open.status !== "draft";

  return (
    <div className="flex flex-col gap-4">
      <p className="text-lk-secondary text-pretty text-lk-ink-2">
        {reviewRequired ? t.reviewIntro : t.intro}
      </p>
      {notice ? <InlineAlert tone={notice.tone}>{notice.text}</InlineAlert> : null}
      {readOnly ? null : documents.length === 0 ? (
        <InlineAlert tone="info" live={false}>
          {t.noDocument}
        </InlineAlert>
      ) : notary === null ? (
        <InlineAlert
          tone="info"
          live={false}
          action={
            <a
              href="#file-notary-contact"
              className="font-semibold underline underline-offset-2 hover:no-underline"
            >
              {t.noNotaryLink}
            </a>
          }
        >
          {t.noNotary}
        </InlineAlert>
      ) : null}

      {canAct && reviewing && open ? (
        <div className="flex flex-col gap-3 rounded-lk-md bg-lk-stone-2 p-3">
          <p className="text-lk-secondary font-semibold text-lk-ink">{t.status[open.status]}</p>
          {open.status === "review_requested" && open.requestedOn ? (
            <p className="text-lk-caption text-pretty text-lk-ink-2">
              {t.reviewRequestedOn(open.requestedOn)}
            </p>
          ) : null}
          {open.teamNote ? (
            <p className="text-lk-secondary text-pretty whitespace-pre-line text-lk-ink-2">
              {t.teamNote(open.teamNote)}
            </p>
          ) : null}
          {open.status === "checked" ? (
            <p className="text-lk-caption text-lk-ink-2">{t.checkedHelp}</p>
          ) : null}
          {open.status === "missing_piece" ? (
            <p className="text-lk-caption text-lk-ink-2">{t.missingHelp}</p>
          ) : null}
          <ul className="flex list-disc flex-col gap-1 pl-5 text-lk-secondary text-lk-ink">
            {piecesOf(kept).map((document) => (
              <li key={document.id}>{document.title}</li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2.5">
            {open.status === "checked" ? (
              <Button
                type="button"
                size="sm"
                disabled={kept.length === 0}
                onClick={() => begin({ kind: "confirm", documentIds: kept })}
              >
                {t.send}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => begin({ kind: "select" })}
            >
              {t.changeSelection}
            </Button>
          </div>
        </div>
      ) : canAct ? (
        <Button
          type="button"
          size="sm"
          className="self-start"
          onClick={() => begin({ kind: "select" })}
        >
          {reviewRequired ? t.chooseForReview : t.choose}
        </Button>
      ) : null}

      {sent.length > 0 ? (
        <section aria-labelledby="notary-sent" className="flex flex-col gap-2">
          <h4 id="notary-sent" className="text-lk-secondary font-semibold text-lk-ink">
            {t.history.title}
          </h4>
          <ul className="flex flex-col divide-y divide-lk-line">
            {sent.map((item) => (
              <li key={item.id} className="flex flex-col gap-2 py-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <p className="text-lk-secondary font-semibold break-words text-lk-ink">
                      {t.history.sentTo(item.notaryName, item.notaryOffice)}
                    </p>
                    <p className="text-lk-caption break-all text-lk-ink-3">{item.notaryEmail}</p>
                    <p className="text-lk-caption text-lk-ink-3">
                      {[
                        t.history.sentOn(item.sentOn),
                        item.completedOn ? t.history.completedOn(item.completedOn) : null,
                        t.history.count(item.count),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <span
                    className={cn(
                      pillClassName,
                      "px-2.5 py-1.25 text-lk-micro font-semibold",
                      statusTone[item.status],
                    )}
                  >
                    {item.status === "sent" && item.validUntil
                      ? t.history.active(item.validUntil)
                      : item.status === "revoked"
                        ? t.history.revoked
                        : t.history.expired}
                  </span>
                </div>
                <p className="text-lk-caption text-lk-ink-2">
                  {item.openedOn ? t.history.opened(item.openedOn) : t.history.notOpened}
                </p>
                <div className="-ml-3 flex flex-wrap gap-1">
                  {item.status === "sent" && !readOnly ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setReplaced([]);
                        if (documents.every((document) => item.documentIds.includes(document.id))) {
                          setError(null);
                          setNotice({ tone: "warning", text: t.complete.nothingLeft });
                          return;
                        }
                        begin({ kind: "add", item });
                      }}
                    >
                      {t.history.complete}
                    </Button>
                  ) : null}
                  {item.status === "sent" ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => begin({ kind: "revoke", item })}
                    >
                      {t.history.revoke}
                    </Button>
                  ) : null}
                  {notary && !readOnly ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => begin({ kind: "resend", item })}
                    >
                      {t.history.resend}
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {step?.kind === "select" ? (
        <ShareDialog
          title={reviewRequired ? t.selection.reviewTitle : t.selection.title}
          description={reviewRequired ? t.selection.reviewDescription : t.selection.description}
          documents={documents}
          sharedIds={[]}
          initialIds={kept}
          noneChosen={t.selection.none}
          confirmLabel={reviewRequired ? t.selection.review : t.selection.next}
          onClose={close}
          onConfirm={async (documentIds) => {
            if (!reviewRequired) {
              setStep({ kind: "confirm", documentIds });
              return null;
            }
            const result = await requestNotaryReview({ propertyId, documentIds }).catch(() => null);
            if (!result) return t.errors.unavailable;
            if (!result.ok) {
              return result.error === "auth" ? t.errors.not_found : t.errors[result.error];
            }
            setStep(null);
            setNotice({ tone: "success", text: t.done.review });
            router.refresh();
            return null;
          }}
        />
      ) : null}

      {step?.kind === "add" ? (
        <ShareDialog
          title={t.complete.title}
          description={t.complete.description}
          documents={documents.filter((document) => !step.item.documentIds.includes(document.id))}
          sharedIds={[]}
          noneChosen={t.complete.none}
          confirmLabel={t.complete.next}
          onClose={close}
          onConfirm={async (documentIds) => {
            setReplaced([]);
            setStep({ kind: "addConfirm", item: step.item, documentIds });
            return null;
          }}
        />
      ) : null}

      {step?.kind === "addConfirm" ? (
        <ConfirmDialog
          open
          title={t.complete.confirmTitle}
          description={t.complete.confirmDescription}
          confirmLabel={t.complete.action}
          labels={t.labels}
          working={pending}
          error={error}
          onConfirm={() => complete(step.item, step.documentIds)}
          onClose={close}
        >
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <p className="text-lk-caption text-lk-ink-3">
                {t.complete.added(step.documentIds.length)}
              </p>
              <ul className="flex list-disc flex-col gap-1 pl-5 text-lk-secondary text-lk-ink">
                {piecesOf(step.documentIds).map((document) => (
                  <li key={document.id}>
                    {document.title}{" "}
                    <span className="text-lk-caption text-lk-ink-3">
                      {fr.saleFile.types[document.type]}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            {replaceable(step.item, step.documentIds).length > 0 ? (
              <fieldset className="flex flex-col gap-2">
                <legend className="text-lk-caption text-lk-ink-3">{t.complete.replaceTitle}</legend>
                <p className="text-lk-caption text-pretty text-lk-ink-2">
                  {t.complete.replaceHelp}
                </p>
                {replaceable(step.item, step.documentIds).map((document) => (
                  <Checkbox
                    key={document.id}
                    label={`${t.complete.replace(document.title)} · ${fr.saleFile.types[document.type]}`}
                    checked={replaced.includes(document.id)}
                    onChange={(event) => {
                      const on = event.currentTarget.checked;
                      setError(null);
                      setReplaced((before) =>
                        on ? [...before, document.id] : before.filter((id) => id !== document.id),
                      );
                    }}
                  />
                ))}
              </fieldset>
            ) : null}
          </div>
        </ConfirmDialog>
      ) : null}

      {step?.kind === "confirm" && notary ? (
        <ConfirmDialog
          open
          title={t.confirm.title}
          description={t.confirm.description}
          confirmLabel={t.confirm.action}
          labels={t.labels}
          working={pending}
          error={error}
          onConfirm={() => send(step.documentIds)}
          onClose={close}
        >
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1 rounded-lk-md bg-lk-stone-2 p-3">
              <p className="text-lk-caption text-lk-ink-3">{t.confirm.recipient}</p>
              <p className="text-lk-secondary font-semibold text-lk-ink">{notary.name}</p>
              <p className="text-lk-secondary text-lk-ink-2">{notary.office}</p>
              <p className="text-lk-secondary break-all text-lk-ink-2">{notary.email}</p>
            </div>
            <div className="flex flex-col gap-2">
              <p className="text-lk-caption text-lk-ink-3">
                {t.confirm.documents(step.documentIds.length)}
              </p>
              <ul className="flex list-disc flex-col gap-1 pl-5 text-lk-secondary text-lk-ink">
                {piecesOf(step.documentIds).map((document) => (
                  <li key={document.id}>
                    {document.title}{" "}
                    <span className="text-lk-caption text-lk-ink-3">
                      {fr.saleFile.types[document.type]}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </ConfirmDialog>
      ) : null}

      {step?.kind === "revoke" ? (
        <ConfirmDialog
          open
          title={t.revokeDialog.title}
          description={t.revokeDialog.description}
          confirmLabel={t.revokeDialog.confirm}
          confirmVariant="danger"
          labels={t.labels}
          working={pending}
          error={error}
          onConfirm={() =>
            start(async () => {
              const result = await revokeNotaryFile({
                propertyId,
                transmissionId: step.item.id,
              }).catch(() => null);
              if (!result?.ok) return setError(t.errors.unavailable);
              setStep(null);
              setNotice({ tone: "success", text: t.done.revoked });
              router.refresh();
            })
          }
          onClose={close}
        />
      ) : null}

      {step?.kind === "resend" && notary ? (
        <ConfirmDialog
          open
          title={t.resendDialog.title}
          description={t.resendDialog.description(notary.email)}
          confirmLabel={t.resendDialog.confirm}
          labels={t.labels}
          working={pending}
          error={error}
          onConfirm={() =>
            start(async () => {
              const result = await resendNotaryFile({
                propertyId,
                transmissionId: step.item.id,
              }).catch(() => null);
              if (!result) return setError(t.errors.unavailable);
              if (!result.ok) {
                return setError(
                  result.error === "auth" ? t.errors.not_found : t.errors[result.error],
                );
              }
              setStep(null);
              setNotice(
                result.data.emailed
                  ? { tone: "success", text: t.done.sent(result.data.email) }
                  : { tone: "warning", text: t.done.notEmailed },
              );
              router.refresh();
            })
          }
          onClose={close}
        />
      ) : null}
    </div>
  );
}
