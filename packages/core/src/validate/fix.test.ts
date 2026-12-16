import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { fixtureRegistry } from '../__fixtures__/modules.ts';
import { createRegistry } from '../registry/registry.ts';
import type { CoreTraceModule } from '../registry/types.ts';
import { attr } from '../schema/attr.ts';
import { ERRORS_URL, issueUrl } from './issues.ts';
import { applyPatch, childPointer, parsePointer, toPointer } from './patch.ts';
import { repairFigure } from './repair.ts';
import { validate } from './validate.ts';

const registry = fixtureRegistry();

describe('JSON Pointers and patches', () => {
  it('turns issue paths into pointers', () => {
    expect(toPointer('data[0].marker.size')).toBe('/data/0/marker/size');
    expect(toPointer('layout.annotations[2].font')).toBe('/layout/annotations/2/font');
    expect(toPointer('layout.template.data.scatter[0]')).toBe('/layout/template/data/scatter/0');
    expect(childPointer('layout', 'a/b~c.d')).toBe('/layout/a~1b~0c.d');
    expect(parsePointer('/layout/a~1b~0c.d')).toEqual(['layout', 'a/b~c.d']);
  });

  it('applies add, remove, replace and move', () => {
    const doc = { data: [{ a: 1 }, { b: 2 }], layout: {} as Record<string, unknown> };
    applyPatch(doc, [
      { op: 'add', path: '/layout/title', value: 'T' },
      { op: 'replace', path: '/data/0/a', value: 3 },
      { op: 'move', from: '/data/1/b', path: '/data/1/c' },
      { op: 'remove', path: '/data/0' },
    ]);
    expect(doc).toEqual({ data: [{ c: 2 }], layout: { title: 'T' } });
  });

  it('rejects paths that do not exist and never touches a prototype', () => {
    expect(() => applyPatch({}, [{ op: 'remove', path: '/nope' }])).toThrow();
    expect(() => applyPatch({ a: [] }, [{ op: 'replace', path: '/a/0', value: 1 }])).toThrow();
    const doc: Record<string, unknown> = {};
    applyPatch(doc, [{ op: 'add', path: '/__proto__', value: { polluted: true } }]);
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
    expect(Object.getPrototypeOf(doc)).toBe(Object.prototype);
    // An own `__proto__` key (as JSON.parse makes one) is removed; an inherited one is missing.
    const parsed = JSON.parse('{"__proto__": {"polluted": true}, "a": 1}') as object;
    applyPatch(parsed, [{ op: 'remove', path: '/__proto__' }]);
    expect(Object.keys(parsed)).toEqual(['a']);
    expect(Object.getPrototypeOf(parsed)).toBe(Object.prototype);
    expect(() => applyPatch({}, [{ op: 'remove', path: '/__proto__' }])).toThrow();
    expect(Object.prototype).not.toHaveProperty('polluted');
  });
});

