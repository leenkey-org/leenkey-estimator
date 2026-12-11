"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/shared/button";
import { Checkbox } from "@/components/shared/checkbox";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { pillClassName } from "@/components/shared/status-badge";
import { frSaleFile } from "@/lib/i18n/sections/saleFile";
import { cn } from "@/lib/utils";
import {
  applyPreset,
  newlyShared,
  presetIds,
  shareGroups,
  type ShareableDocument,
  type SharePreset,
} from "../share-selection";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { saleFile: frSaleFile } as const;

const t = fr.saleFile.seller.share;

/**
 * The choice of the documents a buyer may read (Cédric, DECISIONS.md
 * 2026-12-09; contract: « Partage sélectif aux acquéreurs qualifiés »): every
 * document of the file, by category, a box each; those already shared ticked
 * and marked « Déjà partagé » (they are unshared from the list of the buyer);
 * « Tout le dossier » and « Les diagnostics » tick their documents at once;
 * the seller confirms what is ticked. For a share as for an access request
 * granted (`grant`: the file may be empty, the confirmation then grants the
 * access alone). `onConfirm` gets the documents to share now (not those
 * already shared) and gives back the error to show, null once done (the
 * parent then closes it). Mounted while open: each opening starts from what
 * is shared. Also the choice of the pieces sent to the notary (DECISIONS.md
 * 2026-12-10): nothing shared, `initialIds` ticked (the selection kept), its
 * own message when nothing is ticked.
 */
export function ShareDialog({
  title,
  description,
  documents,
  sharedIds,
  grant = false,
  initialIds = [],
  noneChosen = t.noneChosen,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  title: string;
  description: string;
  documents: readonly ShareableDocument[];
  sharedIds: readonly string[];
  /** An access request: the confirmation may share nothing new. */
  grant?: boolean;
  /** Ticked at the opening besides what is shared (a selection kept). */
  initialIds?: readonly string[];
  /** What is said when nothing new is ticked. */
  noneChosen?: string;
  /** The label of the confirmation, from the number of documents to share now. */
  confirmLabel: (count: number) => string;
  onConfirm: (documentIds: string[]) => Promise<string | null>;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState<string[]>(() => [
    ...new Set([...sharedIds, ...initialIds.filter((id) => documents.some((d) => d.id === id))]),
  ]);
  const [error, setError] = useState<string | null>(null);
  const [working, start] = useTransition();
  const groups = shareGroups(documents, sharedIds);
  const toShare = newlyShared(documents, sharedIds, selected);
  const presets = (["all", "diagnostics"] as const satisfies readonly SharePreset[]).filter(
    (preset) => presetIds(documents, preset).length > 0,
  );

  const toggle = (id: string, on: boolean) => {
    setError(null);
    setSelected((before) => (on ? [...before, id] : before.filter((item) => item !== id)));
  };

  return (
    <ConfirmDialog
      open
      title={title}
      description={description}
      confirmLabel={confirmLabel(toShare.length)}
      labels={{ back: t.back, close: t.close, cancel: t.cancel }}
      working={working}
      error={error}
      onConfirm={() => {
        if (documents.length > 0 && toShare.length === 0) {
          // A request may be granted with what is shared already, never with nothing.
          if (!grant || selected.length === 0) {
            return setError(grant ? t.noneGranted : noneChosen);
          }
        }
        setError(null);
        start(async () => {
          const failure = await onConfirm(toShare);
          if (failure) setError(failure);
        });
      }}
      onClose={onClose}
    >
      {documents.length === 0 ? null : (
        <div className="flex flex-col gap-5">
          {presets.length > 0 ? (
            <div role="group" aria-label={t.presets} className="flex flex-wrap gap-2">
              {presets.map((preset) => (
                <Button
                  key={preset}
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={working}
                  onClick={() => {
                    setError(null);
                    setSelected(applyPreset(documents, sharedIds, preset));
                  }}
                >
                  {preset === "all" ? t.all : t.diagnostics}
                </Button>
              ))}
            </div>
          ) : null}
          {groups.map((group) => (
            <fieldset key={group.category} className="flex min-w-0 flex-col gap-3">
              <legend className="mb-3 text-lk-secondary font-semibold text-lk-ink">
                {fr.saleFile.categories[group.category]}
              </legend>
              {group.documents.map((document) => (
                <Checkbox
                  key={document.id}
                  checked={selected.includes(document.id)}
                  // Unshared from the list of the buyer (« Retirer le partage »).
                  disabled={document.shared || working}
                  onChange={(event) => toggle(document.id, event.target.checked)}
                  label={
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-lk-ink">{document.title}</span>
                      <span className="text-lk-caption text-lk-ink-3">
                        {fr.saleFile.types[document.type]}
                      </span>
                      {document.shared ? (
                        <span
                          className={cn(
                            pillClassName,
                            "bg-lk-success-bg px-2 py-0.5 text-lk-micro font-semibold text-lk-success-fg",
                          )}
                        >
                          {t.alreadyShared}
                        </span>
                      ) : null}
                    </span>
                  }
                />
              ))}
            </fieldset>
          ))}
        </div>
      )}
    </ConfirmDialog>
  );
}
