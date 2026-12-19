/**
 * Figure validation (plan E1.3): walk user input against the schema and report every unknown
 * attribute, invalid value, deprecated attribute, unknown trace type and unknown template.
 *
 * Validation never throws and never mutates input, whatever it is given (property-tested). It
 * does not look inside data arrays or per-point arrays: those can hold millions of values and bad
 * points are handled (skipped) by the calc stage.
 */
import { configSchema } from '../config/schema.ts';
import { coerceValue, describeExpected } from '../coerce/coerce.ts';
import { resolveDataRefs } from '../data/datasets.ts';
import type { FigureInput } from '../defaults/types.ts';
import type { Registry } from '../registry/types.ts';
import { resolveChild } from '../schema/walk.ts';
import type { AttrSpec, ObjectNode, SchemaNode } from '../schema/types.ts';
import { isPlainObject } from '../util/objects.ts';
import { issueUrl, type Issue, type IssueFix, type PatchOp } from './issues.ts';
import { childPointer, toPointer } from './patch.ts';
import { suggest } from './suggest.ts';
import { findSuspicious } from './suspicious.ts';
import { layoutKeyPackage, traceAddOnImport, tracePackage } from './trace-packages.ts';

/** Schema validation options, without the optional data heuristics. */
export interface ValidateSchemaOptions {
  /** The figure's `config`, validated against the config schema. */
  config?: unknown;
  /** The figure's `datasets`, used to resolve `'@column'` references (plan E1.6). */
  datasets?: FigureInput['datasets'];
}

/** Options for {@link validate}. */
export interface ValidateOptions extends ValidateSchemaOptions {
  /**
   * Also look at the data for figures that are valid but probably wrong (code `suspicious`): a
   * log axis with data at or below zero, a pie with negative values, a trace whose points all
   * fall outside a fixed axis range, … Reads the data arrays, so it is off by default.
   */
  suspicious?: boolean;
}

function preview(v: unknown): string {
  if (typeof v === 'string') return `'${v.length > 40 ? `${v.slice(0, 40)}…` : v}'`;
  if (typeof v === 'function') return 'a function';
  if (Array.isArray(v)) return `an array of length ${v.length}`;
  if (typeof v === 'object' && v !== null) return 'an object';
  return String(v);
}

function childPath(base: string, key: string | number): string {
  return typeof key === 'number' ? `${base}[${key}]` : base === '' ? key : `${base}.${key}`;
}

/**
 * An issue's fix. Its summary ships in production builds on purpose: the build's
 * description-stripping plugin only removes schema descriptions, and a fix needs its own.
 */
function fixOf(patch: PatchOp[], summary: string, safe: boolean): IssueFix {
  return { patch, description: summary, safe };
}

