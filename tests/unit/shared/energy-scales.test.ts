import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EnergyScales, type EnergyScalesProps } from "@/components/shared/energy-scales";
import { DPE_CLASSES } from "@/components/shared/dpe-badge";

// The two scales of the DPE of a listing (DECISIONS.md 2026-12-20).

const render = (props: EnergyScalesProps) =>
  renderToStaticMarkup(createElement(EnergyScales, props));

/** The images of a render, with the letter of their enlarged segment. */
function scales(html: string) {
  return [...html.matchAll(/<div role="img" aria-label="([^"]+)"[^>]*>(.*?)<\/div>/g)].map(
    ([, alt, inner]) => ({
      alt,
      active: [...inner.matchAll(/data-active="true"[^>]*>([A-G])</g)].map(([, letter]) => letter),
      letters: [...inner.matchAll(/>([A-G])</g)].map(([, letter]) => letter),
      inner,
    }),
  );
}

describe("EnergyScales", () => {
  it.each(DPE_CLASSES)(
    "classe %s : une image par échelle, la classe du bien agrandie",
    (letter) => {
      const [energy, ges] = scales(render({ dpe: letter, ges: letter }));
      expect(energy.alt).toBe(`Classe énergie ${letter} sur une échelle de A à G`);
      expect(ges.alt).toBe(`Classe climat ${letter} sur une échelle de A à G`);
      for (const scale of [energy, ges]) {
        // The seven letters, in order: never the colour alone.
        expect(scale.letters).toEqual([...DPE_CLASSES]);
        expect(scale.active).toEqual([letter]);
      }
      // The official colours of each label, the letter in its text token.
      const key = letter.toLowerCase();
      expect(energy.inner).toContain(`bg-lk-energy-${key}-bg text-lk-energy-${key}-fg`);
      expect(ges.inner).toContain(`bg-lk-ges-${key}-bg text-lk-ges-${key}-fg`);
    },
  );

  it("les deux titres, et les chiffres du DPE sous chaque échelle", () => {
    const html = render({
      dpe: "D",
      ges: "C",
      energyFigure: "182 kWh/m²/an",
      gesFigure: "38 kg CO₂/m²/an",
    });
    expect(html).toContain("Diagnostic de performance énergétique (DPE)");
    expect(html).toContain("Émissions de gaz à effet de serre (GES)");
    expect(html.indexOf("182 kWh/m²/an")).toBeGreaterThan(html.indexOf("Classe énergie D"));
    expect(html.indexOf("182 kWh/m²/an")).toBeLessThan(html.indexOf("Classe climat C"));
    expect(html.indexOf("38 kg CO₂/m²/an")).toBeGreaterThan(html.indexOf("Classe climat C"));
    expect(html).not.toContain("Non renseigné");
  });

  it("sans chiffre : les échelles seules", () => {
    const html = render({ dpe: "B", ges: "A" });
    expect(scales(html)).toHaveLength(2);
    expect(html).not.toContain("kWh");
    expect(html).not.toContain("Non renseigné");
  });

  it("une classe connue sur les deux : « Non renseigné » pour l'autre, sans échelle", () => {
    const energyOnly = render({ dpe: "E", ges: null });
    expect(scales(energyOnly).map((scale) => scale.alt)).toEqual([
      "Classe énergie E sur une échelle de A à G",
    ]);
    expect(energyOnly).toContain("Émissions de gaz à effet de serre (GES)");
    expect(energyOnly.split("Non renseigné")).toHaveLength(2);

    const gesOnly = render({ dpe: null, ges: "C" });
    expect(scales(gesOnly).map((scale) => scale.alt)).toEqual([
      "Classe climat C sur une échelle de A à G",
    ]);
    expect(gesOnly.indexOf("Non renseigné")).toBeLessThan(gesOnly.indexOf("Classe climat C"));
  });

  it("ni classe ni chiffre : rien", () => {
    expect(render({ dpe: null, ges: null })).toBe("");
  });
});
