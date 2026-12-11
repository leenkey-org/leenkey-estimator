"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { computeEstimation } from "./estimation";
import { prixM2Dvf, type DvfResult } from "./dvf";
import { getFlow } from "./flows";
import { statsLocatives, totalCharges } from "./immeuble-calc";
import { initialForm, type LeenkeyForm } from "./types";
import { EstimationDashboard } from "./Dashboard";
import { listingFromEstimationHref, rememberClaim, type KeptEstimation } from "./listing-link";
import { Loader2 } from "lucide-react";
import { buttonVariants } from "@/components/shared/button";
import { InlineAlert } from "@/components/shared/inline-alert";
import { cn } from "@/lib/utils";
import { readValuationAddress } from "@/leenkey/site/valuation-entry";
import { linkEstimationToProperty } from "@/leenkey/properties/estimation-actions";

export type { DvfComparable, DvfResult } from "./dvf";

const STORAGE_KEY = "leenkey_form_v1";
const DASHBOARD_KEY = "leenkey_dashboard_v1";

type Errors = Partial<Record<keyof LeenkeyForm, string>>;

function buildPayload(form: LeenkeyForm) {
  return {
    meta: {
      source: "formulaire_leenkey",
      timestamp: new Date().toISOString(),
      session_id:
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : String(Date.now()),
    },
    bien: {
      type: form.type,
      adresse: form.adresse,
      code_postal: form.code_postal,
      ville: form.ville,
      departement: form.departement,
      surface_habitable: form.surface_habitable,
      surface_terrain: form.surface_terrain,
      surface_carrez: form.surface_carrez,
      pieces: form.pieces,
      chambres: form.chambres,
      salles_bain: form.salles_bain,
      wc_separes: form.wc_separes,
      cuisine: form.cuisine,
      etage: form.etage,
      dernier_etage: form.dernier_etage,
      nb_etages_batiment: form.nb_etages_batiment,
      niveaux: form.niveaux,
    },
    ...(form.type === "terrain" && {
      terrain: {
        nature: form.terrain_type,
        constructible: form.constructible,
        zonage_plu: form.zonage_plu,
        emprise_sol_pct: form.emprise_sol,
        hauteur_autorisee_m: form.hauteur_autorisee,
        niveaux_autorises: form.niveaux_autorises,
        facade_m: form.facade,
        profondeur_m: form.profondeur,
        viabilisation: form.viabilisation,
        topographie: form.topographie,
        orientation: form.orientation,
        vue: form.vue,
        distances: form.distances,
        situation: form.situation_terrain,
        contraintes: form.contraintes_terrain,
        potentiel_foncier: form.potentiel_foncier,
      },
    }),
    ...(form.type === "local_commercial" && {
      local: {
        destination: form.local_type,
        surface_totale: form.surface_totale,
        surface_vente: form.surface_vente,
        surface_reserve: form.surface_reserve,
        configuration: form.local_config,
        equipements: form.local_equipements,
        longueur_vitrine_m: form.longueur_vitrine,
        hauteur_plafond_m: form.hauteur_plafond,
        nb_acces: form.nb_acces,
        environnement: form.environnement,
        visibilite: form.visibilite,
        flux_pieton: form.flux_pieton,
        flux_auto: form.flux_auto,
        stationnement: form.stationnement,
        transports: form.transports,
        acces_livraison: form.acces_livraison,
        occupation: form.local_occupation,
        loyer_annuel: form.loyer_annuel,
        charges_annuelles: form.charges_annuelles,
        taxe_fonciere: form.taxe_fonciere,
        bail_type: form.bail_commercial_type,
        bail_duree_restante: form.bail_duree_restante,
        activite_actuelle: form.activite_actuelle,
        etat_electricite: form.etat_electricite,
        etat_vitrine: form.etat_vitrine,
        commodites: form.local_commodites,
        potentiel: form.local_potentiel,
        transformations_possibles: form.potentiel_transformation,
      },
    }),
    ...(form.type === "immeuble" && {
      immeuble: {
        nature: form.immeuble_type,
        annee_construction: form.annee_construction,
        niveaux: form.immeuble_niveaux,
        surface_totale: form.surface_totale_immeuble,
        surface_habitable: form.surface_habitable_immeuble,
        surface_commerciale: form.surface_commerciale,
        surface_communs: form.surface_communs,
        surface_terrain: form.surface_terrain,
        lots: form.lots,
        stats_locatives: statsLocatives(form.lots),
        charges_annuelles: {
          taxe_fonciere: form.charge_taxe_fonciere,
          assurance: form.charge_assurance,
          entretien: form.charge_entretien,
          electricite_communs: form.charge_electricite_communs,
          eau: form.charge_eau,
          syndic: form.charge_syndic,
          maintenance: form.charge_maintenance,
          autres: form.charge_autres,
          total: totalCharges(form),
        },
        etat_technique: form.etat_technique,
        travaux_recents: form.travaux_recents,
        potentiel_developpement: form.potentiel_developpement,
        urbanisme: {
          zonage: form.urba_zonage,
          hauteur_autorisee_m: form.urba_hauteur,
          emprise_sol_pct: form.urba_emprise,
          stationnement: form.urba_stationnement,
          servitudes: form.urba_servitudes,
          risques: form.urba_risques,
        },
      },
    }),
    ...(form.type === "atypique" && {
      atypique: {
        nature: form.atypique_type,
        epoque: form.annee_construction,
        surface_habitable: form.surface_habitable,
        surface_dependances: form.surface_dependances,
        surface_terrain: form.surface_terrain,
        nb_batiments: form.nb_batiments,
        classement: form.classement,
        caracteres_exceptionnels: form.caracteres_exceptionnels,
        etat_technique: form.etat_technique,
        travaux_recents: form.travaux_recents,
        travaux_budget: form.travaux_budget,
        cadre: form.cadre,
        calme: form.calme,
        qualite_paysagere: form.qualite_paysagere,
        attractivite_touristique: form.attractivite_touristique,
        distances: form.distances,
        potentiel: form.potentiel_atypique,
        contraintes: form.contraintes_atypique,
        finances: {
          cout_entretien_annuel: form.cout_entretien_annuel,
          taxe_fonciere: form.taxe_fonciere,
          revenus_existants: form.revenus_existants,
          autres_charges: form.charges_atypique,
        },
      },
    }),
    exterieur: form.exterieur,
    exterieur_details: form.exterieur_details,
    etat: { general: form.etat, prestations: form.prestations },
    energie: {
      dpe: form.dpe,
      ges: form.ges,
      chauffage: form.chauffage,
      chauffage_mode: form.chauffage_mode,
      eau_chaude: form.eau_chaude,
      eau_chaude_mode: form.eau_chaude_mode,
      annee_construction: form.annee_construction,
      derniere_renovation_energetique: form.derniere_renovation,
      dpe_date: form.dpe_date,
      audit_energetique: form.audit_energetique,
      pac_type: form.pac_type,
      chaudiere_gaz_type: form.chaudiere_gaz_type,
      bois_type: form.bois_type,
      isolation_combles: form.isolation_combles,
      isolation_murs: form.isolation_murs,
      fenetres: form.fenetres,
      ventilation: form.ventilation,
      equipements_energie: form.equipements_energie,
    },
    situation: {
      proprietaire: form.proprietaire,
      occupation: form.occupation,
      bail_expiration: form.bail_expiration,
      bail_type: form.bail_type,
      contraintes: form.contraintes,
      charges_copro_mensuelles: form.charges_copro,
      procedure_copro: form.procedure_copro,
    },
    projet: {
      raison_vente: form.raison_vente,
      delai: form.delai,
      estimation_prealable: form.estimation_prealable,
      prix_estime_prealable: form.prix_estime_prealable,
      prix_souhaite: form.prix_souhaite,
      acheteur_identifie: form.acheteur_identifie,
      projet_achat_simultane: form.projet_achat_simultane,
      bien_achat_trouve: form.bien_achat_trouve,
    },
    contact: {
      prenom: form.prenom,
      nom: form.nom,
      email: form.email,
      telephone: form.telephone,
      source: form.source,
      disponibilites: form.disponibilites,
      rgpd: form.rgpd,
      newsletter: form.newsletter,
      contact_conseiller: form.contact_conseiller,
    },
  };
}

