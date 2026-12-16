import type { Metadata } from "next";
import { headers } from "next/headers";
import { Download, FileText } from "lucide-react";
import { Button } from "@/components/shared/button";
import { FacadeRoot } from "@/components/shared/facade-root";
import { InlineAlert } from "@/components/shared/inline-alert";
import { Logo } from "@/components/shared/logo";
import { legalDate } from "@/leenkey/billing/withdrawal";
import {
  notaryOfferPath,
  notaryPiecePath,
  notaryZipPath,
  zipAllowed,
} from "@/leenkey/sale-file/notary-link";
import { summarySections, type SummarySection } from "@/leenkey/sale-file/notary-summary";
import { notaryLinkView } from "@/leenkey/sale-file/notary-transmission-queries";
import { formatDateShort, formatDay } from "@/lib/format";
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

// The sale file a seller sent to their notary (DECISIONS.md 2026-12-10 and
// 2026-12-13): who sends it, for which property, each piece to download
// under its name (the accepted offer first, then the documents numbered in
// the order of the file), all of them in one ZIP (100 MB at most), the
// summary of the sale, the address to write to when a piece is missing. A
// wrong, cut or expired link: one clear sentence. Each reading is an
// opening the seller sees (« Ouvert par l'étude le … »). Limited per address.

/** The summary of the sale: its sections, the rows as a list of terms. */
function Summary({
  sections,
  builtAt,
}: {
  sections: readonly SummarySection[];
  builtAt: string | null;
}) {
  const s = fr.notaryTransmission.summary;
  return (
    <section aria-labelledby="summary" className="flex flex-col gap-3">
      <h2 id="summary" className="text-lk-body font-semibold text-lk-ink">
        {s.title}
      </h2>
      <div className="flex flex-col divide-y divide-lk-line rounded-lk-xl border border-lk-line bg-lk-surface">
        {sections.map((section) => (
          <div key={section.id} className="flex flex-col gap-2 px-4 py-3">
            <h3 className="text-lk-secondary font-semibold text-lk-ink">{section.title}</h3>
            {section.blocks.map((block, index) =>
              block.kind === "rows" ? (
                <dl
                  key={index}
                  className="grid grid-cols-1 gap-x-4 gap-y-1 text-lk-secondary sm:grid-cols-[minmax(0,14rem)_1fr]"
                >
                  {block.rows.map((row) => (
                    <div key={row.label} className="contents">
                      <dt className="text-lk-ink-3">{row.label}</dt>
                      <dd className="break-words text-lk-ink">{row.value}</dd>
                    </div>
                  ))}
                </dl>
              ) : block.kind === "list" ? (
                <ul
                  key={index}
                  className="flex list-disc flex-col gap-1 pl-5 text-lk-secondary text-lk-ink"
                >
                  {block.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              ) : block.kind === "subtitle" ? (
                <p key={index} className="pt-1 text-lk-caption font-semibold text-lk-ink-2">
                  {block.text}
                </p>
              ) : (
                <p key={index} className="text-lk-caption text-pretty text-lk-ink-3">
                  {block.text}
                </p>
              ),
            )}
          </div>
        ))}
      </div>
      {builtAt ? (
        <p className="text-lk-caption text-pretty text-lk-ink-3">{s.builtOn(legalDate(builtAt))}</p>
      ) : null}
    </section>
  );
}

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
  const documents = link.documents;
  const offer = link.offer;
  // The PDF of the offer is drawn on demand: a few dozen kilobytes.
  const zip = zipAllowed([
    ...documents.map((document) => document.sizeBytes),
    ...(offer ? [200 * 1024] : []),
  ]);
  const sections = link.summary ? summarySections(link.summary) : [];

  return (
    <Shell>
      <div className="flex flex-col gap-2">
        <h1 className="text-lk-h1 font-bold text-wide text-balance text-lk-ink lg:text-lk-h1-lg">
          {t.title(link.sellerName, property)}
        </h1>
        <p className="text-lk-secondary text-pretty text-lk-ink-2">
          {t.intro(link.notaryOffice, legalDate(link.expiresAt))}
        </p>
        {link.completedAt ? (
          <p className="text-lk-secondary text-pretty text-lk-ink-2">
            {t.completedOn(legalDate(link.completedAt))}
          </p>
        ) : null}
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
        {documents.length === 0 && !offer ? (
          <p className="text-lk-secondary text-lk-ink-2">{t.empty}</p>
        ) : (
          <>
            {zip ? null : (
              <InlineAlert tone="info" live={false}>
                {t.zipTooHeavy}
              </InlineAlert>
            )}
            <ul className="flex flex-col divide-y divide-lk-line rounded-lk-xl border border-lk-line bg-lk-surface">
              {offer ? (
                <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <FileText aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-lk-ink-3" />
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <p className="text-lk-secondary font-semibold break-all text-lk-ink">
                        {offer.name}
                      </p>
                      <p className="text-lk-caption text-lk-ink-3">
                        {[
                          fr.notaryTransmission.offerPiece,
                          offer.reference,
                          offer.acceptedAt ? t.offerAcceptedOn(legalDate(offer.acceptedAt)) : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                  </div>
                  <Button asChild variant="secondary" size="sm" icon={Download}>
                    <a
                      href={notaryOfferPath(token)}
                      rel="noreferrer"
                      aria-label={t.downloadAbout(offer.name)}
                    >
                      {t.download}
                    </a>
                  </Button>
                </li>
              ) : null}
              {documents.map((document) => (
                <li
                  key={document.id}
                  className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <FileText aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-lk-ink-3" />
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <p className="text-lk-secondary font-semibold break-all text-lk-ink">
                        {document.name}
                      </p>
                      <p className="text-lk-caption text-lk-ink-3">
                        {[
                          fr.saleFile.types[document.type],
                          document.date ? t.datedOn(formatDay(document.date)) : null,
                          fr.saleFile.size(document.sizeBytes),
                          t.filedOn(formatDateShort(document.createdAt, now)),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                  </div>
                  <Button asChild variant="secondary" size="sm" icon={Download}>
                    <a
                      href={notaryPiecePath(token, document.id)}
                      rel="noreferrer"
                      aria-label={t.downloadAbout(document.name)}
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
      {sections.length > 0 ? (
        <Summary sections={sections} builtAt={link.summary?.built_at ?? null} />
      ) : null}
      <p className="text-lk-secondary text-pretty text-lk-ink-2">
        {t.missing} {contactLink}.
      </p>
    </Shell>
  );
}
