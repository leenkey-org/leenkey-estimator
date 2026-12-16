import Link from "next/link";
import { Button } from "@/components/shared/button";
import { frSaleDashboard } from "@/lib/i18n/sections/saleDashboard";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { saleDashboard: frSaleDashboard } as const;

/**
 * The button of a task of the sale (« Choisir », « Transmettre »…,
 * DECISIONS.md 2026-12-13): where the seller does it, in place of « Fait »;
 * the database ticks the task from what it then holds.
 */
export function TaskActionLink({
  href,
  label,
  title,
}: {
  href: string;
  label: string;
  /** The task, in its accessible name. */
  title: string;
}) {
  return (
    <Button asChild variant="secondary" size="sm" className="shrink-0">
      {/* The visible label first in its name (WCAG 2.5.3). */}
      <Link href={href} aria-label={fr.saleDashboard.todo.actionLabel(label, title)}>
        {label}
      </Link>
    </Button>
  );
}
