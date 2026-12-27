// @vitest-environment jsdom
import { registerTimeZones } from '@mk7s/holochart-core';
import { beforeAll, expect, it } from 'vitest';
import { createChart } from './chart.ts';
import { setup } from './__testing__/fakes.ts';

beforeAll(registerTimeZones);

const utc = (s: string): number => Date.parse(`${s}Z`);

it('moves range breaks with layout.timezone and keeps data, ranges and pixels in UTC', async () => {
  const t = setup({ width: 640, height: 400 });
  const range = [utc('2024-03-08T14:30'), utc('2024-03-12T15:00')];
  const chart = createChart(
    t.container,
    {
      data: [{ type: 'dots', x: ['2024-03-08 15:00', '2024-03-11 14:00'], y: [1, 2] }],
      layout: {
        timezone: 'America/New_York',
        xaxis: {
          type: 'date',
          range,
          rangebreaks: [{ bounds: ['sat', 'mon'] }, { bounds: [16, 9.5], pattern: 'hour' }],
        },
      },
    },
    t.options,
  );
  try {
    await chart.ready;
    const breaks = () => chart.axes.get('x')!.scale.breaks!;
    // The market opens at 14:30 UTC before the clock change and at 13:30 after it.
    expect(breaks().inBreak(utc('2024-03-08T14:29'))).toBe(true);
    expect(breaks().inBreak(utc('2024-03-08T14:30'))).toBe(false);
    expect(breaks().inBreak(utc('2024-03-11T13:29'))).toBe(true);
    expect(breaks().inBreak(utc('2024-03-11T13:30'))).toBe(false);
    expect(chart.fullLayout?.['xaxis']).toMatchObject({ range });
    const { scale } = chart.axes.get('x')!;
    expect(scale.p2d(scale.d2p('2024-03-11 14:00'))).toBe(utc('2024-03-11T14:00'));

    await chart.relayout({ timezone: 'UTC' });
    expect(breaks().inBreak(utc('2024-03-11T13:29'))).toBe(false);
    expect(breaks().inBreak(utc('2024-03-08T09:29'))).toBe(true);
    expect(chart.fullLayout?.['xaxis']).toMatchObject({ range });
  } finally {
    chart.destroy();
  }
});
