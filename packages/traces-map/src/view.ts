import type { Primitive, Viewport, ViewportProjector, ViewportRect } from '@mk7s/holochart-render';
import {
  domainRect,
  type Chart,
  type ComponentDrawContext,
  type ComponentModule,
  type ComponentView,
  type ExportPainter,
  type SelectArea,
} from '@mk7s/holochart-runtime';
import { Object3D } from 'three';
import { fitMapLayout, mapIds, readMapLayout, type MapLayout } from './layout.ts';
import type { MapOverlay } from './map-overlay.ts';
import { range } from './range.ts';
import { mapModebarAction, mapModebarButtons } from './modebar.ts';

const WAIT_MS = 4500;
const sameInput = (next: unknown, previous: unknown) =>
  next === previous || JSON.stringify(next) === JSON.stringify(previous);
type MapCamera = Pick<MapLayout, 'center' | 'zoom' | 'bearing' | 'pitch'>;

export interface MapProjector extends ViewportProjector {
  projectGeographic(lon: number, lat: number): [number, number] | undefined;
  /** The zoom of the camera, also while it moves. */
  zoom(): number | undefined;
}

export function projectMapPoint(viewport: Viewport, lon: number, lat: number) {
  return (viewport.projector as MapProjector | undefined)?.projectGeographic?.(lon, lat);
}

/** The hover anchor in chart coordinates for a location inside the map viewport. */
export function visibleMapAnchor(viewport: Viewport, height: number, lon: number, lat: number) {
  const at = projectMapPoint(viewport, lon, lat);
  if (!at) return;
  const [x, y] = at;
  const { rect } = viewport;
  if (x >= 0 && x <= rect.width && y >= 0 && y <= rect.height) {
    return [rect.x + x, height - rect.y - y] as const;
  }
}

class MapSlot {
  #overlay?: MapOverlay;
  #disposed = false;
  #layout: MapLayout;
  #rect: ViewportRect;
  #finish!: () => void;
  #untrusted: boolean;
  readonly ready: Promise<void>;

