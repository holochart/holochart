/**
 * The font attributes Plotly added in 2.x beyond family/size/color/weight/style (plan E8.3):
 * `variant`, `textcase`, `lineposition` and `shadow`, shared by `layout.font` (with defaults) and
 * every other font container ({@link fontSchema}, without defaults, so unset fields inherit from
 * `layout.font`).
 */
import { attr } from '../schema/attr.ts';
import type { EditType } from '../schema/types.ts';

/** `font.variant` values (CSS `font-variant-caps`). */
export const FONT_VARIANTS = [
  'normal',
  'small-caps',
  'all-small-caps',
  'all-petite-caps',
  'petite-caps',
  'unicase',
] as const;

/** `font.textcase` values. */
export const FONT_TEXTCASES = ['normal', 'word caps', 'upper', 'lower'] as const;

const VARIANT_DESCRIPTION =
  'Capitals variant (CSS `font-variant-caps`). The SDF text renderer approximates small and petite caps with uppercase letters at a reduced size.';
const TEXTCASE_DESCRIPTION =
  'Letter case transform: `upper`, `lower`, `word caps` (first letter of each word), or `normal`.';
const LINEPOSITION_DESCRIPTION =
  'Text decoration: `under`, `over` and/or `through` joined with `+` (e.g. `under+over`), or `none`.';
const SHADOW_DESCRIPTION =
  'CSS `text-shadow` behind the text (`2px 2px 3px black`; only the first shadow is drawn), `none`, or `auto` for a thin halo in the contrast color of the text.';

/**
 * A default font size scaled from another (`layout.title.font`: 1.4 × `layout.font.size`), rounded
 * like Plotly. Font sizes have no maximum, so the product can overflow: it is capped at the
 * largest finite number, keeping the default a valid size (and the full output valid input).
 * @internal
 */
export function scaledFontSize(size: number, factor: number): number {
  return Math.min(Math.round(size * factor), Number.MAX_VALUE);
}

/** The four attributes without defaults, for containers that inherit from `layout.font`. */
function fontExtraAttributes() {
  return {
    variant: attr.enumerated({ values: FONT_VARIANTS, description: VARIANT_DESCRIPTION }),
    textcase: attr.enumerated({ values: FONT_TEXTCASES, description: TEXTCASE_DESCRIPTION }),
    lineposition: attr.flaglist({
      flags: ['under', 'over', 'through'],
      extras: ['none'],
      description: LINEPOSITION_DESCRIPTION,
    }),
    shadow: attr.string({ description: SHADOW_DESCRIPTION }),
  };
}

/** The four attributes with Plotly's defaults, for `layout.font`. */
export function layoutFontExtraAttributes() {
  return {
    variant: attr.enumerated({
      values: FONT_VARIANTS,
      dflt: 'normal',
      description: VARIANT_DESCRIPTION,
    }),
    textcase: attr.enumerated({
      values: FONT_TEXTCASES,
      dflt: 'normal',
      description: TEXTCASE_DESCRIPTION,
    }),
    lineposition: attr.flaglist({
      flags: ['under', 'over', 'through'],
      extras: ['none'],
      dflt: 'none',
      description: LINEPOSITION_DESCRIPTION,
    }),
    shadow: attr.string({ dflt: 'none', description: SHADOW_DESCRIPTION }),
  };
}

/**
 * Font attributes without defaults. Containers like `title.font` inherit unset fields from
 * `layout.font` during supply-defaults.
 * @example
 * ```ts
 * import { attr, fontSchema } from '@mk7s/holochart-core';
 *
 * export const badge = attr.object({ font: fontSchema('Badge font.') });
 * ```
 * @experimental
 */
export function fontSchema(description: string) {
  return attr.object(
    {
      family: attr.string({
        noBlank: true,
        strict: true,
        description:
          'CSS font-family list. The renderer uses the first family it can load and falls back through the list.',
      }),
      size: attr.number({ min: 1, description: 'Font size in CSS pixels.' }),
      color: attr.color({ description: 'Text color.', editType: 'style' }),
      weight: attr.integer({
        min: 1,
        max: 1000,
        extras: ['normal', 'bold'],
        description: 'Font weight: a CSS numeric weight (1–1000), `normal` or `bold`.',
      }),
      style: attr.enumerated({
        values: ['normal', 'italic'],
        description: 'Font style.',
      }),
      ...fontExtraAttributes(),
    },
    { description, editType: ['layout', 'plot'] },
  );
}

/**
 * A trace's font container: {@link fontSchema} with the edit types of the trace's text, and with
 * `arrayOk`, one value per label for every field.
 * @internal
 */
export function traceFontSchema(
  description: string,
  editType: EditType,
  colorEditType = editType,
  arrayOk = true,
): ReturnType<typeof fontSchema> {
  const node = fontSchema(description);
  const children = Object.fromEntries(
    Object.entries(node.children).map(([key, spec]) => [
      key,
      { ...spec, arrayOk, editType: key === 'color' ? colorEditType : editType },
    ]),
  );
  return { ...node, editType, children } as unknown as ReturnType<typeof fontSchema>;
}
