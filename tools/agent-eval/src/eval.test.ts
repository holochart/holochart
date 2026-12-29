import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { FigureDescription } from '../../../packages/export/src/browser.ts';
import type { ExampleEntry } from '../../../packages/mcp/src/examples.ts';
import { checkAnswer, extractAnswer, extractScript, type Describer } from './checks.ts';
import { claudeModel, DEFAULT_CLAUDE_MODEL } from './claude.ts';
import { D3_TASK_IDS } from './d3-compare.ts';
import { referenceModel } from './fake-model.ts';
import type { Model } from './model.ts';
import { PLOTLY_TASK_IDS } from './plotly-compare.ts';
import { markdown, summarize, writeReport } from './report.ts';
import { examplesPrompt, runEval, systemPrompt, taskPrompt } from './runner.ts';
import { FAMILIES, TASKS, type EvalTask } from './tasks.ts';

type Insights = NonNullable<FigureDescription['insights']>;

/** A description that drew one trace, with these facts. */
function description(traces: Insights['traces'] = [], text = 'Chart.'): FigureDescription {
  return {
    label: 'Chart',
    summary: text,
    axes: [],
    traces: ['trace 0'],
    overview: '',
    tables: [],
    insights: {
      traces,
      view: { axes: [], hiddenTraces: [], selected: [], hovered: [] },
    },
  };
}

/** Stands in for headless Chromium: every figure draws, with no facts. */
const drawn: Describer = async () => description();

const task = (id: string): EvalTask => TASKS.find((t) => t.id === id)!;

/** A gallery index of one example per id, each named after its trace type. */
const examples: ExampleEntry[] = ['pie/basic', 'pie/large', 'bar/basic'].map((id) => {
  const type = id.split('/')[0]!;
  return {
    id,
    title: id,
    description: `A ${type}.`,
    tags: [],
    category: type,
    traceTypes: [type],
    url: '',
    source: '',
    // Large figures are left out of the index.
    ...(id === 'pie/large' ? {} : { figure: { data: [{ type }] } }),
  };
});

describe('agent eval tasks', () => {
  it('keeps at least 200 tasks across the reported chart families, with unique ids', () => {
    expect(TASKS.length).toBeGreaterThanOrEqual(200);
    expect(new Set(TASKS.map((t) => t.id)).size).toBe(TASKS.length);
    for (const family of FAMILIES) {
      expect(TASKS.filter((t) => t.family === family).length).toBeGreaterThanOrEqual(3);
    }
  });

  it('names only columns its dataset has', () => {
    for (const t of TASKS) {
      const mappings = [t.expect.columns ?? {}, ...Object.values(t.expect.columnsByType ?? {})];
      for (const column of mappings.flatMap((mapping) => Object.values(mapping))) {
        expect(t.dataset.columns, `${t.id}: ${column}`).toHaveProperty(column);
      }
      if (t.expect.groupBy) expect(t.dataset.columns, t.id).toHaveProperty(t.expect.groupBy);
    }
  });
});

describe('column check', () => {
  const columns = async (id: string, answer: unknown) =>
    (await checkAnswer(task(id), answer, drawn)).find((check) => check.name === 'columns');

  it('requires each group once and accepts group traces in any order', async () => {
    const { week, visits } = task('line-two-sites').dataset.columns;
    const docs = { type: 'scatter', x: week!.slice(0, 6), y: visits!.slice(0, 6) };
    const blog = { type: 'scatter', x: week!.slice(6), y: visits!.slice(6) };
    expect(await columns('line-two-sites', { data: [blog, docs] })).toMatchObject({ pass: true });
    expect(await columns('line-two-sites', { data: [docs, docs] })).toMatchObject({ pass: false });
  });

  it('grades marker sizes on the same visible trace as the required axes', async () => {
    const { gdp, happiness, population, city } = task('scatter-bubbles').dataset.columns;
    const scatter = { type: 'scatter', x: gdp, y: happiness, text: city };
    const sizes = { marker: { size: population } };
    expect(await columns('scatter-bubbles', { data: [{ ...scatter, ...sizes }] })).toMatchObject({
      pass: true,
    });
    expect(
      await columns('scatter-bubbles', {
        data: [scatter, { ...scatter, ...sizes, visible: 'legendonly' }],
      }),
    ).toMatchObject({ pass: false });
    expect(
      await columns('scatter-bubbles', { data: [scatter, { ...scatter, ...sizes, type: 'bar' }] }),
    ).toMatchObject({ pass: false });
  });

  it('rejects a rewired network with the expected node positions', async () => {
    const id = 'graph-floor-plan-doors';
    const { reference } = task(id);
    expect(await columns(id, reference)).toMatchObject({ pass: true });
    const figure = structuredClone(reference) as { data: { link: { target: number[] } }[] };
    figure.data[0]!.link.target = [1, 3, 2, 3];
    expect(await columns(id, figure)).toMatchObject({ pass: false });
  });

  it('grades prices and volumes on their respective trace types', async () => {
    const id = 'candlestick-prices-and-volume';
    const { reference, dataset } = task(id);
    expect(await columns(id, reference)).toMatchObject({ pass: true });
    const figure = reference as { data: Record<string, unknown>[] };
    const [candles, bars] = figure.data;
    const wrongVolume = { ...figure, data: [candles, { ...bars, y: dataset.columns['close'] }] };
    expect(await columns(id, wrongVolume)).toMatchObject({ pass: false });
  });
});