/**
 * The valuation of a property of the seller (« Valoriser ce bien »,
 * DECISIONS.md 2026-12-02): the wizard starts from its answers, the analysis
 * is attached to the property, and the result leads back to it.
 */
export type WizardProperty = {
  id: string;
  /** The page of the property in the seller space. */
  href: string;
  /** The answers taken from the property (leenkey/estimator/from-property.ts). */
  answers: Partial<LeenkeyForm>;
  /** The card of the result that leads back to the property. */
  texts: { title: string; saved: string; notSaved: string; action: string };
};

/**
 * aside: a quiet note next to the questions from 1024 px (design pass of
 * 2026-11-26), given by the page so that its texts stay on the server.
 * property: the valuation of a property of the seller; the drafts of the
 * public estimator in this browser are then neither read nor written.
 */
export function LeenkeyWizard({
  aside,
  property,
}: { aside?: ReactNode; property?: WizardProperty } = {}) {
  const startForm = useMemo<LeenkeyForm>(
    () => (property ? { ...initialForm, ...property.answers } : initialForm),
    [property],
  );
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<LeenkeyForm>(startForm);
  const [errors, setErrors] = useState<Errors>({});
  const [hydrated, setHydrated] = useState(false);
  const [resumePrompt, setResumePrompt] = useState(false);
  const [submitted, setSubmitted] = useState<null | {
    ref: string;
    aiAnalyse?: string;
    dvfData?: DvfResult | null;
    /** Kept by /api/estimate (L1-13b): the way to its listing. */
    estimation?: KeptEstimation;
    /** The valuation of a property: attached to it. */
    linked?: boolean;
  }>(null);
  const [submitting, setSubmitting] = useState(false);

  // hydrate from localStorage
  useEffect(() => {
    // The valuation of a property: its answers, never a draft of the public
    // estimator nor its result.
    if (property) {
      setHydrated(true);
      return;
    }
    try {
      // 0. An address chosen on the home page (DECISIONS 2026-10-26): a new
      // analysis, the address filled in as if picked at the step « Localisation »;
      // the draft and the result of before are put aside, the address of the
      // page cleaned so that it is read once.
      const fromHome = readValuationAddress(new URLSearchParams(window.location.search));
      if (fromHome) {
        setForm({
          ...initialForm,
          adresse: fromHome.label,
          code_postal: fromHome.postalCode,
          ville: fromHome.city,
          departement: fromHome.department,
        });
        window.history.replaceState(window.history.state, "", window.location.pathname);
        setHydrated(true);
        try {
          localStorage.removeItem(STORAGE_KEY);
          localStorage.removeItem(DASHBOARD_KEY);
        } catch {
          /* storage blocked: the analysis goes on without it */
        }
        return;
      }
      // 1. Restore dashboard if exists (priorité — F5 sur la page résultat)
      const dashRaw = localStorage.getItem(DASHBOARD_KEY);
      if (dashRaw) {
        const dash = JSON.parse(dashRaw) as {
          form: LeenkeyForm;
          submitted: {
            ref: string;
            aiAnalyse?: string;
            dvfData?: DvfResult | null;
            estimation?: KeptEstimation;
          };
        };
        if (dash.form && dash.submitted) {
          setForm({ ...initialForm, ...dash.form });
          setSubmitted(dash.submitted);
          setHydrated(true);
          return;
        }
      }
      // 2. Sinon, restore form en cours de saisie
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as { form: LeenkeyForm; step: number };
        if (saved.step > 1) {
          setResumePrompt(true);
          setForm({ ...initialForm, ...saved.form });
          setStep(saved.step);
        }
      }
    } catch {
      /* ignore */
    }
    setHydrated(true);
  }, [property]);

  // persist dashboard state when submitted (pour resister à F5)
  useEffect(() => {
    if (!hydrated || property) return;
    try {
      if (submitted) {
        localStorage.setItem(DASHBOARD_KEY, JSON.stringify({ form, submitted }));
      } else {
        localStorage.removeItem(DASHBOARD_KEY);
      }
    } catch {
      /* ignore */
    }
  }, [submitted, form, hydrated, property]);

  // persist
  useEffect(() => {
    if (!hydrated || submitted || property) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ form, step }));
    } catch {
      /* ignore */
    }
  }, [form, step, hydrated, submitted, property]);

  const set = useCallback((patch: Partial<LeenkeyForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors({});
  }, []);

  // Le parcours dépend du type de bien : un terrain n'a pas les mêmes étapes
  // qu'un appartement. Il est donc recalculé dès que le type change.
  const flow = useMemo(() => getFlow(form.type), [form.type]);
  const TOTAL = flow.length;
  const current = flow[step - 1];

  // Un parcours plus court que l'étape restaurée (changement de type, ancien
  // brouillon en localStorage) laisserait le wizard sur une étape inexistante.
  useEffect(() => {
    if (step > TOTAL) setStep(TOTAL);
  }, [step, TOTAL]);

  const progress = useMemo(() => Math.round((step / TOTAL) * 100), [step, TOTAL]);

  const next = () => {
    const e = current?.validate?.(form) ?? {};
    setErrors(e);
    if (Object.keys(e).length > 0) {
      // Scroll vers le 1er champ en erreur (après le render)
      requestAnimationFrame(() => {
        setTimeout(() => {
          const firstErrorEl = document.querySelector(".lk-field-error");
          if (firstErrorEl) {
            firstErrorEl.scrollIntoView({ behavior: "smooth", block: "center" });
            // Focus l'input à l'intérieur si possible
            const input = firstErrorEl.querySelector<HTMLElement>(
              "input, select, textarea, button[role='combobox']",
            );
            if (input && typeof input.focus === "function") {
              input.focus({ preventScroll: true });
            }
          }
        }, 50);
      });
      return;
    }
    if (step < TOTAL) {
      setStep(step + 1);
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
      requestAnimationFrame(() => {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    } else {
      submit();
    }
  };

  const back = () => {
    if (step > 1) {
      setStep(step - 1);
      // Scroll en haut absolu avec un léger offset négatif pour compenser le sticky header
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
      // Double sécurité après le re-render
      requestAnimationFrame(() => {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }
  };

  const submit = async () => {
    setSubmitting(true);

    // Les DVF d'abord : ils entrent dans le calcul de l'estimation, qui doit
    // être arrêtée avant d'appeler Claude. Les deux appels étaient parallèles,
    // ce qui obligeait Claude à produire son propre prix — d'où deux chiffres
    // différents entre l'écran et les emails.
    const dvfResult = (await fetch("/api/dvf-comparables", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        codePostal: form.code_postal,
        ville: form.ville,
        type: form.type,
        // Appartement : l'habitable peut être vide, la Carrez fait foi.
        // Local commercial : c'est la surface totale qui sert de référence.
        surface:
          form.surface_habitable ??
          form.surface_carrez ??
          form.surface_totale ??
          form.surface_totale_immeuble,
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)) as DvfResult | null;

    // Chiffre unique de référence : c'est lui qui s'affiche à l'écran, dans le
    // PDF et dans les emails. Le Dashboard le recalcule à l'identique — le
    // modèle est déterministe, mêmes entrées, même sortie.
    const dvfPrixM2 = prixM2Dvf(dvfResult);
    const estimation = computeEstimation(form, dvfPrixM2);

    const payload = {
      ...buildPayload(form),
      estimation: {
        prix_estime: estimation.prixEstime,
        prix_bas: estimation.prixBas,
        prix_haut: estimation.prixHaut,
        prix_m2: estimation.prixM2,
        prix_m2_marche: estimation.prixM2Marche,
        delta_marche: estimation.deltaMarche,
        surface: estimation.surface,
        delai_vente: estimation.delaiVente,
        tension_marche: estimation.tensionMarche,
        fiabilite: estimation.fiabilite,
        score_attractivite: estimation.scoreAttractivite,
        facteurs: estimation.facteurs,
      },
      comparables_dvf: dvfResult?.available
        ? {
            nb: dvfResult.nbComparables,
            prix_m2_median: dvfResult.stats.prixM2Median,
            prix_m2_pondere: dvfResult.stats.prixM2Pondere,
            prix_m2_min: dvfResult.stats.prixM2Min,
            prix_m2_max: dvfResult.stats.prixM2Max,
          }
        : null,
    };

    const estimateResult = (await fetch("/api/estimate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)) as {
      ref?: string;
      analyse?: string;
      estimationId?: string;
      claimToken?: string | null;
    } | null;

    const ref =
      estimateResult?.ref ??
      `EST-${new Date().getFullYear()}-${Math.floor(Math.random() * 90000 + 10000)}`;
    const aiAnalyse = estimateResult?.analyse;
    const kept: KeptEstimation | undefined = estimateResult?.estimationId
      ? { id: estimateResult.estimationId, claimToken: estimateResult.claimToken ?? null }
      : undefined;
    if (kept) rememberClaim(kept);
    // Signed in: the analysis is theirs at once, attached to the property.
    const linked =
      property && kept
        ? await linkEstimationToProperty({ propertyId: property.id, estimationId: kept.id })
            .then((result) => result.ok)
            .catch(() => false)
        : undefined;

    setSubmitted({ ref, aiAnalyse, dvfData: dvfResult, estimation: kept, linked });

    if (!property) {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        /* ignore */
      }
    }
    setSubmitting(false);
  };

  const restart = () => {
    setForm(startForm);
    setStep(1);
    setSubmitted(null);
    setErrors({});
    if (property) return;
    // Vide tous les storages pour repartir de zéro
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(DASHBOARD_KEY);
    } catch {
      /* ignore */
    }
  };

  if (submitted)
    return (
      <EstimationDashboard
        form={form}
        ref_={submitted.ref}
        aiAnalyse={submitted.aiAnalyse}
        dvfData={submitted.dvfData}
        listing={
          property
            ? {
                href: property.href,
                title: property.texts.title,
                text: submitted.linked ? property.texts.saved : property.texts.notSaved,
                action: property.texts.action,
              }
            : { href: listingFromEstimationHref(submitted.estimation) }
        }
        onRestart={restart}
      />
    );

  const StepNode = current?.render({ form, set, errors }) ?? null;

  const firstError = Object.values(errors)[0];

  // The wizard is the main content of /estimer, under the sticky header of
  // the site (60 px, then the 72 px TopNav, L1-43), in Façade (L1-44): a G5
  // form, its progress under the header, its actions at the bottom.
  // One frame for the progress, the step and the actions: 768 px, then from
  // 1024 px the questions and the note beside them (1024 px in all); a step in
  // two columns (large) has its own panel and no note.
  const withAside = Boolean(aside) && !current?.large;
  const frame = cn(
    "mx-auto w-full px-5",
    current?.large ? "max-w-6xl" : withAside ? "max-w-3xl lg:max-w-5xl" : "max-w-3xl",
  );
  const columns = withAside && "lg:grid lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-12";
  // At least the height of the screen under the header of the site (60 px,
  // then 72 px): the actions stay at the bottom of the screen, the footer of
  // the site comes after them, below the fold, as under the forms in steps.
  return (
    <main className="flex min-h-[calc(100dvh-3.75rem)] flex-col bg-lk-surface md:min-h-[calc(100dvh-4.5rem)]">
      {/* Header */}
      {/* A second sticky header: room for it when the focus moves (app/globals.css). */}
      <header
        data-sticky-subheader="wizard"
        className="sticky top-15 z-30 border-b border-lk-line bg-lk-surface md:top-18"
      >
        {/* Progress (logo retiré : déjà dans la navbar au-dessus) */}
        <div className={cn(frame, "py-3")}>
          <div className="mb-2 flex items-center justify-between gap-3 text-lk-caption text-lk-ink-3">
            <span className="font-semibold text-lk-ink">{current?.label}</span>
            <span className="tabular">
              Étape {step} sur {TOTAL} · {progress}%
            </span>
          </div>
          <div
            role="progressbar"
            aria-label={current?.label}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            className="h-1.5 overflow-hidden rounded-full bg-lk-line"
          >
            <div
              className="h-full rounded-full bg-linear-90 from-lk-brand-blue to-lk-brand-violet transition-all duration-500 ease-out-lk motion-reduce:transition-none"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </header>

      {/* Resume prompt */}
      {resumePrompt && (
        <div className={cn(frame, "mt-4")}>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lk-md bg-lk-blue-tint px-4 py-3.5 text-lk-secondary">
            <span className="text-lk-navy">
              Nous avons retrouvé votre formulaire en cours. Voulez-vous reprendre&nbsp;?
            </span>
            <div className="flex gap-2">
              <button
                onClick={() => setResumePrompt(false)}
                className={buttonVariants({ variant: "secondary", size: "sm" })}
              >
                Reprendre
              </button>
              <button
                onClick={() => {
                  setForm(initialForm);
                  setStep(1);
                  setResumePrompt(false);
                  try {
                    localStorage.removeItem(STORAGE_KEY);
                  } catch {
                    /* ignore */
                  }
                }}
                className={buttonVariants({ variant: "outline-ink", size: "sm" })}
              >
                Recommencer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Step content */}
      <div className={cn(frame, columns, "pt-8 pb-12 md:pt-10 md:pb-16")}>
        <div className="min-w-0">
          <div key={step} className="step-enter">
            {StepNode}
          </div>
          {firstError && (
            <InlineAlert tone="danger" className="mt-6">
              {firstError}
            </InlineAlert>
          )}
        </div>
        {withAside && (
          <div className="hidden min-w-0 lg:block">
            <div className="sticky top-40">{aside}</div>
          </div>
        )}
      </div>

      {/* Footer nav: at the bottom of the screen on every width, then above the site footer */}
      <footer
        data-wizard-bar
        className="sticky bottom-0 z-30 mt-auto border-t border-lk-line bg-lk-surface pb-[env(safe-area-inset-bottom)]"
      >
        <div className={cn(frame, columns)}>
          <div className="flex min-w-0 items-center justify-between gap-3 py-3.5">
            <button
              type="button"
              onClick={back}
              disabled={step === 1}
              className={cn(
                buttonVariants({ variant: "ghost", size: "md" }),
                "inline-flex items-center",
                step === 1 && "invisible",
              )}
            >
              Retour
            </button>
            <button
              type="button"
              onClick={next}
              disabled={submitting}
              aria-busy={submitting || undefined}
              className={cn(
                buttonVariants({ size: "lg" }),
                "inline-flex min-w-45 items-center justify-center gap-2",
              )}
            >
              {submitting ? (
                <>
                  <Loader2 aria-hidden="true" className="size-4 motion-safe:animate-spin" />
                  Envoi en cours…
                </>
              ) : step === TOTAL ? (
                "Voir ma valorisation"
              ) : (
                "Continuer"
              )}
            </button>
          </div>
        </div>
      </footer>
    </main>
  );
}
