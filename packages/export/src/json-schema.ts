/**
 * JSON Schema (draft 2020-12) for Holochart figures (backlogv3 V3-AG2), generated from the same
 * attribute schema as `plot-schema.json`, so the two never drift.
 *
 * Model providers' tool and structured-output APIs take JSON Schema, and they cannot follow a
 * `$ref` to another file. So every file is self-contained except `figure.schema.json`, which
 * refers to the others by relative URL for validators that load them all:
 *
 * - `traces/<type>.schema.json`: one trace type, every attribute ("full" profile).
 * - `traces/<type>.core.schema.json`: the attributes the gallery uses for that type ("core"
 *   profile), small enough to pass as a tool's input schema. See `core-profile.json`.
 * - `layout.schema.json`, `config.schema.json`, `figure.schema.json`.
 *
 * Mapping from the attribute DSL (`packages/core/src/schema/types.ts`):
 *
 * - Containers are closed objects (`additionalProperties: false`), so a misspelt key fails.
 *   Subplot families (`xaxis` with `subplot: 'x'`) also match `xaxis2`, `xaxis3`, … through
 *   `patternProperties`. Item arrays (`annotations`) are arrays of their item object.
 * - `data_array` accepts an array, a typed-array spec (`{ dtype, bdata, shape? }`, what
 *   `chartToJSON` writes) or a dataset column (`'@column'`). `arrayOk` leaves accept the scalar or
 *   one value per point. `function` leaves are left out: JSON cannot hold a function.
 * - `description`, `enum`, bounds and defaults are kept. Identical containers in one file (each
 *   trace's `colorbar`, `font`, …) are written once under `$defs`.
 */
import type { JSONSchemaNode, PlotSchema } from '@mk7s/holochart-core';

/** A JSON Schema object. */
export type JsonSchema = { [key: string]: unknown };

/** Attribute paths kept by the core profile (`marker.color`, `line.width`, …). */
export interface CoreProfile {
  /** By trace type. Types without an entry get no core schema. */
  readonly traces: Readonly<Record<string, readonly string[]>>;
  /** Layout paths; subplot families under their first key (`xaxis.title.text`). */
  readonly layout?: readonly string[];
}

export interface JsonSchemaOptions {
  /** Absolute base URL the files are published under, ending in `/`. */
  readonly baseUrl: string;
  /** Holochart version, recorded in each file's `$comment`. */
  readonly version?: string;
  /** The core profile; without it no `*.core.schema.json` files are written. */
  readonly coreProfile?: CoreProfile;
}

const DRAFT = 'https://json-schema.org/draft/2020-12/schema';

/** Attributes every core trace schema keeps, whatever the gallery uses. */
const ALWAYS_CORE = ['type', 'name', 'visible', 'showlegend', 'dataset', 'hovertemplate', 'text'];

/** Containers smaller than this (as JSON text) are inlined even when repeated. */
const MIN_SHARED_SIZE = 400;

const SHARED_DEFS: JsonSchema = {
  DatasetColumn: {
    type: 'string',
    pattern: '^@.+',
    description:
      "A column of the figure's `datasets`, named on the trace with `dataset`: `'@revenue'`.",
  },
  TypedArraySpec: {
    type: 'object',
    description:
      'A typed array as `chartToJSON` and plotly.py write it: little-endian bytes in base64.',
    properties: {
      dtype: { enum: ['f8', 'f4', 'i4', 'u4', 'i2', 'u2', 'i1', 'u1', 'u1c'] },
      bdata: { type: 'string' },
      shape: { type: 'string', pattern: '^\\d+(,\\d+)?$' },
    },
    required: ['dtype', 'bdata'],
    additionalProperties: false,
  },
  DataArray: {
    description: 'A column of values: an array, a typed-array spec or a dataset column.',
    anyOf: [
      { type: 'array' },
      { $ref: '#/$defs/TypedArraySpec' },
      { $ref: '#/$defs/DatasetColumn' },
    ],
  },
};

type Leaf = JSONSchemaNode & { valType: string };

function isLeaf(node: JSONSchemaNode): node is Leaf {
  return typeof node['valType'] === 'string';
}

function isContainer(node: unknown): node is JSONSchemaNode {
  return (
    typeof node === 'object' &&
    node !== null &&
    !Array.isArray(node) &&
    (node as JSONSchemaNode)['role'] !== undefined &&
    ((node as JSONSchemaNode)['role'] === 'object' || (node as JSONSchemaNode)['role'] === 'items')
  );
}

