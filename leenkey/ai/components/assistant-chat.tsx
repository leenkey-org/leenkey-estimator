"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Lock } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/shared/button";
import { Composer } from "@/components/shared/composer";
import { ChangeBlock, ConfirmActionCard } from "@/components/shared/confirm-action-card";
import { InlineAlert } from "@/components/shared/inline-alert";
import { MessageBubble } from "@/components/shared/message-bubble";
import { Select } from "@/components/shared/select";
import { ROUTES } from "@/leenkey/navigation/spaces";
import { offerFormPath } from "@/leenkey/offers/paths";
import { visitDateTime } from "@/leenkey/visits/dates";
import { formatPrice } from "@/lib/format";
import { frAssistant } from "@/lib/i18n/sections/assistant";
import { cn } from "@/lib/utils";
import { ASSISTANT_MESSAGE_MAX, type AssistantContext } from "@/lib/validations/assistant";
import { assistantHelp, confirmToolCall, declineToolCall, type AssistantHelp } from "../actions";
import { actionPreview, type ActionPreview } from "../previews";
import {
  afterTurn,
  choosesProperty,
  quotaCounter,
  remainingOn,
  type AssistantQuota,
  type CounterInput,
} from "../quota-counter";
import { SHOWN_DOCUMENTS_MAX, shownDocuments, shownListings, type ShownDocuments } from "../shown";
import { readEvents, type StreamEvent } from "../stream-events";
import { AssistantListings } from "./assistant-listings";
import { AssistantSources } from "./assistant-sources";
import { CaseRequestForm } from "./case-request-form";
import type { ActionState, AssistantConversation, ChatItem } from "../types";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { assistant: frAssistant } as const;

const t = fr.assistant;

type ChatError = "unavailable" | "refused" | "quota" | "paused" | "auth" | "conditions" | "cut";

const gapFormat = new Intl.NumberFormat("fr-FR", {
  maximumFractionDigits: 1,
  signDisplay: "exceptZero",
});

