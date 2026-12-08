// @vitest-environment jsdom
/**
 * `config.untrusted` (backlogv3 V3-AG12): the runtime guards the figure before anything reads it.
 */
import fc from 'fast-check';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HolochartError, ValidationError, type LayoutInput } from '@mk7s/holochart-core';
import { createChart, type Chart } from './chart.ts';
import { setup, type TestSetup } from './__testing__/fakes.ts';

let t: TestSetup;
let charts: Chart[] = [];

beforeEach(() => {
  t = setup({ width: 640, height: 400 });
});

afterEach(() => {
  for (const c of charts) c.destroy();
  charts = [];
  t.container.remove();
});

function chart(layout: Record<string, unknown>, untrusted = true): Chart {
  const c = createChart(
    t.container,
    { data: [{ type: 'dots', x: [0, 1], y: [0, 1] }], layout, config: { untrusted } },
    t.options,
  );
  charts.push(c);
  return c;
}

describe('untrusted figures', () => {
  it('draw without their links', async () => {
    const c = chart({ title: { text: 'Sales, <a href="https://evil.example">details</a>' } });
    await c.ready;
    expect((c.fullLayout!['title'] as { text: string }).text).toBe('Sales, details');
    // The figure as given is left alone.
    expect((c.layout['title'] as { text: string }).text).toMatch(/<a href/);
  });

  it('keep links when the figure is trusted', async () => {
    const c = chart({ title: { text: '<a href="https://example.com">x</a>' } }, false);
    await c.ready;
    expect((c.fullLayout!['title'] as { text: string }).text).toMatch(/<a href/);
  });

  it('reject past a limit', async () => {
    const c = chart({ title: { text: 'x'.repeat(100_001) } });
    const error = await c.ready.catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ValidationError);
    expect((error as ValidationError).issue).toMatchObject({
      path: 'layout.title.text',
      code: 'limit-exceeded',
    });
  });
});

/** Text a model might write: plain, rich, linked, or hostile. */
const text = fc.oneof(
  fc.string({ maxLength: 20 }),
  fc.constantFrom(
    '<a href="javascript:alert(1)">x</a>',
    '<A HREF=https://evil.example>y</A> z',
    '<img src=x onerror=alert(1)>',
    '<b>bold</b><br>line',
    '</a><a>',
  ),
);
const value = fc.oneof(fc.double(), fc.integer(), text, fc.constant(null), fc.boolean());
const trace = fc.record(
  {
    type: fc.constantFrom('dots', 'nope', 7),
    x: fc.array(value, { maxLength: 30 }),
    y: fc.oneof(fc.array(value, { maxLength: 30 }), value),
    label: text,
    marker: fc.record({ image: fc.oneof(text, fc.webUrl()) }, { requiredKeys: [] }),
  },
  { requiredKeys: [] },
);
const layout = fc.record(
  {
    title: fc.oneof(text, fc.record({ text })),
    images: fc.array(fc.record({ source: fc.oneof(fc.webUrl(), text) }), { maxLength: 3 }),
    xaxis: fc.record({ type: fc.constantFrom('log', 'category', 'linear', 'x'), title: text }),
    annotations: fc.array(fc.record({ text }), { maxLength: 3 }),
  },
  { requiredKeys: [] },
);

describe('the pipeline on generated untrusted figures', () => {
  it('draws or rejects with a Holochart error, and never keeps a link (property)', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(trace, { maxLength: 4 }), layout, async (data, lay) => {
        const c = createChart(
          t.container,
          { data, layout: lay as LayoutInput, config: { untrusted: true } },
          t.options,
        );
        charts.push(c);
        const error = await c.ready.then(
          () => undefined,
          (e: unknown) => e,
        );
        if (error !== undefined) {
          expect(error).toBeInstanceOf(HolochartError);
          return;
        }
        expect(JSON.stringify(c.fullLayout)).not.toMatch(/<a[\s>]/i);
        expect(JSON.stringify(c.fullData)).not.toMatch(/<a[\s>]/i);
        c.destroy();
      }),
      { numRuns: 40 },
    );
  });
});
