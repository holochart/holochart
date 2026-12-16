/**
 * Presentation rendering (backlogv3 V3-D3): `layout.effects`, a Holochart extension that draws 3D
 * scenes and the 2.5D view (`layout.view3d`) with contact shadows and ambient occlusion, and two
 * presets that turn them on with lighting to match:
 *
 * - `'presentation'`: for slides and screens. Soft shadows under the data, ambient occlusion, and
 *   a studio light rig in scenes that set no `lighting`.
 * - `'print'`: for reports. Lighter shadows and occlusion, and matte lighting without
 *   reflections, which holds up in grey scale.
 *
 * Off by default. Both the view (`view.ts`) and render's effects (`loadPresentationEffects`) load
 * the first time a chart turns an effect on. Image export waits for them.
 */
import { lazyRenderer } from '@mk7s/holochart-components';
import {
  attr,
  isPlainObject,
  type FullLayout,
  type LayoutDefaultsContext,
} from '@mk7s/holochart-core';
import { loadPresentationEffects } from '@mk7s/holochart-render';
import type { ComponentModule } from '@mk7s/holochart-runtime';
import { loadEffectsView } from './effects-loader.ts';

/** A preset's defaults for `layout.effects`. */
const PRESETS = {
  none: { shadows: false, shadowopacity: 0.35, ambientocclusion: false, aointensity: 1 },
  presentation: { shadows: true, shadowopacity: 0.55, ambientocclusion: true, aointensity: 1 },
  print: { shadows: true, shadowopacity: 0.35, ambientocclusion: true, aointensity: 0.7 },
} as const;

/** `layout.effects` (see the module comment). */
export const effectsAttributes = /* @__PURE__ */ (() =>
  attr.object(
    {
      preset: attr.enumerated({
        values: ['none', 'presentation', 'print'],
        dflt: 'none',
        editType: 'plot',
        description:
          "`'presentation'` (slides, screens) or `'print'` (reports): turns the effects on, with lighting to match in scenes that set no `lighting`. Each attribute below still wins.",
      }),
      shadows: attr.boolean({
        editType: 'plot',
        description:
          "Contact shadows: a soft shadow of the data on the floor of each 3D scene's axis box. Default: on with a preset.",
      }),
      shadowopacity: attr.number({
        min: 0,
        max: 1,
        editType: 'plot',
        description:
          'Darkness of the contact shadows. Default 0.55 (`presentation`), 0.35 (`print`).',
      }),
      ambientocclusion: attr.boolean({
        editType: 'plot',
        description:
          'Ambient occlusion: darkens creases and the places where surfaces meet, in 3D scenes and the 2.5D view. Default: on with a preset.',
      }),
      aointensity: attr.number({
        min: 0,
        max: 3,
        editType: 'plot',
        description:
          'Strength of the ambient occlusion. Default 1 (`presentation`), 0.7 (`print`).',
      }),
      aoradius: attr.number({
        min: 1,
        max: 64,
        dflt: 16,
        editType: 'plot',
        description: 'How far ambient occlusion looks for surfaces around each pixel, CSS px.',
      }),
    },
    {
      editType: 'plot',
      description:
        'Presentation rendering (Holochart extension): contact shadows and ambient occlusion for 3D scenes and the 2.5D view, and presets. Off by default.',
    },
  ))();

/** The preset of a layout input (`'none'` when unset or unknown). */
export function effectsPreset(layout: unknown): keyof typeof PRESETS {
  const e = isPlainObject(layout) ? layout['effects'] : undefined;
  const p = isPlainObject(e) ? e['preset'] : undefined;
  return p === 'presentation' || p === 'print' ? p : 'none';
}

function supplyEffectsDefaults(
  _layoutIn: Readonly<Record<string, unknown>>,
  _layoutOut: FullLayout,
  ctx: LayoutDefaultsContext,
): void {
  const preset = PRESETS[ctx.coerce<keyof typeof PRESETS>('effects.preset')] ?? PRESETS.none;
  ctx.coerce('effects.shadows', preset.shadows);
  ctx.coerce('effects.shadowopacity', preset.shadowopacity);
  ctx.coerce('effects.ambientocclusion', preset.ambientocclusion);
  ctx.coerce('effects.aointensity', preset.aointensity);
  ctx.coerce('effects.aoradius');
}

/** Whether a defaulted layout turns an effect on. */
export function effectsEnabled(layout: unknown): boolean {
  const e = isPlainObject(layout) ? layout['effects'] : undefined;
  return isPlainObject(e) && (e['shadows'] === true || e['ambientocclusion'] === true);
}

/**
 * The presentation effects component (`layout.effects`, V3-D3). The full bundle registers it,
 * with the 2.5D view.
 */
export const effectsComponent: ComponentModule = {
  name: 'effects',
  // After the scenes (-10) and the 2.5D view (-20) have their viewports for the pass.
  order: 100,
  layoutSchema: { effects: effectsAttributes },
  supplyLayoutDefaults: supplyEffectsDefaults,
  draw: lazyRenderer({
    name: 'effects',
    used: ({ fullLayout, chart }) => {
      if (!effectsEnabled(fullLayout)) return false;
      const tilt = fullLayout['view3d'];
      // Flat plots can use a presentation preset without loading any 3D code.
      return (
        (isPlainObject(tilt) && tilt['enabled'] === true) ||
        chart?.three.viewports.some(
          (vp) => vp.kind === '3d' && vp.name.startsWith('subplot-scene'),
        ) === true
      );
    },
    load: () =>
      Promise.all([loadPresentationEffects(), loadEffectsView()]).then(
        ([render, { EffectsView }]) =>
          (ctx) =>
            new EffectsView(ctx, render),
      ),
  }),
};
