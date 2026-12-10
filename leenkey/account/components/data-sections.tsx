import { ChevronDown } from "lucide-react";
import type { DataCategory, DataItem, DataThread, DataView } from "@/leenkey/account/data-view";
import { cn } from "@/lib/utils";

// « Mes données » (DECISIONS.md 2026-12-10, DESIGN.md 13.1 G9): a group per
// section (h2), a category per subsection (h3) with its count, its items in
// bordered cards of description lists; conversations and notifications
// folded (<details>) on the screen, unfolded in print (PrintButton).

const cardClass = "rounded-lk-md border border-lk-line bg-lk-surface";

function Item({ item }: { item: DataItem }) {
  return (
    <li className={cn(cardClass, "px-4 py-3.5 break-inside-avoid")}>
      <p className="text-lk-label font-semibold text-lk-ink [overflow-wrap:anywhere]">
        {item.title}
      </p>
      {item.fields.length ? (
        <dl className="mt-2 grid gap-x-4 gap-y-1.5 text-lk-secondary md:grid-cols-[minmax(0,13rem)_minmax(0,1fr)]">
          {item.fields.map((field) => (
            <div key={field.label} className="contents">
              <dt className="text-lk-ink-3">{field.label}</dt>
              <dd
                className={cn(
                  "mb-1 text-lk-ink tabular [overflow-wrap:anywhere] md:mb-0",
                  field.long && "whitespace-pre-line",
                )}
              >
                {field.value}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </li>
  );
}

function Thread({ thread }: { thread: DataThread }) {
  return (
    <li className={cardClass}>
      <details className="group">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-lk-md px-4 py-3 hover:bg-lk-stone-2 focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-lk-brand-blue focus-visible:outline-solid [&::-webkit-details-marker]:hidden">
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-lk-label font-semibold text-lk-ink [overflow-wrap:anywhere]">
              {thread.title}
            </span>
            <span className="text-lk-caption text-lk-ink-3">{thread.meta}</span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className="size-4 shrink-0 text-lk-ink-3 transition-transform group-open:rotate-180 print:hidden"
          />
        </summary>
        <ol className="flex flex-col gap-3 border-t border-lk-line px-4 py-3.5">
          {thread.entries.map((entry, index) => (
            <li key={index} className="break-inside-avoid text-lk-secondary">
              <p className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-semibold text-lk-ink">{entry.heading}</span>
                <span className="text-lk-caption text-lk-ink-3 tabular">{entry.date}</span>
              </p>
              {entry.text ? (
                <p className="mt-0.5 whitespace-pre-line text-lk-ink-2 [overflow-wrap:anywhere]">
                  {entry.text}
                </p>
              ) : null}
            </li>
          ))}
        </ol>
      </details>
    </li>
  );
}

function Category({ category }: { category: DataCategory }) {
  const id = `donnees-${category.key}`;
  return (
    <section aria-labelledby={id} className="mt-6 flex flex-col gap-3">
      <h3 id={id} className="flex flex-wrap items-baseline gap-x-2 text-lk-label text-lk-ink">
        <span className="font-semibold">{category.title}</span>
        <span className="text-lk-caption text-lk-ink-3">{category.count}</span>
      </h3>
      <ul className="flex flex-col gap-2">
        {category.items.map((item, index) => (
          <Item key={index} item={item} />
        ))}
        {category.threads.map((thread, index) => (
          <Thread key={`thread-${index}`} thread={thread} />
        ))}
      </ul>
    </section>
  );
}

export function DataSections({ view, emptyLine }: { view: DataView; emptyLine: string | null }) {
  return (
    <>
      {view.groups.map((group) => {
        const id = `donnees-groupe-${group.id}`;
        return (
          <section key={group.id} aria-labelledby={id} className="lk-print-section mt-10">
            <h2
              id={id}
              className="text-lk-h3 font-semibold text-lk-ink lg:text-lk-h3-lg border-b border-lk-line pb-2"
            >
              {group.title}
            </h2>
            {group.categories.map((category) => (
              <Category key={category.key} category={category} />
            ))}
          </section>
        );
      })}
      {emptyLine ? <p className="mt-10 text-lk-secondary text-lk-ink-3">{emptyLine}</p> : null}
    </>
  );
}
