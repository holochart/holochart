import { LATIN_EXTRA } from './latin-extra.generated.ts';

const COVERED = new RegExp(`^[\\t\\n\\r -~${LATIN_EXTRA}]*$`);

/** Whether the starter faces have every glyph of `text` (plus line and tab controls). */
export function coversLatin(text: string | undefined): boolean {
  return text !== undefined && COVERED.test(text);
}
