import { describe, expect, it } from 'vitest';
import { convertPlotlyFigure, expandFigure, repairFigure, validateFigure } from './agent.ts';
import { descriptionMarkdown } from './describe.ts';

describe('validateFigure', () => {
  it('reports issues with fixes and docs links, from every trace package', async () => {
    const report = await validateFigure({
      data: [
        { type: 'scater', y: [1, 2] },
        {
          type: 'chord',
          matrix: [
            [0, 1],
            [1, 0],
          ],
        },
        { type: 'scattergeo', lat: [1], lon: [2] },
      ],
    });
    expect(report.valid).toBe(false);
    expect(report.errors).toBe(1);
    const [issue] = report.issues;
    expect(issue?.fix?.patch).toEqual([{ op: 'replace', path: '/data/0/type', value: 'scatter' }]);
    expect(issue?.url).toMatch(/reference\/errors#unknown-trace-type$/);
  });

  it('treats the figure as untrusted unless told otherwise', async () => {
    const figure = { data: [{ y: [1], text: ['<a href="https://x.example">a</a>'] }] };
    expect((await validateFigure(figure)).issues.map((i) => i.code)).toEqual(['blocked-content']);
    expect((await validateFigure(figure, { untrusted: false })).issues).toEqual([]);
    const big = { data: [], layout: { title: { text: 'x'.repeat(100_001) } } };
    expect((await validateFigure(big)).issues[0]?.code).toBe('limit-exceeded');
  });

  it('checks the data for suspicious figures unless asked not to', async () => {
    const figure = { data: [{ y: [0, 1] }], layout: { yaxis: { type: 'log' } } };
    expect((await validateFigure(figure)).issues[0]?.code).toBe('suspicious');
    expect((await validateFigure(figure, { suspicious: false })).issues).toEqual([]);
  });

  it('expands an Express spec first (V3-AG6)', async () => {
    const spec = {
      datasets: { sales: { month: ['Jan', 'Feb'], revenue: [12, 30] } },
      express: 'line',
      dataset: 'sales',
      x: 'month',
      y: 'revenue',
      layout: { title: { text: 'Revenue' } },
    };
    const report = await validateFigure(JSON.stringify(spec));
    expect(report.issues).toEqual([]);
    const figure = (await expandFigure(spec)) as { data: { type: string }[]; layout: object };
    expect(figure.data[0]?.type).toBe('scatter');
    expect(figure.layout).toMatchObject({ title: { text: 'Revenue' } });
    const plain = { data: [] };
    expect(await expandFigure(plain)).toBe(plain);
    await expect(validateFigure({ express: 'nope' } as never)).rejects.toThrow(/Unknown express/);
  });

  it('accepts JSON text', async () => {
    expect((await validateFigure('{"data":[{"y":[1,2]}]}')).valid).toBe(true);
  });
});

describe('repairFigure', () => {
  it('applies the safe fixes, or the guesses too', async () => {
    const input = { data: [{ y: [1], mode: 'Lines', makrer: {} }], layout: { title: 'T' } };
    const safe = await repairFigure(input);
    expect(safe.figure).toEqual({
      data: [{ y: [1], mode: 'lines', makrer: {} }],
      layout: { title: { text: 'T' } },
    });
    expect(safe.remaining.map((i) => i.path)).toEqual(['data[0].makrer']);
    const all = await repairFigure(input, { fixes: 'all' });
    expect(all.remaining).toEqual([]);
  });
});

describe('convertPlotlyFigure', () => {
  it('renames aliases and reports what is lost', async () => {
    const { figure, report } = await convertPlotlyFigure({
      data: [
        { type: 'scattergl', y: [1, 2] },
        { type: 'scattermap', lat: [1], lon: [2] },
        { type: 'scatterpolargl', r: [1, 2], theta: [0, 90] },
        { type: 'nonsense', x: [1] },
      ],
      layout: { title: 'Plotly', mapbox: { style: 'open-street-map' } },
    });
    expect(figure.data[0]).toEqual({ type: 'scatter', y: [1, 2] });
    expect(figure.data[1]).toEqual({ type: 'scattermap', lat: [1], lon: [2] });
    expect(figure.data[2]).toMatchObject({ type: 'scatterpolar', r: [1, 2], theta: [0, 90] });
    expect(figure['layout']).toEqual({ title: { text: 'Plotly' } });
    expect(report.renamed).toEqual([
      { path: 'data[0].type', from: 'scattergl', to: 'scatter' },
      { path: 'data[2].type', from: 'scatterpolargl', to: 'scatterpolar' },
    ]);
    expect(report.rewritten.map((r) => r.path)).toEqual(['layout.title']);
    expect(report.hiddenTraces.map((t) => t.type)).toEqual(['nonsense']);
    expect(report.droppedAttributes.map((a) => a.path)).toEqual(['layout.mapbox']);
    expect(report.lossless).toBe(false);
  });

  it('says when nothing was lost', async () => {
    const { report } = await convertPlotlyFigure({ data: [{ type: 'bar', y: [1] }] });
    expect(report.lossless).toBe(true);
  });
});

describe('descriptionMarkdown', () => {
  it('writes the name, summary and tables, escaping cells', () => {
    expect(
      descriptionMarkdown({
        label: 'Sales',
        summary: 'Bar chart with 1 trace.',
        overview: '',
        axes: ['x: Month'],
        traces: ['Revenue: 2 bars.'],
        tables: [
          {
            title: 'Revenue',
            caption: 'Revenue',
            columns: ['x', 'y'],
            rows: [
              ['a|b', '1'],
              ['c\\|d', 'e\nf'],
            ],
            total: 1,
          },
        ],
      }),
    ).toBe(
      '# Sales\n\nBar chart with 1 trace.\n\n## Axes\n\n- x: Month\n\n## Traces\n\n- Revenue: 2 bars.\n\n## Revenue\n\n| x | y |\n| --- | --- |\n| a\\|b | 1 |\n| c\\\\\\|d | e f |\n',
    );
  });
});
