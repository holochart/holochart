import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { parseRichText, richTextToPlain, type RichTextNode } from '../text/richtext.ts';
import { ValidationError } from '../validate/issues.ts';
import { checkLimits, guardUntrusted, isAllowedUrl, UNTRUSTED_LIMITS } from './untrusted.ts';

const base = 'https://app.example.com/page';

describe('checkLimits', () => {
  it('accepts an ordinary figure', () => {
    expect(
      checkLimits({ data: [{ x: [1, 2, 3], y: new Float64Array(3), text: ['a', 'b', 'c'] }] }),
    ).toBeUndefined();
  });

  it('stops at the first limit exceeded, with its path', () => {
    const limits = { maxArrayLength: 4, maxStringLength: 5, maxDepth: 4, maxTraces: 2 };
    expect(checkLimits({ data: [{ x: [1, 2, 3, 4, 5] }] }, limits)).toMatchObject({
      path: 'data[0].x',
      code: 'limit-exceeded',
      severity: 'error',
    });
    expect(checkLimits({ layout: { title: { text: 'longer' } } }, limits)?.path).toBe(
      'layout.title.text',
    );
    expect(checkLimits({ layout: { a: { b: { c: { d: { e: 1 } } } } } }, limits)?.message).toMatch(
      /nesting is deeper than 4/,
    );
    expect(checkLimits({ data: [{}, {}, {}] }, limits)?.path).toBe('data');
    expect(checkLimits({ data: [{ x: new Float32Array(5) }] }, limits)?.path).toBe('data[0].x');
  });

  it('counts a { dtype, bdata } array by its elements, not its base64 length', () => {
    // 8 float64 values: 64 bytes, 88 base64 characters, over a 5-character string limit.
    const spec = { dtype: 'f8', bdata: 'A'.repeat(88) };
    expect(checkLimits({ data: [{ x: spec }] }, { maxStringLength: 5 })).toBeUndefined();
    expect(checkLimits({ data: [{ x: spec }] }, { maxArrayLength: 7 })?.path).toBe('data[0].x');
  });

  it('caps the values of the whole figure', () => {
    const data = Array.from({ length: 3 }, () => ({ y: new Float64Array(10) }));
    expect(checkLimits({ data }, { maxTotalValues: 25 })?.message).toMatch(/more than 25 values/);
  });

  it('survives cycles and never throws (property)', () => {
    const cyclic: Record<string, unknown> = {};
    cyclic['self'] = cyclic;
    expect(checkLimits({ layout: cyclic })).toBeUndefined();
    fc.assert(fc.property(fc.anything(), (v) => void checkLimits(v)));
  });

  it('has defaults far above an ordinary chart', () => {
    expect(UNTRUSTED_LIMITS.maxArrayLength).toBeGreaterThanOrEqual(1_000_000);
  });
});

describe('isAllowedUrl', () => {
  it('allows data URLs and listed origins only', () => {
    expect(isAllowedUrl('data:image/png;base64,AAAA', [], base)).toBe(true);
    expect(isAllowedUrl('https://cdn.example.com/a.png', [], base)).toBe(false);
    expect(isAllowedUrl('https://cdn.example.com/a.png', ['https://cdn.example.com'], base)).toBe(
      true,
    );
    expect(
      isAllowedUrl('https://cdn.example.com.evil.io/a', ['https://cdn.example.com'], base),
    ).toBe(false);
    expect(isAllowedUrl('/logo.png', [], base)).toBe(false);
    expect(isAllowedUrl('/logo.png', ['self'], base)).toBe(true);
    expect(isAllowedUrl('javascript:alert(1)', ['self'], base)).toBe(false);
    expect(isAllowedUrl('blob:https://app.example.com/x', ['self'], base)).toBe(false);
  });
});

