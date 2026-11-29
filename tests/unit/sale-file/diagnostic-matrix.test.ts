import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { coOwnershipOf, type PropertyType } from "@/lib/config/documents";
import {
  DOCUMENT_VALIDITY_MONTHS,
  energyAuditAsked,
  offeredDocuments,
  requiredDocuments,
} from "./legacy-rules";

// The rules of the diagnostics as data (DECISIONS.md 2026-11-27): the first
// rows of diagnostic_rules must give the checklist of 2026-11-26.
// supabase/tests/rls_diagnostic_rules.sql checks the SQL against a matrix of
// every combination of the fields the rules read; this test keeps that
// matrix equal to what the code of 2026-11-26 (legacy-rules.ts) gives.

const SQL = readFileSync(join(process.cwd(), "supabase/tests/rls_diagnostic_rules.sql"), "utf8");

type Case = {
  type: PropertyType | null;
  copro: boolean;
  cls: string | null;
  exempt: boolean;
  kind: string;
  required: string[];
  optional: string[];
};

function matrixOfTheCode(): { cases: Case[]; validity: Record<string, number> } {
  const cases: Case[] = [];
  // null: a draft without a type yet (its energy audit optional, as on 2026-11-26).
  const types: (PropertyType | null)[] = ["appartement", "maison", "terrain", "autre", null];
  for (const type of types)
    for (const copro of [false, true])
      for (const cls of [null, "A", "D", "E", "F", "G"])
        for (const exempt of [false, true])
          for (const kind of ["logement", "tertiaire"]) {
            if (kind === "tertiaire" && type !== "autre") continue;
            if (exempt && cls !== null) continue;
            const coOwnership = coOwnershipOf(type, copro);
            const audit = energyAuditAsked({
              type,
              coOwnership,
              dpe: cls,
              dpeExempt: exempt,
              dpeKind: kind,
            });
            const required = requiredDocuments(type, coOwnership, audit);
            const optional = offeredDocuments(type).filter((item) => !required.includes(item));
            cases.push({ type, copro, cls, exempt, kind, required, optional });
          }
  const validity = Object.fromEntries(
    Object.entries(DOCUMENT_VALIDITY_MONTHS).filter(
      (entry): entry is [string, number] => entry[1] !== undefined,
    ),
  );
  return { cases, validity };
}

describe("the rules of the origin are the checklist of 2026-11-26", () => {
  it("the matrix checked in SQL is the one the code of that day makes", () => {
    const embedded = /\$matrix\$(.*)\$matrix\$/s.exec(SQL)?.[1];
    expect(embedded).toBeDefined();
    const parsed: unknown = JSON.parse(embedded ?? "null");
    expect(parsed).toEqual(matrixOfTheCode());
  });

  it("covers every type and none, both co-ownerships, the classes that matter, exempt and kind", () => {
    const { cases } = matrixOfTheCode();
    expect(cases).toHaveLength(84);
    expect(new Set(cases.map((item) => item.type)).size).toBe(5);
    expect(cases.some((item) => item.required.includes("audit_energetique"))).toBe(true);
    expect(cases.some((item) => item.optional.includes("audit_energetique"))).toBe(true);
    // Without a type, the audit is never required, whatever the class.
    for (const item of cases.filter((one) => one.type === null)) {
      expect(item.required).not.toContain("audit_energetique");
    }
  });
});
