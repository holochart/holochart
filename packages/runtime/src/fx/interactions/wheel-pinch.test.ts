// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Chart } from '../../chart.ts';
import { ChartEmitter } from '../../events.ts';
import { HoverLayer } from '../labels.ts';
import { createHoverLayerElement } from '../lazy-interaction.ts';
import { resolveFxSettings } from '../settings.ts';
import { chart, DOTS, installInteractionHarness, t } from '../../__testing__/interaction.ts';
import { InteractionState } from './state.ts';
import type { InteractionHost } from './types.ts';
import { endPinch, onWheel, pinchFrame, startPinch } from './wheel-pinch.ts';

installInteractionHarness();
const layers: HoverLayer[] = [];
afterEach(() => {
  for (const layer of layers.splice(0)) layer.destroy();
});

function controller(c: Chart) {
  const layer = new HoverLayer(createHoverLayerElement(c.element));
  layers.push(layer);
  const commit = vi.fn(),
    preview = vi.fn();
  const host: InteractionHost = {
    target: c.three.root.canvas,
    layer,
    scheduler: t.scheduler,
    events: new ChartEmitter(),
    settings: () => resolveFxSettings(c.fullLayout, c.fullConfig, c.layout),
    size: () => c.size,
    subplots: () => [...c.subplots.values()],
    entries: () => [],
    fullLayout: () => c.fullLayout,
    traceCount: () => c.fullData.length,
    isFixed: (axis) => axis.full.fixedrange === true,
    limits: () => [undefined, undefined],
    dispatch: () => undefined,
    preview,
    commit,
    resetView: () => undefined,
    selection: () => null,
    select: () => undefined,
    clearSelection: () => false,
  };
  return { state: new InteractionState(host), commit, preview };
}

describe('wheel and pinch stages', () => {
  it('leaves a fixed axis unchanged when the wheel is over its axis strip', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const c = await chart(
      [DOTS],
      { xaxis: { range: [0, 10], fixedrange: true } },
      { scrollZoom: true },
    );
    const { state, commit, preview } = controller(c);
    onWheel(
      state,
      new WheelEvent('wheel', { clientX: 300, clientY: 365, deltaY: -20, cancelable: true }),
    );
    await vi.advanceTimersByTimeAsync(300);
    expect(preview).not.toHaveBeenCalled();
    expect(commit).not.toHaveBeenCalled();
    expect(c.axes.get('x')!.scale.range).toEqual([0, 10]);
  });

  it('ignores a pinch outside the plot or in a disabled drag mode', async () => {
    const c = await chart([DOTS]);
    const { state, preview } = controller(c);
    state.touches.set(1, { x: -100, y: -100 });
    state.touches.set(2, { x: -50, y: -50 });
    startPinch(state, new PointerEvent('pointerdown'));
    expect(state.pinch).toBeNull();
    state.touches.set(1, { x: 250, y: 200 });
    state.touches.set(2, { x: 350, y: 200 });
    state.settings = { ...state.settings, dragmode: false };
    startPinch(state, new PointerEvent('pointerdown'));
    pinchFrame(state);
    expect(state.pinch).toBeNull();
    expect(preview).not.toHaveBeenCalled();
  });

  it('discards a queued pinch frame after one finger has lifted', async () => {
    const c = await chart([DOTS]);
    const { state, commit, preview } = controller(c);
    state.touches.set(1, { x: 250, y: 200 });
    state.touches.set(2, { x: 350, y: 200 });
    startPinch(state, new PointerEvent('pointerdown'));
    expect(state.pinch).not.toBeNull();
    state.touches.delete(2);
    pinchFrame(state);
    endPinch(state);
    expect(preview).not.toHaveBeenCalled();
    expect(commit).not.toHaveBeenCalled();
  });
});
