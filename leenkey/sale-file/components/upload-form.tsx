"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/shared/button";
import { Checkbox } from "@/components/shared/checkbox";
import { InlineAlert } from "@/components/shared/inline-alert";
import { Input } from "@/components/shared/input";
import { Select } from "@/components/shared/select";
import { guessDocumentType, type DocumentType } from "@/lib/config/documents";
import { frSaleFile } from "@/lib/i18n/sections/saleFile";
import { DOCUMENT_TITLE_MAX, PRECONTRACT_TYPE } from "@/lib/validations/sale-file";
import { fileDocument } from "../actions";
import { sendSaleFile } from "./send-file";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { saleFile: frSaleFile } as const;

const t = fr.saleFile.seller.upload;
type UploadError = keyof typeof t.errors;

/**
 * « Déposer un document » (SPEC-V2 15): a PDF, a JPEG or a PNG of 20 MB at
 * most, its type chosen at the sending (preselected from the name of the
 * file when it says it). The file goes from the browser to the private
 * bucket through a signed URL made by the server for this one file (a
 * server action carries 4 MB), then the server checks and files it. The
 * avant-contrat is filed once signed, which its seller confirms (it ticks
 * « Avant-contrat signé », DECISIONS.md 2026-12-13).
 */
export function UploadForm({
  propertyId,
  types,
  heading = t.title,
  preselected = null,
}: {
  propertyId: string;
  /** The types offered, the ones of the checklist first (never the DDT: it has its own deposit). */
  types: readonly DocumentType[];
  /** Its title (« Déposer un document »). */
  heading?: string;
  /** The type chosen at first: a piece asked by « Documents à actualiser ou à compléter ». */
  preselected?: DocumentType | null;
}) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  // One type offered (the report of the DPE before the sending): chosen already.
  const only = types.length === 1 ? types[0] : null;
  const initial = only ?? (preselected && types.includes(preselected) ? preselected : null);
  const [type, setType] = useState<DocumentType | "">(initial ?? "");
  const [title, setTitle] = useState(initial ? fr.saleFile.types[initial] : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<UploadError | null>(null);
  const [added, setAdded] = useState(false);
  const [signed, setSigned] = useState(false);
  const [unsigned, setUnsigned] = useState(false);
  const precontract = type === PRECONTRACT_TYPE;

  function choose(chosen: File | null) {
    setFile(chosen);
    setError(null);
    setAdded(false);
    if (!chosen) return;
    const guessed = guessDocumentType(chosen.name);
    if (guessed && types.includes(guessed)) {
      setType(guessed);
      if (!title.trim()) setTitle(fr.saleFile.types[guessed]);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setAdded(false);
    if (!file || !type || !title.trim()) return setError("invalid");
    if (precontract && !signed) return setUnsigned(true);
    setBusy(true);
    setError(null);
    try {
      const sent = await sendSaleFile(propertyId, file);
      if (!sent.ok) return setError(sent.error);
      const filed = await fileDocument({
        propertyId,
        path: sent.path,
        type,
        title,
        ...(precontract ? { signedConfirmed: signed } : {}),
      });
      if (!filed.ok) return setError(filed.error);
      setFile(null);
      setType(only ?? "");
      setTitle(only ? fr.saleFile.types[only] : "");
      setSigned(false);
      if (fileRef.current) fileRef.current.value = "";
      setAdded(true);
      router.refresh();
    } catch (caught) {
      console.error("[sale-file] document not sent", caught);
      setError("unavailable");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <h3 className="text-lk-body font-semibold text-lk-ink">{heading}</h3>
      <Input
        ref={fileRef}
        type="file"
        label={t.file}
        help={t.fileHelp}
        accept="application/pdf,image/jpeg,image/png"
        onChange={(event) => choose(event.target.files?.[0] ?? null)}
        className="h-auto py-2.5"
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Select
          label={t.type}
          placeholder={t.typePlaceholder}
          value={type}
          onChange={(event) => {
            const next = event.target.value as DocumentType | "";
            // The name follows the type while it is still the label of a type.
            const labels: readonly string[] = Object.values(fr.saleFile.types);
            if (next && (!title.trim() || labels.includes(title))) {
              setTitle(fr.saleFile.types[next]);
            }
            setType(next);
          }}
        >
          {types.map((value) => (
            <option key={value} value={value}>
              {fr.saleFile.types[value]}
            </option>
          ))}
        </Select>
        <Input
          label={t.name}
          help={t.nameHelp}
          value={title}
          maxLength={DOCUMENT_TITLE_MAX}
          onChange={(event) => setTitle(event.target.value)}
        />
      </div>
      {precontract ? (
        <div className="flex flex-col gap-1">
          <Checkbox
            label={t.signed}
            checked={signed}
            error={unsigned && !signed ? t.unsigned : undefined}
            onChange={(event) => {
              setSigned(event.target.checked);
              setUnsigned(false);
            }}
          />
          <p className="pl-8 text-lk-caption text-pretty text-lk-ink-3">{t.signedHelp}</p>
        </div>
      ) : null}
      {error ? <InlineAlert tone="danger">{t.errors[error]}</InlineAlert> : null}
      {added ? <InlineAlert tone="success">{t.added}</InlineAlert> : null}
      {busy ? (
        <p role="status" className="text-lk-caption text-lk-ink-3">
          {t.sending}
        </p>
      ) : null}
      <Button type="submit" variant="secondary" loading={busy} className="self-start">
        {t.submit}
      </Button>
    </form>
  );
}
