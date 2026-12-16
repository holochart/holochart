import type { DataTransform } from '@mk7s/holochart-render';
import {
  selectionQuery,
  type FullSelection,
  type HoverContext,
  type PagedSelectionEvents,
  type SelectionEventData,
  type SelectionQuery,
} from '@mk7s/holochart-runtime';

type Bins = SelectionEventData['bins'];
type Bin = NonNullable<Bins>[number];

/** Join the paged reads to the normal point event, keeping only the latest committed selection. */
export function pagedSelectionEvents(
  read: (
    calc: unknown,
    context: HoverContext,
    curveNumber: number,
    query: SelectionQuery | 'layout',
    selections: readonly unknown[] | undefined,
  ) => Promise<Bins> | undefined,
  pick?: (
    calc: unknown,
    trace: number,
    x: number,
    y: number,
  ) => Promise<Bin | null | undefined> | undefined,
): PagedSelectionEvents {
  const pending = new WeakMap<object, object>();
  function latest<T>(events: object, reads: readonly Promise<T>[], commit: (values: T[]) => void) {
    const work = Promise.all(reads);
    pending.set(events, work);
    void work.then((values) => {
      if (pending.get(events) !== work) return;
      pending.delete(events);
      commit(values);
    });
  }
  return {
    emit(events, event, query, selection, resolve) {
      pending.delete(events);
      if (!events.has('selected')) return;
      const reads: Promise<Bins>[] = [];
      for (const index of selection.keys()) {
        const entry = resolve(index);
        const counts = entry && read(entry.calc, entry.ctx, index, query, event.selections);
        if (counts) reads.push(counts.catch(() => undefined));
      }
      if (reads.length === 0) {
        events.emit('selected', event);
        return;
      }
      latest(events, reads, (groups) => {
        const bins = [...(event.bins ?? [])];
        for (const group of groups) if (group) for (const bin of group) bins.push(bin);
        events.emit('selected', bins.length ? { ...event, bins } : event);
      });
    },
    click({ host, clickFinder, px, py }, event, drag, mode) {
      const { count, found } = clickFinder;
      const subplot = clickFinder.subplot ?? drag.subplot;
      if (
        mode !== 'closest' ||
        drag.zone !== 'plot' ||
        !subplot ||
        (count && found[0]?.point.kind !== 'density-bin')
      )
        return false;
      const entries = host.entries(subplot);
      const reads: Promise<Bin | null | undefined>[] = [];
      for (const entry of entries) {
        const hoveron = entry.trace['hoveron'];
        if (entry.skip || (typeof hoveron === 'string' && !hoveron.includes('points'))) continue;
        const { calc, index, rect } = entry;
        const result = pick?.(calc, index, px - rect.x, rect.y + rect.height - py);
        if (result) reads.push(result.catch(() => undefined));
      }
      if (reads.length === 0) return false;
      const { events } = host;
      latest(events, reads, (values) => {
        const bin = values.reverse().find((value) => value != null);
        if (!bin) {
          if (values.every((value) => value === null) && host.clearSelection())
            events.emit('deselect', undefined);
          return;
        }
        if (!drag.shift) {
          const selection = new Map<number, readonly number[]>();
          for (const entry of entries)
            if (entry.module.selectPoints) selection.set(entry.index, []);
          host.select(selection);
        }
        events.emit('selected', { points: [], bins: [bin], event });
      });
      return true;
    },
    cancel(events) {
      pending.delete(events);
    },
  };
}

type Span = readonly [start: number, end: number];

interface Region {
  readonly columns: Span;
  readonly rows: Span;
  readonly polygon?: readonly (readonly [number, number])[];
}

interface DensitySelection {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  spans(row: number): Span[];
}

/** Resolve retained shapes on the trace's axes. A new gesture is the final saved shape. */
export function densitySelectionQueries(
  { xaxis, yaxis }: HoverContext,
  query: SelectionQuery | 'layout',
  selections: readonly unknown[] = [],
): SelectionQuery[] {
  const results = query === 'layout' ? [] : [query];
  if (!xaxis || !yaxis) return results;
  const limit = query === 'layout' ? selections.length : selections.length - 1;
  for (let i = 0; i < limit; i++) {
    const shape = selections[i] as FullSelection | undefined;
    if (!shape || (shape.xref ?? 'x') !== xaxis.id || (shape.yref ?? 'y') !== yaxis.id) continue;
    const region = selectionQuery(shape, xaxis, yaxis);
    if (region) results.push(region);
  }
  return results;
}

/** Inclusive coordinate bounds become a half-open interval of device-pixel centers. */
function pixelBounds(a: number, b: number, limit: number): Span {
  return [
    Math.max(0, Math.ceil(Math.min(a, b) - 0.5)),
    Math.min(limit, Math.floor(Math.max(a, b) - 0.5) + 1),
  ];
}

/**
 * A read rectangle and the pixel spans selected on each row. Lasso tests use pixel centers and
 * the even-odd rule, as the point query does. Intersecting the polygon once per row keeps the
 * cost independent of the number of occupied pixels in it.
 */
export function densitySelection(
  queries: readonly SelectionQuery[],
  transform: DataTransform,
  ratio: number,
  columns: number,
  rows: number,
): DensitySelection | undefined {
  const px = (x: number) => (x * transform.scaleX + transform.offsetX) * ratio;
  const py = (y: number) => (y * transform.scaleY + transform.offsetY) * ratio;
  const regions: Region[] = [];
  let x = columns;
  let y = rows;
  let right = 0;
  let top = 0;
  for (const query of queries) {
    const xBounds = pixelBounds(px(query.x[0]), px(query.x[1]), columns);
    const yBounds = pixelBounds(py(query.y[0]), py(query.y[1]), rows);
    if (!(xBounds[0] < xBounds[1] && yBounds[0] < yBounds[1])) continue;
    const polygon =
      query.kind === 'lasso' ? query.polygon?.map(([a, b]) => [px(a), py(b)] as const) : undefined;
    if (query.kind === 'lasso' && !polygon?.length) continue;
    regions.push({ columns: xBounds, rows: yBounds, polygon });
    x = Math.min(x, xBounds[0]);
    y = Math.min(y, yBounds[0]);
    right = Math.max(right, xBounds[1]);
    top = Math.max(top, yBounds[1]);
  }
  if (regions.length === 0) return undefined;
  return {
    x,
    y,
    width: right - x,
    height: top - y,
    spans(row) {
      const spans: Span[] = [];
      for (const region of regions) {
        if (row < region.rows[0] || row >= region.rows[1]) continue;
        if (!region.polygon) spans.push(region.columns);
        else lassoSpans(region.polygon, row + 0.5, region.columns, spans);
      }
      spans.sort((a, b) => a[0] - b[0]);
      return spans;
    },
  };
}

function lassoSpans(
  polygon: NonNullable<Region['polygon']>,
  center: number,
  [min, max]: Span,
  spans: Span[],
): void {
  const crossings: number[] = [];
  let previous = polygon[polygon.length - 1]!;
  for (const point of polygon) {
    if (point[1] > center !== previous[1] > center) {
      const t = (center - previous[1]) / (point[1] - previous[1]);
      crossings.push(previous[0] + t * (point[0] - previous[0]));
    }
    previous = point;
  }
  crossings.sort((a, b) => a - b);
  for (let i = 1; i < crossings.length; i += 2) {
    const start = Math.max(min, Math.ceil(crossings[i - 1]! - 0.5));
    const end = Math.min(max, Math.ceil(crossings[i]! - 0.5));
    if (start < end) spans.push([start, end]);
  }
}
