import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { InlineAlert } from "@/components/shared/inline-alert";
import { PropertyThumb } from "@/components/shared/property-thumb";
import { SectionTitle } from "@/components/shared/section-title";
import { StatusBadge } from "@/components/shared/status-badge";
import { requireAdmin } from "@/core/auth/session";
import { AccountModeration } from "@/leenkey/admin/components/account-moderation";
import { AccountStatusBadge, RoleBadges } from "@/leenkey/admin/components/account-badges";
import { FinancingCheck, FinancingFileDelete } from "@/leenkey/admin/components/financing-check";
import { IdentityCheck, IdentityFileDelete } from "@/leenkey/admin/components/identity-check";
import { ModerationFeedback } from "@/leenkey/admin/components/listing-moderation";
import { TwoFactorRemoval } from "@/leenkey/admin/components/two-factor-removal";
import {
  adminFinancingDocuments,
  adminIdentityDocuments,
  adminTwoFactor,
  adminUser,
  fullName,
  type AdminUserDetail,
} from "@/leenkey/admin/users/queries";
import { photoUrl } from "@/leenkey/properties/photo-files";
import { formatDateShort, formatDateTime, formatRelative } from "@/lib/format";
import { frAdminUsers } from "@/lib/i18n/sections/adminUsers";
import { frBuyerSpace } from "@/lib/i18n/sections/buyerSpace";
import { frFinancingDocument } from "@/lib/i18n/sections/financingDocument";
import { frFinancingStatus } from "@/lib/i18n/sections/financingStatus";
import { frIdentityDocument } from "@/lib/i18n/sections/identityDocument";
import { frListing } from "@/lib/i18n/sections/listing";
import { frPropertyType } from "@/lib/i18n/sections/propertyType";
import { frTwoFactor } from "@/lib/i18n/sections/twoFactor";
import { adminOffersHref, adminUsersHref } from "@/lib/validations/admin";
import { isFinancingDocumentOld } from "@/lib/validations/buyer";
import { AdminPage } from "../../_components/admin-page";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = {
  adminUsers: frAdminUsers,
  buyerSpace: frBuyerSpace,
  financingDocument: frFinancingDocument,
  financingStatus: frFinancingStatus,
  identityDocument: frIdentityDocument,
  listing: frListing,
  propertyType: frPropertyType,
  twoFactor: frTwoFactor,
} as const;

const t = fr.adminUsers;
const d = t.detail;
const f = fr.financingDocument.admin;
const idt = fr.identityDocument.admin;
const tf = fr.twoFactor.admin;

type Props = { params: Promise<{ id: string }> };

/** The name of the account, else its email (a sign-up without a name). */
const nameOf = (user: AdminUserDetail) =>
  fullName(user.firstName, user.lastName) ?? user.email ?? t.noName;

/** The other side of a conversation: a deleted account is said as such. */
function counterpartOf(conversation: AdminUserDetail["conversations"][number]): string {
  const other = conversation.counterpart;
  if (!other || other.deleted) return d.deletedAccount;
  return other.name ?? t.noName;
}

// adminUser is read once per request (React cache): metadata and page share it.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await requireAdmin();
  const result = await adminUser((await params).id);
  return {
    title: result.ok && result.data ? t.detailMetaTitle(nameOf(result.data)) : t.metaTitle,
  };
}

const backLink = (
  <Link
    href={adminUsersHref({})}
    className="inline-flex min-h-11 items-center gap-1 text-lk-secondary font-semibold text-lk-blue"
  >
    <ChevronLeft aria-hidden="true" className="size-4" />
    {t.back}
  </Link>
);

/** « Appartement 3 pièces » before step 3, when the listing has no title yet. */
function propertyLabel(property: AdminUserDetail["properties"][number]): string {
  if (property.title) return property.title;
  const type = property.type ? fr.propertyType[property.type] : fr.propertyType.autre;
  const withRooms =
    (property.type === "appartement" || property.type === "maison") &&
    property.rooms !== null &&
    property.rooms > 0;
  return withRooms ? `${type} ${fr.listing.summary.rooms(property.rooms ?? 0)}` : type;
}

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <SectionTitle id={id}>{title}</SectionTitle>
      {children}
    </section>
  );
}