/** Keys of a container node that are its metadata, not child attributes. */
const CONTAINER_META = new Set([
  'role',
  'description',
  'editType',
  'subplot',
  'itemName',
  'items',
  'deprecated',
  'since',
  'plotlyPath',
  'animatable',
  'examples',
]);

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function withMeta(schema: JsonSchema, node: JSONSchemaNode): JsonSchema {
  const out: JsonSchema = {};
  if (typeof node['description'] === 'string') out['description'] = node['description'];
  if (typeof node['deprecated'] === 'string') {
    out['deprecated'] = true;
    out['description'] =
      `Deprecated: ${node['deprecated']}${out['description'] ? ` ${String(out['description'])}` : ''}`;
  }
  Object.assign(out, schema);
  if (node['dflt'] !== undefined && node['dflt'] !== null) out['default'] = node['dflt'];
  return out;
}

/** The schema of one value of a leaf (no per-point arrays). */
function scalarSchema(node: Leaf): JsonSchema | undefined {
  const bounds = (s: JsonSchema): JsonSchema => {
    if (typeof node['min'] === 'number') s['minimum'] = node['min'];
    if (typeof node['max'] === 'number') s['maximum'] = node['max'];
    return s;
  };
  const extras = Array.isArray(node['extras']) ? (node['extras'] as unknown[]) : [];
  const withExtras = (s: JsonSchema): JsonSchema =>
    extras.length ? { anyOf: [s, { enum: extras }] } : s;
  switch (node.valType) {
    case 'number':
    case 'angle':
      return withExtras(bounds({ type: 'number' }));
    case 'integer':
      return withExtras(bounds({ type: 'integer' }));
    case 'string': {
      const s: JsonSchema = { type: node['strict'] ? 'string' : ['string', 'number'] };
      if (node['noBlank']) s['minLength'] = 1;
      return s;
    }
    case 'boolean':
      return { type: 'boolean' };
    case 'enumerated':
      return { enum: (node['values'] as unknown[] | undefined) ?? [] };
    case 'flaglist': {
      const flags = ((node['flags'] as string[] | undefined) ?? []).map(escapeRegExp).join('|');
      return withExtras({ type: 'string', pattern: `^(?:${flags})(?:\\+(?:${flags}))*$` });
    }
    case 'color':
      return { type: 'string', description: 'A CSS color.' };
    case 'colorlist':
      return {
        anyOf: [
          { type: 'array', items: { type: 'string' } },
          { type: 'string', description: "A registered colorway's name, e.g. 'Safe'." },
        ],
      };
    case 'colorscale':
      return {
        anyOf: [
          { type: 'string', description: "A named colorscale, e.g. 'Viridis'." },
          {
            type: 'array',
            items: {
              type: 'array',
              prefixItems: [{ type: 'number', minimum: 0, maximum: 1 }, { type: 'string' }],
              minItems: 2,
              maxItems: 2,
            },
          },
        ],
      };
    case 'subplotid': {
      const base = typeof node['dflt'] === 'string' ? node['dflt'].replace(/\d+$/, '') : '';
      const s: JsonSchema = base
        ? { type: 'string', pattern: `^${escapeRegExp(base)}(?:[2-9]|[1-9]\\d+)?$` }
        : { type: 'string' };
      return withExtras(s);
    }
    case 'data_array':
      return { $ref: '#/$defs/DataArray' };
    case 'info_array': {
      const items = node['items'];
      if (Array.isArray(items)) {
        const prefix = items.map((i) => scalarSchema(i as Leaf) ?? {});
        const s: JsonSchema = { type: 'array', prefixItems: prefix };
        if (!node['freeLength']) {
          s['minItems'] = prefix.length;
          s['maxItems'] = prefix.length;
        }
        return s;
      }
      if (items && typeof items === 'object') {
        return { type: 'array', items: scalarSchema(items as Leaf) ?? {} };
      }
      return { type: 'array' };
    }
    case 'any':
      return {};
    case 'function':
      return undefined;
    default:
      return {};
  }
}

function leafSchema(node: Leaf): JsonSchema | undefined {
  const scalar = scalarSchema(node);
  if (scalar === undefined) return undefined;
  if (!node['arrayOk']) return withMeta(scalar, node);
  const perPoint =
    node.valType === 'color'
      ? // One per point, or nested (a table's colors per column, then per row).
        { type: ['string', 'number', 'null', 'array'] }
      : { anyOf: [scalar, { type: 'null' }, { type: 'array' }] };
  const numeric =
    node.valType === 'number' || node.valType === 'integer' || node.valType === 'angle';
  const anyOf: JsonSchema[] = [scalar, { type: 'array', items: perPoint }];
  if (numeric || node.valType === 'color') anyOf.push({ $ref: '#/$defs/TypedArraySpec' });
  anyOf.push({ $ref: '#/$defs/DatasetColumn' });
  return withMeta({ anyOf }, node);
}

