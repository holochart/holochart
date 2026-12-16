import type { Chart, ChartPoint } from '@mk7s/holochart-runtime';

/**
 * A Cartesian layout axis, such as `xaxis` or `yaxis2`.
 *
 * @example
 * ```ts
 * const axes: LinkedAxis[] = ['xaxis', 'yaxis2'];
 * linkCharts(charts, { axes });
 * ```
 */
export type LinkedAxis = 'xaxis' | 'yaxis' | `xaxis${number}` | `yaxis${number}`;

/**
 * Choose which interactions are shared among the charts.
 *
 * @example
 * ```ts
 * const options: LinkChartsOptions = { hover: 'x', axes: ['xaxis'], selection: 'customdata' };
 * linkCharts(charts, options);
 * ```
 */
export interface LinkChartsOptions {
  /** Share hover along this coordinate. The default is `x`. */
  hover?: 'x' | 'y' | false;
  /** Layout axes whose settled ranges follow one another. The default is `['xaxis']`. */
  axes?: readonly LinkedAxis[];
  /** Match selected rows by `ids` or by scalar `customdata`. The default is `ids`. */
  selection?: 'ids' | 'customdata' | false;
  /** Receive errors from asynchronous updates to linked charts. */
  onError?: (error: unknown) => void;
}

type Range = readonly [unknown, unknown];
type RangeEdits = Record<string, Range>;
type SelectionField = Exclude<LinkChartsOptions['selection'], false | undefined>;
type RowKey = string | number | boolean;

const object = (value: unknown) =>
  value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : undefined;

function axisRange(chart: Chart, axis: LinkedAxis): { type: unknown; range: Range } | undefined {
  const state = object(chart.fullLayout?.[axis]);
  const range = state?.['range'];
  if (Array.isArray(range) && range.length === 2)
    return { type: state?.['type'], range: [range[0], range[1]] };
}

const rangeFields = ['range', 'range[0]', 'range[1]', 'autorange'];

function rangeEdited(update: Readonly<Record<string, unknown>>, axis: LinkedAxis): boolean {
  const nested = object(update[axis]);
  return rangeFields.some(
    (field) =>
      Object.hasOwn(update, `${axis}.${field}`) || (nested && Object.hasOwn(nested, field)),
  );
}

function sameRange(a: Range, b: unknown): boolean {
  return Array.isArray(b) && b.length === 2 && Object.is(a[0], b[0]) && Object.is(a[1], b[1]);
}

function column(trace: unknown, field: SelectionField): ArrayLike<unknown> | undefined {
  const values = object(trace)?.[field];
  if (Array.isArray(values)) return values;
  if (ArrayBuffer.isView(values) && 'length' in values && typeof values.length === 'number')
    return values as unknown as ArrayLike<unknown>;
}