/** Does `a` differ from `b` only in letter case? Such a fix is safe: the intent is plain. */
function caseOnly(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

/** Drop the value: the chart ignores it (or uses the default) already, so this is safe. */
function removeFix(pointer: string, what: string): IssueFix {
  return fixOf([{ op: 'remove', path: pointer }], `remove ${what}`, true);
}

/** The nearest accepted spelling of an invalid enumerated or flaglist string, if any. */
function nearestValue(spec: AttrSpec, value: string): string | undefined {
  const strings = (list: readonly unknown[] | undefined): string[] =>
    (list ?? []).filter((v): v is string => typeof v === 'string');
  if (spec.valType === 'enumerated') return suggest(value, strings(spec.values));
  if (spec.valType !== 'flaglist') return undefined;
  const extra = suggest(value, strings(spec.extras));
  if (extra !== undefined) return extra;
  const flags = strings(spec.flags);
  const parts = value.split('+').map((part) => suggest(part.trim(), flags));
  return parts.every((p) => p !== undefined) ? [...new Set(parts)].join('+') : undefined;
}

function invalidValueFix(spec: AttrSpec, value: unknown, path: string): IssueFix {
  const pointer = toPointer(path);
  const near = typeof value === 'string' ? nearestValue(spec, value) : undefined;
  if (near !== undefined && near !== value) {
    return fixOf(
      [{ op: 'replace', path: pointer, value: near }],
      `replace '${value as string}' with '${near}'`,
      caseOnly(near, value as string),
    );
  }
  return removeFix(pointer, `the invalid value of ${path} (the default is used)`);
}

/** A clamped value small enough to write back (not a data array). */
function clampFix(value: unknown, adjusted: unknown, path: string): IssueFix | undefined {
  // A per-point array that was clamped stays a data question: no patch rewrites the data.
  const small =
    typeof adjusted === 'number' ||
    typeof adjusted === 'string' ||
    (Array.isArray(adjusted) && Array.isArray(value) && adjusted.length <= 16);
  if (!small || Object.is(adjusted, value)) return undefined;
  return fixOf(
    [{ op: 'replace', path: toPointer(path), value: adjusted }],
    `replace with ${JSON.stringify(adjusted)}, the value the chart uses`,
    true,
  );
}

/**
 * A string or number where a container with a `text` attribute belongs (`title: 'Sales'`, Plotly's
 * older form) means `{ text: … }`; anything else in place of an object is dropped.
 */
function containerFix(node: ObjectNode, value: unknown, path: string): IssueFix {
  const text = node.children['text'];
  if (
    (typeof value === 'string' || typeof value === 'number') &&
    text?.kind === 'attr' &&
    text.valType === 'string'
  ) {
    return fixOf(
      [{ op: 'replace', path: toPointer(path), value: { text: String(value) } }],
      `write ${path} as { text: ${JSON.stringify(String(value))} }`,
      true,
    );
  }
  return removeFix(toPointer(path), `${path} (the chart ignores it)`);
}

/** Rename a misspelled key, or drop it when the right key is already there. */
function unknownKeyFix(
  parentPath: string,
  parent: Record<string, unknown>,
  key: string,
  suggestion: string | undefined,
): IssueFix {
  const from = childPointer(parentPath, key);
  if (suggestion === undefined || Object.prototype.hasOwnProperty.call(parent, suggestion)) {
    return removeFix(from, `'${key}' (the chart ignores it)`);
  }
  return fixOf(
    [{ op: 'move', from, path: childPointer(parentPath, suggestion) }],
    `rename '${key}' to '${suggestion}'`,
    caseOnly(key, suggestion),
  );
}

function checkAttr(spec: AttrSpec, value: unknown, path: string, issues: Issue[]): void {
  if (value === undefined || value === null) return;
  if (spec.deprecated !== undefined) {
    issues.push({
      path,
      message: `is deprecated: ${spec.deprecated}`,
      value,
      code: 'deprecated',
      severity: 'warning',
    });
  }
  // A style function (E8.6, ADR-012): evaluated per point by the runtime.
  const perPoint = spec.arrayOk === true && spec.perPoint !== false;
  if (perPoint && typeof value === 'function') return;
  const r = coerceValue(spec, value);
  const expected = describeExpected(spec);
  if (!r.ok) {
    const fallback = spec.dflt === undefined ? 'ignored' : 'using the default';
    const hint =
      typeof value === 'function' && spec.valType !== 'function' && !perPoint
        ? '; style functions work only on per-point (arrayOk) attributes'
        : '';
    issues.push({
      path,
      message: `invalid value ${preview(value)}; expected ${expected} (${fallback}${hint})`,
      value,
      expected,
      code: 'invalid-value',
      severity: 'error',
      fix: invalidValueFix(spec, value, path),
    });
  } else if (r.note !== undefined) {
    const fix = clampFix(value, r.value, path);
    issues.push({
      path,
      message: r.note,
      value,
      expected,
      code: 'out-of-range',
      severity: 'warning',
      ...(fix ? { fix } : {}),
    });
  }
}

function checkNode(node: SchemaNode, value: unknown, path: string, issues: Issue[]): void {
  if (node.kind === 'attr') {
    checkAttr(node, value, path, issues);
    return;
  }
  if (value === undefined || value === null) return;
  if (node.kind === 'items') {
    if (!Array.isArray(value)) {
      issues.push({
        path,
        message: `expected an array of ${node.itemName} objects, got ${preview(value)}`,
        value,
        expected: `an array of ${node.itemName} objects`,
        code: 'invalid-container',
        severity: 'error',
        fix: removeFix(toPointer(path), `${path} (the chart ignores it)`),
      });
      return;
    }
    value.forEach((item, i) => checkNode(node.item, item, childPath(path, i), issues));
    return;
  }
  if (!isPlainObject(value)) {
    issues.push({
      path,
      message: `expected an object, got ${preview(value)}`,
      value,
      expected: 'an object',
      code: 'invalid-container',
      severity: 'error',
      fix: containerFix(node, value, path),
    });
    return;
  }
  checkObject(node, value, path, issues);
}

function checkObject(
  node: ObjectNode,
  value: Record<string, unknown>,
  path: string,
  issues: Issue[],
): void {
  for (const [key, v] of Object.entries(value)) {
    // Underscore keys are internal (e.g. `_index` when full output is fed back in).
    if (key.startsWith('_')) continue;
    const child = resolveChild(node, key);
    const p = childPath(path, key);
    if (child === undefined) {
      const suggestion = suggest(key, Object.keys(node.children));
      issues.push({
        path: p,
        message: `unknown attribute '${key}'${suggestion !== undefined ? `; did you mean '${suggestion}'?` : ''}`,
        value: v,
        code: 'unknown-attribute',
        severity: 'warning',
        ...(suggestion !== undefined ? { suggestion } : {}),
        fix: unknownKeyFix(path, value, key, suggestion),
      });
      continue;
    }
    checkNode(child, v, p, issues);
  }
}

/** The item schema a template's `<itemName>defaults` key applies to, if `key` is one. */
function itemDefaultsNode(layout: ObjectNode, key: string): ObjectNode | undefined {
  const itemName = key.slice(0, -'defaults'.length);
  for (const child of Object.values(layout.children)) {
    if (child.kind === 'items' && child.itemName === itemName) return child.item;
  }
  return undefined;
}

function checkTemplate(template: unknown, registry: Registry, issues: Issue[]): void {
  const path = 'layout.template';
  if (template === undefined || template === null || template === false || template === 'auto')
    return;
  if (typeof template === 'string') {
    for (const raw of template.split('+')) {
      const name = raw.trim();
      if (name === '' || registry.getTemplate(name)) continue;
      const suggestion = suggest(name, registry.templateNames());
      const fixed =
        suggestion === undefined
          ? undefined
          : template
              .split('+')
              .map((part) => (part.trim() === name ? suggestion : part.trim()))
              .join('+');
      issues.push({
        path,
        message: `unknown template '${name}'${suggestion !== undefined ? `; did you mean '${suggestion}'?` : ''}`,
        value: template,
        expected: `a registered template name (${registry.templateNames().join(', ') || 'none registered'})`,
        code: 'unknown-template',
        severity: 'warning',
        ...(suggestion !== undefined ? { suggestion } : {}),
        ...(fixed !== undefined && suggestion !== undefined
          ? {
              fix: fixOf(
                [{ op: 'replace', path: '/layout/template', value: fixed }],
                `use the template '${suggestion}'`,
                caseOnly(name, suggestion),
              ),
            }
          : {}),
      });
    }
    return;
  }
  if (!isPlainObject(template)) {
    issues.push({
      path,
      message: `expected a template name or { layout, data } object, got ${preview(template)}`,
      value: template,
      code: 'invalid-container',
      severity: 'error',
      fix: removeFix('/layout/template', 'layout.template (the chart ignores it)'),
    });
    return;
  }
  // Template contents are validated against the same schemas, so typos in themes surface too.
  const layout = template['layout'];
  if (isPlainObject(layout)) {
    // `<itemName>defaults` (e.g. `annotationdefaults`) exists only in templates: it is checked
    // against the item schema of its array container instead of being an unknown attribute.
    const schema = registry.getLayoutSchema();
    const rest: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(layout)) {
      const item = key.endsWith('defaults') ? itemDefaultsNode(schema, key) : undefined;
      if (item) checkNode(item, value, `${path}.layout.${key}`, issues);
      // Defined, not assigned: `rest['__proto__'] = v` would replace rest's prototype instead of
      // copying an own `__proto__` key (which is then reported as unknown, like anywhere else).
      else
        Object.defineProperty(rest, key, {
          value,
          enumerable: true,
          writable: true,
          configurable: true,
        });
    }
    // A template is written once for every kind of figure, so a block for a subplot whose
    // package is not registered (`geo` in the full bundle, ADR-026) is not a mistake.
    checkNode(schema, withoutAddOnKeys(schema, rest), `${path}.layout`, issues);
  } else if (layout !== undefined) {
    checkNode(registry.getLayoutSchema(), layout, `${path}.layout`, issues);
  }
  const data = template['data'];
  if (isPlainObject(data)) {
    for (const [type, list] of Object.entries(data)) {
      const schema = registry.getTraceSchema(type);
      const p = `${path}.data.${type}`;
      if (!schema) {
        // As for layout blocks above: defaults for a trace of an add-on package are not a mistake.
        if (traceAddOnImport(type) === undefined) {
          const issue = unknownType(type, p, registry);
          issues.push(
            issue.suggestion === undefined ||
              Object.prototype.hasOwnProperty.call(data, issue.suggestion)
              ? issue
              : {
                  ...issue,
                  fix: fixOf(
                    [
                      {
                        op: 'move',
                        from: childPointer(`${path}.data`, type),
                        path: childPointer(`${path}.data`, issue.suggestion),
                      },
                    ],
                    `use the trace type '${issue.suggestion}'`,
                    caseOnly(type, issue.suggestion),
                  ),
                },
          );
        }
        continue;
      }
      if (!Array.isArray(list)) {
        issues.push({
          path: p,
          message: `expected an array of ${type} trace defaults`,
          value: list,
          code: 'invalid-container',
          severity: 'error',
          fix: removeFix(childPointer(`${path}.data`, type), `${p} (the chart ignores it)`),
        });
        continue;
      }
      list.forEach((t, i) => checkNode(schema, t, childPath(p, i), issues));
    }
  }
}

