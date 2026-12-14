import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { beyondPlotly } from '../../apps/docs/.vitepress/theme/beyond-plotly.ts';
import type { GalleryExample } from '../../apps/docs/.vitepress/theme/data/gallery.data.ts';
import { renderCoverage } from '../../apps/docs/scripts/gen-plotly-compat.ts';
import { subtypeById } from '../../examples/_lib/families.ts';

const docsRoot = path.resolve('apps/docs');
const manifest = JSON.parse(
  readFileSync(path.join(docsRoot, 'public/gallery/manifest.json'), 'utf8'),
) as { examples: GalleryExample[] };
// The generated compatibility page names the trace types plotly.js does not have.
const compat = readFileSync(path.join(docsRoot, 'reference/plotly-compat.md'), 'utf8');
const own = [
  ...(/also has trace types? that plotly\.js does not: (.*)/.exec(compat)?.[1] ?? '').matchAll(
    /\[`(\w+)`\]/g,
  ),
].map((m) => m[1]);

describe('V3-C1 Beyond Plotly', () => {
  it('lists every trace type plotly.js does not have, once each', () => {
    const ids = beyondPlotly.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual([...own].sort());
    expect(compat).toContain('(/charts/beyond-plotly/)');
  });

  it.each([
    ['scattermapbox', 'scattermap'],
    ['choroplethmapbox', 'choroplethmap'],
    ['densitymapbox', 'densitymap'],
  ])('compares the historical %s trace against %s', (alias, canonical) => {
    const report = renderCoverage(
      {
        version: 'fixture',
        traces: { [alias]: { attributes: {}, layout: {} } },
        layout: {},
        config: {},
      },
      {
        traces: { [canonical]: { attributes: {} } },
        layout: { attributes: {} },
        config: { attributes: {} },
      },
    );
    expect(report).toContain(`[Attributes](/reference/${canonical}). Alias of \`${canonical}\``);
    expect(report).not.toContain(`(/reference/${alias})`);
  });

  it.each(beyondPlotly.map((t) => [t.id, t] as const))(
    '%s has a guide, gallery examples with thumbnails, and both sentences',
    (id, type) => {
      const subtype = subtypeById(id);
      expect(subtype, `${id} is a registered chart subtype`).toBeDefined();
      expect(existsSync(path.join(docsRoot, `${subtype!.docs}.md`))).toBe(true);
      const examples = manifest.examples.filter(
        (e) => e.chartTypes.includes(id) && e.contentKind === 'chart',
      );
      expect(examples.length, `${id} gallery examples`).toBeGreaterThan(0);
      for (const e of examples)
        expect(existsSync(path.join(docsRoot, 'public', e.thumbnail)), e.thumbnail).toBe(true);
      expect(type.why).toMatch(/Plotly/);
      expect(type.why.trim().split(/(?<=\.)\s/)).toHaveLength(1);
      expect(type.workaround.length).toBeGreaterThan(20);
    },
  );

  it('has a gallery page and a docs page that use the shared list', () => {
    for (const page of ['gallery/beyond-plotly/index.md', 'charts/beyond-plotly/index.md'])
      expect(readFileSync(path.join(docsRoot, page), 'utf8')).toContain('<BeyondPlotly');
  });
});
