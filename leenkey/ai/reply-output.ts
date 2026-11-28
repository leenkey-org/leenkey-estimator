// What the model returns for a suggested reply (DECISIONS.md 2026-11-27,
// asked by Cédric): the message for the buyer, the references of the sources
// it took a fact from, and, when an information is missing, uncertain or
// contradictory, a note for the seller. Three tags in a plain text
// (core/ai/prompts/reply-suggestion.md):
//
//   <reponse>the message</reponse>
//   <sources>A, D2</sources>
//   <note_vendeur>what is missing or contradictory</note_vendeur>
//
// Tags and not JSON: the message is prose with line breaks and quotes, which
// a model escapes badly in a JSON string; and an answer without any tag is
// simply the message, as before. The note is never part of the message: an
// answer whose message still holds one of the tags is not shown at all.
// Pure, unit-tested.

/** A note for the seller, at most (two sentences). */
export const SELLER_NOTE_MAX = 400;

export type ReplyOutput = {
  /** The message for the buyer; empty when the answer cannot be read safely. */
  reply: string;
  /** The references the model says it used, as written (checked by the caller). */
  refs: string[];
  /** The note for the seller, if any. */
  note: string | null;
};

type Tag = "reponse" | "sources" | "note_vendeur";

/** Any of the three tags, opening or closing, whatever its case or spaces. */
const ANY_TAG = /<\s*\/?\s*(?:reponse|sources|note_vendeur)\b[^>]*>/gi;

const open = (tag: Tag) => new RegExp(`<\\s*${tag}\\s*>`, "i");
const close = (tag: Tag) => new RegExp(`<\\s*/\\s*${tag}\\s*>`, "i");

/**
 * Where a tag is and what it holds: from its opening to its closing;
 * without a closing, to the next of the three tags or the end. null when the
 * tag is not there.
 */
function locate(text: string, tag: Tag): { from: number; to: number; content: string } | null {
  const start = open(tag).exec(text);
  if (!start) return null;
  const bodyAt = start.index + start[0].length;
  const rest = text.slice(bodyAt);
  const end = close(tag).exec(rest);
  if (end) {
    return {
      from: start.index,
      to: bodyAt + end.index + end[0].length,
      content: rest.slice(0, end.index).trim(),
    };
  }
  const next = new RegExp(ANY_TAG.source, "i").exec(rest);
  const length = next ? next.index : rest.length;
  return { from: start.index, to: bodyAt + length, content: rest.slice(0, length).trim() };
}

const section = (text: string, tag: Tag) => locate(text, tag)?.content ?? null;

/** The text without a tag and what it holds. */
function without(text: string, tag: Tag): string {
  const found = locate(text, tag);
  return found ? text.slice(0, found.from) + text.slice(found.to) : text;
}

/** One line of plain text within `max` characters, cut after a sentence when it can be. */
function note(value: string | null): string | null {
  if (value === null) return null;
  const plain = value
    .replace(/[<>]/g, "")
    .replace(/\*\*|__/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (plain === "") return null;
  if (plain.length <= SELLER_NOTE_MAX) return plain;
  const kept = plain.slice(0, SELLER_NOTE_MAX);
  const end = Math.max(kept.lastIndexOf(". "), kept.lastIndexOf("? "), kept.lastIndexOf("! "));
  return (end > SELLER_NOTE_MAX / 2 ? kept.slice(0, end + 1) : kept).trim();
}

/**
 * The answer of the model read as a reply, its references and its note.
 * Without `<reponse>`, the message is the whole text less the two other
 * tags: an answer in plain text, as the model wrote before, still gives its
 * reply. A message that still holds one of the tags (nested, repeated) is
 * read as empty: the caller shows nothing rather than a note in a message.
 */
export function parseReplyOutput(answer: string): ReplyOutput {
  const text = answer.replace(/\r\n?/g, "\n");
  const tagged = section(text, "reponse");
  const reply = (tagged ?? without(without(text, "sources"), "note_vendeur")).trim();
  const refs = (section(text, "sources") ?? "")
    .split(/[^A-Za-z0-9]+/)
    .map((ref) => ref.toUpperCase())
    .filter((ref) => /^(?:A|D\d{1,2})$/.test(ref));
  return {
    reply: new RegExp(ANY_TAG.source, "i").test(reply) ? "" : reply,
    refs: [...new Set(refs)],
    note: note(section(text, "note_vendeur")),
  };
}
