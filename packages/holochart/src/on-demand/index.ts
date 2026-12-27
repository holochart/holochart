/**
 * The parts of `@mk7s/holochart/core` that load when a figure first needs them (SPLIT-4): every
 * component but the axes, titles and modebar, the themes, the named color scales and time zones.
 *
 * The pipeline asks twice, through the registry's `onDemand` hook. Before the defaults it asks for
 * what the input figure names: `layout.shapes`, a theme, `colorscale: 'Thermal'`. After them it
 * asks for what depends on the traces: whether a legend, a colorbar or a range slider shows. The
 * chart draws once its parts are there, and `chart.ready` covers the wait.
 *
 * Each part is a module of its own in this folder, so an app bundler gives each its own chunk.
 */
import {
  getColorway,
  hasTimeZones,
  isColorscaleName,
  isPlainObject,
  resolveTemplate,
  type AnyFigure,
  type FullTrace,
  type SupplyDefaultsResult,
} from '@mk7s/holochart-core';
import {
  registry as sharedRegistry,
  type ChartRegistry,
  type ComponentModule,
  type OnDemandModules,
} from '@mk7s/holochart-runtime';

const component =
  (load: () => Promise<{ component: ComponentModule }>) =>
  async (registry: ChartRegistry, name: string): Promise<void> => {
    const loaded = (await load()).component;
    // A page can register its own component under a built-in name; it stays.
    if (!registry.getComponent(name)) registry.register(loaded);
  };

const PARTS = {
  legend: component(() => import('./legend.ts')),
  colorbar: component(() => import('./colorbar.ts')),
  images: component(() => import('./images.ts')),
  shapes: component(() => import('./shapes.ts')),
  annotations: component(() => import('./annotations.ts')),
  selections: component(() => import('./selections.ts')),
  rangeslider: component(() => import('./rangeslider.ts')),
  rangeselector: component(() => import('./rangeselector.ts')),
  updatemenus: component(() => import('./updatemenus.ts')),
  sliders: component(() => import('./sliders.ts')),
  themes: async (registry: ChartRegistry): Promise<void> => {
    const { builtinThemes } = await import('./themes.ts');
    registry.register(...builtinThemes.filter((t) => !registry.core.getTemplate(t.name)));
  },
  colors: async (): Promise<void> => {
    (await import('./colors.ts')).registerBuiltinColors();
    colorsLoaded = true;
  },
  timezones: async (): Promise<void> => {
    (await import('./time-zones.ts')).registerTimeZones();
  },
};

/**
 * A part of `@mk7s/holochart/core` that loads on demand (see {@link preload}).
 *
 * @example
 * ```ts
 * import { preload, type CorePart } from '@mk7s/holochart/core';
 *
 * const parts: CorePart[] = ['legend', 'themes'];
 * await preload(parts);
 * ```
 */
export type CorePart = keyof typeof PARTS;

/** The names `themes` registers beyond core's own (`on-demand.test.ts` checks the list). */
export const THEMES_ON_DEMAND: ReadonlySet<string> = /* @__PURE__ */ new Set([
  'plotly',
  'plotly_white',
  'plotly_dark',
  'simple_white',
  'ggplot2',
  'seaborn',
  'presentation',
  'xgridoff',
  'ygridoff',
  'gridon',
  'high-contrast',
  'neon',
  'high-contrast-dark',
  'editorial',
  'editorial-dark',
  'print',
  'print-dark',
  'slide',
  'slide-dark',
  'terminal',
  'terminal-dark',
  'color-vision',
  'color-vision-dark',
]);

/** The named scales belong to core, not to a registry. */
let colorsLoaded = false;

/** Every part of `/core`, by name. */
export const CORE_PARTS = /* @__PURE__ */ Object.keys(PARTS) as readonly CorePart[];

export const has = (registry: ChartRegistry, part: CorePart): boolean =>
  part === 'colors'
    ? colorsLoaded
    : part === 'timezones'
      ? hasTimeZones()
      : part === 'themes'
        ? [...THEMES_ON_DEMAND].every((name) => registry.core.getTemplate(name))
        : registry.getComponent(part) !== undefined;

function load(registry: ChartRegistry, parts: Iterable<CorePart>): void | Promise<void> {
  const missing = [...new Set(parts)].filter((part) => !has(registry, part));
  if (missing.length === 0) return;
  return Promise.all(missing.map((part) => PARTS[part](registry, part))).then(() => undefined);
}

/** `layout` keys and the component each belongs to. */
const LAYOUT_KEYS: Readonly<Record<string, CorePart>> = {
  images: 'images',
  shapes: 'shapes',
  newshape: 'shapes',
  activeshape: 'shapes',
  annotations: 'annotations',
  selections: 'selections',
  newselection: 'selections',
  activeselection: 'selections',
  updatemenus: 'updatemenus',
  sliders: 'sliders',
};

/** The parts the keys of one layout (the figure's, a frame's) name. */
function layoutParts(layout: unknown, out: Set<CorePart>): void {
  if (!isPlainObject(layout)) return;
  for (const key in layout) {
    const part = Object.hasOwn(LAYOUT_KEYS, key) ? LAYOUT_KEYS[key] : undefined;
    if (part) out.add(part);
    else if (key === 'timezone') out.add('timezones');
    else if (/^legend\d*$/.test(key)) out.add('legend');
  }
  // Drawing a shape makes the first one.
  if (/^(?:draw|erase)/.test(String(layout['dragmode']))) out.add('shapes');
}

