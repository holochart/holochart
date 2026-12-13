import { isArrayLike, toNumber, type FullTrace } from '@mk7s/holochart-core';
import type { HoverPoint, KeyboardStops, TraceA11yParts } from '@mk7s/holochart-runtime';
import { centerOf, regionPoint, type ChoroplethCalc } from './choroplethmap.ts';
import {
  eventData,
  samplePoint as densityPoint,
  views,
  type Calc as DensityCalc,
} from './densitymap.ts';
import { sampleAnchor, samplePoint as scatterPoint, type MapScatterCalc } from './scattermap.ts';
import { visibleMapAnchor } from './view.ts';

/** Keep visible sample indices without building a hover label for each sample. */
function sampleStops(
  count: number,
  anchor: (index: number) => readonly [number, number] | undefined,
  point: (index: number, x: number, y: number) => HoverPoint,
): KeyboardStops {
  const visible: number[] = [];
  for (let i = 0; i < count; i++) if (anchor(i)) visible.push(i);
  return {
    length: visible.length,
    at(i) {
      const index = visible[i];
      if (index === undefined) return;
      const at = anchor(index);
      return at && point(index, ...at);
    },
    locate: ({ pointIndex }) => visible.indexOf(pointIndex),
  };
}

const scatter = {
  keyboardPoints(calc: MapScatterCalc, trace: FullTrace) {
    if (!calc.view || (trace['mode'] === 'none' && !calc.fill)) return;
    return sampleStops(
      calc.x.length,
      (i) => sampleAnchor(calc, i),
      (i, x, y) => scatterPoint(calc, trace, i, x, y),
    );
  },
};

const choropleth = {
  keyboardPoints(calc: ChoroplethCalc) {
    if (!calc.view) return;
    const { viewport, height } = calc.view;
    const points: HoverPoint[] = [];
    for (const region of calc.regions) {
      const center = centerOf(region);
      const at = center && visibleMapAnchor(viewport, height, ...center);
      if (at) points.push(regionPoint(region, ...at));
    }
    return points;
  },
};

const density = {
  keyboardPoints(calc: DensityCalc, trace: FullTrace) {
    const view = views.get(calc);
    if (!view) return;
    const radius = trace['radius'];
    const radii = isArrayLike(radius) ? radius : undefined;
    return sampleStops(
      calc.x.length,
      (i) => {
        if (calc.weight[i]! <= 0 || !Number.isFinite(calc.x[i]! + calc.y[i]!)) return;
        if (radii && (toNumber(radii[i]) ?? 0) <= 0) return;
        const { lon, lat } = eventData(trace, i);
        return lon === undefined || lat === undefined
          ? undefined
          : visibleMapAnchor(view.viewport, view.height, lon, lat);
      },
      (i, x, y) => densityPoint(trace, i, x, y),
    );
  },
};

export const mapKeyboardParts: TraceA11yParts = {
  scattermap: scatter,
  scattermapbox: scatter,
  choroplethmap: choropleth,
  choroplethmapbox: choropleth,
  densitymap: density,
  densitymapbox: density,
};
