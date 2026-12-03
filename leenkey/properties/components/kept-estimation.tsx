"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { keptClaimId } from "@/leenkey/estimator/listing-link";
import { ROUTES } from "@/leenkey/navigation/spaces";

const TRIED_KEY = "lk_estimation_claim_tried";

/**
 * The creation of a property opened without ?estimation= (from « Ma vente »,
 * after a sign-up by another way than the result of the estimator) while
 * this browser keeps the token of an analysis made before the account
 * (DECISIONS.md 2026-12-02): the page starts again from that analysis, which
 * EstimationClaim then attaches. Nothing shown; nothing kept, nothing done.
 */
export function KeptEstimation() {
  const router = useRouter();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const id = keptClaimId();
    if (!id) return;
    // Once per tab: a claim that failed for a passing reason keeps its token,
    // and EstimationClaim comes back here without it; never a loop.
    try {
      if (sessionStorage.getItem(TRIED_KEY) === id) return;
      sessionStorage.setItem(TRIED_KEY, id);
    } catch {
      return;
    }
    router.replace(`${ROUTES.newProperty}?estimation=${id}`);
  }, [router]);

  return null;
}
