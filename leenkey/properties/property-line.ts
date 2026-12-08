import type { SupabaseClient } from "@supabase/supabase-js";
import { emailSafeText } from "@/core/notifications/user-text";
import { formatRooms, formatSurface } from "@/lib/format";
import { frSearch } from "@/lib/i18n/sections/search";
import type { Database } from "@/types/database";

// The property in one line (DECISIONS.md 2026-12-09, « Description du bien
// dans les e-mails »): « Appartement · 3 pièces · Épinay-sur-Orge »,
// « Terrain · 650 m² · Lardy », « Autre bien · 120 m² · Arpajon ». Its type,
// its size (the rooms of a home, the surface of a land or of another
// property), its town: what a listing shows publicly, never its address.

type PropertyType = Database["public"]["Enums"]["property_type"];

export type PropertyLineFacts = {
  type: PropertyType | null;
  rooms: number | null;
  surfaceM2: number | null;
  city: string | null;
};

const positive = (value: number | null): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

/**
 * The line of a property; null without a type (« 3 pièces · Lardy » would not
 * say what it is): the email then says the property as before.
 */
export function propertyLine({ type, rooms, surfaceM2, city }: PropertyLineFacts): string | null {
  if (!type) return null;
  const roomsText = positive(rooms) ? formatRooms(rooms) : null;
  const surfaceText = positive(surfaceM2) ? formatSurface(surfaceM2) : null;
  // A home by its rooms, a land by its surface, another property by its
  // surface; the other measure when the first is not known.
  const size =
    type === "appartement" || type === "maison"
      ? (roomsText ?? surfaceText)
      : type === "terrain"
        ? surfaceText
        : (surfaceText ?? roomsText);
  const town = city?.trim() || null;
  return [frSearch.types[type], size, town].filter(Boolean).join(" · ");
}

/** What the emails read of a property: the columns of its line. */
export const PROPERTY_LINE_COLUMNS = "id, type, rooms, surface_m2, city";

export type PropertyLineRow = {
  id: string;
  type: PropertyType | null;
  rooms: number | null;
  surface_m2: number | null;
  city: string | null;
};

/**
 * The line of a property read for an email: its town only when it can go in
 * an email (typed by its seller, it must not become a link in a mail client).
 */
export function propertyLineOfRow(row: Omit<PropertyLineRow, "id">): string | null {
  return propertyLine({
    type: row.type,
    rooms: row.rooms,
    surfaceM2: row.surface_m2 === null ? null : Number(row.surface_m2),
    city: emailSafeText(row.city),
  });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Whether a value can be the id of a row (and go in the address of a request). */
export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

/** Ids per request: they travel in the address of the request (as the cron's updates). */
const CHUNK = 100;

/** The ids by groups of 100, one request each (the cron reads 500 rows at most). */
export function idChunks(ids: readonly string[]): string[][] {
  const parts: string[][] = [];
  for (let start = 0; start < ids.length; start += CHUNK)
    parts.push(ids.slice(start, start + CHUNK));
  return parts;
}

/** The base the lines are read from: the client of the caller (the cron's, a session's). */
export type PropertyLineReader = Pick<SupabaseClient<Database>, "from">;

/**
 * The lines of these properties, in one query, by id. A property deleted, not
 * found, without a type, or a base that does not answer: no line, the email
 * says the property as before (never an email held back for it).
 */
export async function readPropertyLines(
  supabase: PropertyLineReader,
  ids: Iterable<string>,
): Promise<Map<string, string>> {
  const lines = new Map<string, string>();
  const wanted = [...new Set([...ids].filter(isUuid))];
  if (wanted.length === 0) return lines;
  try {
    for (const part of idChunks(wanted)) {
      const { data, error } = await supabase
        .from("properties")
        .select(PROPERTY_LINE_COLUMNS)
        .in("id", part)
        .is("deleted_at", null);
      if (error) throw new Error(`properties: ${error.code}`);
      for (const row of data ?? []) {
        const line = propertyLineOfRow(row);
        if (line) lines.set(row.id, line);
      }
    }
  } catch (error) {
    console.error("[properties] lines for emails not read", {
      error: error instanceof Error ? error.message : String(error),
    });
    return new Map();
  }
  return lines;
}

/** The line of one property, or null (see readPropertyLines). */
export async function readPropertyLine(
  supabase: PropertyLineReader,
  id: string | null | undefined,
): Promise<string | null> {
  if (!id) return null;
  return (await readPropertyLines(supabase, [id])).get(id) ?? null;
}
