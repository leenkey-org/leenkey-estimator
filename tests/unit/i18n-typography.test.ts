import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

// French typography (audit UX P-06, Cédric 2026-12-10; DESIGN.md 3.3): a
// no-break space (U+00A0, or the narrow U+202F) before « : ; ! ? » and inside
// « », so that no sign starts a line. Read in the source of the texts
// (string literals and the text of template literals, TypeScript AST), never
// in code, comments or regular expressions. A sign glued to the word before
// it is a fault too (« Prix: »), except where it is not punctuation of a
// sentence: followed by something else than a space (« 14:05 », « https:// »,
// « ?ville= »), or after another sign (« ?! »).

const ROOTS = ["lib/i18n/sections", "emails"];
const FILES = ["lib/i18n/legal-policies.ts", "lib/i18n/legal-texts.ts"];
/** Identifiers of a no-break space, beside a sign in a template literal (`${N}:`). */
const NO_BREAK_NAMES = new Set(["N", "NBSP", "nbsp"]);
const SPACE = "\\s\\u00A0\\u202F";
const NO_BREAK = /[\u00A0\u202F]/;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

/** Whether an expression of a template literal is a no-break space. */
function noBreak(expression: ts.Expression | undefined): boolean {
  if (!expression) return false;
  if (ts.isIdentifier(expression)) return NO_BREAK_NAMES.has(expression.text);
  if (ts.isStringLiteral(expression)) return NO_BREAK.test(expression.text);
  return false;
}

type Part = {
  text: string;
  /** What comes right before the text: a no-break space (`${N}`), something else, or nothing. */
  before: "no-break" | "other" | "none";
  after: "no-break" | "other" | "none";
};

/** The texts of a file: string literals and the parts of template literals. */
function parts(path: string): Part[] {
  const source = readFileSync(path, "utf8");
  const kind = path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, kind);
  const found: Part[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      const parent = node.parent;
      const skipped =
        ts.isImportDeclaration(parent) ||
        ts.isExportDeclaration(parent) ||
        ts.isExpressionStatement(parent) ||
        ts.isLiteralTypeNode(parent) ||
        (ts.isPropertyAssignment(parent) && parent.name === node);
      if (!skipped) found.push({ text: node.text, before: "none", after: "none" });
    } else if (ts.isTemplateExpression(node)) {
      const spans = node.templateSpans;
      found.push({
        text: node.head.text,
        before: "none",
        after: noBreak(spans[0]?.expression) ? "no-break" : "other",
      });
      spans.forEach((span, index) => {
        found.push({
          text: span.literal.text,
          before: noBreak(span.expression) ? "no-break" : "other",
          after:
            index === spans.length - 1
              ? "none"
              : noBreak(spans[index + 1]?.expression)
                ? "no-break"
                : "other",
        });
      });
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

/**
 * Not a sign of a sentence: a scheme (« mailto: »), or the syntax of a
 * knowledge base sheet quoted to the team (« <!-- audience: … --> »).
 */
function code(text: string, index: number): boolean {
  const before = text.slice(0, index);
  return (
    /(mailto|tel|https?)$/.test(before) || before.lastIndexOf("<!--") > before.lastIndexOf("-->")
  );
}

/** The faults of a text, quoted around the sign. */
function faults({ text, before, after }: Part): string[] {
  const found: string[] = [];
  const quote = (index: number) => JSON.stringify(text.slice(Math.max(0, index - 20), index + 3));
  // A sign of a sentence: followed by a space, the end of the text or a closing mark.
  const sign = new RegExp(`[:;!?](?=[${SPACE}»)\\].,]|$)`, "g");
  for (const match of text.matchAll(sign)) {
    const index = match.index;
    const previous = index === 0 ? null : text[index - 1];
    if (code(text, index)) {
      // Not punctuation.
    } else if (previous === null) {
      // First of the text: right after `${…}`, or a text that starts with it.
      if (before !== "no-break") found.push(quote(index));
    } else if (/[:;!?]/.test(previous)) {
      // « ?! »: the space is before the first sign.
    } else if (!NO_BREAK.test(previous)) {
      found.push(quote(index));
    }
  }
  for (const match of text.matchAll(/«/g)) {
    const next = text[match.index + 1];
    if (next === undefined ? after !== "no-break" : !NO_BREAK.test(next)) {
      found.push(quote(match.index));
    }
  }
  for (const match of text.matchAll(/»/g)) {
    const previous = match.index === 0 ? undefined : text[match.index - 1];
    if (previous === undefined ? before !== "no-break" : !NO_BREAK.test(previous)) {
      found.push(quote(match.index));
    }
  }
  return found;
}

describe("French typography of the texts", () => {
  it("finds a normal space, or none, before a sign", () => {
    const part = (text: string): Part => ({ text, before: "none", after: "none" });
    expect(faults(part("Prix : 100"))).toHaveLength(1);
    expect(faults(part("Prix: 100"))).toHaveLength(1);
    expect(faults(part("Vraiment ?"))).toHaveLength(1);
    expect(faults(part("« Favoris »"))).toHaveLength(2);
    expect(faults(part("Prix\u00A0: 100\u00A0; vraiment\u202F?!"))).toEqual([]);
    expect(faults(part("«\u00A0Favoris\u00A0»"))).toEqual([]);
    // Not the punctuation of a sentence.
    expect(faults(part("https://leenkey.fr/acheter?ville=Evry à 14:05"))).toEqual([]);
    expect(faults(part("mailto:"))).toEqual([]);
    expect(faults(part("<!-- audience: seller | category: … -->"))).toEqual([]);
    // Beside a no-break space of a template literal: `Prix${N}: ${prix}`.
    expect(faults({ text: ": ", before: "no-break", after: "other" })).toEqual([]);
    expect(faults({ text: ": ", before: "other", after: "other" })).toHaveLength(1);
  });

  it("puts a no-break space before « : ; ! ? » and inside « » in every text", () => {
    const paths = [...ROOTS.flatMap(files), ...FILES];
    const found = paths.flatMap((path) =>
      parts(path).flatMap((part) => faults(part).map((fault) => `${path}: ${fault}`)),
    );
    expect(found).toEqual([]);
  });
});
