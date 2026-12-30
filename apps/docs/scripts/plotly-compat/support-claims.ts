/**
 * What Holochart supports, as the phrases pages use to say so. Pages that name the export formats
 * take the words from here, between `<!-- claim:<name> -->` markers.
 *
 * {@link UNSUPPORTED_TRACES} is checked against Plotly's schema and Holochart's registry, and
 * {@link EXPORT_FORMATS} against the runtime's `ImageFormat` (by the type checker). After changing
 * either, run `pnpm --filter @mk7s/holochart-docs gen:compat`.
 */
import type { ImageFormat } from '@mk7s/holochart-runtime';

/**
 * Plotly trace types Holochart doesn't have. While there are none, pages say that Holochart has every
 * one: find them with `git grep 'very Plotly trace type'` before adding a type here.
 */
export const UNSUPPORTED_TRACES: readonly string[] = [];

/** Every format `toImage` writes. A new one doesn't compile until it is named here. */
export const EXPORT_FORMATS: Readonly<Record<ImageFormat, string>> = {
  png: 'PNG',
  jpeg: 'JPEG',
  webp: 'WebP',
  svg: 'SVG',
  pdf: 'PDF',
  pptx: 'PowerPoint',
};

/** Pages with claims, relative to the repository root. */
export const CLAIM_PAGES = ['apps/docs/.vitepress/llms-index.md'] as const;

/** Where {@link UNSUPPORTED_TRACES} is wrong, given the trace types each library has. */
export function unsupportedTraceProblems(
  plotly: Iterable<string>,
  holochart: Iterable<string>,
  listed: readonly string[] = UNSUPPORTED_TRACES,
): string[] {
  const ours = new Set(holochart);
  const missing = new Set([...plotly].filter((type) => !ours.has(type)));
  return [
    ...listed
      .filter((type) => !missing.has(type))
      .map((type) => `"${type}" is listed as unsupported, but Holochart has it`),
    ...[...missing]
      .filter((type) => !listed.includes(type))
      .map((type) => `"${type}" is in Plotly and not in Holochart, but isn't listed`),
  ];
}

function sentenceList(items: readonly string[], last: string): string {
  if (items.length < 2) return items.join('');
  return `${items.slice(0, -1).join(', ')} ${last} ${items.at(-1)}`;
}

/** The phrases, by claim name. */
export const CLAIMS: Readonly<Record<string, string>> = {
  'export-formats': sentenceList(Object.values(EXPORT_FORMATS), 'and'),
};

const CLAIM = /<!-- claim:([\w-]+) -->([\s\S]*?)<!-- \/claim -->/g;

/** `page` with the text of every claim replaced by the current phrase. */
export function fillClaims(page: string): string {
  let found = 0;
  const out = page.replace(CLAIM, (_match, name: string) => {
    const phrase = CLAIMS[name];
    if (phrase === undefined) throw new Error(`there is no claim "${name}"`);
    found++;
    return `<!-- claim:${name} -->${phrase}<!-- /claim -->`;
  });
  if (found === 0) throw new Error('the page has no <!-- claim:… --> markers');
  return out;
}

/** The page without the markers, for the plain-text files agents read. */
export function stripClaimMarkers(text: string): string {
  return text.replace(/<!-- (?:claim:[\w-]+|\/claim) -->/g, '');
}