  constructor(
    chart: Chart,
    id: string,
    viewport: Viewport,
    paper: HTMLElement,
    layout: MapLayout,
    rect: ViewportRect,
    config: ComponentDrawContext['fullConfig'],
    exporting: boolean,
  ) {
    this.#layout = layout;
    this.#rect = rect;
    this.#untrusted = config?.untrusted === true;
    viewport.visible = false;
    this.ready = new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        console.warn(
          '[holochart] MapLibre did not render before the deadline. Check its worker and tile provider.',
        );
        resolve();
      }, WAIT_MS);
      this.#finish = () => {
        clearTimeout(timer);
        resolve();
      };
    });
    void import('./map-overlay.ts')
      .then(({ MapOverlay }) => {
        if (this.#disposed) return;
        this.#overlay = new MapOverlay(
          chart,
          id,
          viewport,
          paper,
          this.#layout,
          this.#rect,
          config,
          exporting,
        );
        return this.#overlay.ready;
      })
      .catch(() => {
        if (!this.#disposed) console.warn('[holochart] Could not load the tile map renderer.');
      })
      .finally(this.#finish);
  }

  follows(layout: MapLayout, untrusted: boolean) {
    return (
      this.#untrusted === untrusted &&
      sameInput(layout.style, this.#layout.style) &&
      sameInput(layout.layers, this.#layout.layers)
    );
  }

  update(layout: MapLayout, rect: ViewportRect) {
    this.#layout = layout;
    this.#rect = rect;
    this.#overlay?.update(layout, rect);
  }

  exportPainters(): ExportPainter[] {
    const rect = this.#rect;
    return [
      {
        rect,
        underlay: true,
        paint: async (g) => {
          g.fillStyle = 'white';
          g.fillRect(rect.x, rect.y, rect.width, rect.height);
          await this.#overlay?.paintExport(g, rect, false);
        },
      },
      { rect, paint: (g) => this.#overlay?.paintExport(g, rect, true) },
    ];
  }

  dispose() {
    this.#disposed = true;
    this.#finish();
    this.#overlay?.dispose();
  }
}

class TileMapView implements ComponentView {
  #overlays = new Map<string, { map: MapSlot; hold: Primitive<unknown> }>();
  #initial = new Map<string, MapCamera>();
  #chart?: Chart;
  #paper?: HTMLElement;
  #paperRect?: Readonly<ViewportRect>;
  #restore?: () => void;
  #rects = new Map<string, Readonly<ViewportRect>>();

  constructor(chart?: Chart) {
    this.#chart = chart;
    if (chart) mapModebarAction.set(chart, (delta) => this.#camera(chart, delta));
  }

  selectArea(x: number, y: number): SelectArea | undefined {
    for (const [id, rect] of this.#rects) {
      if (x >= rect.x && y >= rect.y && x <= rect.x + rect.width && y <= rect.y + rect.height)
        return { id, rect };
    }
    return undefined;
  }

  exportPainters(): ExportPainter[] {
    const rect = this.#paperRect;
    if (!this.#paper || !rect) return [];
    const color = this.#paper.style.backgroundColor;
    return [
      {
        rect,
        underlay: true,
        paint(g) {
          g.fillStyle = color;
          g.fillRect(rect.x, rect.y, rect.width, rect.height);
        },
      },
      ...Array.from(this.#overlays.values()).flatMap(({ map }) => map.exportPainters()),
    ];
  }

  update(ctx: ComponentDrawContext) {
    const { chart } = ctx;
    if (!chart || !ctx.subplotViewport) return;
    const ids = mapIds(ctx.fullData);
    const exporting = ctx.exporting === true;
    this.#rects.clear();
    for (const [id, { map, hold }] of this.#overlays) {
      const shown = ids.includes(id);
      if (!shown) this.#initial.delete(id);
      if (
        !shown ||
        !map.follows(readMapLayout(ctx.fullLayout[id]), ctx.fullConfig?.untrusted === true)
      ) {
        map.dispose();
        ctx.remove(hold);
        this.#overlays.delete(id);
      }
    }
    if (!ids.length) {
      this.#restore?.();
      this.#restore = undefined;
      this.#paper = undefined;
      return;
    }
    const root = chart.three.root;
    const canvas = root.canvas;
    if (!this.#paper) {
      const paper = (this.#paper = chart.element.ownerDocument.createElement('div'));
      if (exporting) {
        // MapLibre measures its container with clientWidth/clientHeight.
        paper.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none';
        (paper.ownerDocument.body ?? paper.ownerDocument.documentElement).append(paper);
      } else {
        paper.style.cssText = 'position:absolute;inset:0;pointer-events:none';
        chart.element.insertBefore(paper, canvas);
      }
      const style = canvas.style;
      const original = { position: style.position, pointerEvents: style.pointerEvents };
      style.position = 'relative';
      this.#restore = () => {
        Object.assign(style, original);
        paper.remove();
      };
    }
    canvas.style.pointerEvents =
      ctx.fullLayout.dragmode === 'select' || ctx.fullLayout.dragmode === 'lasso' ? 'auto' : 'none';
    this.#paper.style.backgroundColor = String(ctx.fullLayout.paper_bgcolor ?? 'transparent');
    if (exporting) this.#paperRect = ctx.overlay.rect;
    root.setBackground(null);
    for (const id of ids) {
      const { domain } = readMapLayout(ctx.fullLayout[id]);
      const rect = domainRect(ctx.plotArea, domain.x, domain.y);
      fitMapLayout(ctx.fullLayout[id], rect);
      const layout = readMapLayout(ctx.fullLayout[id]);
      if (this.#chart && !this.#initial.has(id)) {
        const { center, zoom, bearing, pitch } = layout;
        this.#initial.set(id, { center, zoom, bearing, pitch });
      }
      this.#rects.set(id, rect);
      const viewport = ctx.subplotViewport(id, { kind: '2d', rect, background: null });
      const existing = this.#overlays.get(id);
      if (existing) {
        existing.map.update(layout, rect);
        continue;
      }
      const map = new MapSlot(
        chart,
        id,
        viewport,
        this.#paper,
        layout,
        rect,
        ctx.fullConfig,
        exporting,
      );
      const hold: Primitive<unknown> & { ready: Promise<void> } = {
        object: new Object3D(),
        update: () => {},
        dispose: () => {},
        setTransform: () => {},
        setViewport: () => {},
        ready: map.ready,
      };
      this.#overlays.set(id, { map, hold });
      ctx.add(hold);
    }
  }

  #camera(chart: Chart, delta: number) {
    const edits: Record<string, unknown> = {};
    for (const id of this.#overlays.keys()) {
      if (delta) {
        const { zoom } = readMapLayout(chart.fullLayout?.[id]);
        const nextZoom = range(zoom + delta, 0, 24);
        if (nextZoom !== zoom) edits[`${id}.zoom`] = nextZoom;
      } else {
        const { center, zoom, bearing, pitch } = this.#initial.get(id)!;
        edits[`${id}.center.lon`] = center[0];
        edits[`${id}.center.lat`] = center[1];
        edits[`${id}.zoom`] = zoom;
        edits[`${id}.bearing`] = bearing;
        edits[`${id}.pitch`] = pitch;
      }
    }
    if (Object.keys(edits).length) void chart.relayout(edits, { gui: true }).catch(() => {});
  }

  dispose() {
    if (this.#chart) mapModebarAction.delete(this.#chart);
    for (const { map } of this.#overlays.values()) map.dispose();
    this.#overlays.clear();
    this.#restore?.();
  }
}

export const tileMapComponent: ComponentModule = {
  name: 'tile-map',
  order: -10,
  supplyLayoutDefaults(_layoutIn, layoutOut, ctx) {
    if (!mapIds(ctx.fullData).length) return;
    const groups = layoutOut['_modebarButtons'];
    layoutOut['_modebarButtons'] = Array.isArray(groups)
      ? [...groups, ...mapModebarButtons]
      : mapModebarButtons;
  },
  draw: {
    create: (ctx) => {
      const view = new TileMapView(ctx.exporting ? undefined : ctx.chart);
      view.update(ctx);
      return view;
    },
  },
};
