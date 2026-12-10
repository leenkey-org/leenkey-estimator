"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as MenuPrimitive from "@radix-ui/react-dropdown-menu";
import { MoreVertical } from "lucide-react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { facadeScope } from "@/components/shared/facade-root";
import { IconButton } from "@/components/shared/icon-button";
import { Textarea } from "@/components/shared/textarea";
import { reportConversation } from "@/core/messaging/actions";
import { hideConversation } from "@/leenkey/messaging/actions";
import { REPORT_REASON_MAX } from "@/lib/validations/messaging";
import { frMessaging } from "@/lib/i18n/sections/messaging";
import { cn } from "@/lib/utils";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { messaging: frMessaging } as const;

const t = fr.messaging;

const itemClassName = cn(
  "flex h-11 cursor-pointer select-none items-center rounded-lk-sm px-3",
  "text-lk-compact font-medium text-lk-ink",
  "transition-colors duration-140 ease-out-lk data-[highlighted]:bg-lk-stone-2",
);

/**
 * Menu of a conversation (MoreVertical, docs/DESIGN.md 10.5): the way back to
 * what it is about (« Voir l'annonce », « Voir mon bien », DECISIONS
 * 2026-10-26), then « Signaler la conversation » (SPEC-V2 8.6), with its
 * reason, for the Leenkey team, and « Supprimer la conversation » (DECISIONS.md
 * 2026-12-09: from one's own list only, back to the list once confirmed). The
 * menu as the AccountMenu (Radix, not modal); the reason and the confirmation
 * in a dialog (10.8), after which the focus comes back to the menu button.
 */
export function ConversationMenu({
  conversationId,
  link,
  report = true,
  hide = false,
  onReported,
}: {
  conversationId: string;
  /** The listing, or the seller's own property. */
  link?: { href: string; label: string };
  /** Not between a seller and the Leenkey team (L1-34): the link only. */
  report?: boolean;
  /** « Supprimer la conversation »: a listing conversation, never the adviser's. */
  hide?: boolean;
  onReported: () => void;
}) {
  const router = useRouter();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [hiding, setHiding] = useState(false);
  const [hideError, setHideError] = useState<string | null>(null);
  const [hideWorking, setHideWorking] = useState(false);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  const confirm = async () => {
    setWorking(true);
    setError(null);
    let result: Awaited<ReturnType<typeof reportConversation>> | null = null;
    try {
      result = await reportConversation({ conversationId, reason });
    } catch (caught) {
      // Network lost, or a page older than the last deployment.
      console.error("[messaging] report not sent", caught);
    }
    setWorking(false);
    if (!result) {
      setError(t.report.unavailable);
      return;
    }
    if (result.ok) {
      setOpen(false);
      setReason("");
      onReported();
      return;
    }
    if (result.error === "tooShort" || result.error === "tooLong") {
      setFieldError(t.report[result.error]);
    } else {
      setError(t.report.unavailable);
    }
  };

  const confirmHide = async () => {
    setHideWorking(true);
    setHideError(null);
    let result: Awaited<ReturnType<typeof hideConversation>> | null = null;
    try {
      result = await hideConversation(conversationId);
    } catch (caught) {
      // Network lost, or a page older than the last deployment.
      console.error("[messaging] conversation not hidden", caught);
    }
    if (result?.ok) {
      // Stays « working » until the list replaces the conversation.
      router.replace("/messages?supprimee=1");
      return;
    }
    setHideWorking(false);
    setHideError(
      result?.ok === false && result.error === "advisor" ? t.hide.advisor : t.hide.unavailable,
    );
  };

  return (
    <>
      <MenuPrimitive.Root modal={false}>
        <MenuPrimitive.Trigger asChild>
          <IconButton
            ref={triggerRef}
            icon={MoreVertical}
            variant="transparent"
            aria-label={t.thread.menu}
          />
        </MenuPrimitive.Trigger>
        <MenuPrimitive.Portal>
          <MenuPrimitive.Content
            align="end"
            sideOffset={8}
            collisionPadding={12}
            className={cn(
              facadeScope,
              "z-50 min-w-55 rounded-lk-md border border-lk-line bg-lk-surface p-1.5 shadow-float",
              "duration-220 ease-out-lk data-[state=open]:animate-in data-[state=closed]:animate-out",
              "data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 data-[side=bottom]:slide-in-from-top-2",
              "motion-reduce:animate-none",
            )}
          >
            {link ? (
              <MenuPrimitive.Item asChild className={itemClassName}>
                <Link href={link.href}>{link.label}</Link>
              </MenuPrimitive.Item>
            ) : null}
            {report ? (
              <MenuPrimitive.Item
                className={itemClassName}
                onSelect={() => {
                  setFieldError(null);
                  setError(null);
                  setOpen(true);
                }}
              >
                {t.thread.report}
              </MenuPrimitive.Item>
            ) : null}
            {hide ? (
              <MenuPrimitive.Item
                className={itemClassName}
                onSelect={() => {
                  setHideError(null);
                  setHiding(true);
                }}
              >
                {t.thread.hide}
              </MenuPrimitive.Item>
            ) : null}
          </MenuPrimitive.Content>
        </MenuPrimitive.Portal>
      </MenuPrimitive.Root>
      <ConfirmDialog
        open={open}
        title={t.report.title}
        description={t.report.text}
        confirmLabel={t.report.confirm}
        labels={t.dialog}
        working={working}
        error={error}
        onConfirm={() => void confirm()}
        onClose={() => setOpen(false)}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          triggerRef.current?.focus();
        }}
      >
        <Textarea
          label={t.report.reason}
          value={reason}
          maxLength={REPORT_REASON_MAX}
          error={fieldError ?? undefined}
          onChange={(event) => {
            setReason(event.target.value);
            setFieldError(null);
          }}
        />
      </ConfirmDialog>
      <ConfirmDialog
        open={hiding}
        title={t.hide.title}
        description={t.hide.text}
        confirmLabel={t.hide.confirm}
        confirmVariant="danger"
        labels={t.dialog}
        working={hideWorking}
        error={hideError}
        onConfirm={() => void confirmHide()}
        onClose={() => setHiding(false)}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          triggerRef.current?.focus();
        }}
      />
    </>
  );
}