/** The status of its listing and its plan: under the place on a phone, on the right from 640 px. */
function PropertyBadges({
  property,
  className,
}: {
  property: AdminUserDetail["properties"][number];
  className: string;
}) {
  return (
    <div className={`flex-wrap items-center gap-1.5 ${className}`}>
      {property.listing ? <StatusBadge status={property.listing.status} /> : null}
      <StatusBadge plan={property.plan} />
    </div>
  );
}

const box = "rounded-lk-md border border-lk-line bg-lk-surface";
const empty = "text-lk-secondary text-lk-ink-3";

// L1-30a: an account as the back office sees it (SPEC-V2 section 17): its
// information, its properties, its buying project, its conversations (their
// metadata only, never their messages), its cases and its history
// (audit_log); « Suspendre le compte » with a motive sent by email, or
// « Réactiver le compte »; for a buyer, its proofs of financing with
// « Marquer le justificatif comme vérifié » (L2-02) and its identity document
// with « Marquer comme vérifiée » or « Refuser » (DECISIONS.md 2026-11-23);
// its offers, in the list of the offers (L2-07). The page checks the admin
// role itself.
export default async function AdminUserPage({ params }: Props) {
  const admin = await requireAdmin();
  const { id } = await params;
  const result = await adminUser(id);
  if (!result.ok) {
    return (
      <AdminPage title={t.title} titleOnMobile back={backLink}>
        <InlineAlert
          tone="danger"
          action={
            <Link
              href={`/admin/utilisateurs/${id}`}
              className="font-semibold underline underline-offset-2 hover:no-underline"
            >
              {t.retry}
            </Link>
          }
        >
          {d.error}
        </InlineAlert>
      </AdminPage>
    );
  }
  if (!result.data) notFound();
  const user = result.data;
  const [documents, identities, twoFactor] = await Promise.all([
    user.buyer ? adminFinancingDocuments(user.id) : null,
    adminIdentityDocuments(user.id),
    adminTwoFactor(user.id),
  ]);
  // Shown for a buyer, and for any account that deposited a document.
  const showIdentity = Boolean(user.buyer) || !identities.ok || identities.data.length > 0;
  const name = nameOf(user);
  const now = new Date();
  const suspended = user.suspendedAt !== null;
  const facts = [
    {
      label: d.email,
      value: user.email ?? "—",
      note: user.emailConfirmedAt ? d.emailConfirmed : d.emailNotConfirmed,
    },
    { label: d.phone, value: user.phone ?? d.noPhone },
    { label: d.signedUp, value: formatDateShort(user.createdAt, now) },
    {
      label: d.lastSignIn,
      value: user.lastSignInAt ? formatRelative(user.lastSignInAt, now) : d.never,
    },
  ];

  return (
    <AdminPage title={name} titleOnMobile back={backLink}>
      <ModerationFeedback>
        <section aria-label={d.info} className={`flex flex-col gap-4 p-5 ${box}`}>
          <div className="flex flex-wrap items-center gap-2.5">
            <AccountStatusBadge suspended={suspended} />
            <RoleBadges roles={user.roles} />
          </div>
          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
            {facts.map((fact) => (
              <div key={fact.label} className="flex min-w-0 flex-col gap-0.5">
                <dt className="text-lk-caption text-lk-ink-3">{fact.label}</dt>
                <dd className="text-lk-label font-semibold break-words text-lk-ink">
                  {fact.value}
                  {"note" in fact && fact.note ? (
                    <span className="block text-lk-caption font-normal text-lk-ink-3">
                      {fact.note}
                    </span>
                  ) : null}
                </dd>
              </div>
            ))}
          </dl>
          {suspended && user.suspensionReason ? (
            <div className="rounded-lk-md bg-lk-danger-bg px-4 py-3 text-lk-danger-fg">
              <p className="text-lk-caption font-semibold">
                {d.suspensionReason}
                {user.suspendedAt ? ` · ${formatDateShort(user.suspendedAt, now)}` : ""}
              </p>
              <p className="text-lk-secondary whitespace-pre-line">{user.suspensionReason}</p>
            </div>
          ) : null}
          {user.id === admin.id ? (
            <p className={empty}>{d.self}</p>
          ) : user.roles.includes("admin") ? (
            <p className={empty}>{d.team}</p>
          ) : (
            <AccountModeration profileId={user.id} name={name} suspended={suspended} />
          )}
        </section>

        <Section id="biens" title={d.properties}>
          {user.properties.length === 0 ? (
            <p className={empty}>{d.propertiesEmpty}</p>
          ) : (
            <ul className={`flex flex-col divide-y divide-lk-line ${box}`}>
              {user.properties.map((property) => (
                <li
                  key={property.id}
                  className="relative flex items-center gap-3 px-4 py-3 has-[a:hover]:bg-lk-stone-2"
                >
                  <PropertyThumb
                    src={property.coverPath ? photoUrl(property.coverPath) : null}
                    className="h-11 w-14 self-start sm:self-center"
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    {property.listing ? (
                      // The whole row opens the listing (a target of 44 px at least).
                      <Link
                        href={`/admin/annonces/${property.listing.id}`}
                        className="truncate text-lk-label font-semibold text-lk-ink underline-offset-2 before:absolute before:inset-0 hover:underline"
                      >
                        {propertyLabel(property)}
                      </Link>
                    ) : (
                      <span className="truncate text-lk-label font-semibold text-lk-ink">
                        {propertyLabel(property)}
                      </span>
                    )}
                    <span className="truncate text-lk-caption text-lk-ink-3">
                      {[property.city, property.listing?.reference ?? d.noListing].join(" · ")}
                    </span>
                    <PropertyBadges property={property} className="flex sm:hidden" />
                  </div>
                  <PropertyBadges property={property} className="hidden shrink-0 sm:flex" />
                </li>
              ))}
            </ul>
          )}
        </Section>

        {user.buyer ? (
          <Section id="projet" title={d.buyer}>
            <dl className={`grid grid-cols-1 gap-x-6 gap-y-3 p-5 sm:grid-cols-3 ${box}`}>
              <div className="flex flex-col gap-0.5">
                <dt className="text-lk-caption text-lk-ink-3">{d.project}</dt>
                <dd className="text-lk-label font-semibold text-lk-ink">
                  {user.buyer.project
                    ? fr.buyerSpace.profile.projects[user.buyer.project]
                    : d.noProject}
                </dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-lk-caption text-lk-ink-3">{d.cities}</dt>
                <dd className="text-lk-label font-semibold text-lk-ink">
                  {user.buyer.targetCities.length > 0
                    ? user.buyer.targetCities.join(", ")
                    : d.noProject}
                </dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-lk-caption text-lk-ink-3">{d.financing}</dt>
                <dd className="text-lk-label font-semibold text-lk-ink">
                  {fr.financingStatus[user.buyer.financingStatus]}
                </dd>
              </div>
            </dl>
          </Section>
        ) : null}

        {documents ? (
          <Section id="justificatif" title={f.title}>
            {!documents.ok ? (
              <p className={empty}>{d.error}</p>
            ) : documents.data.length === 0 ? (
              <p className={empty}>{f.empty}</p>
            ) : (
              <ul className={`flex flex-col divide-y divide-lk-line ${box}`}>
                {documents.data.map((document) => {
                  const toCheck = document.current && !document.checkedAt && !document.removedAt;
                  return (
                    <li key={document.id} className="flex flex-col gap-3 p-4">
                      <div className="flex flex-col gap-0.5">
                        <p className="text-lk-label font-semibold text-lk-ink">
                          {fr.financingDocument.types[document.type]}
                          <span className="font-normal text-lk-ink-3">
                            {" · "}
                            {document.removedAt
                              ? f.removed(formatDateShort(document.removedAt, now))
                              : document.current
                                ? f.current
                                : f.replaced}
                          </span>
                        </p>
                        <p className="text-lk-caption text-lk-ink-3">
                          {[
                            f.documentDate(
                              formatDateShort(`${document.documentDate}T12:00:00Z`, now),
                            ),
                            f.filed(formatDateShort(document.createdAt, now)),
                          ].join(" · ")}
                        </p>
                        {!document.checkedAt &&
                        isFinancingDocumentOld(document.documentDate, now) ? (
                          <p className="self-start rounded-lk-sm bg-lk-warning-bg px-2 py-0.5 text-lk-caption font-semibold text-lk-warning-fg">
                            {f.old}
                          </p>
                        ) : null}
                        <p className="text-lk-secondary text-lk-ink-2">
                          {document.checkedAt
                            ? f.checked(
                                formatDateShort(document.checkedAt, now),
                                document.checkedByName,
                              )
                            : toCheck
                              ? f.notChecked
                              : null}
                        </p>
                        {document.note ? (
                          <p className="text-lk-secondary whitespace-pre-line text-lk-ink-2">
                            <span className="font-semibold">{f.note} : </span>
                            {document.note}
                          </p>
                        ) : null}
                      </div>
                      {document.fileDeletedAt ? (
                        <p className="text-lk-caption text-lk-ink-3">
                          {f.fileDeleted(formatDateShort(document.fileDeletedAt, now))}
                        </p>
                      ) : document.removedAt ? null : (
                        <a
                          href={`/documents/financement/${document.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-11 items-center self-start text-lk-secondary font-semibold text-lk-blue underline-offset-2 hover:underline"
                        >
                          {f.open}
                        </a>
                      )}
                      {toCheck ? (
                        <FinancingCheck documentId={document.id} profileId={user.id} />
                      ) : null}
                      {/* Checked, its file still stored: the deletion, tried again. */}
                      {document.checkedAt && !document.fileDeletedAt ? (
                        <FinancingFileDelete documentId={document.id} profileId={user.id} />
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>
        ) : null}

        {showIdentity ? (
          <Section id="identite" title={idt.title}>
            {!identities.ok ? (
              <p className={empty}>{d.error}</p>
            ) : identities.data.length === 0 ? (
              <p className={empty}>{idt.empty}</p>
            ) : (
              <ul className={`flex flex-col divide-y divide-lk-line ${box}`}>
                {identities.data.map((document) => {
                  const ended = document.checkedAt ?? document.refusedAt ?? document.withdrawnAt;
                  return (
                    <li key={document.id} className="flex flex-col gap-3 p-4">
                      <div className="flex flex-col gap-0.5">
                        <p className="text-lk-label font-semibold text-lk-ink">
                          {fr.identityDocument.types[document.type]}
                          <span className="font-normal text-lk-ink-3">
                            {" · "}
                            {document.checkedAt
                              ? idt.checked(
                                  formatDateShort(document.checkedAt, now),
                                  document.decidedByName,
                                )
                              : document.refusedAt
                                ? idt.refused(
                                    formatDateShort(document.refusedAt, now),
                                    document.decidedByName,
                                  )
                                : document.withdrawnAt
                                  ? idt.withdrawn(formatDateShort(document.withdrawnAt, now))
                                  : idt.toCheck}
                          </span>
                        </p>
                        <p className="text-lk-caption text-lk-ink-3">
                          {idt.filed(formatDateShort(document.createdAt, now))}
                        </p>
                        {document.refusalReason ? (
                          <p className="text-lk-secondary whitespace-pre-line text-lk-ink-2">
                            <span className="font-semibold">{idt.reason} : </span>
                            {document.refusalReason}
                          </p>
                        ) : null}
                        {document.note ? (
                          <p className="text-lk-secondary whitespace-pre-line text-lk-ink-2">
                            <span className="font-semibold">{idt.note} : </span>
                            {document.note}
                          </p>
                        ) : null}
                      </div>
                      {document.fileDeletedAt ? (
                        <p className="text-lk-caption text-lk-ink-3">
                          {idt.fileDeleted(formatDateShort(document.fileDeletedAt, now))}
                        </p>
                      ) : ended ? (
                        // Its end reached, its file still stored: the deletion, tried again.
                        <IdentityFileDelete documentId={document.id} profileId={user.id} />
                      ) : (
                        <>
                          <a
                            href={`/documents/identite/${document.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-11 items-center self-start text-lk-secondary font-semibold text-lk-blue underline-offset-2 hover:underline"
                          >
                            {idt.open}
                          </a>
                          <IdentityCheck documentId={document.id} profileId={user.id} />
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>
        ) : null}

        <Section id="conversations" title={d.conversations}>
          <p className="text-lk-caption text-lk-ink-3">{d.conversationsNote}</p>
          {user.conversations.length === 0 ? (
            <p className={empty}>{d.conversationsEmpty}</p>
          ) : (
            <ul className={`flex flex-col divide-y divide-lk-line ${box}`}>
              {user.conversations.map((conversation) => {
                const other = counterpartOf(conversation);
                return (
                  <li key={conversation.id} className="flex flex-col gap-0.5 px-4 py-3">
                    <p className="text-lk-label font-semibold text-lk-ink">
                      {conversation.role === "seller" ? d.asSeller(other) : d.asBuyer(other)}
                      {conversation.closed ? (
                        <span className="font-normal text-lk-ink-3"> · {d.closed}</span>
                      ) : null}
                    </p>
                    <p className="text-lk-caption text-lk-ink-3">
                      {[
                        conversation.listingTitle,
                        conversation.lastMessageAt
                          ? d.lastMessage(formatRelative(conversation.lastMessageAt, now))
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>

        {/* Its offers, sent or received (L2-07): read in the list of the offers. */}
        <Section id="offres" title={d.offers}>
          <p className={empty}>{d.offersNote}</p>
          <div>
            <Link
              href={adminOffersHref({ account: user.id })}
              className="inline-flex min-h-11 items-center text-lk-secondary font-semibold text-lk-blue underline-offset-2 hover:underline"
            >
              {d.offersLink}
            </Link>
          </div>
        </Section>

        <Section id="dossiers" title={d.cases}>
          {user.cases.length === 0 ? (
            <p className={empty}>{d.casesEmpty}</p>
          ) : (
            <ul className={`flex flex-col divide-y divide-lk-line ${box}`}>
              {user.cases.map((item) => (
                <li
                  key={item.id}
                  className="relative flex items-center justify-between gap-3 px-4 py-3 has-[a:hover]:bg-lk-stone-2"
                >
                  <span className="flex min-w-0 flex-col">
                    {/* The whole row opens the case (L1-30c). */}
                    <Link
                      href={`/admin/dossiers/${item.id}`}
                      className="truncate text-lk-label font-semibold text-lk-ink underline-offset-2 before:absolute before:inset-0 hover:underline"
                    >
                      {item.subject}
                    </Link>
                    <span className="text-lk-caption text-lk-ink-3">
                      {formatDateShort(item.createdAt, now)}
                    </span>
                  </span>
                  <span className="shrink-0 text-lk-caption font-semibold text-lk-ink-2">
                    {d.caseStatus[item.status]}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section id="double-authentification" title={tf.title}>
          <div className={`flex flex-col items-start gap-3 p-4 ${box}`}>
            {!twoFactor.ok ? (
              <p className={empty}>{tf.unknown}</p>
            ) : !twoFactor.data ? (
              <p className={empty}>{tf.off}</p>
            ) : (
              <>
                <p className="text-lk-label font-semibold text-lk-ink">{tf.on}</p>
                {user.id === admin.id ? (
                  <p className={empty}>{tf.self}</p>
                ) : (
                  <TwoFactorRemoval profileId={user.id} name={name} />
                )}
              </>
            )}
          </div>
        </Section>

        <Section id="historique" title={d.history}>
          {user.history.length === 0 ? (
            <p className={empty}>{d.historyEmpty}</p>
          ) : (
            <ol className={`flex flex-col divide-y divide-lk-line ${box}`}>
              {user.history.map((entry) => (
                <li key={entry.id} className="flex flex-col gap-0.5 px-5 py-3">
                  <p className="text-lk-label font-semibold text-lk-ink">
                    {t.history.actions[entry.action] ?? t.history.other}
                    {entry.actorName ? (
                      <span className="font-normal text-lk-ink-3">
                        {" "}
                        {t.history.by(entry.actorName)}
                      </span>
                    ) : null}
                  </p>
                  <p className="text-lk-caption text-lk-ink-3">{formatDateTime(entry.at, now)}</p>
                  {entry.reason ? (
                    <p className="text-lk-secondary whitespace-pre-line text-lk-ink-2">
                      {t.history.reason(entry.reason)}
                    </p>
                  ) : null}
                </li>
              ))}
            </ol>
          )}
        </Section>
      </ModerationFeedback>
    </AdminPage>
  );
}
