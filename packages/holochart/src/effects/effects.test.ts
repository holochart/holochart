// @vitest-environment jsdom
/**
 * Presentation rendering (V3-D3): `layout.effects` defaults and presets, and the view attaching
 * a pass to the 2.5D view's subplot (and detaching it), on a WebGL-free renderer.
 */
import { createChart, createChartRegistry, type Chart } from '@mk7s/holochart-runtime';
import { bar, scatter } from '@mk7s/holochart-traces-basic';
import type { WebGLRenderer } from 'three';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { withView3D } from '../view3d/index.ts';
import { effectsComponent, effectsEnabled, effectsPreset } from './component.ts';

function fakeRenderer(): WebGLRenderer {
  const noop = (): void => {};
  return {
    isWebGLRenderer: true,
    domElement: document.createElement('canvas'),
    autoClear: true,
    info: { autoReset: true, reset: noop },
    renderLists: { dispose: noop },
    setPixelRatio: noop,
    setSize: noop,
    setRenderTarget: noop,
    // The passes' own calls.
    getRenderTarget: () => null,
    getClearColor: <T>(color: T): T => color,
    getClearAlpha: () => 1,
    setClearColor: noop,
    clear: noop,
    setScissor: noop,
    setScissorTest: noop,
    setViewport: noop,
    render: noop,
    dispose: noop,
    forceContextLoss: noop,
  } as unknown as WebGLRenderer;
}

let container: HTMLElement;
let chart: Chart | undefined;

beforeEach(() => {
  container = document.createElement('div');
  Object.defineProperty(container, 'clientWidth', { value: 640 });
  Object.defineProperty(container, 'clientHeight', { value: 400 });
  document.body.appendChild(container);
});

afterEach(() => {
  chart?.destroy();
  chart = undefined;
  container.remove();
});

async function draw(layout: Record<string, unknown>): Promise<Chart> {
  chart = createChart(
    container,
    {
      data: [{ type: 'bar', y: [1, 3, 2] }],
      // Axes without labels: no SDF text to typeset (jsdom has no WebGL).
      layout: { xaxis: { visible: false }, yaxis: { visible: false }, ...layout },
    },
    {
      registry: createChartRegistry().register(...withView3D([scatter, bar])),
      renderRoot: { createRenderer: fakeRenderer },
    },
  );
  await chart.ready;
  return chart;
}

describe('layout.effects', () => {
  it('is registered with the 2.5D view, and off unless a layout asks', async () => {
    expect(withView3D([bar])).toContain(effectsComponent);
    const c = await draw({});
    expect(c.fullLayout?.['effects']).toMatchObject({ preset: 'none', shadows: false });
    expect(effectsEnabled(c.fullLayout)).toBe(false);
  });

  it('takes its defaults from the preset; each attribute still wins', async () => {
    const effects = async (e: Record<string, unknown>) =>
      (await draw({ effects: e })).fullLayout?.['effects'];
    expect(await effects({})).toEqual({
      preset: 'none',
      shadows: false,
      shadowopacity: 0.35,
      ambientocclusion: false,
      aointensity: 1,
      aoradius: 16,
    });
    chart?.destroy();
    expect(await effects({ preset: 'presentation' })).toEqual({
      preset: 'presentation',
      shadows: true,
      shadowopacity: 0.55,
      ambientocclusion: true,
      aointensity: 1,
      aoradius: 16,
    });
    chart?.destroy();
    expect(await effects({ preset: 'print', ambientocclusion: false, aoradius: 8 })).toEqual({
      preset: 'print',
      shadows: true,
      shadowopacity: 0.35,
      ambientocclusion: false,
      aointensity: 0.7,
      aoradius: 8,
    });
  });

  it('reads the preset and whether any effect is on', () => {
    expect(effectsPreset({ effects: { preset: 'print' } })).toBe('print');
    expect(effectsPreset({ effects: { preset: 'glossy' } })).toBe('none');
    expect(effectsPreset(undefined)).toBe('none');
    expect(effectsEnabled({ effects: { shadows: false, ambientocclusion: true } })).toBe(true);
    expect(effectsEnabled({ effects: { shadows: false, ambientocclusion: false } })).toBe(false);
  });

  it('gives the 2.5D view ambient occlusion, and takes it away again', async () => {
    const c = await draw({ effects: { preset: 'presentation' } });
    const vp = c.subplots.get('xy')!.viewport;
    expect(vp.pass).toBeNull();
    await c.relayout({ 'view3d.enabled': true });
    expect(vp.pass).not.toBeNull();
    // Flat subplots have no pass.
    await c.relayout({ 'view3d.enabled': false });
    expect(vp.pass).toBeNull();
    await c.relayout({ 'view3d.enabled': true, 'effects.preset': 'none' });
    expect(vp.pass).toBeNull();
  });
});
