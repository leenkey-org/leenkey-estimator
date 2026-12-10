import { useEffect, useRef } from "react";

// A dialog opened from elsewhere on the page (DECISIONS.md 2026-12-10): a tab
// of the BottomNav opens the assistant of the public site, which holds its
// own dialog. A DOM event, so that the bar knows nothing of what it opens.

const EVENT = "lk:open-dialog";

type Request = { name: string; trigger: HTMLElement | null };

function readRequest(event: Event): Request | null {
  if (!(event instanceof CustomEvent)) return null;
  const detail: unknown = event.detail;
  if (typeof detail !== "object" || detail === null) return null;
  if (!("name" in detail) || typeof detail.name !== "string") return null;
  const trigger =
    "trigger" in detail && detail.trigger instanceof HTMLElement ? detail.trigger : null;
  return { name: detail.name, trigger };
}

/**
 * Asks the dialog `name` to open; `trigger` takes the focus back when it
 * closes. False when no dialog of that name is on the page.
 */
export function requestDialog(name: string, trigger: HTMLElement | null): boolean {
  const event = new CustomEvent<Request>(EVENT, { detail: { name, trigger }, cancelable: true });
  // A dialog that opens cancels the event (useDialogRequest).
  return !window.dispatchEvent(event);
}

/** Opens the dialog `name` on request: `open` receives the element that asked. */
export function useDialogRequest(name: string, open: (trigger: HTMLElement | null) => void) {
  const latest = useRef(open);
  useEffect(() => {
    latest.current = open;
  });
  useEffect(() => {
    const listener = (event: Event) => {
      const request = readRequest(event);
      if (request?.name !== name) return;
      event.preventDefault();
      latest.current(request.trigger);
    };
    window.addEventListener(EVENT, listener);
    return () => window.removeEventListener(EVENT, listener);
  }, [name]);
}
