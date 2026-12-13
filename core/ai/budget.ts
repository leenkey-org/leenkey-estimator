import { MODEL_PRICES_USD } from "./models";

// The monthly budget of the model (DECISIONS.md 2026-12-10): what a month
// costs, estimated from the tokens logged with each answer (ai_messages) and
// the public prices of the models (MODEL_PRICES_USD), and the alerts of the
// team. The cap itself is set in the console of Anthropic, not here: this is
// an indication, the console has the exact consumption. Pure: unit tested.

export const AI_MONTHLY_BUDGET = {
  /** Dollars a month, the cap set in the console of Anthropic at launch. */
  capUsd: 100,
  /** The team is told once a month as each is passed (the cap included). */
  alertsUsd: [50, 80, 100],
  /**
   * The free assistant paused for the rest of the month once the estimate
   * reaches it (DECISIONS.md 2026-12-13), before the cap stops the model for
   * everyone: the team is told by email, and may lift it for the month.
   */
  freePauseUsd: 85,
} as const;

/** Whether the estimate of the month trips the breaker of the free assistant. */
export function freePauseDue(
  costUsd: number,
  thresholdUsd: number = AI_MONTHLY_BUDGET.freePauseUsd,
): boolean {
  return costUsd >= thresholdUsd;
}

/**
 * Who the breaker pauses (DECISIONS.md 2026-12-13): the free usage of the
 * conversation assistant, an account without a property under a paid plan
 * and a visitor of the site (no role). Never the team, never a seller with
 * a paid property, whatever the context of the conversation (as the limit
 * of the day, core/ai/quotas.ts). The analyses and quick reads of the
 * documents are not conversations: never paused.
 */
export function pausedByBreaker(
  roles: readonly string[],
  { hasPaidProperty }: { hasPaidProperty: boolean },
): boolean {
  return !roles.includes("admin") && !hasPaidProperty;
}

export type ModelPrice = { input: number; output: number };

/** Prices of the prompt cache, against the price of an input token (Anthropic). */
export const CACHE_READ_FACTOR = 0.1;
export const CACHE_WRITE_FACTOR = 1.25;

/** The price of a model listed, by its identifier or a dated version of it (« claude-sonnet-5-5-20261001 »). */
export function knownModelPrice(model: string): ModelPrice | null {
  const key = Object.keys(MODEL_PRICES_USD).find(
    (name) => model === name || model.startsWith(`${name}-`),
  );
  return key ? MODEL_PRICES_USD[key] : null;
}

/** The most expensive of the listed models: the price of a model we do not know. */
function highestPrice(): ModelPrice {
  return Object.values(MODEL_PRICES_USD).reduce((high, price) =>
    price.input + price.output > high.input + high.output ? price : high,
  );
}

/** The price a budget counts: a model not listed costs as much as the most expensive one. */
export function budgetModelPrice(model: string): ModelPrice {
  return knownModelPrice(model) ?? highestPrice();
}

export type TokenUsage = {
  model: string;
  inputTokens: number;
  outputTokens: number;
  /** Read from the prompt cache (a tenth of the price) and written to it (1.25 times). */
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
};

/** What tokens cost at a price, in dollars. */
export function tokensCostUsd(usage: TokenUsage, price: ModelPrice): number {
  const input =
    usage.inputTokens +
    (usage.cacheReadTokens ?? 0) * CACHE_READ_FACTOR +
    (usage.cacheWriteTokens ?? 0) * CACHE_WRITE_FACTOR;
  return (input * price.input + usage.outputTokens * price.output) / 1_000_000;
}

/** The estimated cost of a month, in dollars: every model, an unknown one at the highest price. */
export function monthCostUsd(rows: readonly TokenUsage[]): number {
  return rows.reduce((sum, row) => sum + tokensCostUsd(row, budgetModelPrice(row.model)), 0);
}

/**
 * The alerts to send now: the thresholds passed by the estimate (reached
 * counts as passed) that were not sent this month, the lowest first. One
 * email per threshold, even when the month passes two at once.
 */
export function alertsDue(
  costUsd: number,
  sent: readonly number[],
  thresholds: readonly number[] = AI_MONTHLY_BUDGET.alertsUsd,
): number[] {
  return [...thresholds]
    .sort((a, b) => a - b)
    .filter((threshold) => costUsd >= threshold && !sent.includes(threshold));
}

/** The first day of the month of a date in Europe/Paris, « AAAA-MM-01 ». */
export function parisMonth(now: Date): string {
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return `${day.slice(0, 7)}-01`;
}