/** Child attributes of a container node, in declaration order. */
function childrenOf(node: JSONSchemaNode): [string, JSONSchemaNode][] {
  const out: [string, JSONSchemaNode][] = [];
  for (const [key, value] of Object.entries(node)) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) continue;
    // A metadata key that holds a leaf is an attribute of that name (a polar trace's `subplot`).
    if (CONTAINER_META.has(key) && (value as JSONSchemaNode)['valType'] === undefined) continue;
    out.push([key, value as JSONSchemaNode]);
  }
  return out;
}

/**
 * Convert a container. `keep` limits it to some attribute paths (the core profile): a child is
 * kept when its path, or a path under it, is listed.
 */
function containerSchema(
  node: JSONSchemaNode,
  keep?: ReadonlySet<string>,
  prefix = '',
): JsonSchema {
  if (node['role'] === 'items') {
    const item = containerSchema(node['items'] as JSONSchemaNode, keep, prefix);
    return withMeta({ type: 'array', items: item }, node);
  }
  const properties: JsonSchema = {};
  const patternProperties: JsonSchema = {};
  for (const [key, child] of childrenOf(node)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (keep && !keep.has(path) && ![...keep].some((p) => p.startsWith(`${path}.`))) continue;
    // A container kept by its own path (set as a whole in the gallery) keeps all of itself.
    const inner = keep?.has(path) ? undefined : keep;
    const schema = isLeaf(child)
      ? leafSchema(child)
      : isContainer(child)
        ? containerSchema(child, inner, path)
        : undefined;
    if (schema === undefined) continue;
    properties[key] = schema;
    if (isContainer(child) && typeof child['subplot'] === 'string') {
      patternProperties[`^${escapeRegExp(key)}(?:[2-9]|[1-9]\\d+)$`] = schema;
    }
  }
  const out: JsonSchema = { type: 'object', properties };
  if (Object.keys(patternProperties).length) out['patternProperties'] = patternProperties;
  out['additionalProperties'] = false;
  return withMeta(out, node);
}

/**
 * Move repeated large containers into `$defs`, replacing each copy with a `$ref`. Names come from
 * the property the container first appears under.
 */
function shareRepeats(root: JsonSchema): JsonSchema {
  const counts = new Map<string, { count: number; name: string }>();
  const visit = (value: unknown, name: string): void => {
    if (Array.isArray(value)) {
      for (const v of value) visit(v, name);
      return;
    }
    if (typeof value !== 'object' || value === null) return;
    const obj = value as JsonSchema;
    if (obj['type'] === 'object' && obj['properties']) {
      const key = JSON.stringify(obj);
      if (key.length >= MIN_SHARED_SIZE) {
        const entry = counts.get(key);
        if (entry) entry.count++;
        else counts.set(key, { count: 1, name });
      }
    }
    for (const [k, v] of Object.entries(obj))
      visit(v, k === 'properties' || k === 'items' ? name : k);
  };
  visit(root, 'root');
  const defs: JsonSchema = {};
  const names = new Map<string, string>();
  const used = new Set(Object.keys(SHARED_DEFS));
  for (const [key, { count, name }] of counts) {
    if (count < 2) continue;
    let defName = name.replace(/[^A-Za-z0-9_]/g, '_') || 'Object';
    for (let i = 2; used.has(defName); i++) defName = `${name}_${i}`;
    used.add(defName);
    names.set(key, defName);
  }
  if (names.size === 0) return root;
  const replace = (value: unknown, top: boolean): unknown => {
    if (Array.isArray(value)) return value.map((v) => replace(v, false));
    if (typeof value !== 'object' || value === null) return value;
    const obj = value as JsonSchema;
    if (!top && obj['type'] === 'object' && obj['properties']) {
      const name = names.get(JSON.stringify(obj));
      if (name) return { $ref: `#/$defs/${name}` };
    }
    const out: JsonSchema = {};
    for (const [k, v] of Object.entries(obj)) out[k] = replace(v, false);
    return out;
  };
  for (const [key, name] of names) {
    defs[name] = replace(JSON.parse(key) as JsonSchema, true);
  }
  const replaced = replace(root, true) as JsonSchema;
  replaced['$defs'] = { ...(replaced['$defs'] as JsonSchema | undefined), ...defs };
  return replaced;
}

