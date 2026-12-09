"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/shared/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { InlineAlert } from "@/components/shared/inline-alert";
import { Textarea } from "@/components/shared/textarea";
import type { DocumentType } from "@/lib/config/documents";
import { frSaleFile } from "@/lib/i18n/sections/saleFile";
import { EXEMPTION_REASON_MAX, EXEMPTION_REASON_MIN } from "@/lib/validations/sale-file";
import {
  answerAccessRequest,
  clearExemption,
  removeDocument,
  setExemption,
  shareDocuments,
  unshareAll,
  unshareDocument,
} from "../actions";
import { sharedDocuments, type ShareableDocument } from "../share-selection";
import { ShareDialog } from "./share-dialog";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { saleFile: frSaleFile } as const;

const t = fr.saleFile.seller;

/** « Retirer » a document, after a confirmation: the buyers it was shared with no longer read it. */
export function RemoveDocumentButton({
  propertyId,
  documentId,
  title,
  description = t.removeDialog.description,
}: {
  propertyId: string;
  documentId: string;
  title: string;
  /** What the removal does, when it is more than the document (a DDT: its lines). */
  description?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={t.removeAbout(title)}
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        {t.remove}
      </Button>
      <ConfirmDialog
        open={open}
        title={t.removeDialog.title}
        description={description}
        confirmLabel={t.removeDialog.confirm}
        confirmVariant="danger"
        labels={t.removeDialog}
        working={pending}
        error={error}
        onConfirm={() =>
          start(async () => {
            const result = await removeDocument(propertyId, documentId).catch(() => null);
            if (!result?.ok) return setError(t.errors.generic);
            setOpen(false);
            router.refresh();
          })
        }
        onClose={() => {
          if (!pending) setOpen(false);
        }}
      />
    </>
  );
}

/** « Non concerné » for a document that does not apply, with its reason; or its cancelling. */
export function ExemptionButton({
  propertyId,
  type,
  exempt,
}: {
  propertyId: string;
  type: DocumentType;
  /** Already « Non concerné »: the button cancels it. */
  exempt: boolean;
}) {
  const router = useRouter();
  const label = fr.saleFile.types[type];
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (exempt) {
    return (
      <span className="flex flex-col items-start gap-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          loading={pending}
          aria-label={t.exempt.undoAbout(label)}
          onClick={() =>
            start(async () => {
              setError(null);
              const result = await clearExemption(propertyId, type).catch(() => null);
              if (!result?.ok) return setError(t.errors.generic);
              router.refresh();
            })
          }
        >
          {t.exempt.undo}
        </Button>
        {error ? (
          <span role="alert" className="text-lk-caption text-lk-danger">
            {error}
          </span>
        ) : null}
      </span>
    );
  }
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={t.exempt.actionAbout(label)}
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        {t.exempt.action}
      </Button>
      <ConfirmDialog
        open={open}
        title={t.exempt.title(label)}
        description={t.exempt.description}
        confirmLabel={t.exempt.confirm}
        labels={t.exempt}
        working={pending}
        error={error}
        onConfirm={() => {
          const trimmed = reason.trim();
          if (trimmed.length < EXEMPTION_REASON_MIN || trimmed.length > EXEMPTION_REASON_MAX) {
            return setError(t.exempt.reasonError);
          }
          start(async () => {
            const result = await setExemption({ propertyId, type, reason: trimmed }).catch(
              () => null,
            );
            if (!result?.ok) return setError(t.errors.generic);
            setOpen(false);
            setReason("");
            router.refresh();
          });
        }}
        onClose={() => {
          if (!pending) setOpen(false);
        }}
      >
        <Textarea
          label={t.exempt.reasonLabel}
          help={t.exempt.reasonHelp}
          value={reason}
          maxLength={EXEMPTION_REASON_MAX}
          rows={3}
          onChange={(event) => setReason(event.target.value)}
        />
      </ConfirmDialog>
    </>
  );
}

/**
 * « Accorder » or « Refuser » an access request. « Accorder » opens the choice
 * of the documents (ShareDialog, DECISIONS.md 2026-12-09): the access is
 * granted with what the seller ticked. What came of it is given to the list
 * (AccessRequests), which keeps it: the request answered leaves the page,
 * and these buttons with it.
 */
