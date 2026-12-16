/**
 * Accessibility of the 3D traces that loads on first use (backlog S2.14, `SyncTraceModule.a11y`,
 * `a11y-loader.ts`):
 *
 * - View keys of every 3D trace's scene: Shift + arrows orbit the camera in steps of 15° (← / →
 *   around the scene, ↑ / ↓ over it; free orbit with `dragmode: 'orbit'`, else a turntable), `+` /
 *   `-` move it in and out, `0` resets it to the first drawn view, each committed like a drag (a
 *   GUI relayout of `scene.camera`).
 * - Keyboard stops of 3D traces: points, bars, cones, surface samples, mesh vertices or triangles,
 *   streamline starts and scalar-field depth samples, labelled like hover.
 * - Descriptions of every 3D trace (`scatter3d`, `surface`, `bar3d`, `cone`, `streamtube`,
 *   `isosurface`, `volume`, `mesh3d`): what is drawn and the box it spans, formatted like the
 *   scene's axes (the traces show the generic line until this code is there).
 *
 * This file imports types only: the loaders hand over the functions it needs, so the chunk shares
 * no module with the package (an app's bundler adds no shared chunk for it).
 */
import type { FullLayout, FullTrace } from '@mk7s/holochart-core';
import type {
  accessibleText,
  countText,
  DescribeContext,
  formatPlainNumber,
  HoverContext,
  HoverPoint,
  KeyboardStops,
  TraceA11y,
  TraceA11yParts,
  TraceDescription,
  traceNameText,
} from '@mk7s/holochart-runtime';
import type { Bar3dCalc } from './bar3d/calc.ts';
import type { bar3dHoverPoint } from './bar3d/hover.ts';
import type { ConeCalc } from './cone/calc.ts';
import type { coneHoverPoint } from './cone/hover.ts';
import type { IsoCalc } from './isosurface/calc.ts';
import type { isoMeshHoverItems } from './isosurface/hover.ts';
import type { Mesh3dCalc } from './mesh3d/calc.ts';
import type { meshHoverItems } from './mesh3d/hover.ts';
import type { Scatter3dCalc } from './scatter3d/calc.ts';
import type { scatter3dHoverPoint } from './scatter3d/index.ts';
import type { sceneExtent } from './scene/axes.ts';
import type { sceneCameraPayload } from './scene/camera.ts';
import type { applyMotion, Motion } from './scene/controls.ts';
import type { sceneAxisHoverText, ScenePicks } from './scene/hover.ts';
import type { SceneCalc } from './scene/layout.ts';
import type { sceneFor, Scene3D } from './scene/scene.ts';
import type { StreamtubeCalc } from './streamtube/calc.ts';
import type { streamtubeHoverItems } from './streamtube/hover.ts';
import type { SurfaceCalc } from './surface/calc.ts';
import type { surfaceHasPoint, surfaceHoverPoint } from './surface/hover.ts';
import type { volumeHoverItems } from './volume/raymarch-hover.ts';

/** The orbit step of Shift + arrow, radians. */
export const ORBIT_STEP = Math.PI / 12;
/** The dolly step of `+` / `-`: the log of the eye distance factor. */
export const ZOOM_STEP = 0.25;

const STILL: Motion = { rx: 0, ry: 0, px: 0, py: 0, zoom: 0 };
const MOVES: Readonly<Record<string, Partial<Motion>>> = {
  zoomIn: { zoom: -ZOOM_STEP },
  zoomOut: { zoom: ZOOM_STEP },
  // The camera goes where the arrow points: the scene turns the other way.
  panLeft: { rx: ORBIT_STEP },
  panRight: { rx: -ORBIT_STEP },
  panUp: { ry: ORBIT_STEP },
  panDown: { ry: -ORBIT_STEP },
};

/** What the scene parts need of the package and the runtime (see `a11y-loader.ts`). */
export type SceneKit = readonly [
  scene: typeof sceneFor,
  axisText: typeof sceneAxisHoverText,
  payload: typeof sceneCameraPayload,
  move: typeof applyMotion,
  plain: typeof accessibleText,
  count: typeof countText,
  number: typeof formatPlainNumber,
  nameOf: typeof traceNameText,
  extentOf: typeof sceneExtent,
];

/**
 * The parts of every 3D trace: the view keys of its scene, and its description.
 */