function document(
  id: string,
  title: string,
  body: JsonSchema,
  options: JsonSchemaOptions,
  defs = true,
): JsonSchema {
  const shared = shareRepeats(body);
  const out: JsonSchema = {
    $schema: DRAFT,
    $id: `${options.baseUrl}${id}`,
    title,
    ...(options.version
      ? { $comment: `Holochart ${options.version}. Generated by tools/schema-gen.` }
      : {}),
    ...shared,
  };
  if (defs) out['$defs'] = { ...SHARED_DEFS, ...(shared['$defs'] as JsonSchema | undefined) };
  return out;
}

/** A trace type's schema, `type` fixed to its name. */
function traceSchema(
  type: string,
  attributes: JSONSchemaNode,
  keep?: ReadonlySet<string>,
): JsonSchema {
  const schema = containerSchema(attributes, keep);
  const properties = schema['properties'] as JsonSchema;
  properties['type'] = {
    const: type,
    description:
      type === 'scatter'
        ? 'Trace type. `scatter` is the default when it is left out.'
        : 'Trace type.',
  };
  if (type !== 'scatter') schema['required'] = ['type'];
  return schema;
}

/** Every file, by path relative to `baseUrl` (`figure.schema.json`, `traces/bar.schema.json`, …). */
export function figureJsonSchemas(
  plot: PlotSchema,
  options: JsonSchemaOptions,
): Record<string, JsonSchema> {
  const files: Record<string, JsonSchema> = {};
  const types = Object.keys(plot.traces).sort();
  for (const type of types) {
    const attributes = plot.traces[type]!.attributes;
    files[`traces/${type}.schema.json`] = document(
      `traces/${type}.schema.json`,
      `Holochart ${type} trace`,
      traceSchema(type, attributes),
      options,
    );
    const paths = options.coreProfile?.traces[type];
    if (paths) {
      const keep = new Set([...ALWAYS_CORE, ...paths]);
      // Every top-level data array stays: they are what a trace is for.
      for (const [key, child] of childrenOf(attributes)) {
        if (isLeaf(child) && child.valType === 'data_array') keep.add(key);
      }
      files[`traces/${type}.core.schema.json`] = document(
        `traces/${type}.core.schema.json`,
        `Holochart ${type} trace (core attributes)`,
        traceSchema(type, attributes, keep),
        options,
      );
    }
  }
  files['layout.schema.json'] = document(
    'layout.schema.json',
    'Holochart layout',
    containerSchema(plot.layout.attributes),
    options,
  );
  const layoutCore = options.coreProfile?.layout;
  if (layoutCore) {
    files['layout.core.schema.json'] = document(
      'layout.core.schema.json',
      'Holochart layout (core attributes)',
      containerSchema(plot.layout.attributes, new Set(layoutCore)),
      options,
    );
  }
  files['config.schema.json'] = document(
    'config.schema.json',
    'Holochart config',
    containerSchema(plot.config.attributes),
    options,
  );

  const branches: JsonSchema[] = types.map((type) => ({
    if: { properties: { type: { const: type } }, required: ['type'] },
    then: { $ref: `traces/${type}.schema.json` },
  }));
  if (types.includes('scatter')) {
    branches.push({
      if: { not: { required: ['type'] } },
      then: { $ref: 'traces/scatter.schema.json' },
    });
  }
  files['figure.schema.json'] = document(
    'figure.schema.json',
    'Holochart figure',
    {
      description:
        "A Holochart figure: Plotly's `{ data, layout, config, frames }`, plus `datasets` for named columns.",
      type: 'object',
      properties: {
        data: {
          type: 'array',
          description: 'The traces.',
          items: {
            type: 'object',
            properties: { type: { enum: types } },
            allOf: branches,
          },
        },
        layout: { $ref: 'layout.schema.json' },
        config: { $ref: 'config.schema.json' },
        frames: {
          type: 'array',
          description: 'Animation frames: `{ name, data, layout, traces, group }`.',
          items: { type: 'object' },
        },
        datasets: {
          type: 'object',
          description:
            "Named tables, referenced from traces with `dataset` and `'@column'`: columns, or `{ url, format }` of a csv, tsv, json, arrow or parquet file.",
          additionalProperties: { type: 'object' },
        },
      },
      additionalProperties: false,
    },
    options,
    false,
  );
  return files;
}
