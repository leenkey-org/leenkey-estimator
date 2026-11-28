"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/shared/button";
import { Checkbox } from "@/components/shared/checkbox";
import { InlineAlert } from "@/components/shared/inline-alert";
import { Input } from "@/components/shared/input";
import { Select } from "@/components/shared/select";
import { Textarea } from "@/components/shared/textarea";
import {
  cancelDiagnosticRule,
  previewDiagnosticRule,
  saveDiagnosticRule,
  type ImpactResult,
  type RuleError,
} from "@/leenkey/admin/diagnostics/actions";
import type { DiagnosticRequirement, DiagnosticStage, DocumentType } from "@/lib/config/documents";
import { frAdminDiagnostics } from "@/lib/i18n/sections/adminDiagnostics";
import {
  DPE_CLASSES,
  DPE_KINDS,
  RULE_NOTE_MAX,
  type DiagnosticRuleInput,
} from "@/lib/validations/admin-diagnostics";
import type { Database } from "@/types/database";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { adminDiagnostics: frAdminDiagnostics } as const;

const t = fr.adminDiagnostics;

type PropertyType = Database["public"]["Enums"]["property_type"];
const TYPES: readonly PropertyType[] = ["appartement", "maison", "terrain", "autre"];
const REQUIREMENTS: readonly DiagnosticRequirement[] = ["required", "optional", "not_applicable"];
const STAGES: readonly DiagnosticStage[] = [
  "none",
  "publication",
  "first_visit",
  "offer",
  "agreement",
];

/** A version as the form holds it: the fields of diagnosticRuleSchema. */
export type RuleDraft = Omit<DiagnosticRuleInput, "diagnostic" | "from" | "note">;

type Tri = "any" | "yes" | "no";
const triOf = (value: boolean | null): Tri => (value === null ? "any" : value ? "yes" : "no");
const boolOf = (value: Tri): boolean | null => (value === "any" ? null : value === "yes");
const yearOf = (value: string): number | null => (value.trim() === "" ? null : Number(value));

type Impact = Extract<ImpactResult, { ok: true }>["data"];

/**
 * A new version of the rule of a diagnostic (DECISIONS.md 2026-11-27):
 * fixed controls (types of property, co-ownership, exemption, classes and
 * kind of the DPE, years), what it asks when the conditions are met and
 * otherwise, the stage it blocks, its validity, a note, its date (today or
 * later). « Voir l'impact » first (read-only), then « Enregistrer la
 * version ». « Désactiver ce diagnostic » fills a version « non applicable »
 * for every property, to save the same way.
 */