/** What a change proposed by the assistant will do: before and after. */
function ActionContent({ preview, unknown }: { preview: ActionPreview | null; unknown: string }) {
  if (!preview) return <p className="text-lk-compact text-lk-ink-2">{unknown}</p>;
  if (preview.kind === "case_request") {
    return (
      <>
        {preview.propertyName ? (
          <p className="text-lk-caption text-lk-ink-3">{t.action.property(preview.propertyName)}</p>
        ) : null}
        <ChangeBlock label={t.action.request.subject} tone="before">
          {preview.subject}
        </ChangeBlock>
        <ChangeBlock label={t.action.request.message} tone="after">
          {preview.summary}
        </ChangeBlock>
      </>
    );
  }
  if (preview.kind === "alert_creation") {
    const alert = t.action.alert;
    return (
      <>
        <ChangeBlock label={alert.name} tone="before">
          {preview.name}
        </ChangeBlock>
        <ChangeBlock label={alert.criteria} tone="after">
          {preview.criteria.join(" · ")}
        </ChangeBlock>
        <p className="text-lk-caption text-lk-ink-3">{alert.note}</p>
      </>
    );
  }
  if (preview.kind === "offer_prefill") {
    const offer = t.action.offer;
    return (
      <>
        <p className="text-lk-caption text-lk-ink-3">
          {offer.listing(preview.listingTitle, preview.city)}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <ChangeBlock label={offer.asking} tone="before">
            {formatPrice(preview.askingEuros * 100)}
          </ChangeBlock>
          <ChangeBlock label={offer.offered} tone="after">
            <span className="font-semibold">{formatPrice(preview.priceEuros * 100)}</span>
          </ChangeBlock>
        </div>
        {preview.gapPercent !== null ? (
          <p className="text-lk-caption text-lk-ink-2">
            {offer.gap(`${gapFormat.format(preview.gapPercent)}\u00A0%`)}
          </p>
        ) : null}
        {preview.draftPriceEuros !== null && preview.draftPriceEuros !== preview.priceEuros ? (
          <p className="text-lk-caption text-lk-ink-2">
            {offer.draft(formatPrice(preview.draftPriceEuros * 100))}
          </p>
        ) : null}
        <p className="text-lk-caption text-lk-ink-3">{offer.note}</p>
      </>
    );
  }
  const property = (
    <p className="text-lk-caption text-lk-ink-3">{t.action.property(preview.propertyName)}</p>
  );
  if (preview.kind === "visit_invitation") {
    const visit = t.action.visit;
    // The slots the buyer will choose from, in order; the one added first is marked.
    const slots = [
      ...preview.slots.map((slot) => ({ ...slot, added: false })),
      ...(preview.newSlot ? [{ ...preview.newSlot, added: true }] : []),
    ].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    return (
      <>
        {property}
        <ChangeBlock label={visit.slots} tone="after">
          <ul className="flex flex-col gap-1">
            {slots.map((slot) => (
              <li key={slot.startsAt} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span>{visitDateTime(slot.startsAt)}</span>
                {slot.added ? (
                  <span className="rounded-full bg-lk-surface px-2 py-0.5 text-lk-micro font-semibold text-lk-blue">
                    {visit.newSlot}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </ChangeBlock>
        {preview.moreSlots > 0 ? (
          <p className="text-lk-caption text-lk-ink-2">{visit.more(preview.moreSlots)}</p>
        ) : null}
        {preview.replacesInvitation ? (
          <p className="text-lk-caption text-lk-ink-2">{visit.replaces(preview.buyerFirstName)}</p>
        ) : null}
        <p className="text-lk-caption text-lk-ink-3">{visit.note}</p>
      </>
    );
  }
  if (preview.kind === "advisor_handoff") {
    return (
      <>
        {property}
        <ChangeBlock label={t.action.handoff.message} tone="after">
          {preview.summary}
        </ChangeBlock>
      </>
    );
  }
  if (preview.kind === "listing_description") {
    return (
      <>
        {property}
        <ChangeBlock label={t.action.before} tone="before">
          {preview.before}
        </ChangeBlock>
        <ChangeBlock label={t.action.after} tone="after">
          {preview.after}
        </ChangeBlock>
      </>
    );
  }
  return (
    <>
      {property}
      <div className="grid grid-cols-2 gap-2">
        <ChangeBlock label={t.action.before} tone="before">
          {formatPrice(preview.beforeEuros * 100)}
        </ChangeBlock>
        <ChangeBlock label={t.action.after} tone="after">
          <span className="font-semibold">{formatPrice(preview.afterEuros * 100)}</span>
        </ChangeBlock>
      </div>
      {preview.valuationEuros !== null ? (
        <p className="text-lk-caption text-lk-ink-2">
          {t.action.valuation(formatPrice(preview.valuationEuros * 100))}
          {preview.gapPercent !== null
            ? ` · ${t.action.gap(`${gapFormat.format(preview.gapPercent)} %`)}`
            : null}
        </p>
      ) : null}
    </>
  );
}

const ERROR_OF: Record<string, ChatError> = {
  quota: "quota",
  paused: "paused",
  auth: "auth",
  conditions: "conditions",
};

/**
 * The conversation with the assistant (SPEC-V2 section 12, DESIGN.md 12
 * « Assistant », gabarit G6): the messages of the person on the right, the
 * answers in blue tint on the left, written as they stream; the changes
 * proposed as ConfirmActionCard, before and after, « Confirmer » or
 * « Annuler »; then the turn goes on. Its field at the bottom (Composer).
 * For a buyer (L2-06): the listings a search found, as cards before what
 * the assistant says of them, and the draft of an offer prepared, whose
 * form opens once confirmed.
 */
export function AssistantChat({
  context,
  propertyId,
  listingId = null,
  topic = null,
  initial,
  layout,
  className,
  onQuotaChange,
}: {
  context: AssistantContext;
  /** The property the conversation is about, for a new conversation. */
  propertyId: string | null;
  /** The listing the buyer is reading (the page the assistant is opened from). */
  listingId?: string | null;
  /** What the buyer came to ask about: the documents shared with them (L3-07). */
  topic?: "documents" | null;
  initial: AssistantConversation;
  /**
   * panel: the thread scrolls inside the panel, and the page behind is read
   * again after a change; page: the thread scrolls with the page, the field
   * kept at the bottom.
   */
  layout: "panel" | "page";
  className?: string;
  /** The messages left today, as they change: kept for a new conversation. */
  onQuotaChange?: (quota: AssistantQuota | undefined) => void;
}) {
  const router = useRouter();
  const [items, setItems] = useState<ChatItem[]>(initial.items);
  const [conversationId, setConversationId] = useState(initial.conversationId);
  const [draft, setDraft] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [reading, setReading] = useState(false);
  /** The tool being run, for what « reading » says (the documents shared, L3-07). */
  const [readingTool, setReadingTool] = useState<string | null>(null);
  /**
   * The messages left today (DECISIONS.md 2026-12-13): one less on its count
   * for each turn the server accepts (a message, a turn going on after a
   * confirmation); none left, the message of the limit at once. The count of
   * the account, or of a property under a paid plan (2026-12-17): the
   * property of the conversation, or the one the seller chooses here when it
   * is about none and they have several (../quota-counter.ts, as the server).
   */
  const [quota, setQuota] = useState(initial.quota);
  /** The property of the conversation: read with it, or the one of the page it started on. */
  const [about, setAbout] = useState<string | null>(
    context === "buyer" ? null : initial.conversationId ? (initial.propertyId ?? null) : propertyId,
  );
  const [chosen, setChosen] = useState<string | null>(null);
  const counterInput = (choice: string | null): CounterInput => {
    const paid = quota?.properties.map((property) => property.id) ?? [];
    return {
      context,
      // Before the conversation exists, the property of the page it will be about.
      about: context === "buyer" ? null : conversationId ? about : propertyId,
      chosen: choice ?? paid[0] ?? null,
      paid,
    };
  };
  const [error, setError] = useState<ChatError | null>(() =>
    remainingOn(initial.quota, quotaCounter(counterInput(null))) === 0 ? "quota" : null,
  );
  const input = counterInput(chosen);
  /** The seller chooses the property whose count the next message uses. */
  const choosing = choosesProperty(input);
  const counter = quotaCounter(input);
  const remaining = remainingOn(quota, counter);
  const counted =
    counter?.kind === "property" && (quota?.properties.length ?? 0) > 1
      ? quota?.properties.find((property) => property.id === counter.propertyId)
      : undefined;
  const [answering, setAnswering] = useState<string | null>(null);
  /** « Écrire à l'équipe Leenkey », at the daily limit: the request written by the person. */
  const [request, setRequest] = useState<"closed" | "open" | "sent">("closed");
  const requesting = request === "open";
  /**
   * At the daily limit: the adviser of the property, or the way to the plans
   * that have one. null while it is read; "unknown" when it cannot be: the
   * team only.
   */
  const [help, setHelp] = useState<AssistantHelp | "unknown" | null>(null);
  const next = useRef(0);
  const writing = useRef<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const errorId = `${useId()}-error`;
  /** The request of the stream, stopped when the conversation is closed (the turn goes on, logged). */
  const pending = useRef<AbortController | null>(null);
  /** What the stream of this turn wrote, removed when the model declines. */
  const written = useRef<string[]>([]);
  /**
   * The documents read for the answer being written, of every read of the
   * turn: shown under it, once it is whole. `answered`: a text followed the
   * last read.
   */
  const sources = useRef<{ data: ShownDocuments; answered: boolean } | null>(null);
  /** The turn stopped on a change to confirm: it goes on once the person answered. */
  const awaiting = useRef(false);

  const newId = () => `local-${(next.current += 1)}`;

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [items, reading, error]);

  useEffect(() => () => pending.current?.abort(), []);

  useEffect(() => {
    onQuotaChange?.(quota);
  }, [onQuotaChange, quota]);

  /** Another property chosen: the message of the limit follows what is left on its count. */
  function choose(propertyId: string) {
    setChosen(propertyId);
    const left = remainingOn(quota, quotaCounter(counterInput(propertyId)));
    if (left === 0) setError("quota");
    else if (error === "quota") setError(null);
  }

  const buyer = context === "buyer";
  const atLimit = error === "quota";
  useEffect(() => {
    if (!atLimit) return;
    // A buyer has no adviser: the team only.
    if (buyer) {
      setHelp("unknown");
      return;
    }
    let current = true;
    setHelp(null);
    assistantHelp({ conversationId, propertyId })
      .catch(() => null)
      .then((result) => {
        if (current) setHelp(result?.ok ? result.data : "unknown");
      });
    return () => {
      current = false;
    };
  }, [atLimit, buyer, conversationId, propertyId]);
  const advisor = atLimit && help && help !== "unknown" ? help : null;

  // The request sent or given up: the field of the conversation is back, with the focus.
  const wasRequesting = useRef(false);
  useEffect(() => {
    if (wasRequesting.current && !requesting) field.current?.focus();
    wasRequesting.current = requesting;
  }, [requesting]);

  const setState = (toolCallId: string, state: ActionState) =>
    setItems((current) =>
      current.map((item) =>
        item.kind === "action" && item.toolCallId === toolCallId ? { ...item, state } : item,
      ),
    );

  function onEvent(event: StreamEvent) {
    if (event.type === "conversation") {
      setConversationId(event.id);
    } else if (event.type === "text") {
      setReading(false);
      const id = writing.current;
      if (id) {
        setItems((current) =>
          current.map((item) =>
            item.id === id && item.kind === "assistant"
              ? { ...item, text: item.text + event.delta }
              : item,
          ),
        );
      } else {
        const created = newId();
        writing.current = created;
        written.current.push(created);
        if (sources.current) sources.current.answered = true;
        setItems((current) => [...current, { id: created, kind: "assistant", text: event.delta }]);
      }
    } else if (event.type === "tool") {
      writing.current = null;
      setReadingTool(event.name);
      setReading(true);
    } else if (event.type === "shown") {
      // The listings of a search: cards in the conversation, before the sentence that follows.
      const listings = shownListings.safeParse(event.data);
      if (listings.success) {
        writing.current = null;
        setItems((current) => [...current, { id: newId(), kind: "listings", data: listings.data }]);
      }
      // The documents an answer is written from: kept for the end of the answer.
      const documents = shownDocuments.safeParse(event.data);
      if (documents.success) {
        // Several reads in one turn: one list, each document once.
        const kept = sources.current?.data.items ?? [];
        const known = new Set(kept.map((item) => item.id));
        const items = [...kept, ...documents.data.items.filter((item) => !known.has(item.id))];
        sources.current = {
          data: { kind: "documents", items: items.slice(0, SHOWN_DOCUMENTS_MAX) },
          answered: false,
        };
      }
    } else if (event.type === "confirm") {
      awaiting.current = true;
      writing.current = null;
      setReading(false);
      const preview = actionPreview.safeParse(event.preview);
      setItems((current) => [
        ...current,
        {
          id: newId(),
          kind: "action",
          toolCallId: event.toolCallId,
          name: event.name,
          state: "pending",
          preview: preview.success ? preview.data : null,
        },
      ]);
    } else if (event.type === "done") {
      if (event.reason === "length" || event.reason === "limit") setError("cut");
    } else if (event.type === "error") {
      if (event.error === "refused") {
        // The text written before the model declined is not an answer.
        const dropped = new Set(written.current);
        setItems((current) => current.filter((item) => !dropped.has(item.id)));
        sources.current = null;
      }
      setError(event.error === "refused" ? "refused" : "unavailable");
    }
  }

  /**
   * Under the answer, the documents it was written from; none without an
   * answer after them. A turn stopped on a change to confirm is not over:
   * they are kept, and shown when it ends after the person answered.
   */
  function showSources() {
    const read = sources.current;
    if (awaiting.current) return;
    sources.current = null;
    if (read?.answered) {
      setItems((current) => [...current, { id: newId(), kind: "documents", data: read.data }]);
    }
  }

  /** One turn streamed; "rejected": refused before the stream (nothing written by the server). */
  async function stream(body: Record<string, unknown>): Promise<"streamed" | "rejected"> {
    setStreaming(true);
    setError(null);
    writing.current = null;
    written.current = [];
    // The turn that goes on after a confirmation keeps the documents it read.
    if (body.resume !== true) sources.current = null;
    awaiting.current = false;
    const controller = new AbortController();
    pending.current = controller;
    let ended = false;
    try {
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        // The property chosen for the count, checked by the server.
        body: JSON.stringify(
          choosing && counter?.kind === "property"
            ? { ...body, quotaPropertyId: counter.propertyId }
            : body,
        ),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        const data: unknown = await response.json().catch(() => null);
        const code =
          typeof data === "object" && data !== null && "error" in data ? String(data.error) : "";
        const refused = response.status === 401 ? "auth" : (ERROR_OF[code] ?? "unavailable");
        setError(refused);
        if (refused === "quota" && counter) {
          setQuota((current) => current && afterTurn(current, counter, "limit"));
        }
        return "rejected";
      }
      // Accepted: counted against the limit of the day of its count.
      if (counter) setQuota((current) => current && afterTurn(current, counter, "accepted"));
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        const { events, rest } = readEvents(buffer + value);
        buffer = rest;
        for (const event of events) {
          if (event.type === "done" || event.type === "error") ended = true;
          onEvent(event);
        }
      }
      // Cut without its end (the connection lost): said, never silent.
      if (!ended) setError("unavailable");
      return "streamed";
    } catch {
      if (!controller.signal.aborted) setError("unavailable");
      return "streamed";
    } finally {
      showSources();
      writing.current = null;
      setReading(false);
      setStreaming(false);
    }
  }

  async function send(text: string) {
    const message = text.trim();
    if (!message || streaming || answering) return;
    const before = items;
    setDraft("");
    // A change left waiting: the person wrote instead (nothing changes).
    setItems((current) => [
      ...current.map((item) =>
        item.kind === "action" && item.state === "pending"
          ? { ...item, state: "superseded" as const }
          : item,
      ),
      { id: newId(), kind: "user", text: message },
    ]);
    field.current?.focus();
    // The conversation opens about the property of the page.
    if (!conversationId && !buyer) setAbout(propertyId);
    const outcome = await stream({
      context,
      conversationId,
      ...(conversationId || buyer ? {} : { propertyId }),
      ...(buyer && listingId ? { listingId } : {}),
      message,
    });
    // Refused before anything was written (the limit of the day): as before, the text kept.
    if (outcome === "rejected") {
      setItems(before);
      setDraft(message);
    } else {
      // The assistant answers again: what was said of a request sent has been read.
      setRequest("closed");
    }
  }

  async function answer(toolCallId: string, confirm: boolean) {
    if (!conversationId || answering || streaming) return;
    setAnswering(toolCallId);
    setError(null);
    const result = await (confirm ? confirmToolCall : declineToolCall)({
      conversationId,
      toolCallId,
    }).catch(() => null);
    setAnswering(null);
    // The card gives way to its state: the focus goes back to the field.
    field.current?.focus();
    if (!result) {
      setError("unavailable");
      return;
    }
    if (!result.ok) {
      if (result.error === "not_found") setState(toolCallId, "superseded");
      else setError(ERROR_OF[result.error] ?? "unavailable");
      return;
    }
    setState(toolCallId, result.data.outcome);
    // The draft of an offer prepared: its form opens (SPEC-V2 section 12:
    // « redirection, pas d'envoi »). The assistant has nothing to add: the
    // result waits in the log for the next message.
    const done = items.find((item) => item.kind === "action" && item.toolCallId === toolCallId);
    if (
      result.data.outcome === "confirmed" &&
      done?.kind === "action" &&
      done.name === "prefill_offer" &&
      done.preview?.kind === "offer_prefill"
    ) {
      router.push(offerFormPath(done.preview.listingId));
      return;
    }
    // The page behind the panel shows the change.
    if (result.data.outcome === "confirmed" && layout === "panel") router.refresh();
    if (result.data.remaining === 0) await stream({ context, conversationId, resume: true });
  }

  const errorText = error
    ? error === "refused" && buyer
      ? t.buyer.refused
      : t.errors[error]
    : null;
  const intro = buyer ? t.buyer.intro : t.intro;
  const suggestions = buyer
    ? topic === "documents"
      ? t.buyer.documentSuggestions
      : listingId
        ? t.buyer.listingSuggestions
        : t.buyer.suggestions
    : t.suggestions;

  return (
    <div className={cn("flex flex-1 flex-col", layout === "panel" && "min-h-0", className)}>
      <div
        role="log"
        aria-label={t.thread}
        aria-busy={streaming || undefined}
        className={cn(
          "flex flex-1 flex-col gap-3 px-4 py-4",
          layout === "panel" && "overflow-y-auto",
        )}
      >
        {items.length === 0 ? (
          <div className="flex flex-col gap-4">
            <p className="text-lk-compact text-lk-ink-2">{intro}</p>
            <div className="flex flex-col items-start gap-2">
              <p className="text-lk-caption font-semibold text-lk-ink-3">{t.suggestionsLabel}</p>
              <ul className="flex flex-wrap gap-2">
                {suggestions.map((suggestion) => (
                  <li key={suggestion}>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={streaming}
                      onClick={() => void send(suggestion)}
                    >
                      {suggestion}
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          items.map((item) => {
            if (item.kind === "user") {
              return (
                <MessageBubble key={item.id} mine meta={t.you}>
                  {item.text}
                </MessageBubble>
              );
            }
            if (item.kind === "assistant") {
              return (
                <MessageBubble key={item.id} mine={false} tone="assistant" meta={t.name}>
                  {item.text}
                </MessageBubble>
              );
            }
            if (item.kind === "listings") {
              return <AssistantListings key={item.id} data={item.data} />;
            }
            if (item.kind === "documents") {
              return <AssistantSources key={item.id} data={item.data} />;
            }
            // Sent to a person (the adviser of the plan, the team) or prepared
            // for the person (the draft of an offer): its own words.
            const handoff =
              item.name === "contact_advisor"
                ? t.action.handoff
                : item.name === "create_case"
                  ? t.action.request
                  : item.name === "prefill_offer"
                    ? t.action.offer
                    : item.name === "propose_visit_slot"
                      ? t.action.visit
                      : item.name === "create_alert"
                        ? t.action.alert
                        : null;
            const href =
              item.state !== "confirmed"
                ? undefined
                : item.name === "prefill_offer"
                  ? (item.href ??
                    (item.preview?.kind === "offer_prefill"
                      ? offerFormPath(item.preview.listingId)
                      : undefined))
                  : item.name === "create_alert"
                    ? ROUTES.buyerAlerts
                    : undefined;
            const title = handoff
              ? typeof handoff.title === "string"
                ? handoff.title
                : item.preview?.kind === "visit_invitation"
                  ? handoff.title(item.preview.buyerFirstName)
                  : handoff.titleUnknown
              : item.name === "update_listing_price"
                ? t.action.priceTitle
                : t.action.descriptionTitle;
            const states = handoff ? handoff.states : t.action.states;
            return (
              <ConfirmActionCard
                key={item.id}
                title={title}
                state={item.state}
                busy={answering === item.toolCallId}
                stateText={item.state === "pending" ? undefined : states[item.state]}
                confirmLabel={handoff ? handoff.confirm : t.action.confirm}
                cancelLabel={t.action.cancel}
                onConfirm={() => void answer(item.toolCallId, true)}
                onCancel={() => void answer(item.toolCallId, false)}
                // A price is never confirmed unseen (the listing went off line since).
                // Nor an invitation, without who is invited and on which slots; nor an
                // alert, without its criteria.
                confirmDisabled={
                  (item.name === "prefill_offer" ||
                    item.name === "propose_visit_slot" ||
                    item.name === "create_alert") &&
                  item.preview === null
                }
                after={
                  href ? (
                    <Button asChild variant="secondary" size="sm">
                      <Link href={href}>
                        {item.name === "create_alert" ? t.action.alert.open : t.action.offer.open}
                      </Link>
                    </Button>
                  ) : undefined
                }
                className="max-w-[min(100%,40rem)]"
              >
                {item.state === "pending" || (item.state === "confirmed" && item.preview) ? (
                  <ActionContent
                    preview={item.preview}
                    unknown={handoff ? handoff.unknown : t.action.unknown}
                  />
                ) : null}
              </ConfirmActionCard>
            );
          })
        )}
        {reading ? (
          <p className="text-lk-caption text-lk-ink-3">
            {buyer
              ? readingTool === "summarize_shared_documents"
                ? t.buyer.readingDocuments
                : t.buyer.reading
              : t.reading}
          </p>
        ) : null}
        {streaming && !reading && items.at(-1)?.kind !== "assistant" ? (
          <p className="text-lk-caption text-lk-ink-3">{t.writing}</p>
        ) : null}
        <div ref={end} />
      </div>
      <div className={cn("shrink-0", layout === "page" && "sticky bottom-0 z-20")}>
        <div className="flex flex-col gap-2 border-t border-lk-line bg-lk-surface px-3 pt-2.5">
          {errorText ? (
            <InlineAlert
              tone={
                error === "quota" || error === "paused" || error === "cut" ? "warning" : "danger"
              }
              action={
                // The adviser of the plan when it has one; the team otherwise (after-sales).
                !atLimit || help === null || request !== "closed" ? null : advisor?.advisorHref ? (
                  <Link
                    href={advisor.advisorHref}
                    className="font-semibold underline underline-offset-2 hover:no-underline"
                  >
                    {t.errors.quotaAdvisor}
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => setRequest("open")}
                    className="cursor-pointer font-semibold underline underline-offset-2 hover:no-underline"
                  >
                    {t.errors.quotaAction}
                  </button>
                )
              }
            >
              <span id={errorId}>{errorText}</span>
            </InlineAlert>
          ) : null}
          {/* Without an adviser in the plan: shown greyed, with the plans that have one. */}
          {!buyer &&
          advisor &&
          !advisor.advisorHref &&
          advisor.plansHref &&
          request === "closed" ? (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 px-1 text-lk-caption text-lk-ink-3">
              <Lock aria-hidden="true" className="size-3.5 shrink-0" />
              <span>{t.errors.quotaAdvisor}</span>
              <Link
                href={advisor.plansHref}
                className="font-semibold text-lk-blue underline underline-offset-2 hover:no-underline"
              >
                {t.errors.quotaAdvisorLocked}
              </Link>
            </p>
          ) : null}
          {requesting ? (
            <CaseRequestForm
              conversationId={conversationId}
              propertyId={propertyId}
              initialMessage={draft}
              onClose={() => setRequest("closed")}
              onSent={() => {
                setDraft("");
                setRequest("sent");
              }}
            />
          ) : null}
          {request === "sent" ? <InlineAlert tone="success">{t.request.sent}</InlineAlert> : null}
          {/* Several paid properties, the conversation about none: the seller chooses its count. */}
          {choosing && quota ? (
            <Select
              label={t.quotaProperty}
              compact
              value={counter?.kind === "property" ? counter.propertyId : ""}
              onChange={(event) => choose(event.target.value)}
              disabled={streaming}
              containerClassName="max-w-sm"
            >
              {quota.properties.map((property) => (
                <option key={property.id} value={property.id}>
                  {property.name}
                </option>
              ))}
            </Select>
          ) : null}
          {/* Discreet, near the field; none left: the message of the limit says it. */}
          {typeof remaining === "number" && remaining > 0 ? (
            <p className="text-lk-micro text-lk-ink-3 tabular">
              {counted ? t.remainingFor(remaining, counted.name) : t.remaining(remaining)}
            </p>
          ) : null}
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
        {/* The request is written in its own field: one field, one « Envoyer », at a time. */}
        {requesting ? null : (
          <Composer
            value={draft}
            onValueChange={setDraft}
            onSend={() => send(draft)}
            sending={streaming}
            label={t.field}
            sendLabel={t.send}
            maxLength={ASSISTANT_MESSAGE_MAX}
            errorId={errorText ? errorId : undefined}
            textareaRef={field}
            className="border-t-0"
          />
        )}
      </div>
    </div>
  );
}
