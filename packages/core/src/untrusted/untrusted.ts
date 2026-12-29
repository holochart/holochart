/**
 * Figures from a model are untrusted input (backlogv3 V3-AG12). With `config.untrusted`, the
 * runtime passes the figure through {@link guardUntrusted} before anything else reads it:
 *
 * - **Limits.** Trace count, array and string lengths, nesting depth and the total number of
 *   values are checked first, so a hallucinated 10⁹-element array or a 100 MB string fails fast
 *   with a `ValidationError` (code `limit-exceeded`) instead of freezing the tab.
 * - **Guarded figure URLs.** Layout and marker images (including a template's `imagedefaults` and
 *   style rules' `marker.image`), custom map data, datasets and 3D textures load only from permitted URLs
 *   (see `config.allowedOrigins`).
 * - **No links.** `<a href>` tags are dropped from every string (their text stays), and a
 *   decision tree's card links. Links assembled after this guard (a `hovertemplate` and the data
 *   it shows) are caught where they would open: the runtime marks pointer events of an untrusted
 *   chart `openLinks: false`.
 * - **No regular expressions.** Style rules with a `regex` condition are removed.
 * - **No markup.** Custom `config.modeBarButtonsToAdd` objects (their `icon.svg` is HTML) are
 *   dropped; built-in button names stay.
 *
 * Every place a figure string reaches the DOM or a URL is listed in `SECURITY.md`.
 */
import { subplotIdForKey } from '../schema/walk.ts';
import { isPlainObject } from '../util/objects.ts';
import { issueUrl, ValidationError, type Issue } from '../validate/issues.ts';

/** Limits for an untrusted figure. */
export interface UntrustedLimits {
  /** Traces in `data`. */
  readonly maxTraces: number;
  /** Elements of one array (plain, typed, or a `{ dtype, bdata }` spec). */
  readonly maxArrayLength: number;
  /** Characters of one string (a `bdata` string counts as its array instead). */
  readonly maxStringLength: number;
  /** Nesting of objects and arrays. */
  readonly maxDepth: number;
  /** Array elements in the whole figure. */
  readonly maxTotalValues: number;
}

/** The defaults: far above any chart a person reads, far below what stalls a browser tab. */
export const UNTRUSTED_LIMITS: UntrustedLimits = Object.freeze({
  maxTraces: 1_000,
  maxArrayLength: 10_000_000,
  maxStringLength: 100_000,
  maxDepth: 32,
  maxTotalValues: 50_000_000,
});

/** Options for {@link guardUntrusted}. */
export interface UntrustedOptions {
  /** Origins that may be loaded from; `'self'` is the page's own. Default `config.allowedOrigins`. */
  allowedOrigins?: readonly string[];
  limits?: Partial<UntrustedLimits>;
  /** The page URL relative URLs resolve against. Default `location.href` where there is one. */
  base?: string;
}

/** What {@link guardUntrusted} returns. */
export interface GuardResult<F> {
  /** The figure with blocked content removed; the input itself when nothing was. */
  figure: F;
  /** What was removed, as warnings of code `blocked-content`. */
  issues: Issue[];
}

const BYTES: Readonly<Record<string, number>> = {
  i1: 1,
  u1: 1,
  u1c: 1,
  i2: 2,
  u2: 2,
  i4: 4,
  u4: 4,
  f4: 4,
  f8: 8,
  i8: 8,
  u8: 8,
  int8: 1,
  uint8: 1,
  uint8c: 1,
  int16: 2,
  uint16: 2,
  int32: 4,
  uint32: 4,
  float32: 4,
  float64: 8,
};

function limitIssue(path: string, message: string, value: unknown): Issue {
  return {
    path,
    message: `${message} (config.untrusted limits)`,
    value: typeof value === 'string' ? `${value.slice(0, 40)}…` : undefined,
    code: 'limit-exceeded',
    severity: 'error',
    url: issueUrl('limit-exceeded'),
  };
}

function childPath(base: string, key: string | number): string {
  return typeof key === 'number' ? `${base}[${key}]` : base === '' ? key : `${base}.${key}`;
}

/**
 * The first limit an untrusted figure exceeds, or undefined. Reads every value once and stops at
 * the first problem, so the cost is bounded by the limits themselves.
 */
