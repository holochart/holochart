import { LATIN_EXTRA } from './latin-extra.generated.ts';

const extra = /* @__PURE__ */ new Set<number>(LATIN_EXTRA);

/** All glyphs the starter faces can draw, plus line and tab controls. */
export function coversLatin(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    if (ch !== 9 && ch !== 10 && ch !== 13 && !(ch >= 0x20 && ch < 0x7f) && !extra.has(ch))
      return false;
  }
  return true;
}
