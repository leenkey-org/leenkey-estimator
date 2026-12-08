import { describe, expect, it, vi } from "vitest";
import {
  idChunks,
  isUuid,
  propertyLine,
  propertyLineOfRow,
  readPropertyLine,
  readPropertyLines,
  type PropertyLineReader,
  type PropertyLineRow,
} from "@/leenkey/properties/property-line";

// DECISIONS.md 2026-12-09, « Description du bien dans les e-mails »: the
// property in one line, its type, its size, its town.

/** The line with plain spaces (« 3 pièces » and « 650 m² » carry non-breaking ones). */
const spaced = (value: string | null) => value?.replace(/[\u00A0\u202F]/g, " ") ?? null;

describe("propertyLine", () => {
  it("a flat and a house: the type, the rooms, the town", () => {
    expect(
      spaced(
        propertyLine({ type: "appartement", rooms: 3, surfaceM2: 68, city: "Épinay-sur-Orge" }),
      ),
    ).toBe("Appartement · 3 pièces · Épinay-sur-Orge");
    expect(
      spaced(propertyLine({ type: "maison", rooms: 5, surfaceM2: 110, city: "Savigny-sur-Orge" })),
    ).toBe("Maison · 5 pièces · Savigny-sur-Orge");
    // One room: singular.
    expect(
      spaced(propertyLine({ type: "appartement", rooms: 1, surfaceM2: 22, city: "Juvisy" })),
    ).toBe("Appartement · 1 pièce · Juvisy");
  });

  it("a land and another property: the surface", () => {
    expect(
      spaced(propertyLine({ type: "terrain", rooms: null, surfaceM2: 650, city: "Lardy" })),
    ).toBe("Terrain · 650 m² · Lardy");
    // A land has no rooms to say, even when some were typed.
    expect(
      spaced(propertyLine({ type: "terrain", rooms: 2, surfaceM2: null, city: "Lardy" })),
    ).toBe("Terrain · Lardy");
    expect(spaced(propertyLine({ type: "autre", rooms: 4, surfaceM2: 120, city: "Arpajon" }))).toBe(
      "Autre bien · 120 m² · Arpajon",
    );
    expect(
      spaced(propertyLine({ type: "autre", rooms: null, surfaceM2: 87.5, city: "Arpajon" })),
    ).toBe("Autre bien · 87,5 m² · Arpajon");
  });

  it("missing values: the other measure, or nothing", () => {
    // A home without its rooms: its surface.
    expect(
      spaced(propertyLine({ type: "maison", rooms: null, surfaceM2: 95, city: "Morsang" })),
    ).toBe("Maison · 95 m² · Morsang");
    // Another property without its surface: its rooms.
    expect(
      spaced(propertyLine({ type: "autre", rooms: 2, surfaceM2: null, city: "Arpajon" })),
    ).toBe("Autre bien · 2 pièces · Arpajon");
    // Neither: the type and the town.
    expect(propertyLine({ type: "appartement", rooms: 0, surfaceM2: 0, city: "Juvisy" })).toBe(
      "Appartement · Juvisy",
    );
    // No town: the type and the size.
    expect(spaced(propertyLine({ type: "maison", rooms: 4, surfaceM2: null, city: "  " }))).toBe(
      "Maison · 4 pièces",
    );
    expect(propertyLine({ type: "terrain", rooms: null, surfaceM2: null, city: null })).toBe(
      "Terrain",
    );
    // No type: no line (the email says the property as before).
    expect(propertyLine({ type: null, rooms: 3, surfaceM2: 68, city: "Juvisy" })).toBeNull();
  });

  it("a row read for an email: a town that would become a link stays out", () => {
    const row = { type: "appartement" as const, rooms: 3, surface_m2: 68, city: "Juvisy" };
    expect(spaced(propertyLineOfRow(row))).toBe("Appartement · 3 pièces · Juvisy");
    expect(spaced(propertyLineOfRow({ ...row, city: "www.exemple.fr" }))).toBe(
      "Appartement · 3 pièces",
    );
  });
});

const P1 = "623efc8b-97d4-4902-ac43-406417498893";
const P2 = "0b7d4c1e-5f3a-4b8e-9c2d-1a6e8f4b3c27";

function reader(rows: PropertyLineRow[] | "error" | "throws") {
  const calls: { ids: string[]; filters: string[]; columns: string }[] = [];
  const from = vi.fn((table: string) => {
    expect(table).toBe("properties");
    const call = { ids: [] as string[], filters: [] as string[], columns: "" };
    calls.push(call);
    const chain = {
      select(columns: string) {
        call.columns = columns;
        return chain;
      },
      in(_column: string, ids: string[]) {
        call.ids = ids;
        return chain;
      },
      is(column: string) {
        call.filters.push(`${column} is null`);
        if (rows === "throws") throw new Error("network");
        return Promise.resolve(
          rows === "error"
            ? { data: null, error: { code: "57014" } }
            : { data: rows.filter((row) => call.ids.includes(row.id)), error: null },
        );
      },
    };
    return chain;
  });
  // @ts-expect-error: a script of answers, not a client.
  const supabase: PropertyLineReader = { from };
  return { supabase, calls, from };
}

describe("readPropertyLines", () => {
  const rows: PropertyLineRow[] = [
    { id: P1, type: "appartement", rooms: 3, surface_m2: 68, city: "Épinay-sur-Orge" },
    { id: P2, type: null, rooms: 3, surface_m2: 68, city: "Juvisy" },
  ];

  it("reads every property once, in one query, deleted ones left out", async () => {
    const { supabase, calls } = reader(rows);
    const lines = await readPropertyLines(supabase, [P1, P2, P1, "not-an-id"]);
    expect(calls).toHaveLength(1);
    expect(calls[0].ids).toEqual([P1, P2]);
    expect(calls[0].columns).toBe("id, type, rooms, surface_m2, city");
    expect(calls[0].filters).toEqual(["deleted_at is null"]);
    expect(spaced(lines.get(P1) ?? null)).toBe("Appartement · 3 pièces · Épinay-sur-Orge");
    // Without a type: no line.
    expect(lines.has(P2)).toBe(false);
  });

  it("reads nothing without an id, and by groups of 100", async () => {
    const empty = reader(rows);
    expect((await readPropertyLines(empty.supabase, ["x", ""])).size).toBe(0);
    expect(empty.from).not.toHaveBeenCalled();
    expect(idChunks(Array.from({ length: 250 }, (_, i) => String(i))).map((c) => c.length)).toEqual(
      [100, 100, 50],
    );
  });

  it("a base that does not answer: no line, never an error", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await readPropertyLines(reader("error").supabase, [P1])).size).toBe(0);
    expect((await readPropertyLines(reader("throws").supabase, [P1])).size).toBe(0);
    expect(await readPropertyLine(reader("error").supabase, P1)).toBeNull();
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it("one property", async () => {
    expect(spaced(await readPropertyLine(reader(rows).supabase, P1))).toBe(
      "Appartement · 3 pièces · Épinay-sur-Orge",
    );
    expect(await readPropertyLine(reader(rows).supabase, null)).toBeNull();
    expect(isUuid(P1)).toBe(true);
    expect(isUuid("p1")).toBe(false);
  });
});
