import { z } from "zod";
import { storeExpoToken } from "@/core/notifications/expo-token";

// L1-22 (SPEC-V2 section 10): a notification marked read, and the email
// preferences of an account (profiles.notification_prefs, SPEC 4: messages,
// offers, alerts).

export const notificationIdSchema = z.string().uuid();

export const NOTIFICATION_PREFERENCES = ["email_messages", "email_offers", "email_alerts"] as const;
export type NotificationPreference = (typeof NOTIFICATION_PREFERENCES)[number];

export const notificationPreferencesSchema = z.object({
  email_messages: z.boolean(),
  email_offers: z.boolean(),
  email_alerts: z.boolean(),
});
export type NotificationPreferences = z.infer<typeof notificationPreferencesSchema>;

/** What a form changes: one preference or more, the others kept. */
export const notificationPreferencesUpdateSchema = notificationPreferencesSchema
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0);

// APP-01: the push token of a phone, as the Expo shell gives it
// (« ExponentPushToken[xxxx] », DECISIONS.md 2026-12-25), and its platform.
// What is stored is « expo:xxxx » (core/notifications/expo-token.ts): the
// brackets do not pass the check of push_devices.token, whose rules
// (letters, digits, « _ : . - », 16 to 4096 characters) the stored form
// follows. Nothing else is accepted from a page.
const STORED_PUSH_TOKEN = /^[A-Za-z0-9_:.-]+$/;

export const pushDeviceSchema = z
  .object({
    token: z.string().min(16).max(300),
    platform: z.enum(["ios", "android"]),
  })
  .transform((value, context) => {
    const token = storeExpoToken(value.token);
    if (!token || token.length < 16 || !STORED_PUSH_TOKEN.test(token)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ["token"], message: "invalid" });
      return z.NEVER;
    }
    return { token, platform: value.platform };
  });
export type PushDeviceInput = z.infer<typeof pushDeviceSchema>;

/** The preferences of an account as stored, missing keys on (the default of SPEC 4). */
export function readNotificationPreferences(value: unknown): NotificationPreferences {
  const stored =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  return {
    email_messages: stored.email_messages !== false,
    email_offers: stored.email_offers !== false,
    email_alerts: stored.email_alerts !== false,
  };
}
