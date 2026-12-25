import "server-only";
import { expoTokenOf } from "./expo-token";
import { isPushMocked, type PushDelivery, type PushMessage } from "./push";

// Push notifications to the phones of the Expo shell (APP-01, DECISIONS.md
// 2026-12-25), generic: the same title, optional body and data as
// core/notifications/push.ts, sent through the Expo Push Service, which
// hands them to Firebase (Android) and to APNs (iOS) with the credentials
// kept by the Expo project. Documentation read on 2026-12-25
// (docs.expo.dev/push-notifications/sending-notifications): up to 100
// messages per request, a « ticket » per message in the same order, then a
// « receipt » per ticket once Apple or Google answered. No server
// credential is needed; EXPO_ACCESS_TOKEN (optional) is sent as a bearer
// when the « enhanced push security » of the Expo project is on.
// PUSH_MOCK=1 (tests, never in production): nothing leaves, every push
// counts as sent.

const SEND_URL = "https://exp.host/--/api/v2/push/send";
const RECEIPTS_URL = "https://exp.host/--/api/v2/push/getReceipts";

/** Messages per request (PUSH_TOO_MANY_NOTIFICATIONS above). */
export const EXPO_BATCH_SIZE = 100;
/** Receipts per request (PUSH_TOO_MANY_RECEIPTS above 1000). */
const RECEIPT_BATCH_SIZE = 1000;
/** The Android notification channel the shell creates (mobile-app/src/push.ts). */
export const EXPO_ANDROID_CHANNEL = "default";

/** What became of one message: its delivery, and the ticket to read its receipt with. */
export type ExpoDelivery = { delivery: PushDelivery; ticketId: string | null };

/** The message of the Expo Push API: a notification shown by the phone, and its data. */
export function expoMessage(message: PushMessage) {
  const to = expoTokenOf(message.token);
  if (!to) return null;
  return {
    to,
    title: message.title,
    ...(message.body ? { body: message.body } : {}),
    ...(message.data && Object.keys(message.data).length ? { data: message.data } : {}),
    sound: "default" as const,
    priority: "high" as const,
    channelId: EXPO_ANDROID_CHANNEL,
  };
}

function headers(env: NodeJS.ProcessEnv = process.env): Record<string, string> {
  const accessToken = env.EXPO_ACCESS_TOKEN?.trim();
  return {
    Accept: "application/json",
    "Content-Type": "application/json",
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
  };
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** The error of a ticket or of a receipt (« DeviceNotRegistered »), from its details. */
export function expoErrorCode(entry: unknown): string | null {
  const error = record(record(entry)?.details)?.error;
  return typeof error === "string" ? error : null;
}

/** The codes of a request refused as a whole (« errors » of the answer). */
function requestErrorCodes(body: unknown): string[] {
  const errors = record(body)?.errors;
  if (!Array.isArray(errors)) return [];
  return errors.flatMap((error) => {
    const code = record(error)?.code;
    return typeof code === "string" ? [code] : [];
  });
}

/**
 * What a ticket or a receipt says of the message. « DeviceNotRegistered »:
 * the phone no longer receives (application removed, notifications turned
 * off for good): the device is to disable, as an FCM « UNREGISTERED ». Any
 * other error (MessageTooBig, MessageRateExceeded, MismatchSenderId,
 * InvalidCredentials: ours or those of the Expo project, never the phone's)
 * is logged and leaves the device as it is.
 */
export function expoDelivery(entry: unknown, step: "ticket" | "receipt"): PushDelivery {
  const status = record(entry)?.status;
  if (status === "ok") return "sent";
  const code = expoErrorCode(entry);
  if (code === "DeviceNotRegistered") return "invalid_token";
  console.error(`[push] refused by Expo (${step})`, { code });
  return "failed";
}

function chunks<T>(items: readonly T[], size: number): T[][] {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size));
  }
  return result;
}

/**
 * Sends the messages to the Expo Push Service, 100 per request, and returns
 * one result per message, in order. A request refused as a whole (4xx, 5xx,
 * no answer): each of its messages failed, logged, never an error. A token
 * that is not an Expo one: failed (it should never be given here).
 */
export async function sendExpoPushes(messages: readonly PushMessage[]): Promise<ExpoDelivery[]> {
  if (isPushMocked()) {
    console.info("[push] mocked (expo)", { count: messages.length });
    return messages.map(() => ({ delivery: "sent" as const, ticketId: null }));
  }
  const results: ExpoDelivery[] = messages.map(() => ({ delivery: "failed", ticketId: null }));
  const valid = messages.flatMap((message, index) => {
    const body = expoMessage(message);
    return body ? [{ index, body }] : [];
  });
  for (const batch of chunks(valid, EXPO_BATCH_SIZE)) {
    try {
      const response = await fetch(SEND_URL, {
        method: "POST",
        headers: headers(),
        body: JSON.stringify(batch.map((entry) => entry.body)),
        signal: AbortSignal.timeout(8_000),
      });
      const body: unknown = await response.json().catch(() => null);
      const tickets = record(body)?.data;
      if (!response.ok || !Array.isArray(tickets)) {
        console.error("[push] request refused by Expo", {
          status: response.status,
          codes: requestErrorCodes(body),
        });
        continue;
      }
      batch.forEach((entry, position) => {
        const ticket: unknown = tickets[position];
        const id = record(ticket)?.id;
        results[entry.index] = {
          delivery: ticket === undefined ? "failed" : expoDelivery(ticket, "ticket"),
          ticketId: typeof id === "string" ? id : null,
        };
      });
    } catch (error) {
      console.error("[push] Expo unreachable", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return results;
}

/**
 * The receipts of these tickets, read once: what Apple or Google answered
 * to Expo. A ticket whose receipt is not ready yet (Expo advises to read
 * them later, they are kept 24 hours) is absent from the result: its message
 * stays « sent ». Never an error.
 */
export async function expoReceipts(
  ticketIds: readonly string[],
): Promise<Map<string, PushDelivery>> {
  const receipts = new Map<string, PushDelivery>();
  if (isPushMocked()) return receipts;
  for (const ids of chunks(ticketIds, RECEIPT_BATCH_SIZE)) {
    try {
      const response = await fetch(RECEIPTS_URL, {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({ ids }),
        signal: AbortSignal.timeout(8_000),
      });
      const body: unknown = await response.json().catch(() => null);
      const data = record(record(body)?.data);
      if (!response.ok || !data) {
        console.error("[push] receipts refused by Expo", {
          status: response.status,
          codes: requestErrorCodes(body),
        });
        continue;
      }
      for (const id of ids) {
        if (data[id] !== undefined) receipts.set(id, expoDelivery(data[id], "receipt"));
      }
    } catch (error) {
      console.error("[push] Expo unreachable (receipts)", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return receipts;
}
