import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { InfoNote } from "@/components/shared/info-note";
import { InlineAlert } from "@/components/shared/inline-alert";
import { requireAdmin } from "@/core/auth/session";
import {
  CancelRuleButton,
  DiagnosticRuleForm,
} from "@/leenkey/admin/components/diagnostic-rule-form";
import { adminDiagnostic } from "@/leenkey/admin/diagnostics/queries";
import { ruleSummary, splitVersions, type AdminRule } from "@/leenkey/admin/diagnostics/rules";
import { adminMetadata } from "@/leenkey/admin/metadata";
import { legalDate, legalDateTime } from "@/leenkey/billing/withdrawal";
import { ROUTES } from "@/leenkey/navigation/spaces";
import { parisDayKey } from "@/leenkey/visits/dates";
import { frAdminDiagnostics } from "@/lib/i18n/sections/adminDiagnostics";
import { AdminPage } from "../../_components/admin-page";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { adminDiagnostics: frAdminDiagnostics } as const;

const t = fr.adminDiagnostics;

export const generateMetadata = adminMetadata({ title: t.metaTitle });

type Props = { params: Promise<{ code: string }> };

const card = "flex flex-col gap-2 rounded-lk-xl border border-lk-line bg-lk-surface p-4";

/** When a version applies: « Depuis l'origine », « Depuis le … jusqu'au … ». */
function period(rule: AdminRule): string {
  const start = rule.effectiveFrom ? t.since(legalDateTime(rule.effectiveFrom)) : t.origin;
  return rule.effectiveTo ? `${start} ${t.until(legalDateTime(rule.effectiveTo))}` : start;
}

function Version({ rule, title }: { rule: AdminRule; title?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      {title ? <h2 className="text-lk-body font-semibold text-lk-ink">{title}</h2> : null}
      <p className="text-lk-caption text-lk-ink-3">
        {rule.effectiveFrom && !rule.effectiveTo && Date.parse(rule.effectiveFrom) > Date.now()
          ? t.from(legalDate(rule.effectiveFrom))
          : period(rule)}
      </p>
      {ruleSummary(rule).map((line) => (
        <p key={line} className="text-lk-secondary text-lk-ink">
          {line}
        </p>
      ))}
      <p className="text-lk-caption text-lk-ink-2">
        {t.table.blocking} : {t.stage[rule.blockingStage]} · {t.table.validity} :{" "}
        {rule.validityMonths ? t.months(rule.validityMonths) : t.noValidity}
      </p>
      {rule.note ? <p className="text-lk-caption text-pretty text-lk-ink-2">{rule.note}</p> : null}
      <p className="text-lk-caption text-lk-ink-3">
        {rule.authorName
          ? t.detail.author(rule.authorName)
          : rule.authorId
            ? t.detail.team
            : t.detail.migration}
      </p>
    </div>
  );
}

// One diagnostic (DECISIONS.md 2026-11-27): the version in force, the one
// programmée (cancellable before it starts), a new version (fixed controls,
// « Voir l'impact » before « Enregistrer »), the history of the versions,
// never changed. The page checks the admin role itself.
export default async function AdminDiagnosticPage({ params }: Props) {
  await requireAdmin();
  const { code } = await params;
  const result = await adminDiagnostic(code);
  if (result.ok && !result.data) notFound();
  const back = (
    <Link
      href={ROUTES.adminDiagnostics}
      className="inline-flex min-h-11 items-center gap-1.5 text-lk-label font-semibold text-lk-blue underline-offset-2 hover:underline"
    >
      <ArrowLeft aria-hidden="true" className="size-4" />
      {t.back}
    </Link>
  );
  if (!result.ok || !result.data) {
    return (
      <AdminPage title={t.title} back={back}>
        <InlineAlert tone="danger">{t.error}</InlineAlert>
      </AdminPage>
    );
  }
  const item = result.data;
  const now = new Date();
  const { current, next, past } = splitVersions(item.versions, now);
  const start = next ?? current;
  return (
    <AdminPage title={item.label} titleOnMobile back={back}>
      <div className="-mt-3 flex max-w-lk-prose flex-col gap-3">
        <p className="text-lk-secondary text-pretty text-lk-ink-2">{item.description}</p>
        {item.partOfDdt ? <InfoNote>{t.detail.ddtNote}</InfoNote> : null}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start">
        <div className={`${card} gap-5 md:p-6`}>
          <DiagnosticRuleForm
            diagnostic={item.code}
            tomorrow={parisDayKey(new Date(now.getTime() + 86_400_000))}
            scheduled={next?.effectiveFrom ? { from: next.effectiveFrom } : null}
            initial={{
              propertyTypes: start?.propertyTypes ?? ["appartement", "maison", "terrain", "autre"],
              coownership: start?.coownership ?? null,
              dpeExempt: start?.dpeExempt ?? null,
              dpeClasses: (start?.dpeClasses ?? []).filter(
                (value): value is "A" | "B" | "C" | "D" | "E" | "F" | "G" =>
                  ["A", "B", "C", "D", "E", "F", "G"].includes(value),
              ),
              dpeKinds: (start?.dpeKinds ?? []).filter(
                (value): value is "logement" | "tertiaire" =>
                  value === "logement" || value === "tertiaire",
              ),
              builtBefore: start?.builtBefore ?? null,
              builtFrom: start?.builtFrom ?? null,
              requirement: start?.requirement ?? "not_applicable",
              otherwise: start?.otherwise ?? "not_applicable",
              blockingStage: start?.blockingStage ?? "none",
              validityMonths: start?.validityMonths ?? null,
            }}
          />
        </div>
        <div className="flex flex-col gap-4">
          <section aria-label={t.detail.current} className={card}>
            {current ? (
              <Version rule={current} title={t.detail.current} />
            ) : (
              <p className="text-lk-secondary text-lk-ink-3">{t.none}</p>
            )}
          </section>
          {next ? (
            <section aria-label={t.detail.scheduled} className={card}>
              <Version rule={next} title={t.detail.scheduled} />
              <CancelRuleButton ruleId={next.id} />
            </section>
          ) : null}
          <section aria-labelledby="diagnostic-history" className={card}>
            <h2 id="diagnostic-history" className="text-lk-body font-semibold text-lk-ink">
              {t.detail.history}
            </h2>
            {past.length === 0 ? (
              <p className="text-lk-secondary text-lk-ink-3">{t.detail.historyEmpty}</p>
            ) : (
              <ol className="flex flex-col divide-y divide-lk-line">
                {past.map((rule) => (
                  <li key={rule.id} className="py-3 first:pt-1">
                    <Version rule={rule} />
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>
    </AdminPage>
  );
}
