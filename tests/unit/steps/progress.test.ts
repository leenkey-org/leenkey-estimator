import { describe, expect, it } from "vitest";
import { toProgress, type StepRow } from "@/core/steps/progress";

// A task can say what was done once ticked (sale_step_tasks.done_title, audit
// UX P-04, DECISIONS.md 2026-12-10).

const rows: StepRow[] = [
  {
    code: "prepare",
    position: 1,
    title: "Préparer ma vente",
    description: "Tout ce qu'il faut avant la mise en vente.",
    owner: "both",
    tasks: [
      {
        id: "price",
        code: "price_strategy",
        title: "Définir mon prix de mise en vente",
        done_title: "Prix de mise en vente fixé par le vendeur",
        required: false,
        auto_trigger: null,
        owner: "leenkey",
        position: 6,
      },
      {
        id: "photos",
        code: "photos_min6",
        title: "Photos ajoutées, 6 minimum",
        required: true,
        auto_trigger: "photos.min6",
        owner: "seller",
        position: 3,
      },
    ],
  },
];

const titles = (done: string[]) =>
  toProgress(
    { template: "accompagne", currentStepCode: "prepare" },
    rows,
    done.map((id) => ({ task_id: id, done_at: "2026-12-10T09:00:00Z" })),
  ).steps[0]?.tasks.map((task) => task.title);

describe("toProgress, titles of the tasks", () => {
  it("says what is to do while the task is not done", () => {
    expect(titles([])).toEqual(["Photos ajoutées, 6 minimum", "Définir mon prix de mise en vente"]);
  });

  it("says what was done once ticked, the title otherwise", () => {
    expect(titles(["price", "photos"])).toEqual([
      "Photos ajoutées, 6 minimum",
      "Prix de mise en vente fixé par le vendeur",
    ]);
  });
});
