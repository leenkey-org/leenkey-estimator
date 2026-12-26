import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PlanView } from "@/core/billing/plan-text";
import { AppPlan } from "@/leenkey/billing/components/app-plan";
import {
  appPlanRedirect,
  subscribeChoice,
  subscribeHref,
  subscribeHrefFromPlanLink,
  subscribeTarget,
} from "@/leenkey/billing/subscribe";
import { AdvisorCard } from "@/leenkey/messaging/components/advisor-card";
import { ROUTES } from "@/leenkey/navigation/spaces";
import { PricingPlans } from "@/leenkey/site/components/pricing-plans";
import { frBilling } from "@/lib/i18n/sections/billing";
import { frSitePricing } from "@/lib/i18n/sections/site/pricing";
import { APP_WEB_ONLY_PATHS } from "@/lib/native-app";

// DECISIONS.md 2026-12-23: a plan is bought on the website, never in the
// mobile application (App Store Review Guidelines 3.1.1 and 3.1.3, Google
// Play Payments policy). « /souscrire » is where an email leads to order one,
// a page the application never opens; in the application, the pages show the
// plan in force and one sentence, no order.

const PROPERTY = "5eed1000-0000-4000-8000-000000000003";
const NOTICE = "Les formules ne se souscrivent pas depuis l'application.";

describe("/souscrire, the way to an order from outside the application", () => {
  it("is the page the application never opens", () => {
    expect(ROUTES.subscribe).toBe("/souscrire");
    expect(APP_WEB_ONLY_PATHS).toContain(ROUTES.subscribe);
    // The plans page itself opens in the application: it shows no order there.
    expect(APP_WEB_ONLY_PATHS).not.toContain(ROUTES.plan);
  });

  it("carries a property and a plan, checked", () => {
    expect(subscribeHref()).toBe("/souscrire");
    expect(subscribeHref({ propertyId: PROPERTY })).toBe(`/souscrire?bien=${PROPERTY}`);
    expect(subscribeHref({ propertyId: PROPERTY, plan: "serenite" })).toBe(
      `/souscrire?bien=${PROPERTY}&formule=serenite`,
    );
    expect(subscribeHref({ propertyId: "p3", plan: "gratuit" })).toBe("/souscrire");
  });

  it("leads to the plans page of the site, with nothing but what was checked", () => {
    expect(subscribeTarget({})).toBe("/vendeur/formule");
    expect(subscribeTarget({ bien: PROPERTY, formule: "accompagne" })).toBe(
      `/vendeur/formule?bien=${PROPERTY}&formule=accompagne`,
    );
    expect(subscribeTarget({ bien: [PROPERTY, "x"], formule: ["serenite"] })).toBe(
      `/vendeur/formule?bien=${PROPERTY}&formule=serenite`,
    );
    // Never another page, another host or another parameter.
    expect(
      subscribeTarget({
        bien: "//evil.example",
        formule: "serenite&next=https://evil.example",
        next: "https://evil.example",
        paiement: "ok",
        session_id: "cs_test_1",
      }),
    ).toBe("/vendeur/formule");
    expect(subscribeChoice({ bien: PROPERTY.toUpperCase(), formule: "autonomie" })).toEqual({
      propertyId: PROPERTY,
      plan: "autonomie",
    });
  });

  it("an email about a plan: the link of its notification, through /souscrire", () => {
    expect(subscribeHrefFromPlanLink(`/vendeur/formule?bien=${PROPERTY}`)).toBe(
      `/souscrire?bien=${PROPERTY}`,
    );
    expect(subscribeHrefFromPlanLink(`/vendeur/formule?bien=${PROPERTY}&formule=serenite`)).toBe(
      `/souscrire?bien=${PROPERTY}&formule=serenite`,
    );
    for (const link of [null, undefined, "", "/messages/c1", "https://evil.example/x", "//x"]) {
      expect(subscribeHrefFromPlanLink(link)).toBe("/souscrire");
    }
  });
});