export const scene = (...kit: SceneKit): TraceA11yParts => {
  const [sceneOf, axisText, payload, move, plain, count, number, nameOf, extentOf] = kit;
  const view: TraceA11y = {
    keyboardView(trace, ctx, action) {
      const s = sceneOf(ctx.fullLayout, trace);
      if (!s) return undefined;
      const id = s.id;
      const ratio = (a: readonly number[], k: number): Record<string, unknown> => ({
        [`${id}.aspectratio`]: { x: a[0]! * k, y: a[1]! * k, z: a[2]! * k },
      });
      if (action === 'reset') {
        const { camera, aspect, aspectmode } = s.initial;
        return {
          [`${id}.camera`]: payload(camera, s.projection),
          ...ratio(aspect, 1),
          [`${id}.aspectmode`]: aspectmode,
        };
      }
      const step = MOVES[action];
      if (!step) return undefined;
      const full = ctx.fullLayout[id] as Record<string, unknown> | undefined;
      const next = move(
        s,
        { ...STILL, ...step },
        full?.['dragmode'] === 'orbit' ? 'orbit' : 'turntable',
        s.projection,
        s.viewport.rect.height,
      );
      // An orthographic view zooms by its aspect ratio (as its drags do).
      const zoom = next.orthoZoom / s.orthoZoom;
      return {
        [`${id}.camera`]: payload(next.camera, s.projection),
        ...(zoom === 1 ? {} : { ...ratio(s.layout.aspect, zoom), [`${id}.aspectmode`]: 'manual' }),
      };
    },
  };
  const range = (lo: number, hi: number): string => `${number(lo)}–${number(hi)}`;
  /**
   * `describe()` of a 3D trace: "Cone plot 'Wind': 120 cones; x 0–5; y 0–5; z 0–2; vector lengths
   * 0.1–3.2." — `parts` gives what is drawn first, then what follows the axis spans.
   */
  const describe = <C extends SceneCalc>(
    kind: string,
    title: string,
    parts: (calc: C, text: (axis: number, l: number) => string) => string[],
    /** The box the trace spans; default: what it gives the scene's autorange. */
    box: (calc: C) => SceneCalc['sceneExtremes'] = (calc) => calc.sceneExtremes,
  ): TraceA11y => ({
    ...view,
    describe({ trace, calc, index, fullLayout }: DescribeContext<C>): TraceDescription {
      const axes = sceneOf(fullLayout, trace)?.layout.axes;
      const text = (a: number, l: number): string => (axes?.[a] ? axisText(axes[a], l) : number(l));
      const [head, ...rest] = parts(calc, text);
      const bounds = box(calc);
      const spans = (['x', 'y', 'z'] as const).flatMap((letter, a) => {
        const e = bounds[letter];
        return e ? `${letter} ${text(a, e[0])}–${text(a, e[1])}` : [];
      });
      const summary = [`${title} '${nameOf(trace['name'], index)}': ${head}`, ...spans, ...rest];
      return { kind, summary: `${plain(summary.join('; '))}.` };
    },
  });
  /** An isosurface's or a volume's grid and values. */
  const iso = ({ grid, isomin, isomax }: IsoCalc): string[] =>
    grid.len > 0
      ? [
          `${grid.xs.length} × ${grid.ys.length} × ${grid.zs.length} grid`,
          `values ${range(grid.valueMin, grid.valueMax)}, drawn from ${range(isomin, isomax)}`,
        ]
      : ['no data'];
  const extent = (values: ArrayLike<number>): [number, number] | undefined => {
    const bounds = extentOf(values);
    return bounds && bounds[1] - bounds[0] < Infinity ? bounds : undefined;
  };
  return {
    // Trace modules of other packages built on the scene: its view keys.
    '*': view,
    // The points themselves, without their error bars.
    scatter3d: describe<Scatter3dCalc>(
      '3D scatter',
      '3D scatter',
      (calc) => [count(calc.length, 'point')],
      (calc) => {
        const [x, y, z] = [extent(calc.x), extent(calc.y), extent(calc.z)];
        return { x, y, z };
      },
    ),
    surface: describe<SurfaceCalc>('3D surface', 'Surface', ({ grid: g }, text) => {
      if (!g) return ['no data'];
      let best = -1;
      for (let k = 0; k < g.z.length; k++) {
        if (Number.isFinite(g.z[k]) && (best < 0 || g.z[k]! > g.z[best]!)) best = k;
      }
      const i = best % g.nx;
      const details = [`${g.nx} × ${g.ny} grid`];
      if (best >= 0)
        details.push(
          `highest at x ${text(0, g.x[g.xMatrix ? best : i]!)}, y ${text(1, g.y[g.yMatrix ? best : (best - i) / g.nx]!)}`,
        );
      return details;
    }),
    bar3d: describe<Bar3dCalc>('3D bar', '3D bars', (calc, text) => {
      let n = 0;
      let top = -1;
      for (let i = 0; i < calc.count; i++) {
        if (!Number.isFinite(calc.x[i]! + calc.y[i]! + calc.value[i]!)) continue;
        n++;
        if (top < 0 || calc.value[i]! > calc.value[top]!) top = i;
      }
      const details = [count(n, 'bar')];
      if (top >= 0)
        details.push(
          `tallest ${number(calc.value[top]!)} at x ${text(0, calc.x[top]!)}, y ${text(1, calc.y[top]!)}`,
        );
      return details;
    }),
    cone: describe<ConeCalc>('cone', 'Cone plot', (calc) => [
      count(calc.count, 'cone'),
      `vector lengths ${range(calc.normMin, calc.normMax)}`,
    ]),
    streamtube: describe<StreamtubeCalc>('streamtube', 'Streamtubes', (calc) => [
      count(Math.max(0, calc.streams.offsets.length - 1), 'tube'),
      `speeds ${range(calc.normMin, calc.normMax)}`,
    ]),
    isosurface: describe<IsoCalc>('isosurface', 'Isosurface', iso),
    volume: describe<IsoCalc>('volume', 'Volume', iso),
    mesh3d: describe<Mesh3dCalc>('3D mesh', '3D mesh', (calc) => [
      `${count(calc.count, 'vertex', 'vertices')}, ${count(calc.triangles.length / 3, 'triangle')}`,
    ]),
  };
};