it('fails the requested depth and tilt when a chart has the right data but stays flat', async () => {
  const example = task('view3d-freight-bars');
  const { week, tonnes } = example.dataset.columns;
  const checks = await checkAnswer(example, { data: [{ type: 'bar', x: week, y: tonnes }] }, drawn);
  expect(checks.find((check) => check.name === 'columns')).toMatchObject({ pass: true });
  expect(checks.find((check) => check.name === 'properties')).toMatchObject({ pass: false });
});

it('grades the dotted attribute name in a style-rule action', async () => {
  const example = task('scatter-work-style-rule');
  const reference = example.reference as { data: Record<string, unknown>[] };
  const propertyCheck = async (answer: unknown) =>
    (await checkAnswer(example, answer, drawn)).find((check) => check.name === 'properties');
  expect(await propertyCheck(reference)).toMatchObject({ pass: true });
  const wrongAction = {
    data: [
      {
        ...reference.data[0],
        styleRules: [{ when: { y: { gt: 12 } }, set: { 'marker.size': 8 } }],
      },
    ],
  };
  expect(await propertyCheck(wrongAction)).toMatchObject({ pass: false });
});

it.each([
  ['scattermap-offline-port-markers', { lon: [-122.68, -122.33, -122.27, -118.27] }, 'columns'],
  ['choroplethmap-inline-harbor-districts', { featureidkey: 'id' }, 'properties'],
  ['densitymap-weighted-port-vessels', { z: [1, 1, 1, 1] }, 'columns'],
] as const)('grades a wrong tile-map answer for %s', async (id, change, checkName) => {
  const example = task(id);
  const reference = example.reference as { data: Record<string, unknown>[] };
  const grade = async (answer: unknown) =>
    (await checkAnswer(example, answer, drawn)).find((check) => check.name === checkName);

  expect(await grade(reference)).toMatchObject({ pass: true });
  expect(await grade({ ...reference, data: [{ ...reference.data[0], ...change }] })).toMatchObject({
    pass: false,
  });
});

