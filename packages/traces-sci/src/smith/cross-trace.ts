/**
 * The Smith traces' `crossTraceLayout` (CHART-11): once per layout pass it lays out each subplot
 * for its traces and links `fill: 'tonext'` traces to the previous trace on their subplot.
 */
import type { FullLayout, FullTrace } from '@mk7s/holochart-core';
import type {
  ComponentDrawContext,
  CoordinateFrame,
  DomainLayoutContext,
  DomainTraceEntry,
} from '@mk7s/holochart-runtime';
import { subplotOf } from '../polar/layout-defaults.ts';
import type { PlanarScatterCalc } from '../polar/planar.ts';
import { isSmithTrace } from './layout-defaults.ts';
import { SmithSubplot, type SmithCoordinates } from './subplot.ts';

/**
 * What a Smith trace's calc carries.
 *
 * @experimental
 * @example
 * ```ts
 * const impedance = (calc: SmithCalc, i: number) => [calc.coords.real[i], calc.coords.imag[i]];
 * ```
 */
export interface SmithCalc extends PlanarScatterCalc<SmithCoordinates> {
  subplot: SmithSubplot | undefined;
}

/** The subplot id of a Smith trace. */
const smithOf = (trace: FullTrace): string => subplotOf(trace, 'smith');

export function smithCrossTraceLayout(
  entries: readonly DomainTraceEntry<SmithCalc>[],
  { fullLayout, plotArea }: DomainLayoutContext,
): void {
  const previous = new Map<string, DomainTraceEntry<SmithCalc>>();
  for (const entry of entries) {
    const id = smithOf(entry.trace);
    const before = previous.get(id);
    entry.calc.subplot = before?.calc.subplot ?? new SmithSubplot(fullLayout, id, plotArea);
    if (entry.trace['fill'] === 'tonext' && before) entry.calc.previous = before;
    else delete entry.calc.previous;
    previous.set(id, entry);
  }
}

/** Subplots without a visible trace, per layout. */
const ALONE = new WeakMap<FullLayout, Map<string, SmithSubplot>>();

/** The subplot `id` its traces are drawn on, or one laid out for the axes alone. */
export function resolveSmith(ctx: ComponentDrawContext, id: string): SmithSubplot {
  for (let i = 0; i < ctx.fullData.length; i++) {
    const trace = ctx.fullData[i]!;
    if (trace.visible !== true || !isSmithTrace(trace) || smithOf(trace) !== id) continue;
    const { subplot } = (ctx.calcdata?.(i) ?? {}) as Partial<SmithCalc>;
    if (subplot) return subplot;
  }
  let alone = ALONE.get(ctx.fullLayout);
  if (!alone) ALONE.set(ctx.fullLayout, (alone = new Map()));
  let sp = alone.get(id);
  if (!sp) alone.set(id, (sp = new SmithSubplot(ctx.fullLayout, id, ctx.plotArea)));
  return sp;
}

const FRAMES = new WeakMap<SmithSubplot, CoordinateFrame>();

/** The impedance of a position on the subplot. */
export function smithCoordinateFrame(sp: SmithSubplot): CoordinateFrame {
  let frame = FRAMES.get(sp);
  if (!frame) {
    frame = {
      id: sp.id,
      kind: 'smith',
      dimensions: ['real', 'imag'],
      toCoordinates(x, y, out) {
        const gx = x - sp.cx;
        const gy = sp.cy - y;
        if (!sp.inside(gx, gy)) return false;
        Object.assign(out, sp.impedance(gx, gy));
        return true;
      },
      toContainer({ real, imag }, out) {
        const [x, y] = sp.at(real!, imag!);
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
