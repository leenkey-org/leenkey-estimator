import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Details read on demand (audit UX P-05, P-08, Cédric 2026-12-10: the
 * essential at once, the details in a second time): a native disclosure,
 * closed, its summary a blue link of 44 px with a chevron that turns once
 * open. Works without JavaScript; the summary is a button for screen readers.
 */
export function LearnMore({
  summary,
  children,
  className,
}: {
  /** « En savoir plus », or what the details are about. */
  summary: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <details className={cn("group/more", className)}>
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-lk-sm text-lk-secondary font-semibold text-lk-blue hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-lk-brand-blue focus-visible:outline-solid [&::-webkit-details-marker]:hidden">
        <ChevronRight
          aria-hidden="true"
          className="size-4 shrink-0 transition-transform group-open/more:rotate-90 motion-reduce:transition-none"
        />
        {summary}
      </summary>
      <div className="flex flex-col gap-2 pt-1 pb-1 text-lk-secondary text-pretty text-lk-ink-2">
        {children}
      </div>
    </details>
  );
}