describe('agent eval with a fake model', () => {
  it('passes every Node-side check on every reference answer, in every condition', async () => {
    const run = await runEval({
      model: referenceModel(),
      describe: drawn,
      llmsText: '# Holochart\n\n> Charts.',
      examples,
      date: new Date('2026-12-07T12:00:00Z'),
    });
    expect(run.runs).toHaveLength(TASKS.length * 4);
    expect(run.date).toBe('2026-12-07');
    for (const r of run.runs) {
      // Insights need a real chart; `--self-check` covers them in headless Chromium.
      const failed = r.checks.filter((c) => !c.pass && c.name !== 'insight');
      expect(failed, `${r.condition} ${r.task}`).toEqual([]);
      expect(r.error).toBeUndefined();
    }
    // The MCP condition goes through the real server: validate, then answer.
    const mcp = run.runs.filter((r) => r.condition === 'mcp');
    expect(mcp.every((r) => r.turns === 2 && r.toolCalls.join() === 'validate_figure')).toBe(true);
    expect(run.runs.filter((r) => r.condition === 'none').every((r) => r.turns === 1)).toBe(true);
    // The llms and examples conditions send more than the request.
    const [none, llms, shown] = summarize(run);
    expect(llms!.meanInputTokens).toBeGreaterThan(none!.meanInputTokens);
    expect(shown!.meanInputTokens).toBeGreaterThan(none!.meanInputTokens);
  }, 180_000);

  it('grades wrong answers as failures, by the first check they fail', async () => {
    const wrong: Record<string, unknown> = {
      'bar-fruit': { data: [{ type: 'barr', x: ['a'], y: [1] }] },
      'pie-browsers': { data: [{ type: 'bar', x: ['Chrome'], y: [64] }] },
      'line-monthly-revenue': { data: [{ type: 'scatter', x: [1, 2], y: [3, 4] }] },
    };
    const tasks = Object.keys(wrong).map(task);
    const run = await runEval({
      model: referenceModel({ tasks, answer: (t) => wrong[t.id] }),
      describe: drawn,
      tasks,
      conditions: ['none'],
    });
    const first = Object.fromEntries(
      run.runs.map((r) => [r.task, r.checks.find((c) => !c.pass)?.name]),
    );
    expect(first).toEqual({
      'bar-fruit': 'valid',
      'pie-browsers': 'types',
      'line-monthly-revenue': 'columns',
    });
    expect(run.runs.every((r) => !r.pass)).toBe(true);
  }, 60_000);

  it('records a failed model call and a reply with no figure', async () => {
    const failing: Model = {
      name: 'failing',
      start: () => ({
        send: async () => {
          throw new Error('overloaded');
        },
      }),
    };
    const silent: Model = {
      name: 'silent',
      start: () => ({
        send: async () => ({
          text: 'I would use a bar chart.',
          toolCalls: [],
          usage: { inputTokens: 10, outputTokens: 5 },
          stop: 'end_turn',
        }),
      }),
    };
    const tasks = [task('bar-fruit')];
    const a = await runEval({ model: failing, describe: drawn, tasks, conditions: ['none'] });
    expect(a.runs[0]).toMatchObject({ pass: false, error: 'overloaded', turns: 0 });
    const b = await runEval({ model: silent, describe: drawn, tasks, conditions: ['none'] });
    expect(b.runs[0]!.checks).toEqual([
      { name: 'answer', pass: false, detail: 'no JSON figure in the final message' },
    ]);
  });

  it('fails the render check when the chart draws nothing or throws', async () => {
    const t = task('bar-fruit');
    const empty: Describer = async () => ({
      ...description(),
      summary: 'Empty chart.',
      traces: [],
    });
    const checks = await checkAnswer(t, t.reference, empty);
    expect(checks.find((c) => c.name === 'renders')).toMatchObject({ pass: false });
    expect(checks.find((c) => c.name === 'insight')).toMatchObject({
      pass: false,
      detail: 'did not render',
    });
    const thrown = await checkAnswer(t, t.reference, async () => {
      throw new Error('timed out');
    });
    expect(thrown.find((c) => c.name === 'renders')).toEqual({
      name: 'renders',
      pass: false,
      detail: 'timed out',
    });
  }, 60_000);
});