export function DiagnosticRuleForm({
  diagnostic,
  initial,
  today,
}: {
  diagnostic: DocumentType;
  /** The version the form starts from: the one in force (or programmée). */
  initial: RuleDraft;
  /** « 2026-11-27 », in Paris: the earliest date. */
  today: string;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<RuleDraft>(initial);
  const [from, setFrom] = useState(today);
  const [note, setNote] = useState("");
  const [impact, setImpact] = useState<Impact | null>(null);
  const [error, setError] = useState<RuleError | "impact" | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, startBusy] = useTransition();

  const change = (next: Partial<RuleDraft>) => {
    setDraft((current) => ({ ...current, ...next }));
    setImpact(null);
    setSaved(false);
  };
  const input = (): DiagnosticRuleInput => ({ ...draft, diagnostic, from, note });
  const toggle = <T extends string>(list: readonly T[], value: T, on: boolean): T[] =>
    on ? [...list.filter((item) => item !== value), value] : list.filter((item) => item !== value);

  function preview() {
    setError(null);
    startBusy(async () => {
      const result = await previewDiagnosticRule(input());
      if (!result.ok) return setError(result.error === "unavailable" ? "impact" : result.error);
      setImpact(result.data);
    });
  }

  function save(event: FormEvent) {
    event.preventDefault();
    setError(null);
    startBusy(async () => {
      const result = await saveDiagnosticRule(input());
      if (!result.ok) return setError(result.error);
      setSaved(true);
      setImpact(null);
      setNote("");
      router.refresh();
    });
  }

  function deactivate() {
    change({
      propertyTypes: [...TYPES],
      coownership: null,
      dpeExempt: null,
      dpeClasses: [],
      dpeKinds: [],
      builtBefore: null,
      builtFrom: null,
      requirement: "not_applicable",
      otherwise: "not_applicable",
      blockingStage: "none",
    });
  }

  const message =
    error === null ? null : error === "impact" ? t.impact.error : t.form.errors[error];

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-lk-h3 font-bold text-wide text-lk-ink">{t.form.title}</h2>
        <p className="max-w-lk-prose text-lk-secondary text-pretty text-lk-ink-2">{t.form.intro}</p>
      </div>

      <Input
        type="date"
        label={t.form.from}
        help={t.form.fromHelp}
        min={today}
        value={from}
        onChange={(event) => {
          setFrom(event.target.value);
          setImpact(null);
        }}
        containerClassName="max-w-60"
      />

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-lk-label font-semibold text-lk-ink">{t.form.types}</legend>
        <p className="-mt-1 text-lk-caption text-lk-ink-3">{t.form.typesHelp}</p>
        <div className="flex flex-wrap gap-x-6 gap-y-3">
          {TYPES.map((type) => (
            <Checkbox
              key={type}
              label={t.types[type]}
              checked={draft.propertyTypes.includes(type)}
              onChange={(event) =>
                change({ propertyTypes: toggle(draft.propertyTypes, type, event.target.checked) })
              }
            />
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-lk-label font-semibold text-lk-ink">
          {t.form.conditions}
        </legend>
        <p className="-mt-1 max-w-lk-prose text-lk-caption text-lk-ink-3">
          {t.form.conditionsHelp}
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select
            label={t.form.coownership}
            value={triOf(draft.coownership)}
            onChange={(event) => change({ coownership: boolOf(event.target.value as Tri) })}
          >
            <option value="any">{t.form.any}</option>
            <option value="yes">{t.form.yes}</option>
            <option value="no">{t.form.no}</option>
          </Select>
          <Select
            label={t.form.exempt}
            value={triOf(draft.dpeExempt)}
            onChange={(event) => change({ dpeExempt: boolOf(event.target.value as Tri) })}
          >
            <option value="any">{t.form.any}</option>
            <option value="yes">{t.form.yes}</option>
            <option value="no">{t.form.no}</option>
          </Select>
        </div>
        <div className="flex flex-col gap-2">
          <p className="text-lk-label font-medium text-lk-ink">{t.form.classes}</p>
          <div className="flex flex-wrap gap-x-5 gap-y-3">
            {DPE_CLASSES.map((value) => (
              <Checkbox
                key={value}
                label={value}
                aria-label={`${t.form.classes} ${value}`}
                checked={draft.dpeClasses.includes(value)}
                onChange={(event) =>
                  change({ dpeClasses: toggle(draft.dpeClasses, value, event.target.checked) })
                }
              />
            ))}
          </div>
          <p className="text-lk-caption text-lk-ink-3">{t.form.classesHelp}</p>
        </div>
        <div className="flex flex-col gap-2">
          <p className="text-lk-label font-medium text-lk-ink">{t.form.kinds}</p>
          <div className="flex flex-wrap gap-x-5 gap-y-3">
            {DPE_KINDS.map((value) => (
              <Checkbox
                key={value}
                label={t.kinds[value]}
                checked={draft.dpeKinds.includes(value)}
                onChange={(event) =>
                  change({ dpeKinds: toggle(draft.dpeKinds, value, event.target.checked) })
                }
              />
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            type="number"
            inputMode="numeric"
            label={t.form.builtBefore}
            min={1800}
            max={2100}
            value={draft.builtBefore ?? ""}
            onChange={(event) => change({ builtBefore: yearOf(event.target.value) })}
          />
          <Input
            type="number"
            inputMode="numeric"
            label={t.form.builtFrom}
            min={1800}
            max={2100}
            value={draft.builtFrom ?? ""}
            onChange={(event) => change({ builtFrom: yearOf(event.target.value) })}
          />
        </div>
      </fieldset>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Select
          label={t.form.requirement}
          value={draft.requirement}
          onChange={(event) => change({ requirement: event.target.value as DiagnosticRequirement })}
        >
          {REQUIREMENTS.map((value) => (
            <option key={value} value={value}>
              {t.requirement[value]}
            </option>
          ))}
        </Select>
        <Select
          label={t.form.otherwise}
          value={draft.otherwise}
          onChange={(event) => change({ otherwise: event.target.value as DiagnosticRequirement })}
        >
          {REQUIREMENTS.map((value) => (
            <option key={value} value={value}>
              {t.requirement[value]}
            </option>
          ))}
        </Select>
        <Select
          label={t.form.stage}
          help={t.stageHelp[draft.blockingStage]}
          value={draft.blockingStage}
          onChange={(event) => change({ blockingStage: event.target.value as DiagnosticStage })}
        >
          {STAGES.map((value) => (
            <option key={value} value={value}>
              {t.stage[value]}
            </option>
          ))}
        </Select>
        <Input
          type="number"
          inputMode="numeric"
          label={t.form.validity}
          help={t.form.validityHelp}
          min={1}
          max={600}
          value={draft.validityMonths ?? ""}
          onChange={(event) => change({ validityMonths: yearOf(event.target.value) })}
        />
      </div>

      <Textarea
        label={t.form.note}
        value={note}
        maxLength={RULE_NOTE_MAX}
        rows={3}
        onChange={(event) => setNote(event.target.value)}
      />

      {impact ? (
        <section
          aria-label={t.impact.title}
          className="flex flex-col gap-3 rounded-lk-md border border-lk-line bg-lk-stone-2 p-4"
        >
          <div className="flex flex-col gap-1">
            <h3 className="text-lk-body font-semibold text-lk-ink">{t.impact.title}</h3>
            <p className="text-lk-caption text-lk-ink-2">{t.impact.lead}</p>
          </div>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(
              [
                [
                  t.impact.changed,
                  impact.changed,
                  impact.changedPublished,
                  impact.changedWithVisit,
                ],
                [
                  t.impact.blocked,
                  impact.blocked,
                  impact.blockedPublished,
                  impact.blockedWithVisit,
                ],
              ] as const
            ).map(([label, total, published, withVisit]) => (
              <div key={label} className="flex flex-col gap-1 rounded-lk-md bg-lk-surface p-3">
                <dt className="text-lk-caption text-lk-ink-2">{label}</dt>
                <dd className="text-lk-h3 font-bold text-lk-ink tabular">{total}</dd>
                <dd className="text-lk-caption text-lk-ink-3 tabular">
                  {t.impact.published} : {published} · {t.impact.withVisit} : {withVisit}
                </dd>
              </div>
            ))}
          </dl>
          <p className="text-lk-caption text-lk-ink-2">{t.impact.note}</p>
        </section>
      ) : null}

      {message ? <InlineAlert tone="danger">{message}</InlineAlert> : null}
      {saved ? <InlineAlert tone="success">{t.form.saved}</InlineAlert> : null}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="secondary" loading={busy && !impact} onClick={preview}>
          {t.form.preview}
        </Button>
        <Button type="submit" loading={busy} disabled={!impact}>
          {t.form.save}
        </Button>
      </div>
      <div className="flex flex-col gap-1 border-t border-lk-line pt-4">
        <Button type="button" variant="secondary" className="self-start" onClick={deactivate}>
          {t.form.deactivate}
        </Button>
        <p className="max-w-lk-prose text-lk-caption text-lk-ink-3">{t.form.deactivateHelp}</p>
      </div>
    </form>
  );
}

/** « Annuler cette version »: a version programmée, before it starts. */
export function CancelRuleButton({ ruleId }: { ruleId: string }) {
  const router = useRouter();
  const [busy, startBusy] = useTransition();
  const [failed, setFailed] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        variant="secondary"
        className="self-start"
        loading={busy}
        onClick={() =>
          startBusy(async () => {
            setFailed(false);
            const result = await cancelDiagnosticRule({ ruleId });
            if (!result.ok) return setFailed(true);
            router.refresh();
          })
        }
      >
        {t.detail.cancel}
      </Button>
      {failed ? <InlineAlert tone="danger">{t.detail.cancelError}</InlineAlert> : null}
    </div>
  );
}
