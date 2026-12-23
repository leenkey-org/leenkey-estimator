"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import Link from "next/link";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { AssistantFab } from "@/components/shared/assistant-fab";
import { Button } from "@/components/shared/button";
import { Composer } from "@/components/shared/composer";
import { useDialogRequest } from "@/components/shared/dialog-request";
import { facadeScope } from "@/components/shared/facade-root";
import { IconButton } from "@/components/shared/icon-button";
import { InlineAlert } from "@/components/shared/inline-alert";
import { MessageBubble } from "@/components/shared/message-bubble";
import { ROUTES, VISITOR_ASSISTANT_DIALOG } from "@/leenkey/navigation/spaces";
import { frVisitorAssistant } from "@/lib/i18n/sections/visitorAssistant";
import { cn } from "@/lib/utils";
import { VISITOR_MESSAGE_MAX } from "@/lib/validations/assistant";
import { readEvents, type StreamEvent } from "../stream-events";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { visitorAssistant: frVisitorAssistant } as const;

const t = fr.visitorAssistant;

type Item = { id: string; kind: "user" | "assistant"; text: string };
type Saved = { conversationId: string | null; items: Item[] };
type ChatError = keyof typeof t.errors;
type ChatState = Saved & { streaming: boolean; error: ChatError | null; draft: string };

/** The conversation kept while the visitor goes from page to page (this tab only). */
const STORAGE_KEY = "lk-visitor-assistant";

function load(): Saved {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return { conversationId: null, items: [] };
    const saved: unknown = JSON.parse(raw);
    if (
      typeof saved === "object" &&
      saved !== null &&
      "items" in saved &&
      Array.isArray(saved.items) &&
      "conversationId" in saved
    ) {
      const items = saved.items.filter(
        (item: unknown): item is Item =>
          typeof item === "object" &&
          item !== null &&
          "id" in item &&
          typeof item.id === "string" &&
          "kind" in item &&
          (item.kind === "user" || item.kind === "assistant") &&
          "text" in item &&
          typeof item.text === "string",
      );
      const id = saved.conversationId;
      return { conversationId: typeof id === "string" ? id : null, items };
    }
  } catch {
    // Storage closed (private window, blocked): the conversation lives in memory.
  }
  return { conversationId: null, items: [] };
}

function save(saved: Saved) {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // Not kept in the tab: the conversation lives as long as the page.
  }
}

const ERROR_OF: Record<string, ChatError> = { quota: "quota", busy: "busy", paused: "paused" };

const EMPTY: ChatState = {
  conversationId: null,
  items: [],
  streaming: false,
  error: null,
  draft: "",
};

/*
 * The conversation lives here, outside of the panel: closed during an
 * answer, or left for another page of the site by one of its links, the
 * answer goes on and is there when the panel opens again. Kept in the tab
 * (sessionStorage) once the question is sent and at the end of each answer.
 */
let chat: ChatState | null = null;
const listeners = new Set<() => void>();
let running: AbortController | null = null;
/** The question being answered; a new conversation ignores what comes from an older one. */
let generation = 0;
let counter = 0;

function current(): ChatState {
  chat ??= { ...EMPTY, ...load() };
  return chat;
}

function update(change: (state: ChatState) => Partial<ChatState>, keep = false) {
  const state = current();
  chat = { ...state, ...change(state) };
  if (keep) save({ conversationId: chat.conversationId, items: chat.items });
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function useChat(): ChatState {
  return useSyncExternalStore(subscribe, current, () => EMPTY);
}

/** Whether the conversation is empty: not rendered again at each piece of an answer. */
function useEmptyChat(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => current().items.length === 0,
    () => true,
  );
}

const newId = () => `local-${Date.now()}-${(counter += 1)}`;

function setDraft(draft: string) {
  update(() => ({ draft }));
}

/** A new conversation: the one in progress is let go (its answer is still logged). */
function startOver() {
  generation += 1;
  running?.abort();
  running = null;
  update(() => ({ ...EMPTY }), true);
}

