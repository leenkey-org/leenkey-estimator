import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  claimedEmail,
  planEmails,
  toQueuedNotification,
  type PlannedEmail,
  type QueueRow,
} from "@/core/notifications/batch";
import { sendEmail } from "@/core/notifications/email";
import { appEnv } from "@/lib/env";
import type { Database } from "@/types/database";
import {
  emailPolicy,
  readEmailProperties,
  renderNotificationEmail,
  type EmailProperties,
} from "./email-catalog";

// The notification emails waiting in the table (L1-22, SPEC-V2 sections 10 and
// 19), sent by /api/cron/send-notification-emails every 5 minutes with the
// service role client of the cron. Each email is claimed before it leaves
// (email_sent_at, rows still unread only) and speaks only of the rows it
// claimed, so that two runs at once never send the same message twice and a
// conversation read meanwhile sends nothing; one that fails is tried again
// 15 minutes later, until its event is a day old (core/notifications/batch.ts).

/** Rows read at each run; the next ones wait for the next run. */
const QUEUE_LIMIT = 500;
const RETRY_MINUTES = 15;
/** Ids per update: they travel in the address of the request. */
const CHUNK = 100;
/** Between two emails: Resend takes 2 requests a second by default. */
const PACE_MS = 600;
/** No new email after this time: the next run sends the rest (function of 60 s). */
const BUDGET_MS = 40_000;

export type SendSummary = {
  /** Rows due. */
  due: number;
  /** Emails handed to Resend (or written to the log, in local). */
  sent: number;
  /** Emails refused or unreachable: tried again later. */
  failed: number;
  /** Rows whose email never leaves (read, preference off, too old…). */
  skipped: number;
  /** Rows waiting for the end of the throttle of their group, or for the next run. */
  postponed: number;
};

type Client = SupabaseClient<Database>;
type Changes = Database["public"]["Tables"]["notifications"]["Update"];

/**
 * The addresses of the team (2026-11-08): every confirmed, active admin
 * account (team_email_addresses, service role), and ADMIN_NOTIFICATION_EMAIL
 * when set; one email to all of them, each address once whatever its case.
 * Outside production any address does: the test inbox gets it. Null when the
 * base does not answer: the emails of the team wait for the next run rather
 * than leave to part of it, or never.
 */
export async function teamAddresses(supabase: Client): Promise<string[] | null> {
  const { data, error } = await supabase.rpc("team_email_addresses");
  if (error) {
    console.error("[notifications] team addresses read failed", { code: error.code });
    return null;
  }
  const configured = process.env.ADMIN_NOTIFICATION_EMAIL;
  const addresses = [
    ...new Set([...data, ...(configured ? [configured] : [])].map((a) => a.trim().toLowerCase())),
  ].filter(Boolean);
  if (addresses.length > 0) return addresses;
  return appEnv() === "production" ? [] : ["admin@leenkey.fr"];
}

function chunks(ids: readonly string[]): string[][] {
  const result: string[][] = [];
  for (let start = 0; start < ids.length; start += CHUNK) {
    result.push(ids.slice(start, start + CHUNK));
  }
  return result;
}

/** Changes the rows still waiting for their email; how many. */
async function updateWaiting(supabase: Client, ids: readonly string[], changes: Changes) {
  let count = 0;
  for (const part of chunks(ids)) {
    const { data, error } = await supabase
      .from("notifications")
      .update(changes)
      .in("id", part)
      .is("email_sent_at", null)
      .is("email_skipped_at", null)
      .select("id");
    if (error) throw new Error(`notifications update: ${error.code} ${error.message}`);
    count += data.length;
  }
  return count;
}

/** Claims the unread rows still waiting for their email; the ids claimed. */
async function claim(supabase: Client, ids: readonly string[], claimedAt: string) {
  const claimed = new Set<string>();
  for (const part of chunks(ids)) {
    const { data, error } = await supabase
      .from("notifications")
      .update({ email_sent_at: claimedAt })
      .in("id", part)
      .is("email_sent_at", null)
      .is("email_skipped_at", null)
      .is("read_at", null)
      .select("id");
    if (error) throw new Error(`notifications claim: ${error.code} ${error.message}`);
    for (const row of data) claimed.add(row.id);
  }
  return claimed;
}

