"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarPlus, ChevronLeft } from "lucide-react";
import { AdvisorAvatar } from "@/components/shared/advisor-avatar";
import { Button } from "@/components/shared/button";
import { Composer } from "@/components/shared/composer";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { ConversationHeader } from "@/components/shared/conversation-header";
import { FinancingMention, type FinancingStatus } from "@/components/shared/financing-badge";
import { LearnMore } from "@/components/shared/learn-more";
import { IconButton, iconButtonVariants } from "@/components/shared/icon-button";
import { InlineAlert } from "@/components/shared/inline-alert";
import { MessageBubble, MessageDate, SystemMessage } from "@/components/shared/message-bubble";
import { markConversationRead, sendMessage } from "@/core/messaging/actions";
import { useThreadMessages } from "@/core/messaging/realtime";
import { threadItems } from "@/core/messaging/thread";
import { mergeMessages, type SendError, type ThreadMessage } from "@/core/messaging/types";
import { NBSP, formatClock } from "@/lib/format";
import { frMessaging } from "@/lib/i18n/sections/messaging";
import { frVisits } from "@/lib/i18n/sections/visits";
import { inviteFromConversation } from "@/leenkey/visits/actions";
import { MESSAGE_MAX } from "@/lib/validations/messaging";
import { cn } from "@/lib/utils";
import { ReplySuggestion } from "@/leenkey/ai/components/reply-suggestion";
import { ConversationMenu } from "./conversation-menu";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { messaging: frMessaging, visits: frVisits } as const;

const t = fr.messaging;

/** Distance to the end under which the reader is still « at the end » of the thread. */
const END_MARGIN = 160;

export type ConversationViewProps = {
  conversationId: string;
  viewerId: string;
  /** « Thomas », « L'acquéreur »: the author of the messages received. */
  counterpart: string;
  header: {
    title: string;
    subtitle: string;
    thumbSrc: string | null;
    href: string | null;
    /** « Voir l'annonce » (buyer) or « Voir mon bien » (seller). */
    hrefLabel: string;
    /** The « LK » of the adviser in place of the thumbnail (the seller's view, L1-34). */
    advisor?: boolean;
  };
  /** The list of the conversations (« Retour »). */
  backHref?: string;
  /**
   * The conversation with the adviser (L1-34): its seller, whose messages
   * are on one side and the team's on the other, and the first names of the
   * admins who wrote (« Cédric, équipe Leenkey »).
   */
  advisor?: { sellerId: string; names: Record<string, string> } | null;
  /** What the closed field says, in place of the closing of a listing conversation. */
  closedText?: string;
  /** « Signaler la conversation » in the menu (not between a seller and the team). */
  report?: boolean;
  /**
   * « Supprimer la conversation » in the menu, for a participant of a listing
   * conversation (DECISIONS.md 2026-12-09): never the adviser's, nor the team's view.
   */
  hide?: boolean;
  initialMessages: ThreadMessage[];
  /**
   * The seller's view: the financing status of the buyer, said by the header
   * (« Avec Chloé · Informations déclarées »), never an amount; its mention
   * folded under the header, at the top of the thread (L1-25, audit UX P-08).
   */
  financing?: FinancingStatus | null;
  /** Unread when the page was read: marked read on opening. */
  unread: boolean;
  closed: boolean;
  /** The text already in the field (`visite=1`). */
  initialDraft?: string;
  /** The seller's view: « Suggérer une réponse » (L1-29) while the buyer wrote last. */
  suggestions?: boolean;
  /**
   * Visits (L3-02). The seller of a listing online: the calendar button of
   * the field, which invites the buyer. The buyer: the link of their
   * invitation while it is valid, under the notice of the invitation.
   */
  visits?: { invite: boolean; bookHref: string | null; manageHref: string | null };
  /**
   * A line above the field, while the conversation is open: the counter of
   * the interventions of the adviser and « Demander une intervention »
   * (DECISIONS.md 2026-11-23).
   */
  note?: ReactNode;
  /** Time of the server render, for the days of the thread. */
  now: string;
};

/**
 * An open conversation (docs/DESIGN.md 12.9, G6): ConversationHeader, the
 * thread on --lk-bg (padding 16, gap 12), the Composer. Live (Realtime),
 * read up to the last message on opening and as messages come in while the
 * page is shown. The page scrolls: the header and the field stay in view.
 */
