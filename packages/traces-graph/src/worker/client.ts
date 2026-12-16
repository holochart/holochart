/**
 * The page's side of the layout worker (backlog G7): {@link layoutInWorker} lays a graph out off
 * the main thread and reports positions while a simulation cools, so a large graph settles on
 * screen instead of blocking it.
 *
 * One worker serves every request; it is started with the first one. When a worker cannot be had
 * (no `Worker`, a Content Security Policy without `worker-src`, a bundler that did not emit the
 * file, a page opened from `file://`), the same handler runs on the main thread in slices of a
 * few milliseconds, with the same progress and the same result, so the caller has one code path.
 * Why there is no worker is said once, as a warning; nothing is thrown for it.
 *
 * Only built-in arrangements run here. A layout registered with `registerGraphLayout` is a
 * function and cannot be sent to a worker: call it on the main thread.
 */
import type { WarnFunction } from '@mk7s/holochart-core';
import {
  CalcWorkerHost,
  isCalcAbort,
  copyCalcInput,
  calcTransferables,
  type CalcTaskRequest,
} from '@mk7s/holochart-runtime/worker';
import type { BundleOptions } from '../layout/bundle/index.ts';
import type { ForceStart } from '../layout/force/warm.ts';
import type { LayoutGraph, LayoutResult } from '../layout/types.ts';
import type { GraphWorkerResponse } from './graph-handler.ts';
import type {
  GraphSpatialInput,
  GraphSpatialEnvelope,
  GraphSpatialSnapshot,
} from './spatial-task.ts';
import {
  LAYOUT_PROTOCOL,
  copyGraph,
  decodeResult,
  graphTransferables,
  type LayoutBundleInfo,
  type LayoutMessage,
  type LayoutProgressOptions,
  type LayoutRequest,
  type LayoutResponse,
  type WorkerArrangement,
} from './protocol.ts';
import { sharedWorker, prepareGraphSignal, graphHosts } from './shared.ts';

export { setGraphWorkerUrl } from './shared.ts';

/** Where a layout ran: in the worker, or on the main thread in slices. */
export type LayoutThread = 'worker' | 'main';

/** Positions of a simulation on its way to rest. The arrays are the caller's to keep. */
export interface LayoutProgress {
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly z?: Float64Array;
  /** How far from rest, 1 to 0. */
  readonly alpha: number;
  /** Ticks run so far and the ticks from start to rest. */
  readonly ticks: number;
  readonly totalTicks: number;
  /**
   * These are the final positions and only the bundled routes are still to come (a request with
   * `bundle`). Otherwise they are the simulation's on its way: centered as the result will be,
   * but not yet cleared of the last overlaps, which the result is.
   */
  readonly settled: boolean;
  readonly thread: LayoutThread;
}

/** How a finished layout went. */
export interface LayoutRunInfo {
  readonly thread: LayoutThread;
  /** Ticks run (0 for a layout that is not a simulation). */
  readonly ticks: number;
  /** Milliseconds spent computing. */
  readonly elapsed: number;
  /** Milliseconds from the request to the result on the page's clock: start-up, transfer and pauses included. */
  readonly total: number;
  /** For a request with `bundle`: the method that gave the routes, and whether it was refused. */
  readonly bundle?: LayoutBundleInfo;
}

/** Options of one {@link layoutInWorker} call. */
export interface LayoutRunOptions {
  /**
   * Called with a simulation's positions as it cools (`force`), at most once per
   * `progress.interval`. Without it no positions are sent before the result.
   */
  readonly onProgress?: (progress: LayoutProgress) => void;
  /** Called once, right before the promise resolves. */
  readonly onDone?: (info: LayoutRunInfo) => void;
  /** Aborting it cancels the layout; the promise rejects with the signal's reason. */
  readonly signal?: AbortSignal;
  /**
   * Whose layout this is (a trace, a view: any value). A new request for the same owner cancels
   * the one before, whose promise rejects with an `AbortError`.
   */
  readonly owner?: unknown;
  /**
   * `force` only: positions the simulation goes on from, and how warm it is there (the trace's
   * `force.start`), instead of the spiral.
   */
  readonly start?: ForceStart;
  /** Bundle the links once the nodes are placed: the result's `routes` are the bundled ones. */
  readonly bundle?: BundleOptions;
  /**
   * Give the graph's arrays to the worker instead of sending copies: they are empty afterwards
   * (detached), and the copy is saved. Default `false`: the caller keeps its arrays.
   */
  readonly move?: boolean;
  /** How often positions are reported. */
  readonly progress?: LayoutProgressOptions;
  /** Milliseconds of work between two pauses (see `LayoutRequest.slice`). Default 8. */
  readonly slice?: number;
  /** `'main'`: do not use the worker for this request. Default `'auto'`. */
  readonly thread?: 'auto' | 'main';
}

