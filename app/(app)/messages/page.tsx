import type { Metadata } from "next";
import { EmptyState } from "@/components/shared/empty-state";
import { InlineAlert } from "@/components/shared/inline-alert";
import { requireProfile } from "@/core/auth/session";
import { InboxEmpty, InboxPane } from "@/leenkey/messaging/components/inbox-pane";
import { InboxRefresh } from "@/leenkey/messaging/components/inbox-refresh";
import { MessagesLayout } from "@/leenkey/messaging/components/messages-layout";
import { listConversations } from "@/leenkey/messaging/queries";
import { frMessaging } from "@/lib/i18n/sections/messaging";
import { SpacePage } from "../_components/space-page";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { messaging: frMessaging } as const;

const t = fr.messaging;

export const metadata: Metadata = { title: t.metaTitle };

// L1-21: the conversations of the account (SPEC-V2 8.6), reached from the
// bottom tabs; from 1024 px, next to the place of the open conversation
// (G6). Kept up to date while it is shown (Realtime). ?supprimee=1: a
// conversation was just removed from the list (DECISIONS.md 2026-12-09).
export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ supprimee?: string | string[] }>;
}) {
  const profile = await requireProfile();
  const [result, params] = await Promise.all([listConversations(), searchParams]);
  const now = new Date();
  const notice = params.supprimee === "1" ? t.hide.done : undefined;

  if (result.ok && result.data.length === 0) {
    return (
      <SpacePage title={t.title} roles={profile.roles} profileId={profile.id}>
        {notice ? (
          <InlineAlert tone="success" className="mt-6">
            {notice}
          </InlineAlert>
        ) : null}
        <InboxEmpty className="mt-12" roles={profile.roles} />
        <InboxRefresh profileId={profile.id} />
      </SpacePage>
    );
  }
  return (
    <>
      <MessagesLayout
        show="list"
        list={
          <InboxPane
            result={result}
            roles={profile.roles}
            profileId={profile.id}
            titleAs="h1"
            now={now}
            notice={notice}
          />
        }
      >
        <EmptyState
          className="m-auto px-5 py-10"
          title={t.list.choose.title}
          description={t.list.choose.text}
        />
      </MessagesLayout>
      <InboxRefresh profileId={profile.id} />
    </>
  );
}
