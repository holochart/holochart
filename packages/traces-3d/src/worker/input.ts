import { type FullTrace, type ScaleOptions } from '@mk7s/holochart-core';
import type { CalcContext } from '@mk7s/holochart-runtime';

export type IsoAxis = 'x' | 'y' | 'z';
export interface FieldInput {
  readonly trace: Readonly<Record<string, unknown>>;
  readonly axes: Readonly<Record<IsoAxis, ScaleOptions>>;
}
export interface IsoInput extends FieldInput {
  readonly extract: boolean;
}
export interface IsoEnvelope {
  readonly kind: 'prepared-iso';
  readonly source: IsoInput;
  readonly prepared: IsoInput | undefined;
}

/** Source data stays on the page; the client prepares private transferable copies in slices. */
export function fieldAxes(trace: FullTrace, ctx: CalcContext): FieldInput['axes'] {
  const scene = ctx.fullLayout[String(trace['scene'] ?? 'scene')] as
    Record<string, Record<string, unknown>> | undefined;
  const axes = Object.fromEntries(
    ['x', 'y', 'z'].map((key) => {
      const axis = scene?.[`${key}axis`] ?? {};
      return [
        key,
        {
          type: axis['type'] === '-' ? 'linear' : (axis['type'] ?? 'linear'),
          ...(Array.isArray(axis['_categories']) ? { categories: axis['_categories'] } : {}),
        },
      ];
    }),
  ) as unknown as FieldInput['axes'];
  return axes;
}

export function isoInput(trace: FullTrace, ctx: CalcContext, extract: boolean): IsoInput {
  const axes = fieldAxes(trace, ctx);
  const data = Object.fromEntries(
    [
      'x',
      'y',
      'z',
      'value',
      'isomin',
      'isomax',
      'surface',
      'caps',
      'slices',
      'spaceframe',
      'flatshading',
      'lighting',
    ].map((key) => [key, trace[key]]),
  );
  return { trace: data, axes, extract };
}

export interface StreamEnvelope {
  readonly kind: 'prepared-streamtube';
  readonly source: FieldInput;
  readonly prepared: FieldInput | undefined;
}
export function streamInput(trace: FullTrace, ctx: CalcContext): FieldInput {
  const data = Object.fromEntries(
    ['x', 'y', 'z', 'u', 'v', 'w', 'starts', 'maxdisplayed', 'sizeref'].map((key) => [
      key,
      trace[key],
    ]),
  );
  return { trace: data, axes: fieldAxes(trace, ctx) };
}
