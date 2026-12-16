// @vitest-environment jsdom
/**
 * A trace that fails after validation (its calc or its view throws) rejects the call with a
 * `ChartError` whose `issue` has the shape validation issues have (backlogv3 V3-AG5).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ChartError, ERRORS_URL } from '@mk7s/holochart-core';
import { createChart, type Chart } from './chart.ts';
import { createDotsModule, setup, type TestSetup } from './__testing__/fakes.ts';

let t: TestSetup;
let charts: Chart[] = [];

beforeEach(() => {
  t = setup({ width: 640, height: 400 });
  const dots = createDotsModule(t.log);
  t.registry.register(
    {
      ...dots,
      type: 'badcalc',
      calc() {
        throw new Error('bad data');
      },
    },
    {
      ...dots,
      type: 'baddraw',
      plot: {
        create() {
          throw new Error('no buffer');
        },
      },
    },
  );
});

afterEach(() => {
  for (const c of charts) c.destroy();
  charts = [];
  t.container.remove();
});

function draw(type: string): Promise<unknown> {
  const c = createChart(
    t.container,
    {
      data: [
        { type: 'dots', x: [0, 1], y: [0, 1] },
        { type, x: [0, 1], y: [0, 1] },
      ],
    },
    t.options,
  );
  charts.push(c);
  return c.ready;
}

describe('trace failures', () => {
  it('reports a calc that throws as a ChartError naming the trace', async () => {
    const error = await draw('badcalc').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ChartError);
    const { issue, cause } = error as ChartError;
    expect(issue).toMatchObject({
      path: 'data[1]',
      code: 'calc-failed',
      severity: 'error',
      value: 'badcalc',
      url: `${ERRORS_URL}#calc-failed`,
    });
    expect(issue.message).toMatch(/badcalc trace failed while computing its points: bad data/);
    expect((cause as Error).message).toBe('bad data');
  });

  it('reports a view that throws as render-failed', async () => {
    const error = await draw('baddraw').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ChartError);
    expect((error as ChartError).issue).toMatchObject({ path: 'data[1]', code: 'render-failed' });
  });
});