describe('insight check', () => {
  const point = (x: string, y: number) => ({ index: 0, x: 0, xText: x, y, yText: String(y) });
  const series = (extra: object) =>
    ({
      trace: 0,
      name: 'a',
      type: 'scatter',
      kind: 'series',
      points: 3,
      ...extra,
    }) as Insights['traces'][number];
  const insight = async (id: string, d: FigureDescription) =>
    (await checkAnswer(task(id), task(id).reference, async () => d)).find(
      (c) => c.name === 'insight',
    );

  it('reads trends, correlations, largest parts, highest points and changes', async () => {
    const rises = series({
      trend: { direction: 'rises', first: point('Jan', 1), last: point('Dec', 9) },
    });
    expect(await insight('line-monthly-revenue', description([rises]))).toMatchObject({
      pass: true,
    });
    expect(await insight('line-temperature-dates', description([rises]))).toMatchObject({
      pass: false,
    });

    expect(
      await insight('scatter-height-weight', description([series({ correlation: 0.97 })])),
    ).toMatchObject({ pass: true });
    expect(
      await insight('scatter-price-demand', description([series({ correlation: 0.97 })])),
    ).toMatchObject({ pass: false });
    // Points sorted by x report a trend instead of a correlation.
    expect(await insight('scatter-height-weight', description([rises]))).toMatchObject({
      pass: true,
    });

    const shares = {
      trace: 0,
      name: 'a',
      type: 'pie',
      kind: 'shares',
      part: 'slice',
      count: 2,
      total: { value: 83, text: '83' },
      parts: [
        { index: 0, label: 'Chrome', value: 64, text: '64' },
        { index: 1, label: 'Safari', value: 19, text: '19' },
      ],
    } as unknown as Insights['traces'][number];
    expect(await insight('pie-browsers', description([shares]))).toMatchObject({ pass: true });

    const v = (value: number) => ({ value, text: String(value) });
    const boxes = {
      trace: 0,
      name: 'a',
      type: 'box',
      kind: 'boxes',
      boxes: [
        { label: 'Eng', min: v(95), q1: v(110), median: v(120), q3: v(130), max: v(150) },
        { label: 'Ops', min: v(50), q1: v(55), median: v(58), q3: v(62), max: v(66) },
      ],
    } as Insights['traces'][number];
    expect(await insight('box-salaries', description([boxes]))).toMatchObject({ pass: true });

    const grid = {
      trace: 0,
      name: 'a',
      type: 'heatmap',
      kind: 'grid',
      columns: 4,
      rows: 3,
      cells: 12,
      max: { column: '15', row: 'Tue', value: 12, text: '12' },
    } as Insights['traces'][number];
    expect(await insight('heatmap-commits', description([grid]))).toMatchObject({ pass: true });

    const prices = {
      trace: 0,
      name: 'a',
      type: 'ohlc',
      kind: 'prices',
      points: 6,
      change: -0.18,
    } as Insights['traces'][number];
    expect(await insight('ohlc-fund', description([prices]))).toMatchObject({ pass: true });
    expect(await insight('candlestick-stock', description([prices]))).toMatchObject({
      pass: false,
    });
  }, 60_000);

  it('falls back to the description text when there are no facts', async () => {
    expect(
      await insight('bar-tickets', description([], 'Bar chart. Support has the most.')),
    ).toMatchObject({
      pass: true,
      detail: 'named in the description',
    });
    expect(await insight('bar-tickets', description([]))).toMatchObject({ pass: false });
  }, 60_000);
});

