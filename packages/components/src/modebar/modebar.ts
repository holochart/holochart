/**
 * The modebar component (plan E5.8): a DOM toolbar over the top-right corner of the chart with
 * download, drag-mode, zoom and reset buttons.
 *
 * It is plain DOM, not GPU text: real `<button>`s are focusable, keyboard-operable and announced
 * by screen readers for free. The view adds one absolutely positioned `div` to `chart.element`;
 * visibility (`displayModeBar: 'hover'`) is CSS driven by a class on that element and one shared
 * `<style>` element, so hovering costs no JavaScript.
 *
 * Touch screens have no hover: like Plotly (where a tap gives the chart a sticky `:hover`), a tap
 * on the chart shows the toolbar and a tap outside it hides it again, so the toolbar doesn't sit
 * over the legend or the plot (M2 carry-forward: the always-shown touch toolbar covered the top
 * legend of the default look).
 *
 * This module has the attributes and defaults; the toolbar itself (`view.ts`) loads on first use
 * (`renderer.ts`).
 */
import { attr, isPlainObject, toRGBA, type FullLayout } from '@mk7s/holochart-core';
import type { ComponentModule } from '@mk7s/holochart-runtime';
import { modebarRenderer } from './renderer.ts';

// ---- Layout attributes ------------------------------------------------------------------------

/** `layout.modebar` (Plotly-compatible). @internal */
export const modebarLayoutSchema = attr.object(
  {
    orientation: attr.enumerated({
      values: ['h', 'v'],
      dflt: 'h',
      description: 'Lay the buttons out horizontally (`h`) or vertically (`v`).',
    }),
    bgcolor: attr.color({
      description: 'Background of the button groups. Default: `paper_bgcolor` at half opacity.',
    }),
    color: attr.color({
      description: 'Icon color. Default: `layout.font.color` at 0.3 opacity.',
    }),
    activecolor: attr.color({
      description:
        'Icon color of pressed and hovered buttons. Default: `layout.font.color` at 0.7 opacity.',
    }),
    add: attr.infoArray({
      items: attr.string(),
      freeLength: true,
      dflt: [],
      description:
        'Names of built-in buttons to add (e.g. `hoverclosest`, `hovercompare`, `v1hovermode`, `togglespikelines`).',
    }),
    remove: attr.infoArray({
      items: attr.string(),
      freeLength: true,
      dflt: [],
      description:
        'Names of buttons to remove (e.g. `zoom`, `pan`, `select`, `lasso`, `zoomin`, `zoomout`, `autoscale`, `resetscale`, `toimage`), case-insensitive.',
    }),
    uirevision: attr.any({
      description:
        'Keeps user-driven modebar changes across `react` while unchanged. Accepted for Plotly compatibility; the modebar has no state of its own yet.',
    }),
  },
  { editType: 'modebar', description: 'The modebar: toolbar with zoom, pan, select and export.' },
);

/** Color `css` with its alpha multiplied by `alpha`, as `rgba()`; `undefined` if invalid. */
function withAlpha(css: unknown, alpha: number): string | undefined {
  if (typeof css !== 'string') return undefined;
  const c = toRGBA(css);
  if (!c) return undefined;
  const [r, g, b, a] = c;
  const ch = (v: number): number => Math.round(v * 255);
  return `rgba(${ch(r)}, ${ch(g)}, ${ch(b)}, ${Math.round(a * alpha * 1000) / 1000})`;
}

/**
 * Derive the modebar colors Plotly derives: `bgcolor` from `paper_bgcolor` at 0.5 opacity,
 * `color` / `activecolor` from `layout.font.color` at 0.3 / 0.7. Alphas multiply the source alpha
 * (a transparent paper gives a transparent modebar, where Plotly would give 50% black). Only unset
 * values are filled, so running it twice changes nothing.
 * @internal
 */
export function supplyModebarDefaults(
  _layoutIn: Readonly<Record<string, unknown>>,
  layoutOut: FullLayout,
): void {
  const existing = layoutOut['modebar'];
  const modebar: Record<string, unknown> = isPlainObject(existing)
    ? existing
    : { orientation: 'h' };
  layoutOut['modebar'] = modebar;
  const font = isPlainObject(layoutOut.font) ? layoutOut.font['color'] : undefined;
  modebar['bgcolor'] ??= withAlpha(layoutOut.paper_bgcolor, 0.5) ?? 'rgba(255, 255, 255, 0.5)';
  modebar['color'] ??= withAlpha(font, 0.3) ?? 'rgba(68, 68, 68, 0.3)';
  modebar['activecolor'] ??= withAlpha(font, 0.7) ?? 'rgba(68, 68, 68, 0.7)';
}

// ---- Component --------------------------------------------------------------------------------

/**
 * The modebar component (plan E5.8): `layout.modebar` attributes and the DOM toolbar. Buttons act
 * through `chart.relayout` (drag mode, hover mode, zoom, autoscale, reset) or download a PNG;
 * custom buttons come from `config.modeBarButtonsToAdd`.
 */
export const modebarComponent: ComponentModule = {
  name: 'modebar',
  order: 100,
  layoutSchema: { modebar: modebarLayoutSchema },
  supplyLayoutDefaults: supplyModebarDefaults,
  draw: modebarRenderer,
};
