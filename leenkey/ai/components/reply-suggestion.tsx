"use client";

import { useRef } from "react";
import { Sparkles, TriangleAlert } from "lucide-react";
import { AssistantSuggestion } from "@/components/shared/assistant-suggestion";
import { Button } from "@/components/shared/button";
import { frAssistant } from "@/lib/i18n/sections/assistant";
import { suggestReplyAction } from "../actions";
import type { SuggestionData } from "../types";
import { SuggestionErrorText, useSuggestion } from "./use-suggestion";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { assistant: frAssistant } as const;

const t = fr.assistant.suggestion;

/** At the bottom of the thread, on its background, just above the field (DESIGN 12.9). */
const WRAPPER = "bg-lk-bg px-4 pt-1 pb-3";

/**
 * What goes with a suggested reply, under its text (DECISIONS.md 2026-11-27,
 * asked by Cédric; DESIGN.md 10.5): the sources its facts come from, written
 * by the server from its own labels; a warning when the assistant was given
 * the content of documents this buyer cannot read (whatever the reply
 * cites), and one for each cited document this buyer cannot read; and the
 * note of the assistant for the seller when an information is missing or
 * contradictory. None of it is part of the text « Utiliser » puts in the
 * field. On a phone it scrolls within its own height, like the text: the
 * field stays in view.
 */
export function ReplyDetails({ sources, note }: Pick<SuggestionData, "sources" | "note">) {
  const labels = sources?.labels ?? [];
  const notShared = sources?.notShared ?? [];
  const givenNotShared = sources?.givenNotShared ?? [];
  if (labels.length === 0 && givenNotShared.length === 0 && !note) return null;
  return (
    // Scrolled with the keyboard too, when it holds more than it shows (as HorizontalScroller).
    <div
      role="region"
      aria-label={t.detailsLabel}
      tabIndex={0}
      className="flex max-h-28 flex-col gap-1.5 overflow-y-auto text-lk-caption text-lk-ink-2 focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-lk-brand-blue focus-visible:outline-solid md:max-h-none"
    >
      {labels.length > 0 ? <p>{t.sourcesLine(labels.join(", "))}</p> : null}
      {givenNotShared.length > 0 ? (
        <p className="flex items-start gap-1.5 text-lk-warning-fg">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          <span>{t.givenNotShared(givenNotShared.join(", "))}</span>
        </p>
      ) : null}
      {notShared.length > 0 ? (
        <p className="flex items-start gap-1.5 text-lk-warning-fg">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          <span>{t.notShared(notShared)}</span>
        </p>
      ) : null}
      {note ? (
        <div className="rounded-lk-sm bg-lk-warning-bg px-2.5 py-2 text-lk-warning-fg">
          <p className="font-semibold">{t.noteTitle}</p>
          <p className="wrap-anywhere">{note}</p>
          <p className="mt-1">{t.noteHelp}</p>
        </div>
      ) : null}
    </div>
  );
}

/**
 * « Suggérer une réponse » (SPEC-V2 8.6, L1-29), for the seller, above the
 * field of the conversation while the last message is the buyer's (the
 * conversation renders it only then, keyed by that message: a newer one, or
 * the seller's own reply, puts an end to a suggestion written for the
 * previous one): the assistant writes a reply in an AssistantSuggestion.
 * « Utiliser » puts it in the field (never sends it), « Modifier » too, the
 * focus in the field; « Ignorer » closes it. The message sent from it says
 * so (ai_suggested).
 */
export function ReplySuggestion({
  conversationId,
  onUse,
  onEdit,
}: {
  conversationId: string;
  onUse: (text: string) => void;
  onEdit: (text: string) => void;
}) {
  const { suggestion, ask, reset } = useSuggestion();
  const button = useRef<HTMLButtonElement>(null);

  if (suggestion.state === "idle") {
    return (
      <div className={WRAPPER}>
        <Button
          ref={button}
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => void ask(() => suggestReplyAction({ conversationId }))}
        >
          <Sparkles aria-hidden="true" />
          {t.suggestReply}
        </Button>
      </div>
    );
  }

  /** The box closes; the focus goes back to the button that asked for it. */
  const close = () => {
    reset();
    requestAnimationFrame(() => button.current?.focus());
  };
  return (
    <div className={WRAPPER}>
      <AssistantSuggestion
        title={t.replyTitle}
        state={suggestion.state}
        text={suggestion.state === "ready" ? suggestion.text : undefined}
        error={
          suggestion.state === "error" ? <SuggestionErrorText error={suggestion.error} /> : null
        }
        details={
          suggestion.state === "ready" ? (
            <ReplyDetails sources={suggestion.sources} note={suggestion.note} />
          ) : null
        }
        loadingLabel={t.writing}
        useLabel={t.use}
        editLabel={t.edit}
        dismissLabel={t.dismiss}
        // Above the field, which stays in view: a long reply scrolls inside.
        textClassName="max-h-32 overflow-y-auto"
        onUse={(text) => {
          onUse(text);
          close();
        }}
        onEdit={(text) => {
          reset();
          onEdit(text);
        }}
        onDismiss={close}
      />
    </div>
  );
}
