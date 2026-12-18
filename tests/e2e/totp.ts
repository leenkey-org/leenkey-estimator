import { createHmac } from "node:crypto";

// The code of an authenticator app (TOTP, RFC 6238 with the defaults every
// app uses and Supabase Auth expects: HMAC-SHA1, 6 digits, steps of 30
// seconds), for the specs of the two-factor authentication. The key is the
// base32 text shown at the setup.

const STEP_SECONDS = 30;
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/** RFC 4648 base32, without padding nor spaces, either case. */
export function base32Decode(text: string): Buffer {
  const clean = text.replace(/[\s=]/g, "").toUpperCase();
  const bytes: number[] = [];
  let bits = 0;
  let value = 0;
  for (const char of clean) {
    const index = ALPHABET.indexOf(char);
    if (index < 0) throw new Error(`not a base32 key: ${char}`);
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((value >>> bits) & 0xff);
    }
  }
  return Buffer.from(bytes);
}

const stepOf = (at: number) => Math.floor(at / 1000 / STEP_SECONDS);

/** The 6-digit code of `secret` at the time `at` (milliseconds). */
export function totp(secret: string, at = Date.now()): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(stepOf(at)));
  const digest = createHmac("sha1", base32Decode(secret)).update(counter).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 1_000_000).padStart(6, "0");
}

/** A code that is not the one of now, of the step before nor of the next (the server accepts a drift). */
export function wrongTotp(secret: string, at = Date.now()): string {
  const near = [-1, 0, 1].map((drift) => totp(secret, at + drift * STEP_SECONDS * 1000));
  let candidate = 0;
  while (near.includes(String(candidate).padStart(6, "0"))) candidate += 1;
  return String(candidate).padStart(6, "0");
}

const lastStep = new Map<string, number>();

/**
 * A code never used before by this run for this key: a server may refuse a
 * code twice, so the next step of 30 seconds is waited for when the current
 * one was already used, and a code about to expire is not handed out.
 */
export async function freshTotp(secret: string): Promise<string> {
  for (;;) {
    const now = Date.now();
    const step = stepOf(now);
    const remaining = (step + 1) * STEP_SECONDS * 1000 - now;
    if ((lastStep.get(secret) ?? -1) < step && remaining > 3_000) {
      lastStep.set(secret, step);
      return totp(secret, now);
    }
    await new Promise((resolve) => setTimeout(resolve, Math.min(remaining + 50, 1_000)));
  }
}
