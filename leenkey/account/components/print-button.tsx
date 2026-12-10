"use client";

import { useEffect } from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/shared/button";

// « Enregistrer en PDF » of « Mes données » (DECISIONS.md 2026-12-10): the
// print dialog of the browser, where « Enregistrer au format PDF » is a
// destination. The folded lists (<details>) are opened for the print,
// whatever starts it (this button or Ctrl+P), then closed again.

const SCOPE = "[data-print-view] details";

export function PrintButton({ label }: { label: string }) {
  useEffect(() => {
    let opened: HTMLDetailsElement[] = [];
    const open = () => {
      opened = Array.from(document.querySelectorAll<HTMLDetailsElement>(SCOPE)).filter(
        (details) => !details.open,
      );
      for (const details of opened) details.open = true;
    };
    const restore = () => {
      for (const details of opened) details.open = false;
      opened = [];
    };
    window.addEventListener("beforeprint", open);
    window.addEventListener("afterprint", restore);
    return () => {
      window.removeEventListener("beforeprint", open);
      window.removeEventListener("afterprint", restore);
    };
  }, []);

  return (
    <Button
      type="button"
      icon={Printer}
      onClick={() => window.print()}
      className="w-full md:w-auto"
      data-print-hide=""
    >
      {label}
    </Button>
  );
}
