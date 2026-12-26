/**
 * Minimal `texttemplate` formatting for trace labels (plan E9.8): `%{name}`, `%{name:d3format}` and
 * `%{name|dateformat}`, with dotted and indexed names (`%{marker.color}`, `%{customdata[0]}`).
 *
 * Without a format, a variable uses its preformatted label when the caller provides one (axis
 * hover formatting, Plotly's `xLabel` convention), else its string form. Unknown variables render
 * as the trace's `texttemplatefallback`. The runtime also supports the fuller `hovertemplate` syntax.
 */
import {
  dateToMs,
  DEFAULT_LOCALE,
  formatDateLabel,
  formatNumber,
  getIn,
  type Locale,
} from '@mk7s/holochart-core';

// No `{` inside: an unclosed `%{` would otherwise rescan the rest of the text from each one.
const VARIABLE = /%\{([^{}:|]+)(?:([:|])([^{}]*))?\}/g;

/** Values and default labels for one label. */
export interface TemplateScope {
  /** Raw values, looked up by (dotted) name. */
  readonly values: Readonly<Record<string, unknown>>;
  /** Preformatted labels by variable name, used when no format is given. */
  readonly labels?: Readonly<Record<string, string>>;
}

function formatOne(
  value: unknown,
  kind: string | undefined,
  format: string | undefined,
  locale: Locale,
): string {
  if (value === null) return '';
  if (kind === ':' && format) {
    const n = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(n) ? formatNumber(n, { tickformat: format, locale }) : String(value);
  }
  if (kind === '|' && format) {
    const ms = typeof value === 'number' ? value : dateToMs(value);
    return Number.isFinite(ms) ? formatDateLabel(ms, format, null, locale) : String(value);
  }
  return String(value);
}

/**
 * Fill a template for one label; `locale` (the chart's, plan E17.6) formats numbers and dates, and
 * `fallback` stands for variables with no value (`false`: the variable as written).
 *
 * @example
 * ```ts
 * formatTemplate('%{label}: %{value:.1f}', { values: { label: 'A', value: 3.14159 } }); // 'A: 3.1'
 * ```
 */
export function formatTemplate(
  template: string,
  scope: TemplateScope,
  locale: Locale = DEFAULT_LOCALE,
  fallback: unknown = '-',
): string {
  if (!template.includes('%{')) return template;
  return template.replace(VARIABLE, (match, rawName: string, kind?: string, format?: string) => {
    const name = rawName.trim();
    if (!kind) {
      const label = scope.labels?.[name];
      if (label !== undefined) return label;
    }
    let value: unknown;
    try {
      value = getIn(scope.values, name);
    } catch {
      // A malformed path (`%{a[}`) renders like an unknown variable.
      value = undefined;
    }
    if (value === undefined) return fallback === false ? match : String(fallback);
    return formatOne(value, kind, format, locale);
  });
}