export function RequestButtons({
  propertyId,
  requestId,
  name,
  documents,
  sharedIds,
  onAnswered,
}: {
  propertyId: string;
  requestId: string;
  name: string;
  /** The documents of the file, to choose from. */
  documents: readonly ShareableDocument[];
  /** Those already shared with this buyer. */
  sharedIds: readonly string[];
  /** Answered: the confirmation to show in its place. */
  onAnswered: (text: string) => void;
}) {
  const router = useRouter();
  const [notice, setNotice] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [pending, start] = useTransition();
  const decline = () =>
    start(async () => {
      setNotice(null);
      const result = await answerAccessRequest({ propertyId, requestId, grant: false }).catch(
        () => null,
      );
      if (!result?.ok) {
        return setNotice({
          tone: "danger",
          text: t.requests.errors[result?.error ?? "unavailable"],
        });
      }
      onAnswered(t.requests.declined);
      router.refresh();
    });
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          disabled={pending}
          aria-label={t.requests.grantAbout(name)}
          onClick={() => {
            setNotice(null);
            setChoosing(true);
          }}
        >
          {t.requests.grant}
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={pending}
          aria-label={t.requests.declineAbout(name)}
          onClick={decline}
        >
          {t.requests.decline}
        </Button>
      </div>
      {notice ? <InlineAlert tone={notice.tone}>{notice.text}</InlineAlert> : null}
      {choosing ? (
        <ShareDialog
          title={t.requests.dialogTitle(name)}
          description={documents.length > 0 ? t.requests.dialogText(name) : t.requests.dialogEmpty}
          documents={documents}
          sharedIds={sharedIds}
          grant
          confirmLabel={t.requests.confirm}
          onClose={() => setChoosing(false)}
          onConfirm={async (documentIds) => {
            const result = await answerAccessRequest({
              propertyId,
              requestId,
              grant: true,
              documentIds,
            }).catch(() => null);
            if (!result?.ok) return t.requests.errors[result?.error ?? "unavailable"];
            setChoosing(false);
            onAnswered(t.requests.granted(result.data.shared));
            router.refresh();
            return null;
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * What a seller shares with one buyer (DECISIONS.md 2026-12-09, « Partage
 * sélectif »): the count of the documents shared, opened on their list, each
 * with « Retirer le partage »; « Choisir les documents à partager » (the
 * documents ticked one by one, ShareDialog); « Ne plus rien partager ».
 */
export function ShareControls({
  propertyId,
  buyerId,
  name,
  documents,
  sharedIds,
}: {
  propertyId: string;
  buyerId: string;
  name: string;
  /** The documents of the file. */
  documents: readonly ShareableDocument[];
  /** Those shared with this buyer. */
  sharedIds: readonly string[];
}) {
  const router = useRouter();
  const [notice, setNotice] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [pending, start] = useTransition();
  const shared = sharedDocuments(documents, sharedIds);
  const unshare = (document: ShareableDocument) =>
    start(async () => {
      setNotice(null);
      const result = await unshareDocument(propertyId, document.id, buyerId).catch(() => null);
      if (!result?.ok) return setNotice({ tone: "danger", text: t.errors.generic });
      setNotice({ tone: "success", text: t.share.unshared(document.title, name) });
      router.refresh();
    });
  return (
    <div className="flex flex-col gap-3">
      {shared.length === 0 ? (
        <p className="text-lk-caption text-lk-ink-3 tabular">
          {t.share.shared(0, documents.length)}
        </p>
      ) : (
        <details className="group/shared">
          <summary className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lk-sm text-lk-secondary font-semibold text-lk-blue tabular hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-lk-brand-blue focus-visible:outline-solid">
            <ChevronRight
              aria-hidden="true"
              className="size-4 shrink-0 transition-transform group-open/shared:rotate-90"
            />
            {t.share.shared(shared.length, documents.length)}
          </summary>
          <ul
            aria-label={t.share.sharedList(name)}
            className="mt-1 flex flex-col divide-y divide-lk-line rounded-lk-md bg-lk-stone-2 px-3"
          >
            {shared.map((document) => (
              <li
                key={document.id}
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2"
              >
                <span className="flex min-w-0 flex-col">
                  <span className="text-lk-secondary font-medium text-pretty text-lk-ink">
                    {document.title}
                  </span>
                  <span className="text-lk-caption text-lk-ink-3">
                    {fr.saleFile.types[document.type]}
                  </span>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={pending}
                  aria-label={t.share.unshareAbout(document.title, name)}
                  onClick={() => unshare(document)}
                >
                  {t.share.unshare}
                </Button>
              </li>
            ))}
          </ul>
        </details>
      )}
      <div className="flex flex-wrap gap-2">
        {shared.length < documents.length ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={pending}
            aria-label={t.share.chooseAbout(name)}
            onClick={() => {
              setNotice(null);
              setChoosing(true);
            }}
          >
            {t.share.choose}
          </Button>
        ) : null}
        {shared.length > 0 ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={pending}
            aria-label={t.share.stopAbout(name)}
            onClick={() =>
              start(async () => {
                setNotice(null);
                const result = await unshareAll(propertyId, buyerId).catch(() => null);
                if (!result?.ok) return setNotice({ tone: "danger", text: t.errors.generic });
                setNotice({ tone: "success", text: t.share.stopped(name) });
                router.refresh();
              })
            }
          >
            {t.share.stop}
          </Button>
        ) : null}
      </div>
      {notice ? <InlineAlert tone={notice.tone}>{notice.text}</InlineAlert> : null}
      {choosing ? (
        <ShareDialog
          title={t.share.dialogTitle(name)}
          description={t.share.dialogText(name)}
          documents={documents}
          sharedIds={sharedIds}
          confirmLabel={t.share.confirm}
          onClose={() => setChoosing(false)}
          onConfirm={async (documentIds) => {
            const result = await shareDocuments({ propertyId, documentIds, buyerId }).catch(
              () => null,
            );
            if (!result?.ok) return t.share.errors[result?.error ?? "unavailable"];
            setChoosing(false);
            setNotice({ tone: "success", text: t.share.done(result.data.shared, name) });
            router.refresh();
            return null;
          }}
        />
      ) : null}
    </div>
  );
}