/** Gives back the rows of an email that did not leave, for a new try later. */
async function release(supabase: Client, ids: readonly string[], claimedAt: string, retry: Date) {
  for (const part of chunks(ids)) {
    const { error } = await supabase
      .from("notifications")
      .update({ email_sent_at: null, email_after: retry.toISOString() })
      .in("id", part)
      .eq("email_sent_at", claimedAt);
    if (error) throw new Error(`notifications release: ${error.code} ${error.message}`);
  }
}

type Outcome = "sent" | "failed" | "skipped" | "taken";

async function deliver(
  supabase: Client,
  email: PlannedEmail,
  now: Date,
  team: readonly string[],
  properties: EmailProperties,
): Promise<Outcome> {
  const to = email.audience === "team" ? (team.length > 0 ? team : null) : email.email;
  if (!to) {
    console.error("[notifications] email without recipient", {
      type: email.type,
      user_id: email.profileId,
    });
    await updateWaiting(supabase, email.ids, { email_skipped_at: now.toISOString() });
    return "skipped";
  }
  // Claimed first: a run that started meanwhile, or a reading, leaves its rows out.
  const claimedAt = now.toISOString();
  const claimed = await claim(supabase, email.ids, claimedAt);
  const kept = claimed.size > 0 ? claimedEmail(email, claimed) : null;
  if (!kept) return "taken";
  let content;
  try {
    content = await renderNotificationEmail(kept, supabase, properties);
  } catch (error) {
    // What the email reads when it leaves (a visit, L3-02) did not answer: tried again later.
    await release(supabase, kept.ids, claimedAt, new Date(now.getTime() + RETRY_MINUTES * 60_000));
    throw error;
  }
  if (!content) {
    // Nothing to say any more (a visit cancelled before its email left): never sent.
    await supabase
      .from("notifications")
      .update({ email_sent_at: null, email_skipped_at: now.toISOString() })
      .in("id", kept.ids)
      .eq("email_sent_at", claimedAt);
    return "skipped";
  }
  if ((await sendEmail({ to, ...content })) !== "failed") return "sent";
  await release(supabase, kept.ids, claimedAt, new Date(now.getTime() + RETRY_MINUTES * 60_000));
  return "failed";
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function sendNotificationEmails(
  supabase: Client,
  now = new Date(),
  { paceMs = PACE_MS, budgetMs = BUDGET_MS } = {},
): Promise<SendSummary> {
  const started = Date.now();
  const queue = await supabase.rpc("notification_email_queue", { p_limit: QUEUE_LIMIT });
  if (queue.error) {
    throw new Error(`notification_email_queue: ${queue.error.code} ${queue.error.message}`);
  }
  const rows = (queue.data as QueueRow[]).map(toQueuedNotification);
  const plan = planEmails(rows, emailPolicy, now);
  const summary: SendSummary = { due: rows.length, sent: 0, failed: 0, skipped: 0, postponed: 0 };

  if (plan.skipped.length > 0) {
    summary.skipped += await updateWaiting(
      supabase,
      plan.skipped.map((row) => row.id),
      { email_skipped_at: now.toISOString() },
    );
  }
  for (const { ids, until } of plan.postponed) {
    summary.postponed += await updateWaiting(supabase, ids, { email_after: until.toISOString() });
  }
  // Read once, when an email of the team is due; unknown (the base did not
  // answer), the emails of the team stay due for the next run.
  const team = plan.emails.some((email) => email.audience === "team")
    ? await teamAddresses(supabase)
    : [];
  const emails = team
    ? plan.emails
    : plan.emails.filter((email) => {
        if (email.audience !== "team") return true;
        summary.postponed += email.ids.length;
        return false;
      });
  // The properties the emails speak of, read once for the run (DECISIONS.md
  // 2026-12-09): « Appartement · 3 pièces · Épinay-sur-Orge » in each.
  const properties = await readEmailProperties(supabase, emails);
  for (const [index, email] of emails.entries()) {
    if (Date.now() - started > budgetMs) {
      // Still due: the next run takes them.
      summary.postponed += emails.slice(index).reduce((sum, rest) => sum + rest.ids.length, 0);
      break;
    }
    if (index > 0) await pause(paceMs);
    try {
      const outcome = await deliver(supabase, email, now, team ?? [], properties);
      if (outcome === "sent") summary.sent += 1;
      else if (outcome === "failed") summary.failed += 1;
      else if (outcome === "skipped") summary.skipped += email.ids.length;
    } catch (error) {
      summary.failed += 1;
      console.error("[notifications] email not sent", {
        type: email.type,
        user_id: email.profileId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return summary;
}
