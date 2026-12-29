/** Search over the gallery index (backlogv3 V3-AG7, first step): plain keyword scoring. */

/** One gallery example, as `tools/gallery-gen/src/example-index.ts` writes it. */
export interface ExampleEntry {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly tags: readonly string[];
  readonly category: string;
  readonly traceTypes: readonly string[];
  /** The example's page in the docs gallery. */
  readonly url: string;
  /** Its TypeScript source. */
  readonly source: string;
  /** A WebP picture of the chart. */
  readonly thumbnail?: string;
  /** Its figure JSON, when small enough to ship. */
  readonly figure?: unknown;
}

const STOP = new Set([
  'a',
  'an',
  'the',
  'of',
  'with',
  'and',
  'or',
  'in',
  'on',
  'for',
  'to',
  'chart',
  'plot',
]);

function words(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1 && !STOP.has(w));
}

/** A crude stem, so 'bars' finds 'bar' and 'stacked' finds 'stack'. */
function stem(word: string): string {
  return word.replace(/(ing|ed|es|s)$/, '') || word;
}

/**
 * The examples that best match `query`: a trace type or category named in full counts most, then
 * tags, the title and the description. Ties keep gallery order.
 */
export function searchExamples(
  examples: readonly ExampleEntry[],
  query: string,
  limit = 5,
): ExampleEntry[] {
  const terms = words(query).map(stem);
  if (terms.length === 0) return examples.slice(0, limit);
  const scored = examples.map((e, order) => {
    const fields: [string[], number][] = [
      [[...e.traceTypes, e.category].flatMap(words).map(stem), 4],
      [e.tags.flatMap(words).map(stem), 3],
      [words(e.title).map(stem), 2],
      [words(e.description).map(stem), 1],
    ];
    let score = 0;
    for (const term of terms) {
      let best = 0;
      for (const [list, weight] of fields) {
        if (list.includes(term)) best = Math.max(best, weight);
        else if (list.some((w) => w.startsWith(term) && term.length >= 3))
          best = Math.max(best, weight / 2);
      }
      score += best;
    }
    return { e, score, order };
  });
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, limit)
    .map((s) => s.e);
}