/** The part of a `Worker` the client uses. */
export interface LayoutWorkerLike {
  postMessage(message: LayoutMessage, transfer: ArrayBuffer[]): void;
  terminate(): void;
  onmessage: ((event: { readonly data: unknown }) => void) | null;
  onerror: ((event: unknown) => void) | null;
}

/** Options of a {@link GraphLayoutWorker}. */
export interface GraphLayoutWorkerOptions {
  /**
   * Where the worker file is, for an app that serves `dist/layout-worker.js` itself. Default: next
   * to this module, which is where the package build puts it and where bundlers look.
   */
  readonly url?: string | URL;
  /** Makes the worker, for tests and hosts with a worker of their own kind. */
  readonly createWorker?: (url: string | URL | undefined) => LayoutWorkerLike;
  /** Milliseconds the worker has to load in before the main thread takes over. Default 10,000. */
  readonly startTimeout?: number;
  /** Where the warning about a missing worker goes. Default `console.warn`, once. */
  readonly warn?: WarnFunction;
}

/**
 * The worker, the way bundlers recognise it: Vite, webpack 5 and others emit the file and rewrite
 * the URL when they see exactly this expression. With a URL of the app's, nothing is rewritten.
 */
function createModuleWorker(url: string | URL | undefined): LayoutWorkerLike {
  const worker =
    url === undefined
      ? // Names the source file, which is what a bundler reading these sources (the docs, the
        // sandbox) has to find; the package build rewrites it to `./layout-worker.js`, the file
        // it emits next to `dist/index.js` (tsdown.config.ts).
        new Worker(new URL('./layout-worker.ts', import.meta.url), { type: 'module' })
      : new Worker(url, { type: 'module' });
  return worker as unknown as LayoutWorkerLike;
}

/** Whether a graph layout ended through cancellation. */
export function isLayoutAbort(error: unknown): boolean {
  return isCalcAbort(error);
}

type GraphWorkerRequest = LayoutRequest | CalcTaskRequest;

/** Graph protocol adapter over runtime's shared transferable-calc host. */
export class GraphLayoutWorker {
  readonly #host: CalcWorkerHost<GraphWorkerRequest, GraphWorkerResponse>;

  constructor(options: GraphLayoutWorkerOptions = {}) {
    this.#host = new CalcWorkerHost<GraphWorkerRequest, GraphWorkerResponse>({
      ...options,
      protocol: LAYOUT_PROTOCOL,
      name: 'graph:layout-worker',
      createWorker:
        options.createWorker ??
        ((url) => {
          if (typeof Worker !== 'function') throw new Error('this environment has no Worker');
          return createModuleWorker(url);
        }),
      prepare: (request, move) => {
        if (request.type === 'calc') {
          const input = request.input as GraphSpatialEnvelope;
          if (!input.prepared)
            throw new DOMException(
              'Use original graph positions on the main thread',
              'DataCloneError',
            );
          return {
            message: { ...request, input: input.prepared },
            transfer: calcTransferables(input.prepared),
          };
        }
        const graph = move ? request.graph : copyGraph(request.graph);
        return { message: { ...request, graph }, transfer: graphTransferables(graph) };
      },
      createFallback: (post) => {
        let handler:
          Promise<ReturnType<typeof import('./graph-handler.ts').createGraphHandler>> | undefined;
        return {
          handle: (message) => {
            handler ??= import('./graph-handler.ts').then(({ createGraphHandler }) =>
              createGraphHandler(post, {}, () =>
                import('./spatial-task.ts').then((m) => m.graphSpatialTasks),
              ),
            );
            return handler.then((local) => local.handle(message));
          },
        };
      },
      fallbackWarning: (reason) =>
        `[holochart] graph: the layout worker is not available (${reason}). Layouts run on the ` +
        'main thread, in slices. If a Content Security Policy or the bundler keeps the file ' +
        "from loading, serve the package's dist/layout-worker.js yourself and call setGraphWorkerUrl(url).",
      cloneWarning: (reason) =>
        `[holochart] graph: a layout request could not be sent to the worker (${reason}); ` +
        'it runs on the main thread. Layout options must be plain data.',
      failureMessage: (reason) => `the layout worker failed: ${reason}`,
    });
    graphHosts.set(this, this.#host);
  }

  /** Where requests run, or undefined before the worker has started. */
  get thread(): LayoutThread | undefined {
    return this.#host.thread;
  }
  /** Number of requests that have not ended. */
  get pending(): number {
    return this.#host.pending;
  }
  /** Prewarm the worker before the first layout request. */
  start(): Promise<LayoutThread> {
    return this.#host.start();
  }
  /** Cancel one owner, or all requests when owner is omitted. */
  cancel(owner?: unknown): void {
    this.#host.cancel(owner);
  }
  /** Cancel requests and terminate the worker; the next request starts it again. */
  dispose(): void {
    this.#host.dispose();
  }

  /** Lay out using a built-in arrangement, preserving progress, cancellation and result ownership. */
  run<Result extends LayoutResult = LayoutResult>(
    graph: LayoutGraph,
    arrangement: WorkerArrangement,
    options?: unknown,
    run: LayoutRunOptions = {},
  ): Promise<Result> {
    const started = now();
    let result: Result;
    return this.#host
      .run(
        {
          type: 'layout',
          graph,
          arrangement,
          options,
          progress: run.onProgress ? (run.progress ?? {}) : false,
          ...(run.start ? { start: run.start } : {}),
          ...(run.bundle ? { bundle: run.bundle } : {}),
          ...(run.slice !== undefined ? { slice: run.slice } : {}),
        } as Omit<LayoutRequest, 'id'>,
        {
          ...run,
          onProgress: (response, thread) => {
            const { x, y, z, alpha, ticks, totalTicks, settled } = response as Extract<
              LayoutResponse,
              { type: 'progress' }
            >;
            run.onProgress?.({
              x,
              y,
              ...(z ? { z } : {}),
              alpha,
              ticks,
              totalTicks,
              settled,
              thread,
            });
          },
          onDone: (response, info) => {
            const done = response as Extract<LayoutResponse, { type: 'done' }>;
            result = decodeResult(done.result) as Result;
            run.onDone?.({
              ...info,
              total: now() - started,
              ticks: done.ticks,
              elapsed: done.elapsed,
              ...(done.bundle ? { bundle: done.bundle } : {}),
            });
          },
        },
      )
      .then(() => result);
  }
}

