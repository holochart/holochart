import { isArrayLike, toRGBA } from '@mk7s/holochart-core';
import {
  TextPrimitive,
  type PrimitiveContext,
  type TextLabel,
  type TextStyle,
  type Viewport,
} from '@mk7s/holochart-render';
import { Matrix4 } from 'three';
import { mapLabelText } from './map-text.ts';
import type { MapScatterDetailsInput } from './map-scatter-details.ts';
import { projectMapPoint } from './view.ts';

const labelUpdates = new WeakMap<Viewport, Set<() => void>>();

function beforeLabels(viewport: Viewport, place: () => void): () => void {
  let callbacks = labelUpdates.get(viewport);
  if (!callbacks) {
    const updates = new Set<() => void>();
    const previous = viewport.scene.onBeforeRender;
    viewport.scene.onBeforeRender = (...args) => {
      previous.apply(viewport.scene, args);
      for (const update of updates) update();
    };
    callbacks = updates;
    labelUpdates.set(viewport, callbacks);
  }
  callbacks.add(place);
  return () => callbacks.delete(place);
}

export interface PlacedLabels {
  readonly style: TextStyle;
  readonly labels: readonly { lon: number; lat: number; label: TextLabel }[];
}

/** Text in the trace's `textfont`, on its anchor point unless the anchors say otherwise. */
export function labelStyle(
  { ctx, opacity }: MapScatterDetailsInput,
  position = 'middle center',
): TextStyle {
  const font = ctx.trace['textfont'] as (TextStyle['font'] & { color?: string }) | undefined;
  const [r, g, b, a] = toRGBA(font?.color ?? '') ?? [0, 0, 0, 1];
  const [vertical, horizontal] = position.split(' ');
  return {
    font,
    color: [r, g, b, a * opacity],
    anchorX: horizontal === 'left' ? 'right' : horizontal === 'right' ? 'left' : 'center',
    anchorY: vertical === 'top' ? 'bottom' : vertical === 'bottom' ? 'top' : 'middle',
  };
}

/** The labels of the points outside clusters. */
export function pointLabels(input: MapScatterDetailsInput): PlacedLabels {
  const { calc, trace } = input.ctx;
  const style = labelStyle(input, String(trace['textposition']));
  const x = calc.shown ?? calc.x;
  const labels: PlacedLabels['labels'][number][] = [];
  if (!String(trace['mode']).includes('text')) return { style, labels };
  for (let i = 0; i < x.length; i++) {
    if (!Number.isFinite(x[i]! + calc.y[i]!)) continue;
    const value = mapLabelText(input.ctx, i);
    if (typeof value !== 'string' || !value) continue;
    const size = isArrayLike(input.size) ? input.size[i] : input.size;
    const gap = (size ?? 0) / 2 + 2;
    const dx = style.anchorX === 'right' ? -gap : style.anchorX === 'left' ? gap : 0;
    const dy = style.anchorY === 'bottom' ? -gap : style.anchorY === 'top' ? gap : 0;
    const label: TextLabel = { text: value, x: NaN, y: NaN, offset: [dx, dy] };
    labels.push({ lon: calc.lon[i]!, lat: calc.lat[i]!, label });
  }
  return { style, labels };
}

export class MapLabels extends TextPrimitive {
  readonly #stop: () => void;
  readonly #matrix = new Matrix4();
  readonly #map: Viewport;
  #placed = false;
  #labels: PlacedLabels['labels'] = [];

  constructor(primitives: PrimitiveContext, map: Viewport, viewport: Viewport) {
    super(primitives);
    // A flat CSS-pixel viewport keeps glyphs upright and the same size as the map tilts.
    viewport.order = map.order + 1;
    this.#map = map;
    this.#stop = beforeLabels(viewport, () => this.#place());
  }

  apply({ labels, style }: PlacedLabels) {
    this.#labels = labels;
    this.#placed = false;
    this.#place(style);
  }

  #place(style?: TextStyle) {
    const viewport = this.#map;
    const matrix = viewport.visible ? viewport.projector?.camera.projectionMatrix : undefined;
    if (!style && (matrix ? this.#placed && matrix.equals(this.#matrix) : !this.#placed)) return;
    // Always typeset on input changes, even before MapLibre has rendered its first frame.
    this.#placed = matrix !== undefined;
    if (matrix) this.#matrix.copy(matrix);
    for (const { lon, lat, label } of this.#labels) {
      const at = this.#placed && projectMapPoint(viewport, lon, lat);
      label.x = at ? at[0] : NaN;
      label.y = at ? viewport.rect.height - at[1] : NaN;
    }
    super.update({ labels: this.#labels.map(({ label }) => label), ...(style && { style }) });
  }

  override dispose() {
    this.#stop();
    super.dispose();
  }
}
