// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { attr } from '@mk7s/holochart-core';
import type {
  ComponentModule,
  CoordinateFrame,
  FrameCoordinates,
  TraceModule,
} from '../contracts.ts';
import { coordinateSelectionContains } from './coordinate-frame.ts';
import { setup } from '../__testing__/fakes.ts';
import {
  installInteractionHarness,
  useSetup,
  chart,
  drag,
  fire,
  frame as step,
  record,
} from '../__testing__/interaction.ts';

installInteractionHarness();
const AREA = { x: 100, y: 50, width: 200, height: 200 };
const frames = new Map<string, CoordinateFrame>();
function triangle(id: string): CoordinateFrame {
  let value = frames.get(id);
  if (!value) {
    value = {
      id,
      kind: 'test-triangle',
      dimensions: ['a', 'b', 'c'],
      toCoordinates(x, y, out) {
        const a = (x - AREA.x) / AREA.width,
          b = (y - AREA.y) / AREA.height;
        if (a < 0 || b < 0 || a + b > 1) return false;
        out.a = a;
        out.b = b;
        out.c = 1 - a - b;
        return true;
      },
      toContainer(point, out) {
        if (!(point.a! >= 0 && point.b! >= 0 && point.c! >= 0)) return false;
        out[0] = AREA.x + point.a! * AREA.width;
        out[1] = AREA.y + point.b! * AREA.height;
        return true;
      },
    };
    frames.set(id, value);
  }
  return value;
}
const trace: TraceModule<FrameCoordinates[]> = {
  type: 'frame-points',
  categories: ['showLegend'],
  schema: attr.object({
    points: attr.dataArray({ editType: 'calc' }),
    panel: attr.string({ dflt: 'triangle', editType: 'calc' }),
  }),
  meta: { description: 'Test plugin with three coordinates and an unknown subplot attribute.' },
  supplyDefaults(_input, _out, ctx) {
    ctx.coerce('points');
    ctx.coerce('panel');
  },
  subplotDomain: () => ({ x: [0, 1], y: [0, 1] }),
  calc: (full) => full.points as FrameCoordinates[],
  coordinateFrame: (_calc, full) => triangle(String(full.panel)),
  hoverPoints(calc, full, query, ctx) {
    expect(query.frame).toBe(triangle(String(full.panel)));
    if (query.coordinates) expect(Object.keys(query.coordinates)).toEqual(['a', 'b', 'c']);
    const output: [number, number] = [0, 0];
    return calc.flatMap((point, index) => {
      query.frame!.toContainer(point, output);
      const distance = Math.hypot(output[0] - query.cx!, output[1] - query.cy!);
      return distance <= query.distance
        ? [
            {
              pointIndex: index,
              distance,
              px: output[0],
              py: ctx.height! - output[1],
              fields: point,
              hoverText: `a=${point.a}`,
            },
          ]
        : [];
    });
  },
  selectPoints(calc, _full, query) {
    expect(query.frame?.kind).toBe('test-triangle');
    const out: [number, number] = [0, 0];
    return calc.flatMap((point, index) =>
      coordinateSelectionContains(query, point, out) ? [index] : [],
    );
  },
  eventData: (calc, _full, index) => calc[index]!,
};
const component: ComponentModule = {
  name: 'triangle-area',
  draw: {
    create: () => ({
      update: () => undefined,
      selectArea: (x, y) =>
        x >= 100 && x <= 300 && y >= 50 && y <= 250
          ? { id: 'triangle', rect: AREA, coordinateFrame: triangle('triangle') }
          : undefined,
    }),
  },
};
async function create(mode: string) {
  const t = setup({ width: 640, height: 400, components: [component] });
  t.registry.register(trace);
  useSetup(t);
  return chart(
    [
      {
        type: 'frame-points',
        points: [
          { a: 0.25, b: 0.25, c: 0.5 },
          { a: 0.6, b: 0.1, c: 0.3 },
        ],
      },
      { type: 'frame-points', panel: 'other-triangle', points: [{ a: 0.25, b: 0.25, c: 0.5 }] },
    ],
    { dragmode: mode },
    {},
    t,
  );
}

describe('subplot-defined frames through the interaction pipeline', () => {
  it('carries named hover coordinates without a runtime-specific family branch', async () => {
    const c = await create('select');
    const events = record(c, 'hover');
    fire(c, 'pointermove', 150, 100);
    step();
    expect(events.at(-1)?.payload).toMatchObject({ points: [{ a: 0.25, b: 0.25, c: 0.5 }] });
  });
  it('still offers screen-space hover when the pointer has no inverse coordinates', async () => {
    const c = await create('select');
    const mapping = triangle('triangle');
    const original = mapping.toCoordinates;
    mapping.toCoordinates = () => false;
    try {
      const events = record(c, 'hover');
      fire(c, 'pointermove', 150, 100);
      step();
      expect(events.at(-1)?.payload).toMatchObject({ points: [{ a: 0.25, b: 0.25, c: 0.5 }] });
    } finally {
      mapping.toCoordinates = original;
    }
  });
  it('routes box selection by frame id instead of a hard-coded trace attribute', async () => {
    const c = await create('select');
    const events = record(c, 'selected');
    await drag(c, [140, 90], [170, 120]);
    expect(events.at(-1)?.payload).toMatchObject({
      points: [{ curveNumber: 0, pointNumber: 0, a: 0.25 }],
    });
    expect(c.fullData[0]?.selectedpoints).toEqual([0]);
    expect(c.fullData[1]?.selectedpoints ?? null).toBeNull();
  });
  it('retains a screen lasso for a three-dimensional coordinate tuple', async () => {
    const c = await create('lasso');
    const events = record(c, 'selected');
    fire(c, 'pointerdown', 140, 90);
    fire(c, 'pointermove', 170, 90);
    step();
    fire(c, 'pointermove', 170, 120);
    step();
    fire(c, 'pointermove', 140, 120);
    step();
    fire(c, 'pointerup', 140, 90);
    step();
    expect(events.at(-1)?.payload).toMatchObject({ points: [{ curveNumber: 0, pointNumber: 0 }] });
  });
});