/** Internal spatial task on the same connection; never transfers the chart's originals. */
export async function graphSpatialInWorker(
  input: GraphSpatialInput,
  signal?: AbortSignal,
  worker?: GraphLayoutWorker,
): Promise<GraphSpatialSnapshot> {
  const work = prepareGraphSignal(signal);
  try {
    const prepared = await copyCalcInput(input, work.signal);
    work.signal.throwIfAborted();
    const host = graphHosts.get(worker ?? graphLayoutWorker()) as CalcWorkerHost<
      GraphWorkerRequest,
      GraphWorkerResponse
    >;
    const response = await host.run(
      {
        type: 'calc',
        task: 'graph-spatial',
        input: { source: input, prepared } satisfies GraphSpatialEnvelope,
      } as Omit<CalcTaskRequest, 'id'>,
      { signal: work.signal },
    );
    work.signal.throwIfAborted();
    const result = response.result as GraphSpatialSnapshot;
    if (
      !(result?.points?.ids instanceof Uint32Array) ||
      result.points.length !== Math.min(input.x.length, input.y.length) ||
      result.points.count !== result.points.ids.length ||
      (result.points.count > 0 && !(result.points.tree instanceof ArrayBuffer)) ||
      typeof result.maxHalf !== 'number'
    )
      throw new TypeError('The graph worker returned invalid node-index data');
    return result;
  } finally {
    work.end();
  }
}

/** The layout worker every `graph` trace of the page shares, made on first use. */
export function graphLayoutWorker(): GraphLayoutWorker {
  return sharedWorker((url) => new GraphLayoutWorker(url === undefined ? {} : { url }));
}

/**
 * Lay a graph out in the shared layout worker, or on the main thread in slices when there is no
 * worker: see {@link GraphLayoutWorker.run} and {@link LayoutRunOptions}.
 *
 * ```ts
 * const result = await layoutInWorker(graph, 'force', { ticks: 300 }, {
 *   owner: view,
 *   onProgress: ({ x, y }) => view.setPositions(x, y),
 * });
 * ```
 */
export function layoutInWorker<Result extends LayoutResult = LayoutResult>(
  graph: LayoutGraph,
  arrangement: WorkerArrangement,
  options?: unknown,
  run?: LayoutRunOptions,
): Promise<Result> {
  return graphLayoutWorker().run<Result>(graph, arrangement, options, run);
}

const now = (): number => (typeof performance === 'object' ? performance.now() : Date.now());
