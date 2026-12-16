import { isArrayLike, toRGBA } from '@mk7s/holochart-core';
import {
  TextPrimitive,
  type TextLabel,
  type TextStyle,
  type Viewport,
} from '@mk7s/holochart-render';
import { Matrix4 } from 'three';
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

function labelStyle(input: MapScatterDetailsInput): TextStyle {
  const { trace } = input.ctx;
  const font = trace['textfont'] as (TextStyle['font'] & { color?: string }) | undefined;
  const [r, g, b, a] = toRGBA(font?.color ?? '') ?? [0, 0, 0, 1];
  const [vertical, horizontal] = String(trace['textposition']).split(' ');
  return {
    font,
    color: [r, g, b, a * input.opacity],
    anchorX: horizontal === 'left' ? 'right' : horizontal === 'right' ? 'left' : 'center',
    anchorY: vertical === 'top' ? 'bottom' : vertical === 'bottom' ? 'top' : 'middle',
  };
}

export class MapLabels extends TextPrimitive {
  readonly #stop: () => void;
  readonly #matrix = new Matrix4();
  #placed = false;
  #labels: { index: number; label: TextLabel }[] = [];
  #input: MapScatterDetailsInput;

  constructor(input: MapScatterDetailsInput, viewport: Viewport) {
    super(input.ctx.primitives);
    // A flat CSS-pixel viewport keeps glyphs upright and the same size as the map tilts.
    viewport.order = input.viewport.order + 1;
    this.#input = input;
    this.#stop = beforeLabels(viewport, () => this.#place());
  }

  apply(input: MapScatterDetailsInput) {
    this.#input = input;
    const { trace, calc } = input.ctx;
    const text = trace['text'];
    const style = labelStyle(input);
    this.#labels = [];
    for (let i = 0; i < calc.x.length; i++) {
      const value = Array.isArray(text) ? text[i] : text;
      if (typeof value !== 'string' || !value || !Number.isFinite(calc.x[i]! + calc.y[i]!))
        continue;
      const size = isArrayLike(input.size) ? input.size[i] : input.size;
      const gap = (size ?? 0) / 2 + 2;
      const dx = style.anchorX === 'right' ? -gap : style.anchorX === 'left' ? gap : 0;
      const dy = style.anchorY === 'bottom' ? -gap : style.anchorY === 'top' ? gap : 0;
      const label: TextLabel = { text: value, x: NaN, y: NaN, offset: [dx, dy] };
      this.#labels.push({ index: i, label });
    }
    this.#placed = false;
    this.#place(style);
  }

  #place(style?: TextStyle) {
    const { viewport, ctx } = this.#input;
    const matrix = viewport.visible ? viewport.projector?.camera.projectionMatrix : undefined;
    if (!style && (matrix ? this.#placed && matrix.equals(this.#matrix) : !this.#placed)) return;
    // Always typeset on input changes, even before MapLibre has rendered its first frame.
    this.#placed = matrix !== undefined;
    if (matrix) this.#matrix.copy(matrix);
    for (const { index, label } of this.#labels) {
      const at =
        this.#placed && projectMapPoint(viewport, ctx.calc.lon[index]!, ctx.calc.lat[index]!);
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
