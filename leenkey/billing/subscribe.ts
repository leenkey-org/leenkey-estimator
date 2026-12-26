import { ROUTES } from "@/leenkey/navigation/spaces";
import { planCode } from "@/lib/validations/billing";

// Ordering a plan from outside the mobile application (DECISIONS.md
// 2026-12-23): a plan is bought on the website, never in the application
// (App Store Review Guidelines 3.1.1 and 3.1.3, Google Play Payments policy).
// The emails that invite to choose, renew or upgrade a plan link to
// « /souscrire », a page the application never opens (universal links and
// App Links leave it out): the browser of the phone opens it, asks to sign
// in, then shows the plans page of the site. Pure, for the tests.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type Query = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** What the address of « /souscrire » may carry: a property, a plan; anything else is dropped. */
export function subscribeChoice(query: Query): { propertyId: string | null; plan: string | null } {
  const property = first(query.bien);
  const plan = planCode.safeParse(first(query.formule));
  return {
    propertyId: property && UUID.test(property) ? property.toLowerCase() : null,
    plan: plan.success ? plan.data : null,
  };
}

function withQuery(path: string, choice: { propertyId?: string | null; plan?: string | null }) {
  const query = new URLSearchParams();
  if (choice.propertyId) query.set("bien", choice.propertyId);
  if (choice.plan) query.set("formule", choice.plan);
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

/** The link an email carries: « /souscrire?bien=…&formule=… ». */
export function subscribeHref(choice: { propertyId?: string | null; plan?: string | null } = {}) {
  return withQuery(
    ROUTES.subscribe,
    subscribeChoice({
      bien: choice.propertyId ?? undefined,
      formule: choice.plan ?? undefined,
    }),
  );
}

/** Where « /souscrire » leads in a browser: the plans page of the site, that order open. */
export function subscribeTarget(query: Query): string {
  return withQuery(ROUTES.plan, subscribeChoice(query));
}

/**
 * The link of a notification about a plan (« /vendeur/formule?bien=… »,
 * written by the database) as an email carries it: the same property through
 * « /souscrire ».
 */
export function subscribeHrefFromPlanLink(link: string | null | undefined): string {
  let query: URLSearchParams | null = null;
  try {
    const url = new URL(link ?? "", "https://plan-link.invalid");
    if (url.pathname === ROUTES.plan) query = url.searchParams;
  } catch {
    query = null;
  }
  return subscribeHref({ propertyId: query?.get("bien"), plan: query?.get("formule") });
}

/**
 * The address of the plans page the application shows: its own plan, never
 * an order. « formule » (an order opened by a link) is dropped; null when the
 * address has nothing to drop.
 */
export function appPlanRedirect(query: Query): string | null {
  if (first(query.formule) === undefined) return null;
  const property = first(query.bien);
  return property ? `${ROUTES.plan}?bien=${encodeURIComponent(property)}` : ROUTES.plan;
}