/** Visit drawable data in order and project each selected item through the current scene. */
function sceneStops(
  scene: Scene3D,
  height: number,
  count: number,
  valid: (index: number) => boolean,
  point: (pick: ScenePicks, index: number) => HoverPoint | undefined,
): KeyboardStops {
  const order: number[] = [];
  for (let i = 0; i < count; i++) if (valid(i)) order.push(i);
  // The anchor uses overlay coordinates, so the projected point is measured from the bottom.
  const pick: ScenePicks = {
    scene,
    hits: [],
    query: { px: 0, py: height, xl: 0, yl: height, mode: 'closest', distance: 0 },
  };
  return {
    length: order.length,
    at(k) {
      const i = order[k];
      return i === undefined ? undefined : point(pick, i);
    },
  };
}

type SceneItems = readonly [
  count: number,
  valid: (index: number) => boolean,
  point: (pick: ScenePicks, index: number) => HoverPoint | undefined,
];

/** Add keyboard stops to a trace's scene and description. */
function sceneKeyboardParts<Calc>(
  name: string,
  kit: SceneKit,
  items: (calc: Calc, trace: FullTrace, fullLayout: FullLayout) => SceneItems,
): TraceA11yParts {
  return {
    [name]: {
      ...scene(...kit)[name],
      keyboardPoints(
        calc: Calc,
        trace: FullTrace,
        { fullLayout, height = 0 }: HoverContext,
      ): KeyboardStops | undefined {
        const s = kit[0](fullLayout, trace);
        return s && sceneStops(s, height, ...items(calc, trace, fullLayout));
      },
    },
  };
}

function sceneItemParts<Calc>(
  name: string,
  kit: SceneKit,
  point: (
    pick: ScenePicks,
    calc: Calc,
    trace: FullTrace,
    index: number,
    layout: FullLayout,
  ) => HoverPoint | undefined,
  count: (calc: Calc) => number,
  valid: (calc: Calc, index: number) => boolean,
): TraceA11yParts {
  return sceneKeyboardParts(name, kit, (calc: Calc, trace, fullLayout) => [
    count(calc),
    (i) => valid(calc, i),
    (pick, i) => point(pick, calc, trace, i, fullLayout),
  ]);
}

/** The scene and keyboard stops of `scatter3d`. */
export const scatter3d = (point: typeof scatter3dHoverPoint, ...kit: SceneKit): TraceA11yParts =>
  sceneItemParts(
    'scatter3d',
    kit,
    point,
    (calc) => calc.length,
    (calc, i) => Number.isFinite(calc.x[i]! + calc.y[i]! + calc.z[i]!),
  );

/** The scene and keyboard stops of `bar3d`. */
export const bar3d = (point: typeof bar3dHoverPoint, ...kit: SceneKit): TraceA11yParts =>
  sceneItemParts(
    'bar3d',
    kit,
    point,
    (calc) => calc.count,
    (calc, i) =>
      Number.isFinite(calc.x[i]!) &&
      Number.isFinite(calc.y[i]!) &&
      Number.isFinite(calc.value[i]!) &&
      Number.isFinite(Math.max(calc.bottomL[i]!, calc.topL[i]!)),
  );

/** The scene and keyboard stops of `cone`. */
export const cone = (point: typeof coneHoverPoint, ...kit: SceneKit): TraceA11yParts =>
  sceneItemParts(
    'cone',
    kit,
    point,
    (calc) => calc.count,
    (calc, i) =>
      Number.isFinite(calc.x[i]!) &&
      Number.isFinite(calc.y[i]!) &&
      Number.isFinite(calc.z[i]!) &&
      Number.isFinite(calc.norm[i]!) &&
      calc.norm[i]! > 0,
  );

/** The scene and keyboard stops of `surface`. */
export const surface = (
  point: typeof surfaceHoverPoint,
  valid: typeof surfaceHasPoint,
  ...kit: SceneKit
): TraceA11yParts =>
  sceneItemParts('surface', kit, point, (calc) => calc.grid?.z.length ?? 0, valid);

interface RegionItems {
  mesh3d: typeof meshHoverItems;
  streamtube: typeof streamtubeHoverItems;
  isosurface: typeof isoMeshHoverItems;
  volume: typeof volumeHoverItems;
}

/** The scene and keyboard stops of traces that provide their own selectable regions. */
export const sceneRegions = <Kind extends keyof RegionItems>(
  name: Kind,
  items: RegionItems[Kind],
  ...kit: SceneKit
): TraceA11yParts => sceneKeyboardParts<never>(name, kit, items);