describe('issue fixes and docs links', () => {
  it('links every issue to its code on the errors page', () => {
    const [issue] = validate([{ type: 'scatter', colr: 'red' }], {}, registry);
    expect(issue?.url).toBe(`${ERRORS_URL}#unknown-attribute`);
    expect(issueUrl('suspicious')).toBe(`${ERRORS_URL}#suspicious`);
  });

  it('renames a misspelled attribute (a guess) or drops an unknown one (safe)', () => {
    const issues = validate([{ type: 'scatter', makrer: { size: 3 }, zzz: 1 }], {}, registry);
    expect(issues.map((i) => i.fix)).toEqual([
      {
        patch: [{ op: 'move', from: '/data/0/makrer', path: '/data/0/marker' }],
        description: "rename 'makrer' to 'marker'",
        safe: false,
      },
      {
        patch: [{ op: 'remove', path: '/data/0/zzz' }],
        description: "remove 'zzz' (the chart ignores it)",
        safe: true,
      },
    ]);
  });

  it('drops a misspelled key when the right one is already there', () => {
    const [issue] = validate([{ type: 'scatter', marker: {}, makrer: {} }], {}, registry);
    expect(issue?.fix?.patch).toEqual([{ op: 'remove', path: '/data/0/makrer' }]);
    expect(issue?.fix?.safe).toBe(true);
  });

  it('replaces an invalid enum or flaglist value with the nearest one', () => {
    const issues = validate(
      [{ type: 'scatter', mode: 'line+marker', line: { dash: 'Dot' } }],
      {},
      registry,
    );
    expect(issues.map((i) => [i.path, i.fix?.patch, i.fix?.safe])).toEqual([
      ['data[0].mode', [{ op: 'replace', path: '/data/0/mode', value: 'lines+markers' }], false],
      ['data[0].line.dash', [{ op: 'replace', path: '/data/0/line/dash', value: 'dot' }], true],
    ]);
  });

  it('removes a value with no near match, since the default is used anyway', () => {
    const [issue] = validate([{ type: 'scatter', marker: { size: 'big' } }], {}, registry);
    expect(issue?.fix).toMatchObject({
      patch: [{ op: 'remove', path: '/data/0/marker/size' }],
      safe: true,
    });
  });

  it('writes back the clamped value of an out-of-range number', () => {
    const dial: CoreTraceModule = {
      type: 'dial',
      categories: [],
      schema: attr.object({ level: attr.number({ min: 0, max: 1, clamp: true }) }),
      meta: { description: 'Test trace with a clamped attribute.' },
      supplyDefaults(_in, _out, ctx) {
        ctx.coerce('level');
      },
    };
    const [issue] = validate([{ type: 'dial', level: 3 }], {}, createRegistry().register(dial));
    expect(issue?.code).toBe('out-of-range');
    expect(issue?.fix).toMatchObject({
      patch: [{ op: 'replace', path: '/data/0/level', value: 1 }],
      safe: true,
    });
  });

  it('removes an out-of-range number that is not clamped', () => {
    const [issue] = validate([], { bargap: 3 }, registry);
    expect(issue?.code).toBe('invalid-value');
    expect(issue?.fix).toMatchObject({
      patch: [{ op: 'remove', path: '/layout/bargap' }],
      safe: true,
    });
  });

  it('suggests the nearest trace type', () => {
    const [issue] = validate([{ type: 'scater' }], {}, registry);
    expect(issue?.fix?.patch).toEqual([{ op: 'replace', path: '/data/0/type', value: 'scatter' }]);
  });
});

describe('repairFigure', () => {
  const figure = {
    data: [{ type: 'scatter', y: [1, 2], mode: 'LINES', makrer: { size: 4 } }, 7, { type: 'bar' }],
    layout: { bargap: 2, xaxis: { zzz: 1 } },
  };

  it('applies only safe fixes by default and leaves the input alone', () => {
    const before = JSON.stringify(figure);
    const out = repairFigure(figure, registry);
    expect(JSON.stringify(figure)).toBe(before);
    expect(out.figure).toEqual({
      data: [{ type: 'scatter', y: [1, 2], mode: 'lines', makrer: { size: 4 } }, { type: 'bar' }],
      layout: { xaxis: {} },
    });
    expect(out.remaining.map((i) => i.path)).toEqual(['data[0].makrer']);
    // The combined patch reproduces the repair on the original.
    expect(applyPatch(JSON.parse(before), out.patch)).toEqual(out.figure);
  });

  it('applies the guesses too with fixes: all', () => {
    const out = repairFigure(figure, registry, { fixes: 'all' });
    expect((out.figure.data as Record<string, unknown>[])[0]).toEqual({
      type: 'scatter',
      y: [1, 2],
      mode: 'lines',
      marker: { size: 4 },
    });
    expect(out.remaining).toEqual([]);
  });

  it('removes several bad traces without shifting the wrong ones', () => {
    const out = repairFigure(
      { data: [1, { type: 'bar' }, 'x', { type: 'scatter' }, null] },
      registry,
    );
    expect(out.figure.data).toEqual([{ type: 'bar' }, { type: 'scatter' }]);
  });

  it('never throws, and leaves nothing it can fix safely (property)', () => {
    const value = fc.oneof(
      fc.constantFrom('lines', 'Lines', 'big', 3, -1, null, true, [1, 2], {}),
      fc.double(),
    );
    const trace = fc.dictionary(
      fc.constantFrom('type', 'mode', 'makrer', 'marker', 'line', 'opacity', 'zz', 'x', 'y'),
      value,
    );
    fc.assert(
      fc.property(fc.array(fc.oneof(trace, value)), fc.dictionary(fc.string(), value), (d, l) => {
        const out = repairFigure({ data: d, layout: l }, registry);
        expect(out.remaining.some((i) => i.fix?.safe === true && i.code !== 'out-of-range')).toBe(
          false,
        );
      }),
      { numRuns: 200 },
    );
  });
});