/** Keys of `layout` that a package which is not registered defines (see `layoutKeyPackage`). */
function addOnKeys(schema: ObjectNode, layout: Record<string, unknown>): string[] {
  return Object.keys(layout).filter(
    (key) => resolveChild(schema, key) === undefined && layoutKeyPackage(key) !== undefined,
  );
}

function withoutAddOnKeys(
  schema: ObjectNode,
  layout: Record<string, unknown>,
): Record<string, unknown> {
  const skip = addOnKeys(schema, layout);
  if (skip.length === 0) return layout;
  return Object.fromEntries(Object.entries(layout).filter(([key]) => !skip.includes(key)));
}

/** `layout.geo` on a chart without the geo package: say what to register (ADR-026). */
function unregisteredLayoutKey(key: string, value: unknown): Issue {
  const { pkg, addOn } = layoutKeyPackage(key)!;
  return {
    path: childPath('layout', key),
    message:
      `'${key}' is defined by ${pkg}, which is not registered; import it and call ` +
      '`register(...)` with its modules' +
      (addOn ? `, or with the full bundle add \`import '${addOn}'\`` : '') +
      ' (the attribute is ignored)',
    value,
    code: 'unknown-attribute',
    severity: 'warning',
  };
}

function unknownType(type: string, path: string, registry: Registry): Issue {
  // A built-in type whose package was left out of a partial bundle: say what to register. The
  // full bundle leaves some packages out too (ADR-026): then also name the import that adds one.
  const pkg = tracePackage(type);
  const addOn = traceAddOnImport(type);
  const suggestion = pkg ? undefined : suggest(type, registry.traceTypes());
  const hint = pkg
    ? `: \`${type}\` is in ${pkg}; import it from there and call \`register(${type})\`` +
      (addOn ? `, or with the full bundle add \`import '${addOn}'\`` : '')
    : suggestion !== undefined
      ? `; did you mean '${suggestion}'?`
      : '';
  return {
    path,
    message: `unknown trace type '${type}'${hint} (the trace is hidden)`,
    value: type,
    expected: `one of ${
      registry
        .traceTypes()
        .map((t) => `'${t}'`)
        .join(', ') || '(no trace types registered)'
    }`,
    code: 'unknown-trace-type',
    severity: 'error',
    ...(suggestion !== undefined ? { suggestion } : {}),
  };
}