export function checkLimits(
  figure: unknown,
  limits: Partial<UntrustedLimits> = {},
): Issue | undefined {
  const l = { ...UNTRUSTED_LIMITS, ...limits };
  let total = 0;
  const seen = new Set<object>();
  const countArray = (length: number, path: string, value: unknown): Issue | undefined => {
    if (length > l.maxArrayLength) {
      return limitIssue(
        path,
        `an array of ${length} values is longer than ${l.maxArrayLength}`,
        value,
      );
    }
    total += length;
    if (total > l.maxTotalValues) {
      return limitIssue(path, `the figure holds more than ${l.maxTotalValues} values`, undefined);
    }
    return undefined;
  };
  const walk = (value: unknown, path: string, depth: number): Issue | undefined => {
    if (typeof value === 'string') {
      return value.length > l.maxStringLength
        ? limitIssue(
            path,
            `a string of ${value.length} characters is longer than ${l.maxStringLength}`,
            value,
          )
        : undefined;
    }
    if (typeof value !== 'object' || value === null) return undefined;
    if (depth > l.maxDepth)
      return limitIssue(path, `nesting is deeper than ${l.maxDepth} levels`, undefined);
    // A shared or circular reference is read once.
    if (seen.has(value)) return undefined;
    seen.add(value);
    if (ArrayBuffer.isView(value)) {
      const n = (value as unknown as ArrayLike<unknown>).length ?? value.byteLength;
      return countArray(n, path, undefined);
    }
    if (value instanceof ArrayBuffer) return countArray(value.byteLength, path, undefined);
    if (Array.isArray(value)) {
      const over = countArray(value.length, path, undefined);
      if (over) return over;
      for (let i = 0; i < value.length; i++) {
        const v: unknown = value[i];
        if (typeof v === 'number' || typeof v === 'boolean' || v === null || v === undefined)
          continue;
        const found = walk(v, childPath(path, i), depth + 1);
        if (found) return found;
      }
      return undefined;
    }
    if (!isPlainObject(value)) return undefined;
    // A `{ dtype, bdata }` array: its length is what counts, not the base64 string's.
    const bdata = value['bdata'];
    if (typeof bdata === 'string' && typeof value['dtype'] === 'string') {
      const bytes = Math.floor((bdata.length * 3) / 4);
      return countArray(Math.floor(bytes / (BYTES[value['dtype']] ?? 1)), path, undefined);
    }
    for (const [key, v] of Object.entries(value)) {
      const found = walk(v, childPath(path, key), depth + 1);
      if (found) return found;
    }
    return undefined;
  };
  if (
    isPlainObject(figure) &&
    Array.isArray(figure['data']) &&
    figure['data'].length > l.maxTraces
  ) {
    return limitIssue(
      'data',
      `${figure['data'].length} traces are more than ${l.maxTraces}`,
      undefined,
    );
  }
  return walk(figure, '', 0);
}

