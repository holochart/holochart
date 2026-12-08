/**
 * @mk7s/holochart-themes — the built-in templates (plan E8.1): Holochart's own `holochart` (the
 * default look), `plotly-classic` (Plotly's look), `high-contrast`, `high-contrast-dark` (plan
 * E17.5) and `neon`, plotly.py's
 * `plotly`, `plotly_white`, `plotly_dark`, `simple_white`, `ggplot2`, `seaborn`, `presentation`,
 * `xgridoff`, `ygridoff`, `gridon` and `none` (ADR-021).
 *
 * `holochart`, `plotly-classic` and `none` are core's built-in templates, which every bundle
 * registers already (the runtime's shared registry applies `holochart` by default).
 *
 * The full `@mk7s/holochart` bundle registers them all ({@link builtinThemes}), so
 * `layout.template: 'plotly_dark'` (or `'seaborn+presentation'`) just works. With the runtime
 * alone, register the ones you use: `register(defineTheme('neon'))` or `register(...builtinThemes)`.
 * Named palettes and colorscales live in core (`colors`, `colorways`, `registerBuiltinColors`).
 */
import type { Template } from '@mk7s/holochart-core';
import { designedThemes } from './design.ts';
export { buildBrandThemes, contrastRatio, themeContrast } from './design.ts';
export type { BrandThemeOptions } from './design.ts';
import { highContrast, highContrastDark, holochart, neon, plotlyClassic } from './holochart.ts';
import {
  ggplot2,
  gridon,
  none,
  plotly,
  plotly_dark,
  plotly_white,
  presentation,
  seaborn,
  simple_white,
  xgridoff,
  ygridoff,
} from './plotly.ts';

export { highContrast, highContrastDark, holochart, neon, plotlyClassic } from './holochart.ts';
export {
  ggplot2,
  gridon,
  none,
  plotly,
  plotly_dark,
  plotly_white,
  presentation,
  seaborn,
  simple_white,
  xgridoff,
  ygridoff,
} from './plotly.ts';

/** Every built-in theme by its registered name. */
export const THEMES = {
  holochart,
  'plotly-classic': plotlyClassic,
  plotly,
  plotly_white,
  plotly_dark,
  simple_white,
  ggplot2,
  seaborn,
  presentation,
  xgridoff,
  ygridoff,
  gridon,
  none,
  'high-contrast': highContrast,
  neon,
  'high-contrast-dark': highContrastDark,
  ...designedThemes,
} as const satisfies Record<string, Template>;

/** A built-in theme name. */
export type ThemeName = keyof typeof THEMES;

/** Names of the built-in themes, in the plan's order. */
export const THEME_NAMES = /* @__PURE__ */ Object.keys(THEMES) as ThemeName[];

/**
 * A registrable template module (the runtime's `TemplateModule` shape), so a theme can be passed
 * to `register(...)` like a trace or component.
 */
export interface ThemeModule {
  readonly kind: 'template';
  readonly name: string;
  readonly template: Template;
}

/** Name one built-in theme or define a registrable custom template. */
export function defineTheme(name: ThemeName): ThemeModule;
export function defineTheme(name: string, template: Template): ThemeModule;
export function defineTheme(name: string, template?: Template): ThemeModule {
  if (!/^[a-z0-9_-]{1,64}$/i.test(name)) throw new Error('Invalid theme name.');
  const resolved =
    template ?? (Object.hasOwn(THEMES, name) ? THEMES[name as ThemeName] : undefined);
  if (!resolved) throw new Error(`Unknown theme: ${name}`);
  return { kind: 'template', name, template: resolved };
}

/** Every built-in theme as a template module: `register(...builtinThemes)`. */
export const builtinThemes: readonly ThemeModule[] = /* @__PURE__ */ THEME_NAMES.map((name) =>
  defineTheme(name),
);
