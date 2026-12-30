/**
 * The ternary traces' `crossTraceLayout` (CHART-3): once per layout pass it lays out each subplot
 * for its traces and links `fill: 'tonext'` traces to the previous trace on their subplot.
 */
import type { FullLayout, FullTrace } from '@mk7s/holochart-core';
import type {
  ComponentDrawContext,
  CoordinateFrame,
  DomainLayoutContext,
  DomainTraceEntry,
} from '@mk7s/holochart-runtime';
import type { ViewportRect } from '@mk7s/holochart-render';
import { subplotOf } from '../polar/layout-defaults.ts';
import type { PlanarScatterCalc } from '../polar/planar.ts';
import { isTernaryTrace } from './layout-defaults.ts';
import { TernarySubplot, type TernaryCoordinates } from './subplot.ts';
import { legendAbove, titleRoom } from './titles.ts';

/** What a ternary trace's calc carries. @experimental */
export interface TernaryCalc extends PlanarScatterCalc<TernaryCoordinates> {
  subplot: TernarySubplot | undefined;
}

/** The subplot id of a ternary trace. */
export const ternaryOf = (trace: FullTrace): string => subplotOf(trace, 'ternary');

/** Lay a subplot out, its top title inside the domain when the legend is right above. */
function layOut(fullLayout: FullLayout, id: string, plotArea: ViewportRect): TernarySubplot {
  const top = legendAbove(fullLayout) ? (titleRoom(fullLayout, id).t ?? 0) : 0;
  return new TernarySubplot(fullLayout, id, plotArea, top);
}

export function ternaryCrossTraceLayout(
  entries: readonly DomainTraceEntry<TernaryCalc>[],
  { fullLayout, plotArea }: DomainLayoutContext,
): void {
  const previous = new Map<string, DomainTraceEntry<TernaryCalc>>();
  for (const entry of entries) {
    const id = ternaryOf(entry.trace);
    const before = previous.get(id);
    entry.calc.subplot = before?.calc.subplot ?? layOut(fullLayout, id, plotArea);
    if (entry.trace['fill'] === 'tonext' && before) entry.calc.previous = before;
    else delete entry.calc.previous;
    previous.set(id, entry);
  }
}

/** Subplots without a visible trace, per layout. */
const ALONE = new WeakMap<FullLayout, Map<string, TernarySubplot>>();

/** The subplot `id` its traces are drawn on, or one laid out for the axes alone. */
export function resolveTernary(ctx: ComponentDrawContext, id: string): TernarySubplot {
  for (let i = 0; i < ctx.fullData.length; i++) {
    const trace = ctx.fullData[i]!;
    if (trace.visible !== true || !isTernaryTrace(trace) || ternaryOf(trace) !== id) continue;
    const { subplot } = (ctx.calcdata?.(i) ?? {}) as Partial<TernaryCalc>;
    if (subplot) return subplot;
  }
  let alone = ALONE.get(ctx.fullLayout);
  if (!alone) ALONE.set(ctx.fullLayout, (alone = new Map()));
  let sp = alone.get(id);
  if (!sp) alone.set(id, (sp = layOut(ctx.fullLayout, id, ctx.plotArea)));
  return sp;
}

const FRAMES = new WeakMap<TernarySubplot, CoordinateFrame>();

/** The components of a position on the subplot, following its live view. */
export function ternaryCoordinateFrame(sp: TernarySubplot): CoordinateFrame {
  let frame = FRAMES.get(sp);
  if (!frame) {
    frame = {
      id: sp.id,
      kind: 'ternary',
      dimensions: ['a', 'b', 'c'],
      toCoordinates(x, y, out) {
        const [gx, gy] = sp.toGeometric(x, y);
        if (!sp.inside(gx, gy)) return false;
        const f = sp.fractions(gx, gy);
        out.a = sp.min.a + f.a * sp.span;
        out.b = sp.min.b + f.b * sp.span;
        out.c = sp.min.c + f.c * sp.span;
        return true;
      },
      toContainer({ a, c }, out) {
        const [x, y] = sp.at((a! - sp.min.a) / sp.span, (c! - sp.min.c) / sp.span);
        if (!sp.inside(x, y)) return false;
        out[0] = sp.cx + x;
        out[1] = sp.cy - y;
        return true;
      },
    };
    FRAMES.set(sp, frame);
  }
  return frame;
}