/** Is `url` loadable under the allowlist? `data:` always; `blob:` never (not the figure's). */
export function isAllowedUrl(url: string, allowed: readonly string[], base?: string): boolean {
  if (/^data:/i.test(url.trim())) return true;
  const page = base ?? (typeof location === 'undefined' ? undefined : location.href);
  let parsed: URL;
  try {
    parsed = page === undefined ? new URL(url) : new URL(url, page);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
  const self = page === undefined ? undefined : new URL(page).origin;
  return allowed.some((o) =>
    o === 'self' ? parsed.origin === self : normalize(o) === parsed.origin,
  );
}

function normalize(origin: string): string {
  try {
    return new URL(origin).origin;
  } catch {
    return origin;
  }
}

/** A string with a link tag in it, as rich text reads tags (`<a>`, `<a …>`, `</a>`). */
const HAS_LINK = /<\/?a[\s>]/i;
/** Text and tags, alternating, as rich text splits them (`[^<>]`: a nested `<` is text there). */
const SPLIT_TAGS = /(<[^<>]*>)/;
const LINK_TAG = /^<\/?a(?:\s[^<>]*)?>$/i;

/**
 * `text` without its link tags. The angle brackets left in its text parts are escaped, so that
 * removing a link cannot join the text around it into a new tag (`<<a>a href=…>`); rich text
 * decodes `&lt;` back to `<` for display.
 */
function withoutLinks(text: string): string {
  return text
    .split(SPLIT_TAGS)
    .map((part, i) =>
      i % 2 === 1
        ? LINK_TAG.test(part)
          ? ''
          : part
        : part.replaceAll('<', '&lt;').replaceAll('>', '&gt;'),
    )
    .join('');
}

function blocked(path: string, message: string, value: unknown): Issue {
  return {
    path,
    message: `${message} (config.untrusted)`,
    value,
    code: 'blocked-content',
    severity: 'warning',
    url: issueUrl('blocked-content'),
  };
}

/** Copy-on-write: strip links from every string under `value`. */
function stripLinks(value: unknown, path: string, issues: Issue[]): unknown {
  if (typeof value === 'string') {
    if (!HAS_LINK.test(value)) return value;
    issues.push(blocked(path, 'a link was removed from the text; the text stays', value));
    return withoutLinks(value);
  }
  if (Array.isArray(value)) {
    let out: unknown[] | undefined;
    const found: Issue[] = [];
    for (let i = 0; i < value.length; i++) {
      const v: unknown = value[i];
      if (typeof v !== 'string' && typeof v !== 'object') continue;
      const next = stripLinks(v, childPath(path, i), found);
      if (next !== v) (out ??= value.slice())[i] = next;
    }
    // One warning per array is enough (a text array can hold a link per point).
    if (found[0]) issues.push(found[0]);
    return out ?? value;
  }
  if (!isPlainObject(value)) return value;
  let out: Record<string, unknown> | undefined;
  for (const [key, v] of Object.entries(value)) {
    if (typeof v !== 'string' && typeof v !== 'object') continue;
    const next = stripLinks(v, childPath(path, key), issues);
    if (next === v) continue;
    out ??= { ...value };
    Object.defineProperty(out, key, {
      value: next,
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }
  return out ?? value;
}

interface UrlGuard {
  readonly allowed: readonly string[];
  readonly base: string | undefined;
  readonly issues: Issue[];
}

const NOT_ALLOWED = 'is not loaded: its origin is not in config.allowedOrigins';

function guardTexture(
  container: Record<string, unknown>,
  key: 'environment' | 'matcap',
  path: string,
  urls: UrlGuard,
): Record<string, unknown> {
  const texture = container[key];
  if (typeof texture !== 'string' || texture === '') return container;
  if (key === 'environment' && (texture === 'studio' || texture === 'city')) return container;
  if (isAllowedUrl(texture, urls.allowed, urls.base)) return container;
  urls.issues.push(blocked(`${path}.${key}`, `the texture ${NOT_ALLOWED}`, texture));
  const { [key]: _, ...rest } = container;
  return rest;
}

function guardMaterial(
  owner: Record<string, unknown>,
  path: string,
  urls: UrlGuard,
): Record<string, unknown> {
  const material = owner['material'];
  if (!isPlainObject(material)) return owner;
  const next = guardTexture(material, 'matcap', `${path}.material`, urls);
  return next === material ? owner : { ...owner, material: next };
}

/** Layout images and environment textures, including those supplied by a template. */
function guardLayout(layout: unknown, path: string, urls: UrlGuard): unknown {
  if (!isPlainObject(layout)) return layout;
  let out = layout;
  const images = layout['images'];
  if (Array.isArray(images)) {
    let changed = false;
    const next = images.map((image: unknown, i) => {
      if (!isPlainObject(image) || typeof image['source'] !== 'string') return image;
      if (isAllowedUrl(image['source'], urls.allowed, urls.base)) return image;
      changed = true;
      urls.issues.push(
        blocked(`${path}.images[${i}].source`, `the image ${NOT_ALLOWED}`, image['source']),
      );
      const { source: _, ...rest } = image;
      return rest;
    });
    if (changed) out = { ...out, images: next };
  }
  // A template's `imagedefaults.source` applies to every image without its own.
  const imageDefaults = layout['imagedefaults'];
  if (
    isPlainObject(imageDefaults) &&
    typeof imageDefaults['source'] === 'string' &&
    !isAllowedUrl(imageDefaults['source'], urls.allowed, urls.base)
  ) {
    urls.issues.push(
      blocked(`${path}.imagedefaults.source`, `the image ${NOT_ALLOWED}`, imageDefaults['source']),
    );
    const { source: _, ...rest } = imageDefaults;
    out = { ...out, imagedefaults: rest };
  }
  for (const key of Object.keys(layout)) {
    if (!subplotIdForKey(key, 'scene', 'scene')) continue;
    const scene = layout[key];
    if (!isPlainObject(scene)) continue;
    const lighting = scene['lighting'];
    if (!isPlainObject(lighting)) continue;
    const next = guardTexture(lighting, 'environment', `${path}.${key}.lighting`, urls);
    if (next !== lighting) {
      if (out === layout) out = { ...out };
      out[key] = { ...scene, lighting: next };
    }
  }
  const template = out['template'];
  if (isPlainObject(template)) {
    const tl = guardLayout(template['layout'], `${path}.template.layout`, urls);
    let td = template['data'];
    if (isPlainObject(td)) {
      const types = Object.entries(td).map(
        ([type, list]) => [type, guardTraces(list, `${path}.template.data.${type}`, urls)] as const,
      );
      if (types.some(([type, list]) => list !== (td as Record<string, unknown>)[type])) {
        td = Object.fromEntries(types);
      }
    }
    if (tl !== template['layout'] || td !== template['data']) {
      out = { ...out, template: { ...template, layout: tl, data: td } };
    }
  }
  return out;
}

/** Does a style-rule condition use `regex`, at any depth (`and`, `or`, `not`)? */
function hasRegex(cond: unknown, depth = 0): boolean {
  if (depth > 64) return true;
  if (Array.isArray(cond)) return cond.some((c) => hasRegex(c, depth + 1));
  if (!isPlainObject(cond)) return false;
  return Object.entries(cond).some(([k, v]) => k === 'regex' || hasRegex(v, depth + 1));
}

/** A `set` key that `parsePath` reads as `marker` → `image` (`marker.image`, `marker.image[0]`). */
const MARKER_IMAGE = /^marker\.image(?:$|[.[])/;

/**
 * Style rules run after this guard: a rule's `marker.image` is checked like the trace's own, and a
 * rule with a `regex` condition is removed (a figure's pattern can take minutes on every point).
 */
function guardStyleRules(rules: unknown[], path: string, urls: UrlGuard): unknown[] {
  let out: unknown[] | undefined;
  rules.forEach((rule: unknown, i) => {
    if (!isPlainObject(rule)) return;
    const rulePath = `${path}[${i}]`;
    if (hasRegex(rule['when'])) {
      urls.issues.push(
        blocked(
          `${rulePath}.when`,
          'the rule was removed: regex conditions are not run on an untrusted figure',
          undefined,
        ),
      );
      (out ??= rules.slice())[i] = undefined;
      return;
    }
    const set = rule['set'];
    if (!isPlainObject(set)) return;
    let next: Record<string, unknown> | undefined;
    for (const [key, v] of Object.entries(set)) {
      if (!MARKER_IMAGE.test(key) || typeof v !== 'string' || v === '') continue;
      if (isAllowedUrl(v, urls.allowed, urls.base)) continue;
      urls.issues.push(blocked(`${rulePath}.set.${key}`, `a marker image ${NOT_ALLOWED}`, v));
      delete (next ??= { ...set })[key];
    }
    if (next) (out ??= rules.slice())[i] = { ...rule, set: next };
  });
  return out ? out.filter((r) => r !== undefined) : rules;
}

/**
 * A trace's custom GeoJSON, marker images (one URL, or one per point), material textures, style
 * rules, and a decision tree's card links.
 */
function guardTraces(traces: unknown, path: string, urls: UrlGuard): unknown {
  if (!Array.isArray(traces)) return traces;
  let out: unknown[] | undefined;
  traces.forEach((value: unknown, i) => {
    if (!isPlainObject(value)) return;
    const tracePath = `${path}[${i}]`;
    let trace = guardMaterial(value, tracePath, urls);
    const rules = trace['styleRules'];
    if (Array.isArray(rules)) {
      const next = guardStyleRules(rules, `${tracePath}.styleRules`, urls);
      if (next !== rules) trace = { ...trace, styleRules: next };
    }
    // A decision tree's card links (a data array, or a dataset column): the only trace `href`.
    // Any trace's, as a frame's trace may update a tree without naming its type.
    if (trace['href'] !== undefined) {
      urls.issues.push(
        blocked(`${tracePath}.href`, 'card links were removed; the cards stay', undefined),
      );
      const { href: _, ...rest } = trace;
      trace = rest;
    }
    const line = trace['line'];
    if (isPlainObject(line)) {
      const next = guardMaterial(line, `${tracePath}.line`, urls);
      if (next !== line) trace = { ...trace, line: next };
    }
    if (trace !== value) (out ??= traces.slice())[i] = trace;
    const geojson = trace['geojson'];
    if (typeof geojson === 'string' && geojson && !isAllowedUrl(geojson, urls.allowed, urls.base)) {
      urls.issues.push(blocked(`${tracePath}.geojson`, `the GeoJSON ${NOT_ALLOWED}`, geojson));
      const { geojson: _, ...other } = trace;
      trace = other;
      (out ??= traces.slice())[i] = trace;
    }
    const marker = trace['marker'];
    if (!isPlainObject(marker)) return;
    const image = marker['image'];
    const ok = (v: unknown): boolean =>
      typeof v !== 'string' || v === '' || isAllowedUrl(v, urls.allowed, urls.base);
    let next: unknown = image;
    if (typeof image === 'string' && !ok(image)) next = undefined;
    else if (Array.isArray(image) && !image.every(ok)) next = image.map((v) => (ok(v) ? v : null));
    if (next === image) return;
    urls.issues.push(blocked(`${tracePath}.marker.image`, `a marker image ${NOT_ALLOWED}`, image));
    const { image: _, ...rest } = marker;
    (out ??= traces.slice())[i] = {
      ...trace,
      marker: next === undefined ? rest : { ...rest, image: next },
    };
  });
  return out ?? traces;
}

/** Datasets that a chart loads from a URL. A blocked one keeps an empty URL, which nothing loads. */
function guardDatasets(datasets: unknown, urls: UrlGuard): unknown {
  if (!isPlainObject(datasets)) return datasets;
  let out = datasets;
  for (const [name, source] of Object.entries(datasets)) {
    const url = isPlainObject(source) ? source['url'] : undefined;
    if (typeof url !== 'string' || url === '' || isAllowedUrl(url, urls.allowed, urls.base))
      continue;
    urls.issues.push(blocked(`datasets.${name}.url`, `the dataset ${NOT_ALLOWED}`, url));
    if (out === datasets) out = { ...datasets };
    out[name] = { url: '' };
  }
  return out;
}

/**
 * Check an untrusted figure's limits and remove what it may not do (see the module comment).
 * Throws a `ValidationError` (code `limit-exceeded`) when a limit is exceeded; otherwise returns
 * the figure, copied where something was removed, and a `blocked-content` warning per removal.
 */
export function guardUntrusted<F>(figure: F, options: UntrustedOptions = {}): GuardResult<F> {
  const over = checkLimits(figure, options.limits);
  if (over) throw new ValidationError(over);
  if (!isPlainObject(figure)) return { figure, issues: [] };
  const issues: Issue[] = [];
  const config = isPlainObject(figure['config']) ? figure['config'] : undefined;
  const allowed =
    options.allowedOrigins ??
    (Array.isArray(config?.['allowedOrigins'])
      ? (config['allowedOrigins'] as unknown[]).filter((o): o is string => typeof o === 'string')
      : []);
  const out: Record<string, unknown> = { ...figure };
  for (const key of ['data', 'layout', 'frames', 'datasets'] as const) {
    if (key in out) out[key] = stripLinks(out[key], key, issues);
  }
  const urls: UrlGuard = { allowed, base: options.base, issues };
  if ('datasets' in out) out['datasets'] = guardDatasets(out['datasets'], urls);
  out['data'] = guardTraces(out['data'], 'data', urls);
  out['layout'] = guardLayout(out['layout'], 'layout', urls);
  if (Array.isArray(out['frames'])) {
    out['frames'] = out['frames'].map((frame: unknown, i) => {
      if (!isPlainObject(frame)) return frame;
      const data = guardTraces(frame['data'], `frames[${i}].data`, urls);
      const layout = guardLayout(frame['layout'], `frames[${i}].layout`, urls);
      return data === frame['data'] && layout === frame['layout']
        ? frame
        : { ...frame, data, layout };
    });
  }
  if (config) {
    let next = config;
    const topojson = config['topojsonURL'];
    if (
      typeof topojson === 'string' &&
      topojson !== '' &&
      !isAllowedUrl(topojson, allowed, options.base)
    ) {
      issues.push(
        blocked(
          'config.topojsonURL',
          'not used: its origin is not in config.allowedOrigins (the bundled basemaps are)',
          topojson,
        ),
      );
      next = { ...next, topojsonURL: '' };
    }
    const buttons = config['modeBarButtonsToAdd'];
    if (Array.isArray(buttons) && buttons.some((b) => typeof b !== 'string')) {
      issues.push(
        blocked(
          'config.modeBarButtonsToAdd',
          'custom buttons were removed (their icons are markup); built-in button names stay',
          undefined,
        ),
      );
      next = { ...next, modeBarButtonsToAdd: buttons.filter((b) => typeof b === 'string') };
    }
    out['config'] = next;
  }
  return issues.length === 0 ? { figure, issues } : { figure: out as F, issues };
}