describe('answers and prompts', () => {
  it('takes the last JSON block, or the whole message', () => {
    expect(extractAnswer('```json\n{"a":1}\n```\nthen\n```json\n{"data":[]}\n```')).toEqual({
      data: [],
    });
    expect(extractAnswer('```\n{"express":"bar"}\n```')).toEqual({ express: 'bar' });
    expect(extractAnswer('{"data":[]}')).toEqual({ data: [] });
    expect(extractAnswer('```json\n{"data": [\n```')).toBeUndefined();
    expect(extractAnswer('```json\n[1, 2]\n```')).toBeUndefined();
  });

  it('gives the model the request and the table, and the docs only where the condition says', () => {
    const prompt = taskPrompt(task('pie-browsers'));
    expect(prompt.startsWith(task('pie-browsers').request)).toBe(true);
    expect(prompt).toContain('"browser":["Chrome","Safari","Edge","Firefox","Other"]');
    expect(systemPrompt('none')).not.toContain('llms.txt');
    expect(systemPrompt('llms', 'THE INDEX')).toContain('THE INDEX');
    expect(systemPrompt('mcp')).toContain('MCP');
    expect(systemPrompt('plotly')).toContain('one Plotly.js figure as JSON');
  });

  it('shows the examples that match the request, and only ones with a figure', async () => {
    const prompt = examplesPrompt(task('pie-browsers'), examples);
    expect(prompt).toContain('<example id="pie/basic">');
    expect(prompt).toContain('"type":"pie"');
    expect(prompt).not.toContain('pie/large');
    expect(systemPrompt('examples')).toContain('Gallery examples');
    const options = { model: referenceModel(), describe: drawn, tasks: [task('pie-browsers')] };
    await expect(runEval({ ...options, conditions: ['examples'] })).rejects.toThrow(
      'The examples condition needs examples',
    );
  });

  it('sends a Plotly answer to the comparison grader', async () => {
    const tasks = [task('line-valve-hold-steps')];
    const options = { model: referenceModel({ tasks }), describe: drawn, tasks };
    await expect(runEval({ ...options, conditions: ['plotly'] })).rejects.toThrow(
      'The plotly condition needs a grader',
    );
    const run = await runEval({
      ...options,
      conditions: ['plotly'],
      plotlyGrade: async (selected, answer) => {
        expect(selected).toBe(tasks[0]);
        expect(answer).toEqual(selected.reference);
        return [{ name: 'renders', pass: false, detail: 'comparison renderer result' }];
      },
    });
    expect(run.runs[0]).toMatchObject({
      condition: 'plotly',
      pass: false,
      checks: [{ name: 'renders', detail: 'comparison renderer result' }],
    });
  });

  it('uses only shared tasks with figure JSON and no Holochart-specific insight or config checks', () => {
    const tasks = TASKS.filter(({ id }) => PLOTLY_TASK_IDS.has(id));
    expect(tasks).toHaveLength(PLOTLY_TASK_IDS.size);
    const sharedFamilies = FAMILIES.filter((family) => family !== 'graph');
    expect(new Set(tasks.map(({ family }) => family))).toEqual(new Set(sharedFamilies));
    for (const task of tasks) {
      expect(task.reference).toMatchObject({ data: expect.any(Array) });
      expect(task.expect.insight).toBeUndefined();
      expect(
        Object.keys(task.expect.properties ?? {}).some((path) => path.startsWith('config.')),
      ).toBe(false);
    }
  });

  it('takes the final JavaScript block and sends it to the D3 grader', async () => {
    expect(
      extractScript(['```js', 'draft()', '```', '```javascript', 'final()', '```'].join('\n')),
    ).toBe('final()');
    expect(extractScript('```json\n{"data":[]}\n```')).toBeUndefined();
    const tasks = TASKS.filter(({ id }) => D3_TASK_IDS.has(id));
    expect(tasks).toHaveLength(D3_TASK_IDS.size);
    expect(tasks.every(({ id }) => PLOTLY_TASK_IDS.has(id))).toBe(true);
    const run = await runEval({
      model: referenceModel({ tasks, script: (task) => `render("${task.id}");` }),
      describe: drawn,
      tasks,
      conditions: ['d3'],
      d3Grade: async (task, answer) => {
        expect(answer).toBe(`render("${task.id}");`);
        return [{ name: 'renders', pass: true, detail: 'comparison renderer result' }];
      },
    });
    expect(run.runs).toHaveLength(tasks.length);
    expect(run.runs.every(({ pass }) => pass)).toBe(true);
    expect(markdown(run)).toContain('D3 answers must render SVG marks');
  });

  it('names a Claude model without calling the API', () => {
    expect(claudeModel().name).toBe(DEFAULT_CLAUDE_MODEL);
    expect(claudeModel({ model: 'claude-sonnet-5-5', effort: 'high' }).name).toBe(
      'claude-sonnet-5-5-high',
    );
  });
});

describe('reports', () => {
  it('writes Markdown and JSON named by date and model', async () => {
    // Neither needs facts, which the stand-in renderer does not give.
    // No task has a known gap today; give one a stand-in so the report's section is covered.
    const tasks = [
      task('histogram-ages'),
      { ...task('scattergeo-capitals'), knownGap: 'Stand-in.' },
    ];
    const run = await runEval({
      model: referenceModel({ tasks }),
      describe: drawn,
      tasks,
      conditions: ['none', 'mcp'],
      date: new Date('2026-12-07T12:00:00Z'),
    });
    const md = markdown(run);
    expect(md).toContain('# Agent eval: fake-reference, 2026-12-07');
    expect(md).toContain('| none | 100% | 2/2 |');
    expect(md).toContain('| histogram | 1/1 | 1/1 |');
    expect(md).toContain('## Known gaps');
    const dir = mkdtempSync(path.join(tmpdir(), 'agent-eval-'));
    try {
      const files = writeReport(run, dir);
      expect(path.basename(files.md)).toBe('2026-12-07-fake-reference.md');
      const json = JSON.parse(readFileSync(files.json, 'utf8'));
      expect(json.summary[1]).toMatchObject({ condition: 'mcp', passed: 2, meanTurns: 2 });
    } finally {
      rmSync(dir, { recursive: true });
    }
  }, 60_000);
});