async function send(text: string) {
  const message = text.trim();
  const before = current();
  if (!message || before.streaming) return;
  const turn = (generation += 1);
  const live = () => turn === generation;
  const asked = before.conversationId;
  const question: Item = { id: newId(), kind: "user", text: message };
  update((state) => ({
    draft: "",
    items: [...state.items, question],
    streaming: true,
    error: null,
  }));
  let writing: string | null = null;
  const written: string[] = [];
  let ended = false;

  function onEvent(event: StreamEvent) {
    if (event.type === "conversation") {
      // Another conversation than the one asked to go on (of another day,
      // from another address): the assistant no longer reads the earlier
      // questions, so the thread starts again from this one.
      update(
        (state) => ({
          conversationId: event.id,
          items: asked && asked !== event.id ? [question] : state.items,
        }),
        true,
      );
    } else if (event.type === "text") {
      const id = writing;
      if (id) {
        update((state) => ({
          items: state.items.map((item) =>
            item.id === id ? { ...item, text: item.text + event.delta } : item,
          ),
        }));
      } else {
        const created = newId();
        writing = created;
        written.push(created);
        update((state) => ({
          items: [...state.items, { id: created, kind: "assistant", text: event.delta }],
        }));
      }
    } else if (event.type === "done") {
      if (event.reason === "length" || event.reason === "limit") update(() => ({ error: "cut" }));
    } else if (event.type === "error") {
      if (event.error === "refused") {
        // The text written before the model declined is not an answer.
        const dropped = new Set(written);
        update((state) => ({ items: state.items.filter((item) => !dropped.has(item.id)) }));
      }
      update(() => ({ error: event.error === "refused" ? "refused" : "unavailable" }));
    }
  }

  const controller = new AbortController();
  running = controller;
  try {
    const response = await fetch("/api/ai/visitor", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ conversationId: asked, message }),
      signal: controller.signal,
    });
    if (!live()) return;
    if (!response.ok || !response.body) {
      const data: unknown = await response.json().catch(() => null);
      // « Nouvelle conversation » meanwhile: nothing of this question comes back.
      if (!live()) return;
      const code =
        typeof data === "object" && data !== null && "error" in data ? String(data.error) : "";
      // Refused before anything was written: as before, the text kept.
      update(
        () => ({ error: ERROR_OF[code] ?? "unavailable", items: before.items, draft: message }),
        true,
      );
      return;
    }
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done || !live()) break;
      const { events, rest } = readEvents(buffer + value);
      buffer = rest;
      for (const event of events) {
        if (event.type === "done" || event.type === "error") ended = true;
        onEvent(event);
      }
    }
    if (!ended && live()) update(() => ({ error: "unavailable" }));
  } catch {
    if (live() && !controller.signal.aborted) update(() => ({ error: "unavailable" }));
  } finally {
    if (live()) {
      running = null;
      update(() => ({ streaming: false }), true);
    }
  }
}

