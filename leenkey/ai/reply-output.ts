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
// a model escapes badly in a JSON string. The prompt asks for the tags: an
// answer that does not follow it is not shown at all (the seller reads
// « indisponible » and may ask again) rather than risk a note, a reference
// or words for the seller in a message for the buyer: no `<reponse>`, a
// message that still holds a tag, a reference in brackets (« (D1) ») or a
// part of the note. Sources that are not a plain list of references count
// as none. Pure, unit-tested.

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

/** The whole content of `<sources>`: references separated by commas or semicolons. */
const REFERENCE_LIST = /^\s*(?:(?:A|D\d{1,2})\s*(?:[,;]\s*|$))*$/;

/** A reference of the knowledge written in the message, in brackets: « (D1) », « [A] ». */
const REFERENCE_IN_TEXT = /[([]\s*(?:A|D\d{1,2})\s*[)\]]/;

/** Characters of the note that, found in the message, say it was copied there. */
const NOTE_SPAN = 30;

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

/** Lower case, one space: two texts compared as words. */
const plain = (value: string) => value.toLowerCase().replace(/\s+/g, " ").trim();

/** The message holds a part of the note (NOTE_SPAN characters, or the whole of a shorter one). */
export function holdsNote(reply: string, sellerNote: string | null): boolean {
  if (!sellerNote) return false;
  const text = plain(reply);
  const from = plain(sellerNote);
  if (from.length <= NOTE_SPAN) return from.length >= 12 && text.includes(from);
  for (let at = 0; at + NOTE_SPAN <= from.length; at += 10) {
    if (text.includes(from.slice(at, at + NOTE_SPAN))) return true;
  }
  return false;
}

/**
 * The answer of the model read as a reply, its references and its note.
 * The reply is empty (the caller shows nothing) when the answer does not
 * follow the format: no `<reponse>`, a tag, a reference in brackets or a
 * part of the note in the message.
 */
export function parseReplyOutput(answer: string): ReplyOutput {
  const text = answer.replace(/\r\n?/g, "\n");
  const tagged = (section(text, "reponse") ?? "").trim();
  const listed = section(text, "sources") ?? "";
  const refs = REFERENCE_LIST.test(listed) ? (listed.match(/A|D\d{1,2}/g) ?? []) : [];
  const sellerNote = note(section(text, "note_vendeur"));
  const unsafe =
    new RegExp(ANY_TAG.source, "i").test(tagged) ||
    REFERENCE_IN_TEXT.test(tagged) ||
    holdsNote(tagged, sellerNote);
  return {
    reply: unsafe ? "" : tagged,
    refs: [...new Set(refs)],
    note: sellerNote,
  };
}
