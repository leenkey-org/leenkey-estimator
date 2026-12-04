"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/shared/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { InlineAlert } from "@/components/shared/inline-alert";
import { frAdminAssistant } from "@/lib/i18n/sections/adminAssistant";
import { deleteKnowledgeCard, type KnowledgeDeleteResult } from "../actions";
import type { KnowledgeRow } from "../queries";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { adminAssistant: frAdminAssistant } as const;

const t = fr.adminAssistant.faq;
const d = t.delete;

export type KnowledgeCategory = { category: string; cards: KnowledgeRow[] };

/**
 * The cards of the FAQ of /admin/assistant, by category, each with
 * « Supprimer » (DECISIONS.md 2026-12-04): a confirmation in the page
 * (ConfirmDialog), then the base deletes the card and writes audit_log. Once
 * deleted, the list is read again and a message says which card went; it
 * takes the focus the button had (the button is gone with its card).
 */
export function KnowledgeList({ categories }: { categories: KnowledgeCategory[] }) {
  const router = useRouter();
  const [target, setTarget] = useState<KnowledgeRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [working, start] = useTransition();
  const message = useRef<HTMLDivElement>(null);
  const deleted = useRef(false);
  // The « Supprimer » that opened the dialog: the focus goes back to it on « Annuler ».
  const opener = useRef<HTMLButtonElement | null>(null);

  function confirm(card: KnowledgeRow) {
    start(async () => {
      let result: KnowledgeDeleteResult | null = null;
      try {
        result = await deleteKnowledgeCard({ id: card.id });
      } catch {
        // Network lost, or a page older than the last deployment.
      }
      if (result?.ok) {
        deleted.current = true;
        setDone(d.done(card.question));
        setTarget(null);
        router.refresh();
        return;
      }
      setError(
        result?.error === "notFound"
          ? d.notFound
          : result?.error === "auth"
            ? t.errors.auth
            : t.errors.unavailable,
      );
      if (result?.error === "notFound") router.refresh();
    });
  }

  return (
    <section aria-label={t.list} className="flex flex-col gap-4">
      <div ref={message} tabIndex={-1} aria-live="polite" className="outline-none">
        {done ? (
          <InlineAlert tone="success" live={false}>
            {done}
          </InlineAlert>
        ) : null}
      </div>
      {categories.map(({ category, cards }) => (
        <div key={category} className="flex flex-col gap-2">
          <h2 className="text-lk-label font-semibold text-lk-ink">
            {category} · {cards.length}
          </h2>
          <ul className="flex flex-col divide-y divide-lk-line rounded-lk-md border border-lk-line bg-lk-surface">
            {cards.map((card) => (
              <li key={card.id} className="flex items-start gap-3 px-4 py-3">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <p className="text-lk-secondary font-semibold break-words text-lk-ink">
                    {card.question}
                  </p>
                  <p className="text-lk-caption break-words text-lk-ink-3">
                    {[
                      t.audience[card.audience],
                      card.stepCode ? t.step(card.stepCode) : null,
                      card.sourceFile,
                      card.embedded ? null : t.toEmbed,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  muted
                  size="sm"
                  className="shrink-0"
                  aria-label={d.actionLabel(card.question)}
                  disabled={working}
                  onClick={(event) => {
                    opener.current = event.currentTarget;
                    setError(null);
                    setDone(null);
                    deleted.current = false;
                    setTarget(card);
                  }}
                >
                  {d.action}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <ConfirmDialog
        open={target !== null}
        title={d.title}
        description={target ? d.text(target.question) : ""}
        confirmLabel={d.confirm}
        confirmVariant="danger"
        labels={d.labels}
        working={working}
        error={error}
        onConfirm={() => {
          if (target) confirm(target);
        }}
        onClose={() => setTarget(null)}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (deleted.current) message.current?.focus();
          else opener.current?.focus();
        }}
      >
        {target?.sourceFile ? (
          <p className="text-lk-caption text-pretty text-lk-ink-3">
            {d.reimport(target.sourceFile)}
          </p>
        ) : null}
      </ConfirmDialog>
    </section>
  );
}
