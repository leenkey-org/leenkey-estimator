import "server-only";
import { Zip, ZipPassThrough } from "fflate";
import { createAdminClient } from "@/lib/supabase/admin";
import { createPublicClient } from "@/lib/supabase/public";
import { frSaleFile } from "@/lib/i18n/sections/saleFile";
import type { Database } from "@/types/database";
import { attachmentHeader, isNotaryToken, tokenReference, zipAllowed } from "./notary-link";
import type { NotaryOfferPdf } from "./notary-offer";
import { notaryPieceName } from "./notary-pieces";

// The files of a sale file sent to a notary (DECISIONS.md 2026-12-10). The
// notary has no account: the storage policies of the bucket `documents` let
// no visitor sign a URL, and a function of the database cannot sign one. So
// this module, and only it, reads the files with the service role, the one
// use of it outside the webhooks, the crons and the admin actions (CLAUDE.md
// sections 7 and 14): ALWAYS after the token was checked by the database
// with the anonymous client (notary_transmission_files: a link sent, neither
// cut nor expired, the documents of that transmission only, each opening
// recorded), and for exactly the paths it returned. Nothing else of the
// bucket is ever read here, nothing is written. Each piece is named from its
// number, its type and its date (DECISIONS.md 2026-12-13); the accepted
// offer, drawn by leenkey/sale-file/notary-offer.ts without the service
// role, opens the ZIP.

type NotaryFile = Database["public"]["Functions"]["notary_transmission_files"]["Returns"][number];

/** A signed URL lives as long as for a document opened by its seller (CLAUDE.md 11). */
const SIGNED_SECONDS = 600;

const NO_STORE = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
} as const;

export type NotaryFilesResult =
  | { ok: true; files: NotaryFile[] }
  | { ok: false; error: "invalid" | "unavailable" };

/**
 * The files a token gives access to: one document of its transmission, or
 * all of them (`documentId` null, for the ZIP). The database checks the
 * token and records the opening; `invalid` for a wrong, cut or expired
 * link, or a document outside it.
 */
export async function notaryFiles(
  token: string,
  documentId: string | null,
): Promise<NotaryFilesResult> {
  if (!isNotaryToken(token)) return { ok: false, error: "invalid" };
  const { data, error } = await createPublicClient().rpc("notary_transmission_files", {
    p_token: token,
    ...(documentId ? { p_document_id: documentId } : {}),
  });
  if (error) {
    console.error("[notary] files not read", { link: tokenReference(token), code: error.code });
    return { ok: false, error: "unavailable" };
  }
  return data.length > 0 ? { ok: true, files: data } : { ok: false, error: "invalid" };
}

/** The content of one file the database just returned for a valid token, as a stream. */
async function openFile(file: NotaryFile): Promise<Response | null> {
  const signed = await createAdminClient()
    .storage.from("documents")
    .createSignedUrl(file.storage_path, SIGNED_SECONDS);
  if (signed.error || !signed.data) {
    console.error("[notary] file not signed", { entity_id: file.document_id });
    return null;
  }
  const response = await fetch(signed.data.signedUrl, { cache: "no-store" });
  if (!response.ok || !response.body) {
    console.error("[notary] file not read", {
      entity_id: file.document_id,
      status: response.status,
    });
    return null;
  }
  return response;
}

const nameOf = (file: NotaryFile) =>
  notaryPieceName({
    number: file.piece_number,
    label: frSaleFile.types[file.type],
    date: file.document_date,
    mimeType: file.mime_type,
  });

/** One piece, downloaded under its name (number, type, date; never its storage name). */
export async function notaryPieceResponse(file: NotaryFile): Promise<Response | null> {
  const upstream = await openFile(file);
  if (!upstream?.body) return null;
  const length = upstream.headers.get("content-length");
  return new Response(upstream.body, {
    status: 200,
    headers: {
      ...NO_STORE,
      "Content-Type": file.mime_type,
      "Content-Disposition": attachmentHeader(nameOf(file)),
      ...(length ? { "Content-Length": length } : {}),
    },
  });
}

/**
 * Every piece in one ZIP, the accepted offer first, built while the files
 * are read (stored without compression: PDFs and images are compressed
 * already), so that the server never holds the whole file. Null when the
 * total is over the limit, or when there is nothing to put in it.
 */
export function notaryZipResponse(
  files: NotaryFile[],
  offer: NotaryOfferPdf | null,
  fileName: string,
): Response | null {
  const sizes = [...files.map((file) => file.size_bytes), ...(offer ? [offer.bytes.length] : [])];
  if (!zipAllowed(sizes)) return null;
  let failed = false;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const zip = new Zip((error, chunk, final) => {
        if (failed) return;
        if (error) {
          failed = true;
          controller.error(error);
          return;
        }
        controller.enqueue(chunk);
        if (final) controller.close();
      });
      void (async () => {
        if (offer) {
          const entry = new ZipPassThrough(offer.name);
          zip.add(entry);
          entry.push(offer.bytes, true);
        }
        for (const file of files) {
          const upstream = await openFile(file);
          if (!upstream?.body) throw new Error("file not read");
          const entry = new ZipPassThrough(nameOf(file));
          zip.add(entry);
          const reader = upstream.body.getReader();
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            entry.push(value);
          }
          entry.push(new Uint8Array(0), true);
        }
        zip.end();
      })().catch((error: unknown) => {
        if (failed) return;
        failed = true;
        console.error("[notary] zip not built", {
          error: error instanceof Error ? error.message : String(error),
        });
        zip.terminate();
        controller.error(error);
      });
    },
  });
  return new Response(stream, {
    status: 200,
    headers: {
      ...NO_STORE,
      "Content-Type": "application/zip",
      "Content-Disposition": attachmentHeader(fileName),
    },
  });
}
