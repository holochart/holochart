const NEWLINES = /\r\n?|\n/g;
const BR_TAG = /<br(?:\s[^<>]*)?\/?>/gi;
// Only things that look like tags, so a literal `a < b > c` survives.
const TAG = /<\/?[a-z][^<>]*>/gi;
const ENTITY = /&(?:(amp|lt|gt|quot|nbsp)|#(\d+)|#x([\da-f]+));/gi;
const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  nbsp: ' ',
};

/**
 * Reduce Plotly pseudo-HTML to plain text for the SDF text primitive: `<br>` (any case, `<br/>`,
 * `<br />`) becomes '\n', other tags are stripped and the entities `&amp; &lt; &gt; &quot;
 * &nbsp;` and numeric ones (`&#39;`, `&#x27;`) are decoded.
 *
 * Raw newlines become spaces first, as in Plotly's SVG text, where only `<br>` breaks lines.
 */
export function plainText(s: string): string {
  if (!/[<&\r\n]/.test(s)) return s;
  return (
    s
      .replace(NEWLINES, ' ')
      .replace(BR_TAG, '\n')
      .replace(TAG, '')
      // One pass, so `&amp;lt;` decodes to `&lt;` and not `<`.
      .replace(ENTITY, decodeEntity)
  );
}

function decodeEntity(match: string, name?: string, dec?: string, hex?: string): string {
  if (name !== undefined) return NAMED_ENTITIES[name.toLowerCase()] ?? match;
  const code = dec !== undefined ? Number(dec) : parseInt(hex ?? '', 16);
  return Number.isFinite(code) && code <= 0x10ffff ? String.fromCodePoint(code) : match;
}
