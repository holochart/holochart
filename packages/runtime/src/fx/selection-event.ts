import type { FullTrace } from '@mk7s/holochart-core';
import type { HoverContext, SelectionQuery, SubplotInfo, TraceModule } from '../contracts.ts';
import type { ChartEmitter, ChartPoint, SelectionEventData } from '../events.ts';
import { type HoverEntry } from './hover.ts';
import { buildPoint } from './event-point.ts';

type SelectionBin = NonNullable<SelectionEventData['bins']>[number];
type Selection = ReadonlyMap<number, readonly number[] | ReadonlySet<number>>;
type ResolveEntry = (index: number) => HoverEntry | undefined;
type Query = SelectionQuery | 'layout';

/** @internal Paged density installs its event completion when its drawing module loads. */
export interface PagedSelectionEvents {
  emit(
    events: {
      emit(type: 'selected', event: SelectionEventData): boolean;
      has(type: 'selected'): boolean;
    },
    event: SelectionEventData,
    query: SelectionQuery | 'layout',
    selection: ReadonlyMap<number, readonly number[] | ReadonlySet<number>>,
    resolve: (index: number) => { readonly calc: unknown; readonly ctx: HoverContext } | undefined,
  ): void;
  click(
    state: {
      readonly host: {
        readonly events: {
          emit(type: 'selected', event: SelectionEventData): boolean;
          emit(type: 'deselect', event: undefined): boolean;
        };
        entries(subplot: SubplotInfo): readonly {
          readonly index: number;
          readonly skip: boolean;
          readonly calc: unknown;
          readonly trace: FullTrace;
          readonly module: TraceModule;
          readonly rect: { readonly x: number; readonly y: number; readonly height: number };
        }[];
        clearSelection(): boolean;
        select(selection: ReadonlyMap<number, readonly number[]>): void;
      };
      readonly clickFinder: {
        readonly count: number;
        readonly found: readonly { readonly point: { readonly kind?: string } }[];
        readonly subplot: SubplotInfo | undefined;
      };
      readonly px: number;
      readonly py: number;
    },
    event: PointerEvent,
    drag: {
      readonly subplot: SubplotInfo | undefined;
      readonly zone: string | undefined;
      readonly shift: boolean;
    },
    mode: string,
  ): boolean;
  cancel(events: object): void;
}

export let pagedSelection: PagedSelectionEvents | undefined;

/** @internal Supply event completion for the optional paged density path. */
export function providePagedSelectionEvents(provider: PagedSelectionEvents): void {
  pagedSelection = provider;
}

export function buildSelectionEvent(
  selection: Selection,
  resolve: ResolveEntry,
  includeBins = false,
): Pick<SelectionEventData, 'points' | 'bins'> {
  const points: ChartPoint[] = [];
  const bins: SelectionBin[] = [];
  for (const [index, indices] of selection) {
    const entry = resolve(index);
    if (!entry) continue;
    const { calc, trace, ctx, module } = entry;
    // Interactive selections carry point fields; layout selections are supplied as sets.
    const rows = Array.isArray(indices) ? indices : undefined;
    for (const pointIndex of indices) {
      const fields = rows && module.eventData?.(calc, trace, pointIndex, rows);
      points.push(buildPoint(entry, { pointIndex, distance: 0, px: 0, py: 0, fields }, false));
    }
    if (includeBins) {
      for (const bin of module.selectionBins?.(calc, trace, indices, ctx, index) ?? [])
        bins.push(bin);
    }
  }
  return bins.length ? { points, bins } : { points };
}

export function cancelSelectionEvent(events: ChartEmitter): void {
  pagedSelection?.cancel(events);
}

/** Emit synchronously unless a trace needs an asynchronous read for these selected bins. */
export function emitSelectionEvent(
  events: ChartEmitter,
  selection: Selection,
  resolve: ResolveEntry,
  detail: Omit<SelectionEventData, 'points' | 'bins'>,
  query?: Query,
): void {
  cancelSelectionEvent(events);
  const event = { ...buildSelectionEvent(selection, resolve, true), ...detail };
  if (query && pagedSelection) pagedSelection.emit(events, event, query, selection, resolve);
  else events.emit('selected', event);
}
