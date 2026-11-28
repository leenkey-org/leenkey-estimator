import Link from "next/link";
import type { ReactNode } from "react";
import {
  DataTable,
  DataTableCell,
  DataTableHeader,
  DataTableRow,
  DataTableRowHeader,
} from "@/components/shared/data-table";
import { InlineAlert } from "@/components/shared/inline-alert";
import { pillClassName } from "@/components/shared/status-badge";
import { requireAdmin } from "@/core/auth/session";
import { adminDiagnostics, type AdminDiagnostic } from "@/leenkey/admin/diagnostics/queries";
import { ruleSummary, splitVersions, type AdminRule } from "@/leenkey/admin/diagnostics/rules";
import { adminMetadata } from "@/leenkey/admin/metadata";
import { legalDate } from "@/leenkey/billing/withdrawal";
import { ROUTES } from "@/leenkey/navigation/spaces";
import { frAdminDiagnostics } from "@/lib/i18n/sections/adminDiagnostics";
import { cn } from "@/lib/utils";
import { AdminPage } from "../_components/admin-page";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { adminDiagnostics: frAdminDiagnostics } as const;

const t = fr.adminDiagnostics;

export const generateMetadata = adminMetadata({ title: t.metaTitle });

const COLUMNS = [
  t.table.diagnostic,
  t.table.rule,
  t.table.blocking,
  t.table.validity,
  t.table.next,
];
const badge = cn(pillClassName, "px-2.5 py-1.25 text-lk-micro font-semibold");
const TONE = {
  required: "bg-lk-warning-bg text-lk-warning-fg",
  optional: "bg-lk-stone-2 text-lk-ink-2",
  not_applicable: "bg-lk-stone-2 text-lk-ink-3",
} as const;

function Summary({ rule }: { rule: AdminRule | null }) {
  if (!rule) return <span className="text-lk-ink-3">{t.none}</span>;
  const [first, ...rest] = ruleSummary(rule);
  return (
    <span className="flex flex-col gap-1">
      <span className="flex flex-wrap items-center gap-1.5">
        <span className={cn(badge, TONE[rule.requirement])}>{t.requirement[rule.requirement]}</span>
      </span>
      <span className="text-lk-caption text-lk-ink-2">
        {first.split(" · ").slice(1).join(" · ")}
      </span>
      {rest.map((line) => (
        <span key={line} className="text-lk-caption text-lk-ink-3">
          {line}
        </span>
      ))}
    </span>
  );
}

const validity = (rule: AdminRule | null) =>
  rule?.validityMonths ? t.months(rule.validityMonths) : t.noValidity;

function Next({ rule }: { rule: AdminRule | null }) {
  if (!rule?.effectiveFrom) return <span className="text-lk-ink-3">{t.none}</span>;
  return (
    <span className="flex flex-col gap-0.5">
      <span className="font-semibold text-lk-ink">{t.from(legalDate(rule.effectiveFrom))}</span>
      <span className="text-lk-caption text-lk-ink-2">
        {t.requirement[rule.requirement]} · {t.stage[rule.blockingStage]}
      </span>
    </span>
  );
}

function NameLink({ item }: { item: AdminDiagnostic }) {
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      <Link
        href={`${ROUTES.adminDiagnostics}/${item.code}`}
        className="font-semibold text-lk-blue underline-offset-2 hover:underline"
      >
        {item.label}
      </Link>
      {item.partOfDdt ? <span className="text-lk-caption text-lk-ink-3">{t.ddt}</span> : null}
    </span>
  );
}

// The rules of the diagnostics (Cédric, DECISIONS.md 2026-11-27): each type
// of the sale file with the version in force (what it asks, of which
// properties, the stage it blocks, its validity) and the next one
// programmée; a name opens its page (history, new version, impact). Cards
// below 1024 px, a DataTable from 1024 px (template G7). The page checks
// the admin role itself.
export default async function AdminDiagnosticsPage() {
  await requireAdmin();
  const list = await adminDiagnostics();
  const now = new Date();
  let content: ReactNode;
  if (!list.ok) {
    content = (
      <InlineAlert
        tone="danger"
        action={
          <Link
            href={ROUTES.adminDiagnostics}
            className="font-semibold underline underline-offset-2 hover:no-underline"
          >
            {t.retry}
          </Link>
        }
      >
        {t.error}
      </InlineAlert>
    );
  } else {
    const rows = list.data.map((item) => ({ item, ...splitVersions(item.versions, now) }));
    content = (
      <>
        <ul aria-label={t.table.label} className="flex flex-col gap-3 lg:hidden">
          {rows.map(({ item, current, next }) => (
            <li
              key={item.code}
              className="flex flex-col gap-2 rounded-lk-md border border-lk-line bg-lk-surface p-4"
            >
              <NameLink item={item} />
              <Summary rule={current} />
              <p className="text-lk-caption text-lk-ink-2">
                {t.table.blocking} : {t.stage[current?.blockingStage ?? "none"]} ·{" "}
                {t.table.validity} : {validity(current)}
              </p>
              {next ? (
                <div className="text-lk-caption">
                  <Next rule={next} />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
        <DataTable label={t.table.label} className="hidden lg:block">
          <DataTableHeader columns={COLUMNS} />
          <tbody>
            {rows.map(({ item, current, next }) => (
              <DataTableRow key={item.code}>
                <DataTableRowHeader>
                  <NameLink item={item} />
                </DataTableRowHeader>
                <DataTableCell>
                  <Summary rule={current} />
                </DataTableCell>
                <DataTableCell>{t.stage[current?.blockingStage ?? "none"]}</DataTableCell>
                <DataTableCell>{validity(current)}</DataTableCell>
                <DataTableCell>
                  <Next rule={next} />
                </DataTableCell>
              </DataTableRow>
            ))}
          </tbody>
        </DataTable>
      </>
    );
  }
  return (
    <AdminPage title={t.title}>
      <p className="max-w-3xl text-lk-secondary text-lk-ink-2">{t.lead}</p>
      {content}
    </AdminPage>
  );
}
