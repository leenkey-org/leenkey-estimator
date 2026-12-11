"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/shared/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { InlineAlert } from "@/components/shared/inline-alert";
import { Input } from "@/components/shared/input";
import { frSaleFile } from "@/lib/i18n/sections/saleFile";
import type { NotaryContactField } from "@/lib/validations/notary";
import { removeNotaryContact, saveNotaryContact } from "../notary-actions";
import type { NotaryContact } from "../queries";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { saleFile: frSaleFile } as const;

const t = fr.saleFile.seller.notaryContact;

const FIELDS: readonly NotaryContactField[] = ["name", "office", "email", "phone", "address"];

/**
 * « Votre notaire » in the tab « Documents » (DECISIONS.md 2026-12-02): the
 * contact of the seller's notary, then « Modifier » and « Retirer »; the
 * form when there is none or while it changes. The email opens a message to
 * the notary. Read and written by the seller only.
 */
export function NotaryContactCard({
  propertyId,
  contact,
  readOnly,
}: {
  propertyId: string;
  contact: NotaryContact | null;
  /** A property that no longer changes (suspended, sold): shown only. */
  readOnly: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<NotaryContactField, string>>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const firstField = useRef<HTMLInputElement>(null);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const values = Object.fromEntries(
      FIELDS.map((field) => [field, String(data.get(field) ?? "")]),
    );
    setFailure(null);
    setNotice(null);
    start(async () => {
      const result = await saveNotaryContact({ propertyId, ...values }).catch(() => null);
      if (!result) return setFailure(t.errors.unavailable);
      if (!result.ok) {
        if (result.error === "invalid") {
          setErrors(Object.fromEntries(result.fields.map((field) => [field, t.errors[field]])));
          setFailure(t.errors.summary(result.fields.length));
          const first = result.fields[0];
          if (first) formRef.current?.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
          return;
        }
        return setFailure(result.error === "not_found" ? t.errors.not_found : t.errors.unavailable);
      }
      setErrors({});
      setEditing(false);
      setNotice(t.saved);
      router.refresh();
    });
  };

  const form = (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-4">
      {failure ? (
        <InlineAlert tone="danger" live>
          {failure}
        </InlineAlert>
      ) : null}
      <Input
        ref={firstField}
        name="name"
        label={t.labels.name}
        placeholder={t.placeholders.name}
        defaultValue={contact?.name ?? ""}
        autoComplete="off"
        maxLength={120}
        required
        error={errors.name}
      />
      <Input
        name="office"
        label={t.labels.office}
        placeholder={t.placeholders.office}
        defaultValue={contact?.office ?? ""}
        autoComplete="off"
        maxLength={160}
        required
        error={errors.office}
      />
      <Input
        name="email"
        type="email"
        inputMode="email"
        label={t.labels.email}
        defaultValue={contact?.email ?? ""}
        autoComplete="off"
        maxLength={254}
        required
        error={errors.email}
      />
      <Input
        name="phone"
        type="tel"
        inputMode="tel"
        label={t.labels.phone}
        defaultValue={contact?.phone ?? ""}
        autoComplete="off"
        maxLength={30}
        required
        error={errors.phone}
      />
      <Input
        name="address"
        label={t.labels.address}
        optional
        defaultValue={contact?.address ?? ""}
        autoComplete="off"
        maxLength={300}
        error={errors.address}
      />
      <div className="flex flex-wrap gap-2.5">
        <Button type="submit" size="sm" disabled={pending} aria-busy={pending || undefined}>
          {pending ? t.saving : t.save}
        </Button>
        {contact ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={() => {
              setEditing(false);
              setErrors({});
              setFailure(null);
            }}
          >
            {t.cancel}
          </Button>
        ) : null}
      </div>
    </form>
  );

  if (!contact || editing) {
    if (readOnly) return <p className="text-lk-secondary text-lk-ink-2">{t.empty}</p>;
    return (
      <div className="flex flex-col gap-3">
        {notice ? <InlineAlert tone="success">{notice}</InlineAlert> : null}
        {!contact ? <p className="text-lk-secondary text-lk-ink-2">{t.empty}</p> : null}
        {form}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {notice ? <InlineAlert tone="success">{notice}</InlineAlert> : null}
      <dl className="flex flex-col gap-2 text-lk-secondary">
        <div className="flex flex-col">
          <dt className="text-lk-caption text-lk-ink-3">{t.labels.name}</dt>
          <dd className="font-semibold text-lk-ink">{contact.name}</dd>
        </div>
        <div className="flex flex-col">
          <dt className="text-lk-caption text-lk-ink-3">{t.labels.office}</dt>
          <dd className="text-lk-ink">{contact.office}</dd>
        </div>
        <div className="flex flex-col">
          <dt className="text-lk-caption text-lk-ink-3">{t.labels.email}</dt>
          <dd className="break-all">
            <a
              href={`mailto:${contact.email}`}
              className="font-semibold text-lk-blue underline underline-offset-2 hover:no-underline"
              aria-label={`${t.write}\u00A0: ${contact.email}`}
            >
              {contact.email}
            </a>
          </dd>
        </div>
        <div className="flex flex-col">
          <dt className="text-lk-caption text-lk-ink-3">{t.labels.phone}</dt>
          <dd className="text-lk-ink tabular">
            <a
              href={`tel:${contact.phone.replace(/[^0-9+]/g, "")}`}
              className="underline underline-offset-2 hover:no-underline"
            >
              {contact.phone}
            </a>
          </dd>
        </div>
        {contact.address ? (
          <div className="flex flex-col">
            <dt className="text-lk-caption text-lk-ink-3">{t.labels.address}</dt>
            <dd className="text-lk-ink">{contact.address}</dd>
          </div>
        ) : null}
      </dl>
      {readOnly ? null : (
        <div className="flex flex-wrap gap-2.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setNotice(null);
              setEditing(true);
              requestAnimationFrame(() => firstField.current?.focus());
            }}
          >
            {t.edit}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setFailure(null);
              setConfirming(true);
            }}
          >
            {t.remove}
          </Button>
        </div>
      )}
      <ConfirmDialog
        open={confirming}
        title={t.removeDialog.title}
        description={t.removeDialog.description}
        confirmLabel={t.removeDialog.confirm}
        confirmVariant="danger"
        labels={t.removeDialog}
        working={pending}
        error={failure}
        onConfirm={() =>
          start(async () => {
            const result = await removeNotaryContact({ propertyId }).catch(() => null);
            if (!result?.ok) return setFailure(t.errors.unavailable);
            setConfirming(false);
            setNotice(t.removed);
            router.refresh();
          })
        }
        onClose={() => setConfirming(false)}
      />
    </div>
  );
}