export function ConversationView({
  conversationId,
  viewerId,
  counterpart,
  header,
  backHref = "/messages",
  advisor = null,
  closedText = t.thread.closed,
  report = true,
  hide = false,
  initialMessages,
  financing = null,
  unread,
  closed,
  initialDraft = "",
  suggestions = false,
  visits,
  note,
  now,
}: ConversationViewProps) {
  const router = useRouter();
  const [inviting, setInviting] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteNotice, setInviteNotice] = useState<{
    tone: "success" | "danger";
    text: string;
  } | null>(null);
  const [messages, setMessages] = useState(initialMessages);
  const [draft, setDraft] = useState(initialDraft);
  // The text in the field came from a suggestion of the assistant (until it is emptied or sent).
  const [fromSuggestion, setFromSuggestion] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<SendError | null>(null);
  const [isClosed, setIsClosed] = useState(closed);
  const [reported, setReported] = useState(false);
  const errorId = useId();
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const messagesRef = useRef(messages);
  const atEnd = useRef(true);
  const readPending = useRef(false);
  const readTimer = useRef<number | null>(null);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Messages are never edited: the same count means the same thread.
  const addMessages = useCallback((incoming: readonly ThreadMessage[]) => {
    setMessages((current) => {
      const next = mergeMessages(current, incoming);
      return next.length === current.length ? current : next;
    });
  }, []);

  // A new read of the page (router.refresh) brings the messages again.
  useEffect(() => addMessages(initialMessages), [initialMessages, addMessages]);

  useEffect(() => setIsClosed(closed), [closed]);

  // Best effort: a read mark lost on the way is made again at the next
  // message received or opening.
  const sendReadMark = useCallback(() => {
    markConversationRead(conversationId).catch(() => {});
  }, [conversationId]);

  const markRead = useCallback(() => {
    if (readTimer.current !== null) return;
    readTimer.current = window.setTimeout(() => {
      readTimer.current = null;
      readPending.current = false;
      sendReadMark();
    }, 500);
  }, [sendReadMark]);

  useEffect(() => {
    if (unread) markRead();
  }, [unread, markRead]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && readPending.current) markRead();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      // Left before the read mark went: it goes now.
      if (readTimer.current !== null) {
        window.clearTimeout(readTimer.current);
        readTimer.current = null;
        sendReadMark();
      }
    };
  }, [markRead, sendReadMark]);

  useThreadMessages(
    conversationId,
    () => messagesRef.current.at(-1)?.createdAt ?? null,
    (incoming) => {
      const known = new Set(messagesRef.current.map((message) => message.id));
      const received = incoming.some(
        (message) => !known.has(message.id) && message.senderId !== viewerId,
      );
      addMessages(incoming);
      // An invitation: the page reads the link of the buyer again (« Réserver un créneau »).
      if (incoming.some((message) => !known.has(message.id) && message.kind === "visit_invite")) {
        router.refresh();
      }
      if (!received) return;
      readPending.current = true;
      if (document.visibilityState === "visible") markRead();
    },
  );

  // At the end of the thread on opening; then a new message keeps the reader
  // at the end, unless they scrolled up to read.
  const scrollToEnd = useCallback(() => endRef.current?.scrollIntoView({ block: "end" }), []);
  useLayoutEffect(() => {
    if (atEnd.current) scrollToEnd();
  }, [messages, scrollToEnd]);
  useEffect(() => {
    const measure = () => {
      const end = endRef.current;
      if (end) atEnd.current = end.getBoundingClientRect().top - window.innerHeight < END_MARGIN;
    };
    // The keyboard of a phone shrinks the page (interactive-widget): stay at the end.
    const onResize = () => {
      if (atEnd.current) scrollToEnd();
    };
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", onResize);
    };
  }, [scrollToEnd]);

  const send = async () => {
    setSending(true);
    setError(null);
    let result: Awaited<ReturnType<typeof sendMessage>> | null = null;
    try {
      result = await sendMessage({ conversationId, body: draft, aiSuggested: fromSuggestion });
    } catch (caught) {
      // Network lost, or a page older than the last deployment: the text stays.
      console.error("[messaging] message not sent", caught);
    }
    setSending(false);
    if (!result?.ok) {
      if (result?.error === "closed") setIsClosed(true);
      else setError(result ? result.error : "unavailable");
      return;
    }
    atEnd.current = true;
    setDraft("");
    setFromSuggestion(false);
    addMessages([result.data]);
    // Realtime may have brought it first: the thread does not change then.
    scrollToEnd();
    fieldRef.current?.focus();
  };

  const invite = async () => {
    if (inviting) return;
    setInviting(true);
    setInviteNotice(null);
    let result: Awaited<ReturnType<typeof inviteFromConversation>> | null = null;
    try {
      result = await inviteFromConversation(conversationId);
    } catch (caught) {
      console.error("[visits] invitation not sent", caught);
    }
    setInviting(false);
    setInviteOpen(false);
    setInviteNotice(
      result?.ok
        ? { tone: "success", text: fr.visits.conversation.invited }
        : { tone: "danger", text: fr.visits.conversation.errors[result?.error ?? "unavailable"] },
    );
    // The notice of the invitation comes with Realtime; stay at the end to read it.
    if (result?.ok) atEnd.current = true;
  };

  // The last message written (a system message is not one): the buyer's, a reply is due.
  const lastText = [...messages].reverse().find((message) => message.kind === "text");
  const lastFromCounterpart = lastText !== undefined && lastText.senderId !== viewerId;

  // The side of a message: the viewer's; with the adviser, the team's or the seller's.
  const isMine = (senderId: string) =>
    advisor
      ? (senderId === advisor.sellerId) === (viewerId === advisor.sellerId)
      : senderId === viewerId;
  const authorOf = (senderId: string) => {
    if (senderId === viewerId) return t.thread.you;
    if (!advisor || senderId === advisor.sellerId) return counterpart;
    // An admin of the team, by their first name (SPEC 8.6); one not known yet: the team.
    const name = advisor.names[senderId];
    return name ? t.advisor.member(name) : t.advisor.team;
  };

  const backClass = cn(
    iconButtonVariants({ variant: "stone" }),
    "inline-flex items-center justify-center lg:hidden",
  );

  return (
    <>
      {/* A second sticky header: room for it when the focus moves (app/globals.css). */}
      <div
        data-sticky-subheader={financing ? "conversation-financing" : "conversation"}
        className="sticky top-0 z-20 md:top-18"
      >
        <ConversationHeader
          back={
            <Link href={backHref} aria-label={t.thread.back} className={backClass}>
              <ChevronLeft aria-hidden="true" />
            </Link>
          }
          thumbSrc={header.thumbSrc}
          avatar={header.advisor ? <AdvisorAvatar label={t.advisor.avatar} /> : undefined}
          title={header.title}
          subtitle={header.subtitle}
          href={header.href}
          // From 768 px, the way back to what the conversation is about; below,
          // it is the first item of the menu (no room for it beside the title).
          action={
            header.href && header.hrefLabel ? (
              <Button
                asChild
                variant="secondary"
                size="sm"
                className="hidden shrink-0 md:inline-flex"
              >
                <Link href={header.href}>{header.hrefLabel}</Link>
              </Button>
            ) : null
          }
          menu={
            report || hide || header.href ? (
              <ConversationMenu
                conversationId={conversationId}
                link={
                  header.href && header.hrefLabel
                    ? { href: header.href, label: header.hrefLabel }
                    : undefined
                }
                report={report}
                hide={hide}
                onReported={() => setReported(true)}
              />
            ) : null
          }
        />
        {reported ? (
          <div className="border-b border-lk-line bg-lk-surface px-4 py-2.5">
            <InlineAlert tone="success">{t.thread.reported}</InlineAlert>
          </div>
        ) : null}
      </div>

      {/* The mention of the status of the header, once and folded (audit UX
          P-08, Cédric 2026-12-10; SPEC-V2 section 4 allows a tooltip): it
          scrolls away with the top of the thread. */}
      {financing ? (
        <LearnMore
          summary={t.thread.financingAbout}
          className="border-b border-lk-line bg-lk-surface px-4"
        >
          <FinancingMention className="pb-2" />
        </LearnMore>
      ) : null}

      <div role="log" aria-label={t.thread.label} className="flex flex-1 flex-col gap-3 p-4">
        {threadItems(messages, now).map((item) => {
          if (item.kind === "date") return <MessageDate key={item.key}>{item.label}</MessageDate>;
          const { message } = item;
          // A question passed on by the assistant (L1-34) reads as its author's message.
          const handoff = message.kind === "assistant_handoff";
          if (message.kind !== "text" && !handoff) {
            // The notice of an invitation: the buyer books from it, the seller manages the slots.
            const href =
              message.kind === "visit_invite" ? (visits?.bookHref ?? visits?.manageHref) : null;
            return (
              <SystemMessage
                key={item.key}
                icon={message.kind === "visit_invite" ? CalendarPlus : undefined}
                action={
                  href ? (
                    <Link
                      href={href}
                      className="self-start font-semibold text-lk-blue underline underline-offset-2 hover:no-underline"
                    >
                      {visits?.bookHref
                        ? fr.visits.conversation.book
                        : fr.visits.conversation.manage}
                    </Link>
                  ) : undefined
                }
              >
                {message.body}
              </SystemMessage>
            );
          }
          const author = authorOf(message.senderId);
          return (
            <MessageBubble
              key={item.key}
              mine={isMine(message.senderId)}
              meta={`${handoff ? t.advisor.handoff(author) : author}${NBSP}· ${formatClock(message.createdAt)}`}
            >
              {message.body}
            </MessageBubble>
          );
        })}
      </div>

      <div className="sticky bottom-0 z-20">
        {isClosed ? (
          <div className="border-t border-lk-line bg-lk-surface px-3 pt-2.5 pb-[max(1.375rem,env(safe-area-inset-bottom))]">
            <InlineAlert tone="info">{closedText}</InlineAlert>
          </div>
        ) : (
          <>
            {suggestions && lastText && lastFromCounterpart ? (
              <ReplySuggestion
                key={lastText.id}
                conversationId={conversationId}
                onUse={(text) => {
                  setDraft(text);
                  setFromSuggestion(true);
                  setError(null);
                }}
                onEdit={(text) => {
                  setDraft(text);
                  setFromSuggestion(true);
                  setError(null);
                  requestAnimationFrame(() => {
                    const field = fieldRef.current;
                    field?.focus();
                    field?.setSelectionRange(field.value.length, field.value.length);
                  });
                }}
              />
            ) : null}
            {inviteNotice ? (
              <div className="border-t border-lk-line bg-lk-surface px-3 pt-2.5">
                <InlineAlert tone={inviteNotice.tone}>{inviteNotice.text}</InlineAlert>
              </div>
            ) : null}
            {error ? (
              <div id={errorId} className="border-t border-lk-line bg-lk-surface px-3 pt-2.5">
                <InlineAlert tone="danger">{t.errors[error]}</InlineAlert>
              </div>
            ) : null}
            {note ? (
              <div
                // Its link is 44 px high: no padding of its own above the field.
                className={cn(
                  "bg-lk-surface px-3",
                  !(error || inviteNotice) && "border-t border-lk-line",
                )}
              >
                {note}
              </div>
            ) : null}
            <Composer
              value={draft}
              onValueChange={(value) => {
                setDraft(value);
                if (value.trim() === "") setFromSuggestion(false);
                if (error === "empty" || error === "tooLong") setError(null);
              }}
              onSend={() => void send()}
              sending={sending}
              label={t.composer.label}
              sendLabel={t.composer.send}
              maxLength={MESSAGE_MAX}
              errorId={error ? errorId : undefined}
              textareaRef={fieldRef}
              leading={
                visits?.invite ? (
                  <IconButton
                    type="button"
                    icon={CalendarPlus}
                    variant="stone"
                    aria-label={fr.visits.conversation.invite}
                    disabled={inviting}
                    onClick={() => {
                      setInviteNotice(null);
                      setInviteOpen(true);
                    }}
                    className="shrink-0"
                  />
                ) : undefined
              }
              className={cn((error || inviteNotice || note) && "border-t-0")}
            />
          </>
        )}
      </div>
      {visits?.invite ? (
        <ConfirmDialog
          open={inviteOpen}
          title={fr.visits.conversation.dialog.title(counterpart)}
          description={fr.visits.conversation.dialog.description}
          confirmLabel={fr.visits.conversation.dialog.confirm}
          labels={fr.visits.conversation.dialog}
          working={inviting}
          onConfirm={() => void invite()}
          onClose={() => {
            if (!inviting) setInviteOpen(false);
          }}
        />
      ) : null}
      <div ref={endRef} aria-hidden="true" />
    </>
  );
}