describe('guardUntrusted', () => {
  it('returns the figure itself when there is nothing to remove', () => {
    const figure = { data: [{ y: [1], text: ['plain'] }], layout: { title: { text: '<b>T</b>' } } };
    expect(guardUntrusted(figure, { base }).figure).toBe(figure);
  });

  it('drops links but keeps their text, one warning per array', () => {
    const figure = {
      data: [{ text: ['<a href="https://x.io">one</a>', '<A HREF=x>two</A>'] }],
      layout: { title: { text: 'see <a href="https://evil.io">here</a>' } },
    };
    const { figure: out, issues } = guardUntrusted(figure, { base });
    expect(out.data[0]?.text).toEqual(['one', 'two']);
    expect(out.layout.title.text).toBe('see here');
    expect(figure.layout.title.text).toMatch(/<a href/);
    expect(issues.map((i) => [i.path, i.code])).toEqual([
      ['data[0].text[0]', 'blocked-content'],
      ['layout.title.text', 'blocked-content'],
    ]);
  });

  it('loads images and basemaps only from allowed origins', () => {
    const figure = {
      layout: {
        images: [
          { source: 'https://tracker.io/p.gif', x: 0 },
          { source: 'data:image/png;base64,AA' },
        ],
      },
      config: { topojsonURL: 'https://tracker.io/topo/', allowedOrigins: [] as string[] },
    };
    const { figure: out, issues } = guardUntrusted(figure, { base });
    expect(out.layout.images).toEqual([{ x: 0 }, { source: 'data:image/png;base64,AA' }]);
    expect(out.config.topojsonURL).toBe('');
    expect(issues).toHaveLength(2);
    const allowed = guardUntrusted(
      { ...figure, config: { ...figure.config, allowedOrigins: ['https://tracker.io'] } },
      { base },
    );
    expect(allowed.issues).toEqual([]);
  });

  it('loads custom GeoJSON only from allowed origins, including templates and frames', () => {
    const local = { type: 'FeatureCollection', features: [] };
    const remote = 'https://maps.example.test/regions.geojson';
    const trace = { type: 'choropleth', geojson: remote };
    const figure = {
      data: [trace, { type: 'scattergeo', geojson: local }],
      layout: { template: { data: { choropleth: [trace] } } },
      frames: [{ data: [trace] }],
    };
    const rejected = guardUntrusted(figure);
    expect(rejected.figure.data[0]).not.toHaveProperty('geojson');
    expect(rejected.figure.data[1]?.geojson).toEqual(local);
    expect(rejected.issues.map(({ path }) => path)).toEqual([
      'data[0].geojson',
      'layout.template.data.choropleth[0].geojson',
      'frames[0].data[0].geojson',
    ]);
    expect(guardUntrusted(figure, { allowedOrigins: ['https://maps.example.test'] })).toEqual({
      figure,
      issues: [],
    });
  });

  it('loads datasets only from allowed origins, and leaves columns alone', () => {
    const datasets = {
      ok: { url: 'https://data.example/a.csv' },
      bad: { url: 'https://evil.example/a.csv', format: 'csv' },
      scheme: { url: 'javascript:alert(1)' },
      columns: { url: ['https://evil.example'], x: [1] },
    };
    const figure = { data: [], datasets };
    const { figure: out, issues } = guardUntrusted(figure, {
      allowedOrigins: ['https://data.example'],
    });
    expect(out.datasets).toEqual({ ...datasets, bad: { url: '' }, scheme: { url: '' } });
    expect(out.datasets.ok).toBe(datasets.ok);
    expect(issues.map((i) => [i.path, i.code])).toEqual([
      ['datasets.bad.url', 'blocked-content'],
      ['datasets.scheme.url', 'blocked-content'],
    ]);
  });

  it('loads marker images only from allowed origins, in data, templates and frames', () => {
    const figure = {
      data: [{ marker: { image: ['https://tracker.io/1.png', 'data:image/png;base64,AA'] } }],
      layout: {
        template: { data: { scatter: [{ marker: { image: 'https://tracker.io/2.png' } }] } },
      },
      frames: [{ name: 'a', layout: { images: [{ source: 'https://tracker.io/3.png' }] } }],
    };
    const { figure: out, issues } = guardUntrusted(figure, { base });
    expect(out.data[0]?.marker.image).toEqual([null, 'data:image/png;base64,AA']);
    expect(out.layout.template.data.scatter[0]?.marker).toEqual({});
    expect(out.frames[0]?.layout.images).toEqual([{}]);
    expect(issues.map((i) => i.path)).toEqual([
      'data[0].marker.image',
      'layout.template.data.scatter[0].marker.image',
      'frames[0].layout.images[0].source',
    ]);
  });

  it('checks environment textures in every scene, including templates and frames', () => {
    const remote = 'https://textures.example.test/environment.png';
    const lighting = { environment: remote, environmentintensity: 0.5 };
    const figure = {
      layout: {
        scene: { lighting: { environment: 'studio' } },
        scene2: { lighting },
        scene3: { lighting: { environment: 'city' } },
        template: { layout: { scene: { lighting } } },
      },
      frames: [{ layout: { scene2: { lighting } } }],
    };
    const { figure: out, issues } = guardUntrusted(figure, { base });
    expect(out.layout.scene).toBe(figure.layout.scene);
    expect(out.layout.scene3).toBe(figure.layout.scene3);
    expect(out.layout.scene2.lighting).toEqual({ environmentintensity: 0.5 });
    expect(out.layout.template.layout.scene.lighting).toEqual({ environmentintensity: 0.5 });
    expect(out.frames[0]?.layout.scene2.lighting).toEqual({ environmentintensity: 0.5 });
    expect(figure.layout.scene2.lighting.environment).toBe(remote);
    expect(issues.map(({ code, path }) => [code, path])).toEqual([
      ['blocked-content', 'layout.scene2.lighting.environment'],
      ['blocked-content', 'layout.template.layout.scene.lighting.environment'],
      ['blocked-content', 'frames[0].layout.scene2.lighting.environment'],
    ]);
    expect(
      guardUntrusted(figure, { base, allowedOrigins: ['https://textures.example.test'] }).figure,
    ).toBe(figure);
  });

  it('checks matcaps in trace materials and 3D lines while retaining allowed textures', () => {
    const material = { type: 'matcap', matcap: '/textures/shading.png' };
    const mesh = { type: 'mesh3d', material };
    const line = { type: 'scatter3d', line: { width: 4, material } };
    const embedded = {
      type: 'bar',
      material: { type: 'matcap', matcap: 'data:image/png;base64,AA' },
    };
    const figure = {
      data: [mesh, line, embedded],
      layout: { template: { data: { mesh3d: [mesh] } } },
      frames: [{ data: [line] }],
    };
    const { figure: out, issues } = guardUntrusted(figure, { base });
    expect(out.data).toEqual([
      { type: 'mesh3d', material: { type: 'matcap' } },
      { type: 'scatter3d', line: { width: 4, material: { type: 'matcap' } } },
      embedded,
    ]);
    expect(out.layout.template.data.mesh3d[0]?.material).toEqual({ type: 'matcap' });
    expect(out.frames[0]?.data[0]?.line.material).toEqual({ type: 'matcap' });
    expect(issues.map(({ code, path }) => [code, path])).toEqual([
      ['blocked-content', 'data[0].material.matcap'],
      ['blocked-content', 'data[1].line.material.matcap'],
      ['blocked-content', 'layout.template.data.mesh3d[0].material.matcap'],
      ['blocked-content', 'frames[0].data[0].line.material.matcap'],
    ]);
    expect(guardUntrusted(figure, { base, allowedOrigins: ['self'] }).figure).toBe(figure);
  });

  it('drops custom modebar buttons, whose icons are markup', () => {
    const figure = {
      config: {
        modeBarButtonsToAdd: ['drawline', { name: 'x', icon: { svg: '<svg onload=alert(1)>' } }],
      },
    };
    expect(guardUntrusted(figure, { base }).figure.config.modeBarButtonsToAdd).toEqual([
      'drawline',
    ]);
  });

  it('leaves no link that removing one could join back together (REVIEW-2)', () => {
    const links = (nodes: readonly RichTextNode[]): string[] =>
      nodes.flatMap((n) =>
        n.kind === 'element' ? [...(n.link ? [n.link.href] : []), ...links(n.children)] : [],
      );
    const evil = 'https://evil.example/';
    for (const text of [
      `<<a>a href="${evil}">click</a>`,
      `<</a>a href="${evil}">click`,
      `<<a href="x">a href="${evil}">click`,
      `<<<a>a>a href="${evil}">click`,
      `a < b <a href="${evil}">c</a> > d`,
      // Not links: rich text wants whitespace after a tag's name. A tab is whitespace.
      `<a/ href="${evil}">click`,
      `<A/x href="${evil}">click</A/>`,
      `<a\thref="${evil}">click`,
    ]) {
      const { figure } = guardUntrusted({ data: [], layout: { title: { text } } });
      const out = (figure.layout as { title: { text: string } }).title.text;
      expect(links(parseRichText(out)), text).toEqual([]);
      // The text reads as it did: a link is only a tag around its text.
      expect(richTextToPlain(out), text).toBe(richTextToPlain(text));
    }
  });

  it("checks a template's image defaults, which apply to every image (REVIEW-2)", () => {
    const { figure, issues } = guardUntrusted(
      {
        data: [],
        layout: {
          images: [{ x: 0 }],
          template: { layout: { imagedefaults: { source: 'https://evil.example/i.png', x: 1 } } },
        },
      },
      { base },
    );
    expect(figure.layout).toEqual({
      images: [{ x: 0 }],
      template: { layout: { imagedefaults: { x: 1 } } },
    });
    expect(issues.map((i) => i.path)).toEqual(['layout.template.layout.imagedefaults.source']);
  });

  it('checks marker images that style rules set, and removes regex rules (REVIEW-2)', () => {
    const allowed = 'https://cdn.example.com/ok.png';
    const rules = [
      { when: { y: { gt: 1 } }, set: { 'marker.image': 'https://evil.example/a.png' } },
      { when: { y: { gt: 2 } }, set: { 'marker.image[0]': 'https://evil.example/b.png' } },
      { when: { y: { gt: 3 } }, set: { 'marker.image': allowed, 'marker.size': 9 } },
      { when: { and: [{ y: { gt: 1 } }, { not: { text: { regex: '^(a+)+$' } } }] }, set: {} },
    ];
    const { figure, issues } = guardUntrusted(
      {
        data: [{ y: [1, 2, 3, 4], styleRules: rules }],
        layout: { template: { data: { scatter: [{ styleRules: [rules[0]] }] } } },
        frames: [{ data: [{ styleRules: [rules[3]] }] }],
      },
      { base, allowedOrigins: ['https://cdn.example.com'] },
    );
    const f = figure as unknown as {
      data: [{ styleRules: unknown[] }];
      layout: { template: { data: { scatter: [{ styleRules: unknown[] }] } } };
      frames: [{ data: [{ styleRules: unknown[] }] }];
    };
    expect(f.data[0].styleRules).toEqual([
      { when: rules[0]!.when, set: {} },
      { when: rules[1]!.when, set: {} },
      rules[2],
    ]);
    expect(f.layout.template.data.scatter[0].styleRules).toEqual([
      { when: rules[0]!.when, set: {} },
    ]);
    expect(f.frames[0].data[0].styleRules).toEqual([]);
    expect(issues.map((i) => i.path)).toEqual([
      'data[0].styleRules[0].set.marker.image',
      'data[0].styleRules[1].set.marker.image[0]',
      'data[0].styleRules[3].when',
      'layout.template.data.scatter[0].styleRules[0].set.marker.image',
      'frames[0].data[0].styleRules[0].when',
    ]);
  });

  it('removes decision-tree card links, in data, templates and frames (REVIEW-2)', () => {
    const { figure, issues } = guardUntrusted({
      data: [{ type: 'decisiontree', label: ['a'], href: ['https://example.com/'] }],
      layout: { template: { data: { decisiontree: [{ href: '@link' }] } } },
      frames: [{ data: [{ href: ['https://example.com/'] }] }],
    });
    expect(figure.data).toEqual([{ type: 'decisiontree', label: ['a'] }]);
    expect(issues.map((i) => i.path)).toEqual([
      'data[0].href',
      'layout.template.data.decisiontree[0].href',
      'frames[0].data[0].href',
    ]);
  });

  it('throws a ValidationError past a limit', () => {
    expect(() =>
      guardUntrusted({ data: [{ x: [1, 2, 3] }] }, { limits: { maxArrayLength: 2 } }),
    ).toThrow(ValidationError);
  });

  it('never throws below the limits (property)', () => {
    fc.assert(
      fc.property(fc.object({ maxDepth: 4 }), (layout) => {
        guardUntrusted({ data: [], layout }, { base });
      }),
    );
  });
});
