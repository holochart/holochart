import { supplyDefaults, type FullTrace } from '@mk7s/holochart-core';
import { createMarkers, createResourceManager, type VectorMarkers } from '@mk7s/holochart-render';
import { createChartRegistry } from '@mk7s/holochart-runtime';
import { describe, expect, it, vi } from 'vitest';
import { gradientColor, syncGradient } from './gradient.ts';
import { scatter } from './index.ts';
import { scatterLegendIcon } from './interaction.ts';

const context = { resources: createResourceManager(), invalidate: vi.fn<() => void>() };
const registry = createChartRegistry().register(scatter);

function full(marker: Record<string, unknown>): FullTrace {
  const data = [{ type: 'scatter', mode: 'markers', x: [1, 2, 3], y: [1, 2, 3], marker }];
  return supplyDefaults({ data, layout: {} }, registry.core).fullData[0]!;
}

function drawn(marker: Record<string, unknown>, symbol: number[] = [0, 1, 5]) {
  const markers = createMarkers(context, { x: [1, 2, 3], y: [1, 2, 3], symbol });
  syncGradient(markers, full(marker));
  let gradient: VectorMarkers['gradient'];
  markers.emitVector({ markers: (d: VectorMarkers) => ((gradient = d.gradient), true) } as never);
  return { markers, gradient };
}

describe('marker.gradient', () => {
  it('has no gradient by default, and a color only with a type', () => {
    expect(full({})['marker']).toMatchObject({ gradient: { type: 'none' } });
    expect(full({ gradient: { color: 'red' } })['marker']).not.toHaveProperty('gradient.color');
    const marker = full({ gradient: { type: 'radial', color: 'red' } })['marker'];
    expect(marker).toMatchObject({ gradient: { type: 'radial', color: 'rgb(255, 0, 0)' } });
  });

  it('spans the box of each symbol', () => {
    const { markers, gradient } = drawn({
      gradient: { type: ['radial', 'horizontal', 'vertical'] },
    });
    const box = Array.from(markers.geometry.getAttribute('aGradientBox').array);
    // The circle's box is the marker's square; a horizontal gradient has no y axis.
    expect(box.slice(0, 4)).toEqual([0, 0, 1, 1]);
    expect(box[7]).toBe(0);
    // triangle-up is not centered on its point.
    expect(box[9]).toBeGreaterThan(0);
    expect(box[10]).toBe(0);
    // Without a color the gradient starts black. SVG gradients run over the shape's box anyway.
    const red = [1, 0, 0, 1] as const;
    const stops = [
      [0, [0, 0, 0, 1]],
      [1, red],
    ];
    expect(gradient!(0, red)).toEqual(['radialGradient', '', stops]);
    expect(gradient!(1, red)).toEqual(['linearGradient', 'x1="1" x2="0"', stops]);
    expect(gradient!(2, red)).toEqual(['linearGradient', 'x2="0" y1="1"', stops]);
  });

  it('compiles into the marker shaders, and out of them again', () => {
    const { markers } = drawn({ gradient: { type: 'radial', color: 'red' } });
    const { vertexShader, fragmentShader } = markers.material;
    const shader = { vertexShader, fragmentShader } as never as Parameters<
      typeof markers.material.onBeforeCompile
    >[0];
    markers.material.onBeforeCompile(shader, undefined as never);
    expect(shader.vertexShader).toContain('vGradient = vec4(aGradient.rgb, aGradient.a * opacity)');
    expect(shader.fragmentShader).toContain('fillP = vec4(g.rgb * g.a, g.a)');
    expect(shader.fragmentShader).toContain('flat in vec4 vGradientBox');

    const on = markers.material.customProgramCacheKey();
    syncGradient(markers, full({}));
    expect(markers.material.customProgramCacheKey()).not.toBe(on);
    expect(markers.object.userData['gradient']).toBeUndefined();
  });

  it('keeps the hue of a transparent color, so that it fades instead of darkening', () => {
    const blue = [31 / 255, 119 / 255, 180 / 255, 0];
    expect(gradientColor('rgba(31, 119, 180, 0)')).toEqual(blue);
    expect(gradientColor('#1f77b400')).toEqual(blue);
    expect(gradientColor('transparent')).toEqual([0, 0, 0, 0]);
  });

  it("shows the first point's gradient in the legend", () => {
    const trace = full({ gradient: { type: ['vertical', 'none'], color: ['red', 'blue'] } });
    expect(scatterLegendIcon(trace).marker).toMatchObject({
      gradient: { type: 'vertical', color: 'red' },
    });
    expect(scatterLegendIcon(full({})).marker).not.toHaveProperty('gradient');
  });
});
