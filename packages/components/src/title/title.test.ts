import { describe, expect, it } from 'vitest';
import { defaults, measure, testRegistry } from '../__testing__/fixtures.ts';
import { titleComponent, titleLayout } from './title.ts';

const SIZE = { width: 600, height: 400 };
const AREA = { x: 80, y: 100, width: 440, height: 220 };
const registry = testRegistry([titleComponent]);

function layoutFor(
  title: Record<string, unknown>,
  margin: { t: number; b: number; gutter?: number } = { t: 100, b: 80, gutter: 4 },
) {
  const { fullLayout } = defaults({ title, margin }, [], registry);
  return titleLayout(fullLayout, SIZE, AREA, margin, measure);
}

describe('title component schema', () => {
  it('keeps the base title attributes and adds subtitle, pad and automargin', () => {
    const { fullLayout } = defaults(
      { font: { size: 10 }, title: { text: 'T', subtitle: { text: 's' }, pad: { l: 4 } } },
      [],
      registry,
    );
    const t = fullLayout['title'] as Record<string, unknown>;
    expect(t['x']).toBe(0.5);
    expect(t['automargin']).toBe(false);
    expect(t['pad']).toEqual({ t: 0, r: 0, b: 0, l: 4 });
    // Base title font rule (1.4 × layout.font) still applies.
    expect((t['font'] as { size: number }).size).toBe(14);
    expect((t['subtitle'] as { text: string }).text).toBe('s');
  });
});

describe('titleLayout in the look with a gutter', () => {
  it('centers the title in the top margin by default', () => {
    const { labels, push } = layoutFor({ text: 'Hello' });
    expect(labels).toHaveLength(1);
    const l = labels[0];
    expect(l).toMatchObject({ text: 'Hello', x: 300, anchorX: 'center', anchorY: 'top' });
    // 17 px font (1.4 × 12, rounded) → 17 × 1.3 px block, centered at margin.t / 2.
    expect(l?.y).toBeCloseTo(50 - (17 * 1.3) / 2);
    expect(push).toBeUndefined();
  });

  it('stacks the subtitle under the title in the subtitle font', () => {
    const { labels } = layoutFor({ text: 'Main', subtitle: { text: 'sub', font: { size: 10 } } });
    expect(labels.map((l) => l.text)).toEqual(['Main', 'sub']);
    const [main, sub] = labels;
    expect(sub?.font.size).toBe(10);
    expect((sub?.y ?? 0) - (main?.y ?? 0)).toBeCloseTo(17 * 1.3 + 2);
  });

  it('picks anchors by thirds and applies pad on the anchored side', () => {
    const left = layoutFor({ text: 'L', x: 0.1, pad: { l: 7 } }).labels[0];
    expect(left).toMatchObject({ anchorX: 'left', x: 60 + 7 });
    const right = layoutFor({ text: 'R', x: 0.9, xref: 'paper', pad: { r: 5 } }).labels[0];
    expect(right).toMatchObject({ anchorX: 'right', x: 80 + 0.9 * 440 - 5 });
  });

  it('positions numeric y with yanchor in container or paper coordinates', () => {
    const top = layoutFor({ text: 'T', y: 0.95, pad: { t: 3 } }).labels[0];
    expect(top?.y).toBeCloseTo(0.05 * 400 + 3);
    const bottom = layoutFor({ text: 'B', y: 0, yref: 'paper', yanchor: 'bottom' }).labels[0];
    expect(bottom?.y).toBeCloseTo(320 - 17 * 1.3);
  });

  it('pushes the top margin with automargin and sits above the plot with yref paper', () => {
    const title = { text: 'T', automargin: true, yref: 'paper', pad: { b: 6 } };
    const { labels, push } = layoutFor(title, { t: 20, b: 20, gutter: 4 });
    expect(push).toEqual({ t: Math.ceil(17 * 1.3 + 6) });
    expect(labels[0]?.y).toBeCloseTo(100 - 6 - 17 * 1.3);
    // `y: 0` puts it right below the plot; any other `y` counts as 1.
    const below = layoutFor({ ...title, y: 0, pad: { t: 6 } }, { t: 20, b: 20, gutter: 4 });
    expect(below.push).toEqual({ b: Math.ceil(17 * 1.3 + 6) });
    expect(below.labels[0]?.y).toBeCloseTo(320 + 6);
    expect(layoutFor({ ...title, y: 0.4 }).labels[0]?.y).toBeCloseTo(100 - 6 - 17 * 1.3);
    // The title has its room above the legend too, even in a margin with room enough.
    expect(layoutFor(title).push).toEqual({ t: 29 });
  });

  it('draws nothing for an empty title', () => {
    expect(layoutFor({ text: '' })).toEqual({ labels: [], push: undefined });
  });

  it('pushMargin only with automargin', () => {
    const base = { fullData: [], width: 600, height: 400, axes: new Map() };
    const off = defaults({ title: { text: 'T' } }, [], registry).fullLayout;
    expect(titleComponent.pushMargin?.({ ...base, fullLayout: off })).toBeUndefined();
    const on = defaults(
      { title: { text: 'T', automargin: true }, margin: { t: 20, gutter: 4 } },
      [],
      registry,
    ).fullLayout;
    // Container-referenced (the default): reserved room, which stacks with a top legend.
    expect(titleComponent.pushMargin?.({ ...base, fullLayout: on })).toEqual({
      t: 23,
      reserved: true,
    });
  });

  it('puts an automargin container title at the top, reserving its side', () => {
    // `y: 'auto'` becomes 1 (top of the figure, below pad.t) instead of the margin's middle.
    const top = layoutFor(
      { text: 'T', automargin: true, pad: { t: 6, b: 4 } },
      { t: 20, b: 20, gutter: 4 },
    );
    expect(top.labels[0]?.y).toBeCloseTo(6);
    expect(top.push).toEqual({ t: Math.ceil(17 * 1.3 + 10), reserved: true });
    // A title in the lower half reserves the bottom.
    const bottom = layoutFor({ text: 'B', automargin: true, y: 0 }, { t: 20, b: 20, gutter: 4 });
    expect(bottom.push).toEqual({ b: Math.ceil(17 * 1.3), reserved: true });
    expect(bottom.labels[0]?.y).toBeCloseTo(400 - 17 * 1.3);
    // Away from the edge the room up to the title counts too.
    const inset = layoutFor({ text: 'T', automargin: true, y: 0.9 }, { t: 20, b: 20, gutter: 4 });
    expect(inset.push).toEqual({ t: Math.ceil(40 + 17 * 1.3), reserved: true });
  });
});

