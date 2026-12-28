import { canonicalColor } from '@mk7s/holochart-core';
import { reserveWebGLContext, type Viewport, type ViewportRect } from '@mk7s/holochart-render';
import type { Chart, ComponentDrawContext } from '@mk7s/holochart-runtime';
import { Matrix4, PerspectiveCamera } from 'three';
import { latitude, mercator, type MapLayout } from './layout.ts';
import { notifyMapFrame } from './map-frame.ts';
import { resolveMapStyle } from './map-style.ts';
import type { MapProjector } from './view.ts';

// Keep optional peer references out of the bundled public declarations.
type CustomLayerInterface = import('maplibre-gl').CustomLayerInterface;
type LibreMap = import('maplibre-gl').Map;
type StyleSpecification = import('maplibre-gl').StyleSpecification;

const cameraKeys = (layout: MapLayout) => ({
  center: layout.center,
  zoom: layout.zoom,
  bearing: layout.bearing,
  pitch: layout.pitch,
});

export class MapOverlay {
  #map: LibreMap | undefined;
  #disposed = false;
  #camera = new PerspectiveCamera();
  #viewport: Viewport;
  #id: string;
  #untrusted: boolean;
  #chart: Chart;
  #layout: MapLayout;
  #release?: () => void;
  #resolve!: () => void;
  #warned = new Set<string>();
  #applying = false;
  #hasCamera = false;
  #probeId = '__holochart_camera_probe__';
  #element: HTMLDivElement;
  #matrix = new Matrix4();
  readonly ready = new Promise<void>((resolve) => {
    this.#resolve = resolve;
  });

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
    this.#chart = chart;
    this.#id = id;
    this.#untrusted = config?.untrusted === true;
    this.#viewport = viewport;
    this.#layout = layout;
    this.#element = paper.ownerDocument.createElement('div');
    this.#element.style.cssText =
      'position:absolute;overflow:hidden;pointer-events:auto;background:white';
    paper.append(this.#element);
    this.#place(rect);
    this.#camera.updateMatrixWorld();
    const projector: MapProjector = {
      camera: this.#camera,
      projectGeographic: (lon, lat) => this.project(lon, lat),
      zoom: () => this.#map?.getZoom(),
      layout: () => undefined,
      project: (x, y) => {
        const lon = x * 360 - 180;
        return this.project(lon, latitude(y)) ?? [NaN, NaN];
      },
      unproject: (x, y) => {
        const point = this.#map?.unproject([x, y]);
        return point ? mercator(point.lng, point.lat) : [NaN, NaN];
      },
    };
    viewport.projector = projector;
    viewport.visible = false;
    void this.#open(config, exporting).catch(() => {
      if (this.#disposed) return;
      this.#warn(
        'MapLibre could not start. Check WebGL2, the context budget, and the maplibre-gl peer.',
      );
      this.dispose();
    });
  }

  async #open(config: ComponentDrawContext['fullConfig'], exporting: boolean) {
    const base = this.#chart.element.ownerDocument.baseURI;
    const { style, warning, attribution, transformRequest } = resolveMapStyle(
      this.#layout.style,
      this.#untrusted,
      base,
    );
    const { layers } = this.#layout;
    const [mod, layoutLayers] = await Promise.all([
      import('maplibre-gl').catch(() => undefined),
      Array.isArray(layers) && layers.length ? import('./layers.ts') : undefined,
    ]);
    if (this.#disposed) return;
    if (!mod) {
      this.#warn('Install the optional maplibre-gl peer to render tile maps.');
      this.dispose();
      return;
    }
    if (warning) this.#warn(warning);
    this.#release = reserveWebGLContext('map');
    const map = (this.#map = new mod.Map({
      container: this.#element,
      ...cameraKeys(this.#layout),
      maxBounds: this.#layout.bounds,
      maxPitch: 85,
      maxZoom: 24,
      renderWorldCopies: false,
      interactive: config?.staticPlot !== true,
      ...(exporting ? { pixelRatio: this.#chart.three.root.pixelRatio } : {}),
      attributionControl: { compact: false, customAttribution: attribution },
      transformRequest,
      fadeDuration: 0,
      // Commit the same projection for inline styles and URLs below.
      style: { version: 8, sources: {}, layers: [] },
    }));
    layoutLayers?.addMarkerFallback(map);
    const projection = (
      _previous: StyleSpecification | undefined,
      next: StyleSpecification,
    ): StyleSpecification => ({
      ...(layoutLayers?.mapLayers(next, layers, base, this.#untrusted, canonicalColor) ?? next),
      projection: { type: 'mercator' },
      terrain: undefined,
    });
    map.setStyle(style, { diff: false, transformStyle: projection });
    const addProbe = () => {
      const probe: CustomLayerInterface = {
        id: this.#probeId,
        type: 'custom',
        renderingMode: '2d',
        render: (_gl, args) => {
          this.#matrix.fromArray(args.defaultProjectionData.mainMatrix);
          this.#hasCamera = true;
        },
      };
      map.addLayer(probe);
    };
    map.on('style.load', () => {
      this.#hasCamera = false;
      while (map.getLayer(this.#probeId)) this.#probeId += '_';
      addProbe();
    });
    map.on('webglcontextrestored', () => {
      this.#hasCamera = false;
      if (!map.getLayer(this.#probeId)) addProbe();
    });
    map.on('render', () => {
      if (!this.#hasCamera || this.#disposed) return;
      this.#camera.projectionMatrix.copy(this.#matrix);
      this.#camera.projectionMatrixInverse.copy(this.#matrix).invert();
      this.#viewport.visible = true;
      notifyMapFrame(this.#viewport);
      this.#chart.three.root.renderNow();
    });
    map.once('idle', () => this.#resolve());
    map.on('error', () => this.#warn('A map style or tile could not be loaded.'));
    map.on('mousemove', ({ originalEvent }) => {
      if (map.isMoving()) return;
      const canvas = this.#chart.three.root.canvas;
      canvas.dispatchEvent(
        new PointerEvent('pointermove', {
          pointerType: 'mouse',
          clientX: originalEvent.clientX,
          clientY: originalEvent.clientY,
        }),
      );
    });
    map.on('mouseout', () => this.#chart.unhover());
    map.on('move', () => {
      if (!this.#applying) this.#chart.emit('relayouting', this.#cameraUpdate());
    });
    map.on('moveend', () => {
      if (!this.#applying)
        void this.#chart.relayout(this.#cameraUpdate(), { gui: true }).catch(() => {});
    });
  }

  #cameraUpdate() {
    const map = this.#map!;
    const id = this.#id;
    const center = map.getCenter().wrap();
    return {
      [`${id}.center.lon`]: center.lng,
      [`${id}.center.lat`]: center.lat,
      [`${id}.zoom`]: map.getZoom(),
      [`${id}.bearing`]: map.getBearing(),
      [`${id}.pitch`]: map.getPitch(),
    };
  }

  #warn(message: string) {
    if (this.#warned.has(message)) return;
    this.#warned.add(message);
    console.warn('[holochart] ' + message);
  }

  #place(rect: ViewportRect) {
    const { x, y, width, height } = rect;
    const size = this.#element.style;
    const resized = size.width !== width + 'px' || size.height !== height + 'px';
    Object.assign(size, {
      left: x + 'px',
      top: y + 'px',
      width: width + 'px',
      height: height + 'px',
    });
    if (resized) this.#map?.resize();
  }

  update(layout: MapLayout, rect: ViewportRect) {
    if (this.#disposed) return;
    const map = this.#map;
    const { center, zoom, bearing, pitch } = layout;
    const previous = this.#layout;
    this.#layout = layout;
    this.#applying = true; // A programmatic relayout must never feed back as another user relayout.
    try {
      this.#place(rect);
      if (!map) return;
      if (JSON.stringify(layout.bounds) !== JSON.stringify(previous.bounds))
        map.setMaxBounds(layout.bounds ?? null);
      if (
        center[0] !== previous.center[0] ||
        center[1] !== previous.center[1] ||
        zoom !== previous.zoom ||
        bearing !== previous.bearing ||
        pitch !== previous.pitch
      ) {
        const current = map.getCenter().wrap();
        if (
          Math.abs(current.lng - center[0]) > 1e-9 ||
          Math.abs(current.lat - center[1]) > 1e-9 ||
          map.getZoom() !== zoom ||
          map.getBearing() !== bearing ||
          map.getPitch() !== pitch
        )
          map.jumpTo({ center, zoom, bearing, pitch });
      }
    } finally {
      this.#applying = false;
    }
  }

  async paintExport(g: CanvasRenderingContext2D, rect: ViewportRect, attribution: boolean) {
    const map = this.#map;
    if (!map || this.#disposed) return;
    if (!attribution) {
      // Read the MapLibre buffer in the same task as its synchronous redraw.
      map.redraw();
      g.drawImage(map.getCanvas(), rect.x, rect.y, rect.width, rect.height);
      return;
    }
    const { paintAttribution } = await import('./map-export.ts');
    if (!this.#disposed) paintAttribution(g, rect, this.#element);
  }

  project(lon: number, lat: number): [number, number] | undefined {
    const point = this.#map?.project([lon, lat]);
    return point && [point.x, point.y];
  }

  dispose() {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#resolve();
    this.#viewport.projector = undefined;
    this.#viewport.visible = false;
    try {
      this.#map?.remove();
    } finally {
      this.#release?.();
      this.#element.remove();
    }
  }
}
