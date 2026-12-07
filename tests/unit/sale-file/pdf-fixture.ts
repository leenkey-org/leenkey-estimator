// A small PDF written by hand for the tests: one page per text given, each
// line drawn in Helvetica (a standard font: nothing embedded), uncompressed,
// with a real cross-reference table. An empty text gives a page without any
// text, as a scanned page reads. Never a binary committed.

const escape = (text: string) => text.replace(/[\\()]/g, (char) => `\\${char}`);

/**
 * `pageType: false`: page objects without « /Type /Page » (PDF.js reads them
 * still), as a file whose pages cannot be counted from its bytes.
 */
export function textPdf(
  pages: readonly string[],
  { pageType = true } = {},
): Uint8Array<ArrayBuffer> {
  const objects: string[] = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pages.map((_, index) => `${4 + index * 2} 0 R`).join(" ")}] /Count ${pages.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  pages.forEach((text, index) => {
    const lines = text === "" ? [] : (text.match(/.{1,90}/g) ?? []);
    const operations = lines
      .map((line, row) => `BT /F1 9 Tf 30 ${810 - row * 11} Td (${escape(line)}) Tj ET`)
      .join("\n");
    objects.push(
      `<< ${pageType ? "/Type /Page " : ""}/Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + index * 2} 0 R >>`,
      `<< /Length ${operations.length} >>\nstream\n${operations}\nendstream`,
    );
  });
  let file = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((object, index) => {
    offsets.push(file.length);
    file += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = file.length;
  file +=
    `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` +
    offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("") +
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Uint8Array(new TextEncoder().encode(file));
}

/** A page of a diagnostic: about `chars` characters of plain text, numbered. */
export function diagnosticPage(number: number, chars = 600): string {
  const sentence = `Diagnostic page ${number}: absence de materiaux contenant de l'amiante. `;
  return sentence.repeat(Math.ceil(chars / sentence.length)).slice(0, chars);
}
