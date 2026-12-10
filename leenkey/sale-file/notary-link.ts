import { createHash } from "node:crypto";
import { SALE_FILE_EXTENSIONS } from "@/lib/config/documents";

// The link of a sale file sent to the notary (DECISIONS.md 2026-12-10):
// plain functions for the server, the page of the notary and the tests. The
// token is 32 random bytes in base64url, made by the database
// (notary_transmission_send), which keeps only its sha256: the same hash as
// below.

/** Days a link is valid (notary_transmission_send). */
export const NOTARY_LINK_DAYS = 30;
/** A ZIP is offered up to this total; above, the pieces one by one (Vercel limits). */
export const NOTARY_ZIP_MAX_BYTES = 100 * 1024 * 1024;

const TOKEN = /^[A-Za-z0-9_-]{43}$/;

/** A token as the database makes them: anything else is refused before any request. */
export function isNotaryToken(value: unknown): value is string {
  return typeof value === "string" && TOKEN.test(value);
}

/** The sha256 of a token, in hex: what the database stores and compares. */
export function hashNotaryToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** A short reference of a token for the logs, never the token itself. */
export function tokenReference(token: string): string {
  return hashNotaryToken(token).slice(0, 12);
}

/** The page of a link: « /notaire/<token> ». */
export const notaryPagePath = (token: string) => `/notaire/${token}`;
export const notaryPiecePath = (token: string, documentId: string) =>
  `/notaire/${token}/piece/${documentId}`;
export const notaryZipPath = (token: string) => `/notaire/${token}/zip`;

/** Whether the pieces go in one ZIP: at least one, and 100 MB at most in all. */
export function zipAllowed(sizes: readonly number[], max: number = NOTARY_ZIP_MAX_BYTES): boolean {
  if (sizes.length === 0) return false;
  const total = sizes.reduce((sum, size) => sum + Math.max(0, size), 0);
  return total <= max;
}

/** « Plan de la cave » → « plan-de-la-cave »: letters and digits, without accents. */
function slug(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

const extensionOf = (mime: string): string =>
  (SALE_FILE_EXTENSIONS as Record<string, string>)[mime] ?? "pdf";

/**
 * The name a piece is downloaded under: its title (or its type), its
 * extension from its type of file; never the name of the file in storage.
 * `taken`: the names already used in a ZIP, a suffix keeps each one apart.
 */
export function notaryFileName(
  piece: { title: string; typeLabel: string; mimeType: string },
  taken?: Set<string>,
): string {
  const base = slug(piece.title) || slug(piece.typeLabel) || "piece";
  const extension = extensionOf(piece.mimeType);
  let name = `${base}.${extension}`;
  for (let n = 2; taken?.has(name); n += 1) name = `${base}-${n}.${extension}`;
  taken?.add(name);
  return name;
}

/** The header of a download, with the name in ASCII (RFC 6266). */
export function attachmentHeader(fileName: string): string {
  return `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

/** The statuses of a transmission (notary_transmissions.status). */
export type NotaryStatus =
  | "draft"
  | "review_requested"
  | "checked"
  | "missing_piece"
  | "sent"
  | "revoked"
  | "expired";

export const OPEN_STATUSES: readonly NotaryStatus[] = [
  "draft",
  "review_requested",
  "checked",
  "missing_piece",
];

const STATUSES: readonly NotaryStatus[] = [...OPEN_STATUSES, "sent", "revoked", "expired"];

export const isNotaryStatus = (value: unknown): value is NotaryStatus =>
  typeof value === "string" && (STATUSES as readonly string[]).includes(value);

/** A link sent whose 30 days have passed reads « expiré », even before the database marks it. */
export function effectiveStatus(
  status: NotaryStatus,
  expiresAt: string | null,
  now: Date = new Date(),
): NotaryStatus {
  if (status === "sent" && expiresAt && Date.parse(expiresAt) <= now.getTime()) return "expired";
  return status;
}
