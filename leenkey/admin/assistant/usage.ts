import { knownModelPrice, tokensCostUsd } from "@/core/ai/budget";

// The consumption of the assistant (L1-30d, SPEC-V2 17): the rows of
// admin_ai_usage (day, context, model) summed by day and by context, with an
// indicative cost from the public prices of the models. Pure: unit tested.

export type UsageInput = {
  day: string;
  context: string;
  model: string;
  answers: number;
  inputTokens: number;
  outputTokens: number;
  /** Read from the prompt cache (a tenth of the price) and written to it (1.25 times). */
  cacheReadTokens: number;
  cacheWriteTokens: number;
};

export type UsageTotal = {
  answers: number;
  /** Every token the model read: without cache, read from it, written to it. */
  inputTokens: number;
  outputTokens: number;
  /** Dollars; null when a model of the total has no known price. */
  cost: number | null;
};

/** The cost of a row at the price of its model (core/ai/budget.ts); null for a model not listed. */
export function rowCost(
  row: Pick<UsageInput, "model" | "inputTokens" | "outputTokens"> &
    Partial<Pick<UsageInput, "cacheReadTokens" | "cacheWriteTokens">>,
) {
  const price = knownModelPrice(row.model);
  return price ? tokensCostUsd(row, price) : null;
}

function add(total: UsageTotal, row: UsageInput): UsageTotal {
  const cost = rowCost(row);
  return {
    answers: total.answers + row.answers,
    inputTokens: total.inputTokens + row.inputTokens + row.cacheReadTokens + row.cacheWriteTokens,
    outputTokens: total.outputTokens + row.outputTokens,
    cost: total.cost === null || cost === null ? null : total.cost + cost,
  };
}

const EMPTY: UsageTotal = { answers: 0, inputTokens: 0, outputTokens: 0, cost: 0 };

export function usageSummary(rows: readonly UsageInput[]) {
  const days = new Map<string, UsageTotal>();
  const contexts = new Map<string, UsageTotal>();
  let total = EMPTY;
  for (const row of rows) {
    days.set(row.day, add(days.get(row.day) ?? EMPTY, row));
    contexts.set(row.context, add(contexts.get(row.context) ?? EMPTY, row));
    total = add(total, row);
  }
  return {
    total,
    // The most recent day first.
    days: [...days.entries()]
      .sort(([a], [b]) => (a < b ? 1 : -1))
      .map(([day, sum]) => ({ day, ...sum })),
    // The largest consumer first.
    contexts: [...contexts.entries()]
      .sort(([, a], [, b]) => b.inputTokens + b.outputTokens - (a.inputTokens + a.outputTokens))
      .map(([context, sum]) => ({ context, ...sum })),
  };
}
