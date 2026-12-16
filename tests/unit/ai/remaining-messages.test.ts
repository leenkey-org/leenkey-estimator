import { describe, expect, it } from "vitest";
import { dailyLimit, remainingToday } from "@/core/ai/quotas";
import { frAssistant } from "@/lib/i18n/sections/assistant";

// The messages left today in the assistant (Cédric, DECISIONS.md
// 2026-12-13): shown near the field, the limit of the role less the count
// of the day (profiles.ai_messages_today, restarted at midnight in Paris).

const TODAY = "2026-12-13";

describe("remainingToday", () => {
  it("the limit less what was counted today", () => {
    expect(remainingToday(10, { used: 3, date: TODAY }, TODAY)).toBe(7);
    expect(remainingToday(20, { used: 0, date: TODAY }, TODAY)).toBe(20);
    expect(remainingToday(10, { used: 10, date: TODAY }, TODAY)).toBe(0);
  });

  it("a count of another day is 0, as ai_quota_consume restarts it", () => {
    expect(remainingToday(10, { used: 9, date: "2026-12-12" }, TODAY)).toBe(10);
    expect(remainingToday(10, { used: 0, date: null }, TODAY)).toBe(10);
  });

  it("never below 0 (a limit lowered during the day)", () => {
    expect(remainingToday(10, { used: 30, date: TODAY }, TODAY)).toBe(0);
  });

  it("no limit, nothing shown: the admin", () => {
    expect(
      remainingToday(
        dailyLimit(["admin"], { hasPaidProperty: false }),
        { used: 50, date: TODAY },
        TODAY,
      ),
    ).toBeNull();
  });

  it("per role: a seller, a seller with a paid plan, a buyer", () => {
    const used = { used: 3, date: TODAY };
    expect(remainingToday(dailyLimit(["seller"], { hasPaidProperty: false }), used, TODAY)).toBe(7);
    expect(remainingToday(dailyLimit(["seller"], { hasPaidProperty: true }), used, TODAY)).toBe(97);
    expect(remainingToday(dailyLimit(["buyer"], { hasPaidProperty: false }), used, TODAY)).toBe(17);
  });
});

describe("the text near the field", () => {
  it("« 7 messages restants aujourd'hui », singular for one", () => {
    expect(frAssistant.remaining(7)).toBe("7 messages restants aujourd'hui");
    expect(frAssistant.remaining(1)).toBe("1 message restant aujourd'hui");
  });
});
