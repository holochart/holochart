import type { FullLayout, FullTrace } from '@mk7s/holochart-core';
import type { ColorbarSpec, ComponentLayoutContext } from '@mk7s/holochart-runtime';
import { describe, expect, it, vi } from 'vitest';
import { measure } from '../__testing__/fixtures.ts';
import { buildColorbarScenes, colorbarComponent } from './colorbar.ts';

const FONT = { family: 'Inter', size: 12, color: '#444' };
const fullLayout = {
  font: FONT,
  margin: { l: 80, r: 80, t: 100, b: 100 },
} as unknown as FullLayout;

const spec = {
  colorscale: [
    [0, 'rgb(0,0,0)'],
    [1, 'rgb(255,255,255)'],
  ],
  cmin: 0,
  cmax: 10,
  attributes: {},
} as unknown as ColorbarSpec;

const trace = (index: number) =>
  ({ type: 't', _index: index, visible: true }) as unknown as FullTrace;
const module = { colorbar: (t: FullTrace) => (t._index === 0 ? spec : null) };

function context(fullData: FullTrace[], traceModule?: () => typeof module) {
  return {
    fullLayout,
    fullData,
    width: 700,
    height: 450,
    plotArea: { x: 80, y: 100, width: 540, height: 250 },
    calcdata: () => undefined,
    ...(traceModule ? { traceModule } : {}),
  } as unknown as Parameters<typeof buildColorbarScenes>[0];
}

describe('buildColorbarScenes', () => {
  it('lays out one scene per bar and reports each to the callback', () => {
    const onBar = vi.fn();
    const scenes = buildColorbarScenes(
      context([trace(0), trace(1)], () => module),
      measure,
      onBar,
    );
    expect(scenes).toHaveLength(1);
    expect(onBar).toHaveBeenCalledWith(expect.objectContaining({ key: 'trace0' }), scenes[0]);
    expect(scenes[0]!.box.height).toBe(250);
  });

  it('falls back to the module stored on the trace', () => {
    const own = { ...trace(0), _module: module } as unknown as FullTrace;
    expect(buildColorbarScenes(context([own]), measure)).toHaveLength(1);
  });
});

describe('colorbarComponent.pushMargin', () => {
  it('pushes the right margin for a bar and nothing without bars', () => {
    const ctx = context([trace(0)], () => module) as unknown as ComponentLayoutContext;
    const pushes = colorbarComponent.pushMargin!(ctx);
    expect(pushes).toHaveLength(1);
    const none = context([trace(1)], () => module) as unknown as ComponentLayoutContext;
    expect(colorbarComponent.pushMargin!(none)).toBeUndefined();
  });
});