describe("the plans page in the mobile application", () => {
  it("an address that opens an order goes back to the page itself", () => {
    expect(appPlanRedirect({ bien: PROPERTY, formule: "serenite" })).toBe(
      `/vendeur/formule?bien=${PROPERTY}`,
    );
    expect(appPlanRedirect({ formule: "accompagne" })).toBe("/vendeur/formule");
    expect(appPlanRedirect({ formule: "" })).toBe("/vendeur/formule");
    // Nothing to drop: the page, the return from a payment made on the website.
    expect(appPlanRedirect({})).toBeNull();
    expect(appPlanRedirect({ bien: PROPERTY })).toBeNull();
    expect(appPlanRedirect({ bien: PROPERTY, paiement: "ok", session_id: "cs_1" })).toBeNull();
  });

  it("what the plan in force includes, then one sentence: no link, no button, no price", () => {
    const html = renderToStaticMarkup(
      createElement(AppPlan, {
        plan: {
          intro: "Tout Autonomie, plus :",
          features: ["Un conseiller Leenkey dédié", "Relecture de votre annonce"],
          outro: null,
        },
        activeNote: "Active depuis le 3 nov., jusqu'au 3 nov. 2027.",
      }),
    );
    expect(html).toContain("Ce que comprend votre formule");
    expect(html).toContain("Un conseiller Leenkey dédié");
    expect(html).toContain("Active depuis le 3 nov.");
    expect(html.replace(/&#x27;/g, "'")).toContain(NOTICE);
    expect(html).not.toMatch(/<a\b|<button\b|href=|€/);
  });

  it("a sold property, or a plan without a list: the sentence alone", () => {
    const html = renderToStaticMarkup(createElement(AppPlan, { plan: null, activeNote: null }));
    expect(html.replace(/&#x27;/g, "'")).toContain(NOTICE);
    expect(html).not.toContain("Ce que comprend votre formule");
    expect(html).not.toMatch(/<a\b|<button\b|href=/);
  });

  it("its words: « nous » or nobody, never a call to action", () => {
    expect(frBilling.inApp.notice).toBe(NOTICE);
    expect(frSitePricing.notInApp).toBe(NOTICE);
    for (const text of Object.values(frBilling.inApp)) {
      expect(text).not.toMatch(/\bon\b/i);
      expect(text).not.toMatch(/leenkey\.fr|site|navigateur|https?:|Choisir|Commander|payer/i);
    }
  });
});

describe("/tarifs in the mobile application", () => {
  const plans: PlanView[] = [
    { code: "autonomie", name: "Autonomie", priceCents: 0, intro: null, outro: null, features: [] },
    {
      code: "accompagne",
      name: "Accompagné",
      priceCents: 99_000,
      intro: null,
      outro: null,
      features: ["Un conseiller Leenkey dédié"],
    },
    {
      code: "serenite",
      name: "Sérénité",
      priceCents: 150_000,
      intro: null,
      outro: null,
      features: [],
    },
  ];
  const render = (inApp: boolean) =>
    renderToStaticMarkup(createElement(PricingPlans, { plans, inApp })).replace(/&#x27;/g, "'");

  it("on the website: each paid plan leads to its order", () => {
    const html = render(false);
    expect(html).toContain("Choisir Accompagné");
    expect(html).toContain("Choisir Sérénité");
    expect(html).toContain('href="/vendeur/formule?formule=accompagne"');
    expect(html).toContain("Commencer gratuitement");
    expect(html).not.toContain(NOTICE);
  });

  it("in the application: the same contents, no order, the free start stays", () => {
    const html = render(true);
    expect(html).toContain("Accompagné");
    expect(html).toContain("Un conseiller Leenkey dédié");
    expect(html).not.toContain("Choisir Accompagné");
    expect(html).not.toContain("Choisir Sérénité");
    expect(html).not.toContain("/vendeur/formule");
    expect(html).not.toContain("/souscrire");
    expect(html).toContain("Commencer gratuitement");
    expect(html).toContain(`href="${ROUTES.sell}"`);
    expect(html).toContain(NOTICE);
  });
});

describe("the adviser card without an adviser in the plan", () => {
  const render = (plansHref: string | null) =>
    renderToStaticMarkup(
      createElement(AdvisorCard, { conversation: null, plansHref, now: new Date() }),
    );

  it("on the website: the way to the plans", () => {
    expect(render("/vendeur/formule?bien=p1")).toContain('href="/vendeur/formule?bien=p1"');
  });

  it("in the application: the card, without a way to the plans", () => {
    const html = render(null);
    expect(html).toContain("Mon conseiller Leenkey");
    expect(html).not.toMatch(/<a\b|href=/);
    expect(html).not.toContain("Voir les formules");
  });
});
