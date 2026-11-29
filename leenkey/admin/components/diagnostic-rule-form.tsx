"use client";

import { useEffect, useState, useTransition, type FormEvent } from "react";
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
import { parisInstant } from "@/leenkey/visits/dates";
import { formatDay } from "@/lib/format";
import { frAdminDiagnostics } from "@/lib/i18n/sections/adminDiagnostics";
import {
  diagnosticRuleSchema,
  DPE_CLASSES,
  DPE_KINDS,
  RULE_NOTE_MAX,
  ruleStartProblem,
  type DiagnosticRuleInput,
  type RuleStart,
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

/** A version as the form holds it: the fields of diagnosticRuleSchema but its start and note. */
export type RuleDraft = Omit<DiagnosticRuleInput, "diagnostic" | "start" | "note">;

type Tri = "any" | "yes" | "no";
const triOf = (value: boolean | null): Tri => (value === null ? "any" : value ? "yes" : "no");
const boolOf = (value: Tri): boolean | null => (value === "any" ? null : value === "yes");
const yearOf = (value: string): number | null => (value.trim() === "" ? null : Number(value));

type Impact = Extract<ImpactResult, { ok: true }>["data"];
type FieldErrors = Partial<Record<"start" | "propertyTypes" | "builtFrom" | "blockingStage", true>>;

/** « immédiatement », « le 30 novembre 2026 à 0 h »: when a start applies. */
export function startWords(start: RuleStart): string {
  return "immediate" in start ? t.form.immediately : t.form.onDay(formatDay(start.day));
}

/**
 * A new version of the rule of a diagnostic (DECISIONS.md 2026-11-27):
 * when it starts, always chosen (« Tout de suite » or « À partir du » a
 * day, never empty), fixed controls (types of property, co-ownership,
 * exemption, classes and kind of the DPE, years), what it asks when the
 * conditions are met and otherwise, the stage it blocks, its validity, a
 * note. « Voir l'impact » first (read-only): it keeps the version it was
 * read for, and « Enregistrer » saves that very one; any change afterwards
 * asks for the impact again. Locked until the page is interactive.
 * « Désactiver ce diagnostic » fills a version « non applicable » for
 * every property, to save the same way.
 */
export function DiagnosticRuleForm({
  diagnostic,
  initial,
  tomorrow,
  scheduled,
}: {
  diagnostic: DocumentType;
  /** The version the form starts from: the one in force (or programmée). */
  initial: RuleDraft;
  /** « 2026-11-30 », in Paris: the earliest day of « À partir du ». */
  tomorrow: string;
  /** The version programmée, if any: its start (it is replaced by an earlier one). */
  scheduled: { from: string } | null;
}) {
  const router = useRouter();
  const [hydrated, setHydrated] = useState(false);
  const [draft, setDraft] = useState<RuleDraft>(initial);
  const [mode, setMode] = useState<"immediate" | "day">("immediate");
  const [day, setDay] = useState(tomorrow);
  const [note, setNote] = useState("");
  // The impact and the very version it was read for.
  const [previewed, setPreviewed] = useState<{ input: DiagnosticRuleInput; impact: Impact } | null>(
    null,
  );
  const [error, setError] = useState<RuleError | "impact" | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();

  useEffect(() => setHydrated(true), []);

  const stale = () => {
    setPreviewed(null);
    setSaved(null);
  };
  const change = (next: Partial<RuleDraft>) => {
    setDraft((current) => ({ ...current, ...next }));
    stale();
  };
  const start: RuleStart = mode === "immediate" ? { immediate: true } : { day };
  const input = (): DiagnosticRuleInput => ({ ...draft, diagnostic, start, note });
  const toggle = <T extends string>(list: readonly T[], value: T, on: boolean): T[] =>
    on ? [...list.filter((item) => item !== value), value] : list.filter((item) => item !== value);

  /** The fields in error, read as the server reads them; none: the version may be read. */
  function check(value: DiagnosticRuleInput): boolean {
    const parsed = diagnosticRuleSchema.safeParse(value);
    const errors: FieldErrors = {};
    for (const issue of parsed.success ? [] : parsed.error.issues) {
      const field = issue.path[0];
      if (
        field === "start" ||
        field === "propertyTypes" ||
        field === "builtFrom" ||
        field === "blockingStage"
      ) {
        errors[field] = true;
      }
    }
    if (parsed.success && ruleStartProblem(parsed.data.start, new Date())) errors.start = true;
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  function preview() {
    setError(null);
    const value = input();
    if (!check(value)) return;
    startBusy(async () => {
      const result = await previewDiagnosticRule(value);
      if (!result.ok) return setError(result.error === "unavailable" ? "impact" : result.error);
      setPreviewed({ input: value, impact: result.data });
    });
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (!previewed) return;
    setError(null);
    // Exactly the version whose impact was read.
    const value = previewed.input;
    startBusy(async () => {
      const result = await saveDiagnosticRule(value);
      if (!result.ok) return setError(result.error);
      setSaved(startWords(value.start));
      setPreviewed(null);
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
  const impact = previewed?.impact ?? null;
  const when = previewed ? startWords(previewed.input.start) : startWords(start);
  // A version programmée from this start on is cancelled by this one.
  const startsAt = (value: RuleStart) =>
    "immediate" in value ? Date.now() : (parisInstant(value.day, "00:00")?.getTime() ?? 0);
  const replaced =
    previewed && scheduled && Date.parse(scheduled.from) >= startsAt(previewed.input.start)
      ? scheduled.from
      : null;

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-5" aria-busy={!hydrated}>
      <div className="flex flex-col gap-1">
        <h2 className="text-lk-h3 font-bold text-wide text-lk-ink">{t.form.title}</h2>
        <p className="max-w-lk-prose text-lk-secondary text-pretty text-lk-ink-2">{t.form.intro}</p>
        {hydrated ? null : (
          <p role="status" className="text-lk-caption text-lk-ink-3">
            {t.form.loading}
          </p>
        )}
      </div>

      <fieldset disabled={!hydrated || busy} className="flex flex-col gap-5">
        <fieldset
          className="flex flex-col gap-3"
          aria-invalid={fieldErrors.start ? true : undefined}
          aria-describedby={fieldErrors.start ? "rule-start-error" : undefined}
        >
          <legend className="mb-1 text-lk-label font-semibold text-lk-ink">{t.form.start}</legend>
          <label className="flex min-h-11 items-center gap-3 text-lk-secondary text-lk-ink">
            <input
              type="radio"
              name="rule-start"
              className="size-5 accent-lk-blue"
              checked={mode === "immediate"}
              onChange={() => {
                setMode("immediate");
                stale();
              }}
            />
            {t.form.now}
          </label>
          <label className="flex min-h-11 items-center gap-3 text-lk-secondary text-lk-ink">
            <input
              type="radio"
              name="rule-start"
              className="size-5 accent-lk-blue"
              checked={mode === "day"}
              onChange={() => {
                setMode("day");
                stale();
              }}
            />
            {t.form.fromDay}
          </label>
          {mode === "day" ? (
            <Input
              type="date"
              label={t.form.day}
              help={t.form.dayHelp}
              min={tomorrow}
              value={day}
              error={fieldErrors.start ? t.form.dayError : undefined}
              onChange={(event) => {
                setDay(event.target.value);
                stale();
              }}
              containerClassName="max-w-60 pl-8"
            />
          ) : null}
          {fieldErrors.start && mode === "immediate" ? (
            <p id="rule-start-error" className="text-lk-caption font-medium text-lk-danger-fg">
              {t.form.dayError}
            </p>
          ) : null}
        </fieldset>

        <fieldset
          className="flex flex-col gap-3"
          aria-invalid={fieldErrors.propertyTypes ? true : undefined}
          aria-describedby={fieldErrors.propertyTypes ? "rule-types-error" : "rule-types-help"}
        >
          <legend className="mb-1 text-lk-label font-semibold text-lk-ink">{t.form.types}</legend>
          <p id="rule-types-help" className="-mt-1 text-lk-caption text-lk-ink-3">
            {t.form.typesHelp}
          </p>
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
          {fieldErrors.propertyTypes ? (
            <p id="rule-types-error" className="text-lk-caption font-medium text-lk-danger-fg">
              {t.form.typesError}
            </p>
          ) : null}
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
          <fieldset className="flex flex-col gap-2" aria-describedby="rule-classes-help">
            <legend className="mb-1 text-lk-label font-medium text-lk-ink">{t.form.classes}</legend>
            <div className="flex flex-wrap gap-x-5 gap-y-3">
              {DPE_CLASSES.map((value) => (
                <Checkbox
                  key={value}
                  label={value}
                  checked={draft.dpeClasses.includes(value)}
                  onChange={(event) =>
                    change({ dpeClasses: toggle(draft.dpeClasses, value, event.target.checked) })
                  }
                />
              ))}
            </div>
            <p id="rule-classes-help" className="text-lk-caption text-lk-ink-3">
              {t.form.classesHelp}
            </p>
          </fieldset>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-lk-label font-medium text-lk-ink">{t.form.kinds}</legend>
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
          </fieldset>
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
              error={fieldErrors.builtFrom ? t.form.yearsError : undefined}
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
            onChange={(event) =>
              change({ requirement: event.target.value as DiagnosticRequirement })
            }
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
            error={fieldErrors.blockingStage ? t.form.stageError : undefined}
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
          onChange={(event) => {
            setNote(event.target.value);
            stale();
          }}
        />
      </fieldset>

      {impact ? (
        <section
          aria-label={t.impact.title}
          className="flex flex-col gap-3 rounded-lk-md border border-lk-line bg-lk-stone-2 p-4"
        >
          <div className="flex flex-col gap-1">
            <h3 className="text-lk-body font-semibold text-lk-ink">{t.impact.title}</h3>
            <p className="font-semibold text-lk-secondary text-lk-ink">{t.form.effective(when)}</p>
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
          {replaced ? (
            <InlineAlert tone="warning" live={false}>
              {t.form.replaces(legalDay(replaced))}
            </InlineAlert>
          ) : null}
          <p className="text-lk-caption text-lk-ink-2">{t.impact.note}</p>
        </section>
      ) : null}

      {message ? <InlineAlert tone="danger">{message}</InlineAlert> : null}
      {saved ? <InlineAlert tone="success">{t.form.saved(saved)}</InlineAlert> : null}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="secondary"
          loading={busy && !impact}
          disabled={!hydrated || busy}
          onClick={preview}
        >
          {t.form.preview}
        </Button>
        <Button
          type="submit"
          loading={busy && impact !== null}
          disabled={!impact || busy}
          // The date in its label: on a phone it wraps rather than widens the page.
          className="h-auto min-h-11 max-w-full py-2 text-center whitespace-normal"
        >
          {impact ? t.form.saveWhen(when) : t.form.save}
        </Button>
      </div>
      <div className="flex flex-col gap-1 border-t border-lk-line pt-4">
        <Button
          type="button"
          variant="secondary"
          className="self-start"
          disabled={!hydrated || busy}
          onClick={deactivate}
        >
          {t.form.deactivate}
        </Button>
        <p className="max-w-lk-prose text-lk-caption text-lk-ink-3">{t.form.deactivateHelp}</p>
      </div>
    </form>
  );
}

/** « 30 novembre 2026 » (Paris) of an instant. */
function legalDay(value: string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(value));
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