// Numbers read from plotly.js 4.1.1 for a 17 px title: its line box starts 1 em above the baseline.
describe('titleLayout in Plotly’s look', () => {
  const MARGIN = { t: 100, b: 80 };
  const baseline = (label?: { y: number; font: { size: number } }) =>
    (label?.y ?? NaN) + (label?.font.size ?? NaN);

  it('puts the first baseline in the middle of the top margin', () => {
    const at = baseline(layoutFor({ text: 'Hello' }, MARGIN).labels[0]);
    expect(at).toBeCloseTo(50);
    // More lines go below it.
    expect(baseline(layoutFor({ text: 'a<br>b' }, MARGIN).labels[0])).toBeCloseTo(at);
  });

  it('starts the subtitle 1.6 of its font sizes under the ink of the title', () => {
    const [main, sub] = layoutFor(
      { text: 'Main', subtitle: { text: 'sub', font: { size: 10 } } },
      MARGIN,
    ).labels;
    // A subtitle is 70% of the title's size unless it has its own.
    const plain = layoutFor({ text: 'Main', subtitle: { text: 'sub' } }, MARGIN).labels[1];
    expect(plain?.font.size).toBe(12);
    expect(baseline(sub) - baseline(main)).toBeGreaterThan(16);
    expect(baseline(sub) - baseline(main)).toBeLessThan(17 * 1.3);
  });

  it('makes room only when the margin has too little', () => {
    const title = { text: 'T', automargin: true, yref: 'paper', pad: { b: 6 } };
    expect(layoutFor(title, MARGIN).push).toBeUndefined();
    expect(layoutFor(title, { t: 20, b: 20 }).push).toEqual({ t: 25 });
    const container = { text: 'T', automargin: true, pad: { t: 6, b: 4 } };
    expect(layoutFor(container, MARGIN).push).toBeUndefined();
    expect(layoutFor(container, { t: 20, b: 20 }).push).toEqual({ t: 29, reserved: true });
  });
});