describe('suspicious figures', () => {
  const check = (data: unknown[], layout: Record<string, unknown> = {}) =>
    validate(data, layout, registry, { suspicious: true }).filter((i) => i.code === 'suspicious');

  it('flags data at or below zero on a log axis', () => {
    const [issue] = check([{ y: [0, 1, 10] }], { yaxis: { type: 'log' } });
    expect(issue?.path).toBe('data[0].y');
    expect(issue?.message).toMatch(/1 of 3 y values are zero or negative/);
    expect(issue?.fix?.patch).toEqual([{ op: 'remove', path: '/layout/yaxis/type' }]);
    expect(check([{ y: [1, 10] }], { yaxis: { type: 'log' } })).toEqual([]);
  });

  it('flags numbers on an explicit category axis', () => {
    expect(
      check([{ x: ['1', '2', '10'], y: [1, 2, 3] }], { xaxis: { type: 'category' } }),
    ).toHaveLength(1);
    expect(check([{ x: ['a', 'b', 'c'], y: [1, 2, 3] }], { xaxis: { type: 'category' } })).toEqual(
      [],
    );
  });

  it('flags a trace whose points all fall outside a fixed range', () => {
    const [issue] = check([{ x: [1, 2], y: [50, 60], yaxis: 'y' }], { yaxis: { range: [0, 10] } });
    expect(issue?.message).toMatch(/no y value falls inside layout.yaxis.range \[0, 10\]/);
    expect(check([{ y: [5, 60] }], { yaxis: { range: [0, 10] } })).toEqual([]);
    expect(check([{ y: [50] }], { yaxis: { range: [0, 10], autorange: true } })).toEqual([]);
  });

  it('flags traces with nothing to draw', () => {
    expect(check([{ y: [null, Number.NaN] }])[0]?.message).toMatch(/has no points to draw/);
    expect(check([{ y: [1], opacity: 0 }])[0]?.path).toBe('data[0].opacity');
    expect(check([{ y: [] }])).toEqual([]);
    expect(check([{ y: [null], visible: false }])).toEqual([]);
  });

  it('is off unless asked for', () => {
    expect(validate([{ y: [0] }], { yaxis: { type: 'log' } }, registry)).toEqual([]);
  });
});

describe('older Plotly forms', () => {
  it('writes a string title as { text } (a safe fix: the intent is plain)', () => {
    const [issue] = validate([], { title: 'Sales' }, registry);
    expect(issue?.fix).toEqual({
      patch: [{ op: 'replace', path: '/layout/title', value: { text: 'Sales' } }],
      description: 'write layout.title as { text: "Sales" }',
      safe: true,
    });
    expect(repairFigure({ data: [], layout: { title: 'Sales' } }, registry).figure.layout).toEqual({
      title: { text: 'Sales' },
    });
  });
});