function rowKey(value: unknown): RowKey | undefined {
  if (typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
}

function selectedKeys(points: readonly ChartPoint[], field: SelectionField): Set<RowKey> {
  const keys = new Set<RowKey>();
  for (const point of points) {
    const values = column(point.fullData, field);
    if (!values) continue;
    const one = typeof point.pointNumber === 'number' ? [point.pointNumber] : [];
    for (const index of point.pointNumbers ?? one) {
      const key = rowKey(values[index]);
      if (key !== undefined) keys.add(key);
    }
  }
  return keys;
}

/**
 * Connect charts with comparable axes and row keys. Hover follows the pointer's data coordinate;
 * selection highlights matching rows in the other charts, regardless of their order. The returned
 * function disconnects the group. Destroyed charts also leave the group automatically.
 *
 * @example
 * ```ts
 * import { linkCharts } from '@mk7s/holochart/link';
 *
 * const unlink = linkCharts([top, bottom], { axes: ['xaxis'], selection: 'ids' });
 * // Later, to stop sharing hover, ranges and selection:
 * unlink();
 * ```
 */
export function linkCharts(charts: readonly Chart[], options: LinkChartsOptions = {}): () => void {
  const { axes = ['xaxis'], hover = 'x', selection = 'ids', onError } = options;
  const members = new Map<Chart, () => void>();
  const relaying = new Map<Chart, Set<RangeEdits>>();
  const reportError =
    onError ?? ((error: unknown) => console.error('Linked chart update failed', error));
  let hoverSource: Chart | undefined;

  function reportWhileLinked(target: Chart, error: unknown) {
    if (members.has(target)) reportError(error);
  }

  function relayRanges(source: Chart, update: Readonly<Record<string, unknown>>) {
    const outgoing = relaying.get(source);
    const changed = axes.filter((axis) => {
      if (!rangeEdited(update, axis)) return false;
      // Match our own edits by value so a user edit in the same batch still propagates.
      const key = `${axis}.range`;
      for (const patch of outgoing ?? []) {
        const range = patch[key];
        if (range && sameRange(range, update[key])) return false;
      }
      return true;
    });
    if (!changed.length) return;
    for (const target of members.keys()) {
      if (target === source) continue;
      const patch: RangeEdits = {};
      for (const axis of changed) {
        const from = axisRange(source, axis);
        const to = axisRange(target, axis);
        if (!from || !to || from.type !== to.type) continue;
        if (sameRange(from.range, to.range)) continue;
        patch[`${axis}.range`] = from.range;
      }
      if (!Object.keys(patch).length) continue;
      const pending = relaying.get(target) ?? new Set();
      pending.add(patch);
      relaying.set(target, pending);
      void target
        .relayout(patch, { gui: true })
        .catch((error: unknown) => reportWhileLinked(target, error))
        .finally(() => {
          pending.delete(patch);
          if (!pending.size) relaying.delete(target);
        });
    }
  }

  function relaySelection(source: Chart, field: SelectionField, keys: ReadonlySet<RowKey> | null) {
    for (const target of members.keys()) {
      if (target === source) continue;
      const traces: number[] = [];
      const selected: (number[] | null)[] = [];
      target.fullData.forEach((trace, index) => {
        const values = column(trace, field);
        if (!values?.length) return;
        traces.push(index);
        const indices: number[] | null = keys ? [] : null;
        if (indices && keys?.size) {
          for (let row = 0; row < values.length; row++) {
            const value = rowKey(values[row]);
            if (value !== undefined && keys.has(value)) indices.push(row);
          }
        }
        selected.push(indices);
      });
      if (traces.length)
        void target
          .restyle({ selectedpoints: selected }, traces)
          .catch((error: unknown) => reportWhileLinked(target, error));
    }
  }

  for (const chart of new Set(charts)) {
    if (chart.destroyed) continue;
    const clearHover = () => {
      if (hoverSource !== chart) return;
      hoverSource = undefined;
      for (const other of members.keys()) if (other !== chart) other.unhover();
    };
    const off = [
      chart.on('destroy', () => {
        clearHover();
        members.get(chart)?.();
      }),
    ];
    if (axes.length) off.push(chart.on('relayout', (update) => relayRanges(chart, update)));
    if (hover) {
      off.push(
        chart.on('hover', (event) => {
          if (!event.event) return;
          const value = event[hover === 'x' ? 'xvals' : 'yvals']?.[0];
          if (value === undefined) return;
          hoverSource = chart;
          const target = hover === 'x' ? { xval: value } : { yval: value };
          for (const other of members.keys()) if (other !== chart) other.hover(target);
        }),
        chart.on('unhover', (event) => {
          if (event.event) clearHover();
        }),
      );
    }
    if (selection) {
      off.push(
        chart.on('selected', ({ points }) => {
          const keys = selectedKeys(points, selection);
          if (keys.size || !points.length) relaySelection(chart, selection, keys);
        }),
        chart.on('deselect', () => relaySelection(chart, selection, null)),
      );
    }
    members.set(chart, () => {
      for (const unsubscribe of off) unsubscribe();
      members.delete(chart);
      relaying.delete(chart);
    });
  }
  return () => {
    for (const disconnect of members.values()) disconnect();
    hoverSource = undefined;
  };
}