/** Lists a template brings itself (a watermark); its defaults for items need no component. */
function templateParts(layout: unknown, out: Set<CorePart>): void {
  if (!isPlainObject(layout)) return;
  if (layout['timezone']) out.add('timezones');
  for (const key in LAYOUT_KEYS) {
    const items = layout[key];
    if (Array.isArray(items) && items.length > 0) out.add(LAYOUT_KEYS[key]!);
  }
}

/**
 * Whether a container names a color scale or colorway that isn't registered. It looks at every
 * `colorscale` and `colorway` string, also in lists of objects (style rules, dimensions), and never
 * walks data arrays.
 */
function namesColors(value: unknown, key = '', depth = 0): boolean {
  if (typeof value === 'string') {
    if (/colorway$/.test(key)) return !getColorway(value);
    return /colorscale$/.test(key) && !isColorscaleName(value);
  }
  if (depth > 6) return false;
  if (Array.isArray(value)) {
    return isPlainObject(value[0]) && value.some((item) => namesColors(item, key, depth + 1));
  }
  if (!isPlainObject(value)) return false;
  for (const child in value) {
    // `layout.colorscale` names a scale per kind of data.
    const name = key === 'colorscale' ? key : child;
    if (namesColors(value[child], name, depth + 1)) return true;
  }
  return false;
}

/** The frames already looked at: an animation runs the pipeline for each one it shows. */
const seenFrames = new WeakSet<object>();

function forFigure(registry: ChartRegistry, figure: AnyFigure): void | Promise<void> {
  const parts = new Set<CorePart>();
  const { frames } = figure;
  const layout = (figure.layout ?? {}) as Readonly<Record<string, unknown>>;
  layoutParts(layout, parts);
  if (Array.isArray(frames) && !seenFrames.has(frames)) {
    seenFrames.add(frames);
    for (const frame of frames) if (isPlainObject(frame)) layoutParts(frame['layout'], parts);
  }
  const spec = layout['template'] ?? registry.core.defaultTemplate;
  const themed = typeof spec === 'string' && spec !== 'auto';
  if (themed && resolveTemplate(spec, registry.core).missing.length > 0) parts.add('themes');

  const rest = (): void | Promise<void> => {
    const { template } = resolveTemplate(layout['template'], registry.core);
    templateParts(template?.layout, parts);
    if (!colorsLoaded && [figure.data, layout, template].some((v) => namesColors(v))) {
      parts.add('colors');
    }
    return load(registry, parts);
  };
  // A theme can bring items and named scales of its own.
  const themes = parts.has('themes') ? load(registry, ['themes']) : undefined;
  return themes ? themes.then(rest) : rest();
}

/** Whether a trace asks for a colorbar: its own (`showscale`) or a shared axis's. */
function asksForColorbar(container: Readonly<Record<string, unknown>>, depth = 0): boolean {
  for (const key in container) {
    if (key.startsWith('_')) continue;
    const value = container[key];
    if (key === 'showscale' ? value === true : key === 'coloraxis' && typeof value === 'string') {
      return true;
    }
    if (depth < 4 && isPlainObject(value) && asksForColorbar(value, depth + 1)) return true;
  }
  return false;
}

/** Whether a trace type has the attribute at all: a plugin's may decide from its data alone. */
function hasShowscale(children: unknown): boolean {
  if (!isPlainObject(children)) return false;
  if ('showscale' in children) return true;
  return Object.values(children).some((c) => hasShowscale((c as { children?: unknown }).children));
}

function showsColorbar(trace: FullTrace): boolean {
  const module = trace._module as { colorbar?: unknown; schema: { children: unknown } } | undefined;
  if (trace.visible !== true || typeof module?.colorbar !== 'function') return false;
  return asksForColorbar(trace) || !hasShowscale(module.schema.children);
}

function forDefaults(
  registry: ChartRegistry,
  { fullData, fullLayout }: SupplyDefaultsResult,
): void | Promise<void> {
  const parts = new Set<CorePart>();
  if (fullLayout.showlegend) parts.add('legend');
  if (!registry.getComponent('colorbar') && fullData.some(showsColorbar)) parts.add('colorbar');
  for (const key in fullLayout) {
    const axis = /^xaxis\d*$/.test(key) ? fullLayout[key] : undefined;
    if (!isPlainObject(axis)) continue;
    if (axis['rangeslider']) parts.add('rangeslider');
    if (axis['rangeselector']) parts.add('rangeselector');
  }
  return load(registry, parts);
}

/** The hook `@mk7s/holochart/core` puts on the shared registry. */
export const onDemand: OnDemandModules = {
  hasTemplate: (name) => THEMES_ON_DEMAND.has(name),
  forFigure,
  forDefaults,
};

/**
 * Fetch parts of `@mk7s/holochart/core` before a chart needs them: all of them, or the ones named.
 * Charts load what they use by themselves. Call it for a page that goes offline, or before
 * looking up a theme or a named color scale in code.
 *
 * @example
 * ```ts
 * import { colorscaleNames, preload } from '@mk7s/holochart/core';
 *
 * await preload(['colors']);
 * console.log(colorscaleNames());
 * ```
 */
export async function preload(parts: readonly CorePart[] = CORE_PARTS): Promise<void> {
  await load(sharedRegistry, parts);
}
