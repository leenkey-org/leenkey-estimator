import type { Metadata } from "next";
import { headers } from "next/headers";
import { Download, FileText } from "lucide-react";
import { Button } from "@/components/shared/button";
import { FacadeRoot } from "@/components/shared/facade-root";
import { InlineAlert } from "@/components/shared/inline-alert";
import { Logo } from "@/components/shared/logo";
import { legalDate } from "@/leenkey/billing/withdrawal";
import { notaryPiecePath, notaryZipPath, zipAllowed } from "@/leenkey/sale-file/notary-link";
import { notaryLinkView } from "@/leenkey/sale-file/notary-transmission-queries";
import { DOCUMENT_ORDER } from "@/lib/config/documents";
import { formatDateShort } from "@/lib/format";
import { frNotaryTransmission } from "@/lib/i18n/sections/notaryTransmission";
import { frPropertyType } from "@/lib/i18n/sections/propertyType";
import { frSaleFile } from "@/lib/i18n/sections/saleFile";
import { allowRequest } from "@/lib/rate-limit";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = {
  notaryTransmission: frNotaryTransmission,
  propertyType: frPropertyType,
  saleFile: frSaleFile,
} as const;

const t = fr.notaryTransmission.page;

// Never indexed, never kept by a cache, never followed by a referrer (the
// address holds the key of the link); no measurement of the audience on it
// (components/analytics: the paths « /notaire/ » are left out).
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: t.metaTitle,
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

type Props = { params: Promise<{ token: string }> };

const contactLink = (
  <a
    href={`mailto:${frNotaryTransmission.contactEmail}`}
    className="font-semibold text-lk-blue underline underline-offset-2 hover:no-underline"
  >
    {frNotaryTransmission.contactEmail}
  </a>
);

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <FacadeRoot className="flex min-h-dvh flex-col bg-lk-surface">
      <main className="mx-auto flex w-full max-w-lk-prose flex-1 flex-col gap-6 px-4 py-10 md:px-5">
        <Logo className="h-8 self-start" />
        {children}
      </main>
    </FacadeRoot>
  );
}

// The sale file a seller sent to their notary (DECISIONS.md 2026-12-10): who
// sends it, for which property, each piece to download, all of them in one
// ZIP (100 MB at most), the address to write to when a piece is missing. A
// wrong, cut or expired link: one clear sentence. Each reading is an
// opening the seller sees (« Ouvert par l'étude le … »). Limited per address.
export default async function NotaryFilePage({ params }: Props) {
  const { token } = await params;
  if (!(await allowRequest("notary", await headers()))) {
    return (
      <Shell>
        <InlineAlert tone="warning" live={false}>
          {t.tooMany}
        </InlineAlert>
      </Shell>
    );
  }
  const view = await notaryLinkView(token);
  if (!view.ok) {
    return (
      <Shell>
        <InlineAlert tone="danger" live={false}>
          {t.unavailable}
        </InlineAlert>
      </Shell>
    );
  }
  if (!view.data) {
    return (
      <Shell>
        <h1 className="text-lk-h1 font-bold text-wide text-balance text-lk-ink">{t.invalid}</h1>
        <p className="text-lk-body text-pretty text-lk-ink-2">
          {t.invalidContact} {contactLink}.
        </p>
      </Shell>
    );
  }
  const link = view.data;
  const now = new Date();
  const property = `${fr.propertyType[link.propertyType]} · ${link.address}`;
  const documents = [...link.documents].sort(
    (a, b) =>
      DOCUMENT_ORDER.indexOf(a.type) - DOCUMENT_ORDER.indexOf(b.type) ||
      a.title.localeCompare(b.title, "fr"),
  );
  const zip = zipAllowed(documents.map((document) => document.sizeBytes));

  return (
    <Shell>
      <div className="flex flex-col gap-2">
        <h1 className="text-lk-h1 font-bold text-wide text-balance text-lk-ink lg:text-lk-h1-lg">
          {t.title(link.sellerName, property)}
        </h1>
        <p className="text-lk-secondary text-pretty text-lk-ink-2">
          {t.intro(link.notaryOffice, legalDate(link.expiresAt))}
        </p>
      </div>
      <section aria-labelledby="pieces" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="pieces" className="text-lk-body font-semibold text-lk-ink">
            {t.documents}
          </h2>
          {zip ? (
            <Button asChild size="sm" icon={Download}>
              <a href={notaryZipPath(token)} rel="noreferrer">
                {t.zip}
              </a>
            </Button>
          ) : null}
        </div>
        {documents.length === 0 ? (
          <p className="text-lk-secondary text-lk-ink-2">{t.empty}</p>
        ) : (
          <>
            {zip ? null : (
              <InlineAlert tone="info" live={false}>
                {t.zipTooHeavy}
              </InlineAlert>
            )}
            <ul className="flex flex-col divide-y divide-lk-line rounded-lk-xl border border-lk-line bg-lk-surface">
              {documents.map((document) => (
                <li
                  key={document.id}
                  className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <FileText aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-lk-ink-3" />
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <p className="text-lk-secondary font-semibold break-words text-lk-ink">
                        {document.title}
                      </p>
                      <p className="text-lk-caption text-lk-ink-3">
                        {[
                          fr.saleFile.types[document.type],
                          fr.saleFile.size(document.sizeBytes),
                          t.filedOn(formatDateShort(document.createdAt, now)),
                        ].join(" · ")}
                      </p>
                    </div>
                  </div>
                  <Button asChild variant="secondary" size="sm" icon={Download}>
                    <a
                      href={notaryPiecePath(token, document.id)}
                      rel="noreferrer"
                      aria-label={t.downloadAbout(document.title)}
                    >
                      {t.download}
                    </a>
                  </Button>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      <p className="text-lk-secondary text-pretty text-lk-ink-2">
        {t.missing} {contactLink}.
      </p>
    </Shell>
  );
}