/**
 * Validate a figure and return every issue found (empty when valid).
 *
 * @param data - The `data` array (anything; non-arrays are reported).
 * @param layout - The `layout` object.
 * @param registry - Supplies trace schemas, the merged layout schema and template names.
 * @param options - Optional `config` (validated against the config schema) and `datasets`
 * (so `'@column'` references are resolved before checking, plan E1.6).
 *
 * @example
 * ```ts
 * validate([{ type: 'scatter', mode: 'line' }], {}, registry);
 * // [{ path: 'data[0].mode', message: "invalid value 'line'; expected any combination of …" }]
 * ```
 */
export function validate(
  data: unknown,
  layout: unknown,
  registry: Registry,
  options: ValidateOptions = {},
): Issue[] {
  const issues = validateSchema(data, layout, registry, options);
  if (options.suspicious === true) {
    for (const issue of findSuspicious(data, layout, registry, options.datasets)) {
      issue.url ??= issueUrl(issue.code);
      issues.push(issue);
    }
  }
  return issues;
}

/** Schema validation used by the chart. Heuristic diagnostics belong to the explicit API. */
export function validateSchema(
  data: unknown,
  layout: unknown,
  registry: Registry,
  options: ValidateSchemaOptions = {},
): Issue[] {
  const { config, datasets } = options;
  const revision = isPlainObject(layout) ? layout['datarevision'] : undefined;
  const issues: Issue[] = [];

  if (data !== undefined && data !== null && !Array.isArray(data)) {
    issues.push({
      path: 'data',
      message: `expected an array of traces, got ${preview(data)}`,
      value: data,
      code: 'invalid-container',
      severity: 'error',
      fix: removeFix('/data', 'data (the chart draws no traces)'),
    });
  } else if (Array.isArray(data)) {
    data.forEach((trace: unknown, i) => {
      const path = `data[${i}]`;
      if (!isPlainObject(trace)) {
        issues.push({
          path,
          message: `expected a trace object, got ${preview(trace)}`,
          value: trace,
          code: 'invalid-container',
          severity: 'error',
          fix: removeFix(`/data/${i}`, `${path} (the chart skips it)`),
        });
        return;
      }
      const rawType = trace['type'];
      const type = typeof rawType === 'string' ? rawType : 'scatter';
      if (rawType !== undefined && typeof rawType !== 'string') {
        issues.push({
          path: `${path}.type`,
          message: `expected a trace type name, got ${preview(rawType)}`,
          value: rawType,
          code: 'invalid-value',
          severity: 'error',
          fix: removeFix(`/data/${i}/type`, `${path}.type (the trace is a scatter)`),
        });
      }
      const schema = registry.getTraceSchema(type);
      if (!schema) {
        const issue = unknownType(type, `${path}.type`, registry);
        issues.push(
          issue.suggestion === undefined
            ? issue
            : {
                ...issue,
                fix: fixOf(
                  [{ op: 'replace', path: `/data/${i}/type`, value: issue.suggestion }],
                  `use the trace type '${issue.suggestion}'`,
                  caseOnly(type, issue.suggestion),
                ),
              },
        );
        return;
      }
      const resolved = resolveDataRefs(trace, schema, datasets, path, revision);
      issues.push(...resolved.issues);
      checkObject(schema, resolved.trace, path, issues);
    });
  }

  if (layout !== undefined && layout !== null) {
    if (!isPlainObject(layout)) {
      issues.push({
        path: 'layout',
        message: `expected an object, got ${preview(layout)}`,
        value: layout,
        code: 'invalid-container',
        severity: 'error',
        fix: removeFix('/layout', 'layout (the defaults are used)'),
      });
    } else {
      const { template, ...rest } = layout;
      const schema = registry.getLayoutSchema();
      for (const key of addOnKeys(schema, rest)) {
        issues.push(unregisteredLayoutKey(key, rest[key]));
      }
      checkObject(schema, withoutAddOnKeys(schema, rest), 'layout', issues);
      checkTemplate(template, registry, issues);
    }
  }

  if (config !== undefined && config !== null) checkNode(configSchema, config, 'config', issues);
  for (const issue of issues) issue.url ??= issueUrl(issue.code);
  return issues;
}