/** The conversation of a visitor with the assistant of the site, its field at the bottom. */
function VisitorChat({
  field,
  inApp,
}: {
  field: RefObject<HTMLTextAreaElement | null>;
  inApp: boolean;
}) {
  const { items, streaming, error, draft } = useChat();
  const end = useRef<HTMLDivElement>(null);
  const errorId = `${useId()}-error`;

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [items, error]);

  const errorText = error ? t.errors[error] : null;
  const contactAction =
    error === "quota" || error === "busy" || error === "paused" || error === "refused";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        role="log"
        aria-label={t.thread}
        aria-busy={streaming || undefined}
        className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-4"
      >
        {items.length === 0 ? (
          <div className="flex flex-col gap-4">
            <p className="text-lk-compact text-lk-ink-2">{t.intro}</p>
            <div className="flex flex-col items-start gap-2">
              <p className="text-lk-caption font-semibold text-lk-ink-3">{t.suggestionsLabel}</p>
              <ul className="flex flex-wrap gap-2">
                {t.suggestions.map((suggestion) => (
                  <li key={suggestion}>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={streaming}
                      onClick={() => {
                        // The suggestions leave with the first question: the field keeps the focus.
                        field.current?.focus();
                        void send(suggestion);
                      }}
                    >
                      {suggestion}
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          items.map((item) =>
            item.kind === "user" ? (
              <MessageBubble key={item.id} mine meta={t.you}>
                {item.text}
              </MessageBubble>
            ) : (
              <MessageBubble key={item.id} mine={false} tone="assistant" meta={t.name}>
                {item.text}
              </MessageBubble>
            ),
          )
        )}
        {streaming && items.at(-1)?.kind !== "assistant" ? (
          <p className="text-lk-caption text-lk-ink-3">{t.writing}</p>
        ) : null}
        <div ref={end} />
      </div>
      <div className="shrink-0">
        <div className="flex flex-col gap-2 border-t border-lk-line bg-lk-surface px-3 pt-2.5">
          {errorText ? (
            <InlineAlert
              tone={error === "unavailable" ? "danger" : "warning"}
              action={
                contactAction ? (
                  <Link
                    href={ROUTES.contact}
                    className="font-semibold underline underline-offset-2 hover:no-underline"
                  >
                    {t.errors.contact}
                  </Link>
                ) : null
              }
            >
              <span id={errorId}>{errorText}</span>
            </InlineAlert>
          ) : null}
          <nav aria-label={t.next.label} className="flex flex-wrap gap-2">
            <Button asChild variant="secondary" size="sm">
              <Link href={ROUTES.valuation}>{t.next.valuation}</Link>
            </Button>
            {/* Never a way to the plans in the mobile application (DECISIONS.md 2026-12-23). */}
            {inApp ? null : (
              <Button asChild variant="secondary" size="sm">
                <Link href={ROUTES.pricing}>{t.next.plans}</Link>
              </Button>
            )}
            <Button asChild variant="secondary" size="sm">
              <Link href={ROUTES.sellerSignUp}>{t.next.signUp}</Link>
            </Button>
          </nav>
          <p className="text-lk-micro text-lk-ink-3">
            {t.disclaimer}{" "}
            <Link
              href={ROUTES.aiPolicy}
              className="underline underline-offset-2 hover:no-underline"
            >
              {t.howItWorks}
            </Link>
          </p>
        </div>
        <Composer
          value={draft}
          onValueChange={setDraft}
          onSend={() => send(draft)}
          sending={streaming}
          label={t.field}
          sendLabel={t.send}
          maxLength={VISITOR_MESSAGE_MAX}
          errorId={errorText ? errorId : undefined}
          textareaRef={field}
          className="border-t-0"
        />
      </div>
    </div>
  );
}

/**
 * The assistant of the public site (DECISIONS.md 2026-11-07 and 2026-12-10):
 * on a phone, the « Assistant » tab of a visitor opens it on every page with
 * those tabs (requestDialog); from 768 px, « Une question ? » at the bottom
 * right of the pages that show it (`fab`). A panel on the right from 768 px,
 * the whole screen below; the conversation kept from page to page in the tab
 * (sessionStorage), and its answer going on when the panel is closed. Closed,
 * the focus goes back to what opened it, the tab included. `inApp`: the page
 * is shown in the mobile application (read by the server from the request).
 */
export function VisitorAssistant({
  fab = false,
  inApp = false,
}: {
  fab?: boolean;
  inApp?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const empty = useEmptyChat();
  const field = useRef<HTMLTextAreaElement>(null);
  // The tab that opened the panel (Radix gives the focus back to its own trigger only).
  const opener = useRef<HTMLElement | null>(null);

  useDialogRequest(VISITOR_ASSISTANT_DIALOG, (trigger) => {
    opener.current = trigger;
    setOpen(true);
  });

  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(next) => {
        // Opened by « Une question ? »: Radix gives it the focus back.
        if (next) opener.current = null;
        setOpen(next);
      }}
    >
      {fab ? (
        <DialogPrimitive.Trigger asChild>
          {/* From 768 px only (AssistantFab): on a phone, the tab of the bar. */}
          <AssistantFab aria-haspopup="dialog">{t.open}</AssistantFab>
        </DialogPrimitive.Trigger>
      ) : null}
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          className={cn(
            "fixed inset-0 z-50 bg-lk-ink/40 duration-220 ease-out-lk",
            "data-[state=open]:animate-in data-[state=open]:fade-in-0",
            "data-[state=closed]:animate-out data-[state=closed]:fade-out-0",
            "motion-reduce:animate-none",
          )}
        />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            const tab = opener.current;
            if (!tab?.isConnected) return;
            // A button is not focused by a tap on iOS: the focus is given back here.
            event.preventDefault();
            tab.focus();
          }}
          className={cn(
            facadeScope,
            "fixed inset-0 z-50 flex flex-col bg-lk-bg outline-none",
            "md:left-auto md:w-105 md:border-l md:border-lk-line",
            "duration-220 ease-out-lk data-[state=open]:animate-in data-[state=closed]:animate-out",
            "data-[state=open]:slide-in-from-right data-[state=closed]:slide-out-to-right",
            "motion-reduce:animate-none",
          )}
        >
          <div className="flex h-18 shrink-0 items-center gap-3 border-b border-lk-line bg-lk-surface px-4">
            <DialogPrimitive.Close asChild>
              <IconButton icon={X} variant="outline" size="sm" aria-label={t.close} />
            </DialogPrimitive.Close>
            <DialogPrimitive.Title className="min-w-0 flex-1 text-lk-title font-semibold text-lk-ink">
              {t.title}
            </DialogPrimitive.Title>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                // The field takes the focus before the button is disabled.
                field.current?.focus();
                startOver();
              }}
              disabled={empty}
            >
              {t.newConversation}
            </Button>
          </div>
          <VisitorChat field={field} inApp={inApp} />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
