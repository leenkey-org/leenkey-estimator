import type { Metadata } from "next";
import { InlineAlert } from "@/components/shared/inline-alert";
import { getUser, requireProfile } from "@/core/auth/session";
import { DataSections } from "@/leenkey/account/components/data-sections";
import { PrintButton } from "@/leenkey/account/components/print-button";
import { buildDataView, formatExportMoment } from "@/leenkey/account/data-view";
import { accountData } from "@/leenkey/account/queries";
import { ROUTES } from "@/leenkey/navigation/spaces";
import { frAccount } from "@/lib/i18n/sections/account";
import { createClient } from "@/lib/supabase/server";
import { SpacePage } from "../../_components/space-page";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { account: frAccount } as const;

const t = fr.account.data;

export const metadata: Metadata = { title: t.metaTitle };

// Read at each visit: the data as they are now.
export const dynamic = "force-dynamic";

// « Mes données » (DECISIONS.md 2026-12-10): what the account holds, read by
// account_export with the session of the person (as /compte/export), shown
// in French by group (leenkey/account/data-view.ts). One main action,
// « Enregistrer en PDF » (the print of the browser, globals.css « Mes
// données » for its layout); the JSON file of the portability, discreet, at
// the very bottom and out of the print. Like the export, not behind a rate
// limit: the route has none (a read of one's own rows).
export default async function AccountDataPage() {
  const profile = await requireProfile();
  const user = await getUser();
  const result = user ? await accountData(await createClient(), user) : null;
  const view = result ? buildDataView(result.data, result.refs) : null;
  const moment = formatExportMoment(new Date());

  return (
    <SpacePage
      title={t.title}
      roles={profile.roles}
      profileId={profile.id}
      back={{ href: ROUTES.account, label: fr.account.back }}
    >
      <div data-print-view="">
        {/* In print, the page has no header: its title and the site. */}
        <p className="hidden text-lk-h1 font-bold text-lk-ink print:block">{t.printTitle}</p>
        <p className="mt-3 text-lk-body text-lk-ink-2">{t.lead(moment)}</p>
        {view ? (
          <>
            <div className="mt-6 print:hidden">
              <PrintButton label={t.print} />
            </div>
            <DataSections
              view={view}
              emptyLine={view.empty.length ? t.emptyCategories(view.empty.join(", ")) : null}
            />
            <p className="mt-10 text-lk-caption text-lk-ink-3 print:hidden">
              <a
                href={ROUTES.accountExport}
                className="rounded-lk-sm underline underline-offset-2 hover:text-lk-ink-2 focus-visible:outline-solid focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-lk-brand-blue"
              >
                {t.json}
              </a>
            </p>
          </>
        ) : (
          <InlineAlert tone="danger" className="mt-6">
            {t.error}
          </InlineAlert>
        )}
      </div>
    </SpacePage>
  );
}
