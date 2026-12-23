import type {
  CalcCancel,
  CalcFallback,
  CalcRequest,
  CalcResponse,
  CalcRunOptions,
  CalcThread,
  CalcWorkerLike,
  CalcWorkerOptions,
} from './types.ts';

/** An error that says a request was given up, as `fetch` rejects with on abort. */
function abortError(message: string): Error {
  if (typeof DOMException === 'function') return new DOMException(message, 'AbortError');
  const error = new Error(message);
  error.name = 'AbortError';
  return error;
}

/** Whether a calc ended through cancellation rather than failure. @experimental */
export function isCalcAbort(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as Error).name === 'AbortError';
}

const describe = (cause: unknown): string => {
  if (typeof cause === 'string') return cause;
  const message = (cause as { message?: unknown } | null)?.message;
  return typeof message === 'string' && message !== '' ? message : 'the file did not load';
};

/** A request that has not ended. */
interface Pending<Request extends CalcRequest, Response extends CalcResponse> {
  readonly id: number;
  readonly request: Request;
  readonly run: CalcRunOptions<Response>;
  readonly started: number;
  readonly resolve: (result: Extract<Response, { type: 'done' }>) => void;
  readonly reject: (error: unknown) => void;
  /** Waiting for the worker to load, sent to it, or running on the main thread. */
  where: 'queue' | CalcThread;
  unlisten?: () => void;
}

const now = (): number => (typeof performance === 'object' ? performance.now() : Date.now());

/** Shared request transport for transferable calc, cancellation and a sliced main-thread fallback. @experimental */
export class CalcWorkerHost<Request extends CalcRequest, Response extends CalcResponse> {
  readonly #options: CalcWorkerOptions<Request, Response>;
  #state: 'idle' | 'starting' | CalcThread = 'idle';
  #worker: CalcWorkerLike<Request | CalcCancel> | null = null;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #fallback: CalcFallback | null = null;
  #nextId = 1;
  readonly #pending = new Map<number, Pending<Request, Response>>();
  readonly #owners = new Map<unknown, Pending<Request, Response>>();
  readonly #started: { resolve: (thread: CalcThread) => void; reject: (error: unknown) => void }[] =
    [];

  constructor(options: CalcWorkerOptions<Request, Response>) {
    this.#options = options;
  }

  /**
   * Where requests run: `'worker'` once the worker has loaded, `'main'` once it is known that
   * there is none, `undefined` before the first request and while the worker loads.
   */
  get thread(): CalcThread | undefined {
    return this.#state === 'worker' || this.#state === 'main' ? this.#state : undefined;
  }

  /** Requests that have not ended: sent, waiting for the worker to load, or running here. */
  get pending(): number {
    return this.#pending.size;
  }

  /**
   * Start the worker ahead of the first request, so that request does not wait for the file.
   * Resolves with where requests will run.
   */
  start(): Promise<CalcThread> {
    if (this.#state === 'idle') this.#start();
    const thread = this.thread;
    if (thread) return Promise.resolve(thread);
    return new Promise((resolve, reject) => this.#started.push({ resolve, reject }));
  }

  /** Run a request, assigning an id and resolving with its algorithm's final response. */
  run(
    request: Omit<Request, 'id'>,
    run: CalcRunOptions<Response> = {},
  ): Promise<Extract<Response, { type: 'done' }>> {
    return new Promise((resolve, reject) => {
      const { signal, owner } = run;
      if (signal?.aborted) {
        reject(signal.reason ?? abortError('the calc was cancelled'));
        return;
      }
      if (owner !== undefined) {
        const previous = this.#owners.get(owner);
        if (previous) this.#abort(previous, abortError('the calc was replaced by a newer one'));
      }
      const id = this.#nextId++;
      const pending: Pending<Request, Response> = {
        id,
        request: { ...request, id } as Request,
        run,
        started: now(),
        resolve,
        reject,
        where: 'queue',
      };
      this.#pending.set(id, pending);
      if (owner !== undefined) this.#owners.set(owner, pending);
      if (signal) {
        const onAbort = (): void =>
          this.#abort(pending, signal.reason ?? abortError('the calc was cancelled'));
        signal.addEventListener('abort', onAbort, { once: true });
        pending.unlisten = () => signal.removeEventListener('abort', onAbort);
      }
      this.#dispatch(pending);
    });
  }

  /**
   * Cancel the request of `owner`, or every request when called without one. Their promises
   * reject with an `AbortError`.
   */
  cancel(owner?: unknown): void {
    const error = abortError('the calc was cancelled');
    if (owner !== undefined) {
      const pending = this.#owners.get(owner);
      if (pending) this.#abort(pending, error);
      return;
    }
    for (const pending of [...this.#pending.values()]) this.#abort(pending, error);
  }

  /** Cancel everything and end the worker. The next request starts a new one. */
  dispose(): void {
    this.cancel();
    const fallback = this.#fallback;
    this.#fallback = null;
    try {
      fallback?.dispose?.();
    } finally {
      this.#stop();
      this.#state = 'idle';
      for (const w of this.#started.splice(0)) w.reject(abortError('the calc worker was disposed'));
    }
  }

  #stop(): void {
    if (this.#timer !== undefined) clearTimeout(this.#timer);
    this.#timer = undefined;
    const worker = this.#worker;
    this.#worker = null;
    if (!worker) return;
    worker.onmessage = null;
    worker.onerror = null;
    worker.onmessageerror = null;
    worker.terminate();
  }

  #dispatch(pending: Pending<Request, Response>): void {
    if (pending.run.thread !== 'main' && this.#state === 'idle') this.#start();
    if (pending.run.thread === 'main' || this.#state === 'main') this.#runOnMain(pending);
    else if (this.#state === 'worker') this.#send(pending);
    // Else it waits, `where: 'queue'`, for the worker to say `ready` or to fail.
  }

  #start(): void {
    const create = this.#options.createWorker;
    let worker: CalcWorkerLike<Request | CalcCancel>;
    try {
      worker = create(this.#options.url);
    } catch (error) {
      this.#fall(`it could not be created: ${describe(error)}`);
      return;
    }
    this.#worker = worker;
    this.#state = 'starting';
    worker.onmessage = (event) => {
      if (worker === this.#worker && isResponse(event.data)) this.#receive(event.data as Response);
    };
    // A file that is missing, blocked or not a script fails here, after `new Worker` returned.
    worker.onerror = (event) => {
      if (worker === this.#worker) this.#failed(describe(event));
    };
    // A result that cannot be read names no request, so none of them can be answered any more.
    worker.onmessageerror = () => {
      if (worker === this.#worker) this.#failed('a message from it could not be read');
    };
    this.#timer = setTimeout(
      () => this.#failed('it did not load in time'),
      this.#options.startTimeout ?? 10_000,
    );
  }

  /** There is no worker (any more): say why, once, and move what was meant for it to the main thread. */
  #failed(reason: string): void {
    const loaded = this.#state === 'worker';
    this.#stop();
    this.#fall(loaded ? `it failed: ${reason}` : `it could not be loaded: ${reason}`);
    for (const pending of [...this.#pending.values()]) {
      if (pending.where === 'main') continue;
      if (pending.where === 'worker' && pending.run.move) {
        // Its arrays went with the worker.
        this.#end(pending);
        pending.reject(
          new Error(
            this.#options.failureMessage?.(reason) ?? `${this.#options.name} failed: ${reason}`,
          ),
        );
      } else {
        this.#runOnMain(pending);
      }
    }
  }

  #fall(reason: string): void {
    this.#state = 'main';
    warnOnce(
      `${this.#options.name}:worker`,
      this.#options.fallbackWarning?.(reason) ??
        `[holochart] ${this.#options.name}: worker unavailable (${reason}); using sliced main-thread calc.`,
      this.#options.warn,
    );
    this.#announce('main');
  }

  #announce(thread: CalcThread): void {
    for (const waiter of this.#started.splice(0)) waiter.resolve(thread);
  }

  #receive(response: Response): void {
    if (response.type !== 'ready') {
      this.#answer(response, 'worker');
      return;
    }
    if (this.#state !== 'starting') return;
    if (response.protocol !== this.#options.protocol) {
      this.#failed(
        `the file speaks protocol ${String(response.protocol)}, this package ${this.#options.protocol}: ` +
          'it is from another version',
      );
      return;
    }
    if (this.#timer !== undefined) clearTimeout(this.#timer);
    this.#timer = undefined;
    this.#state = 'worker';
    this.#announce('worker');
    for (const pending of [...this.#pending.values()]) {
      if (pending.where === 'queue') this.#send(pending);
    }
  }

  #send(pending: Pending<Request, Response>): void {
    const worker = this.#worker;
    if (!worker) {
      this.#runOnMain(pending);
      return;
    }
    pending.where = 'worker';
    try {
      const prepared = this.#options.prepare(pending.request, pending.run.move === true);
      worker.postMessage(prepared.message, prepared.transfer);
    } catch (error) {
      // Options that hold a function (or anything else that cannot be cloned) cannot be sent;
      // nothing was transferred, so the calc can still run here.
      warnOnce(
        `${this.#options.name}:clone`,
        this.#options.cloneWarning?.(describe(error)) ??
          `[holochart] ${this.#options.name}: request could not be transferred (${describe(error)}); using main-thread calc.`,
        this.#options.warn,
      );
      this.#runOnMain(pending);
    }
  }

  #runOnMain(pending: Pending<Request, Response>): void {
    pending.where = 'main';
    const failed = (error: unknown): void => {
      if (this.#pending.get(pending.id) !== pending) return;
      this.#end(pending);
      pending.reject(error);
    };
    try {
      this.#fallback ??= this.#options.createFallback((response) => {
        if (response.type !== 'ready') this.#answer(response, 'main');
      });
      void this.#fallback.handle(pending.request).catch(failed);
    } catch (error) {
      failed(error);
    }
  }

  /** A response to a request: dropped unless the request is still wanted, from that thread. */
  #answer(response: Response, thread: CalcThread): void {
    if (response.type === 'ready') return;
    const pending = this.#pending.get(response.id);
    if (!pending || pending.where !== thread) return;
    switch (response.type) {
      case 'progress': {
        try {
          pending.run.onProgress?.(
            response as unknown as Extract<Response, { type: 'progress' }>,
            thread,
          );
        } catch (error) {
          this.#abort(pending, error);
        }
        return;
      }
      case 'done': {
        this.#end(pending);
        const done = response as unknown as Extract<Response, { type: 'done' }>;
        try {
          pending.run.onDone?.(done, { thread, total: now() - pending.started });
        } catch (error) {
          pending.reject(error);
          return;
        }
        pending.resolve(done);
        return;
      }
      case 'error': {
        this.#end(pending);
        const error = new Error(response.message);
        error.name = response.name;
        if (response.stack !== undefined) error.stack = response.stack;
        pending.reject(error);
        return;
      }
      case 'cancelled':
        this.#end(pending);
        pending.reject(abortError('the calc was cancelled'));
        return;
    }
  }

  /** Forget a request that has ended, one way or another. */
  #end(pending: Pending<Request, Response>): void {
    this.#pending.delete(pending.id);
    const owner = pending.run.owner;
    if (owner !== undefined && this.#owners.get(owner) === pending) this.#owners.delete(owner);
    pending.unlisten?.();
  }

  /** Give a request up: stop its work where it runs and reject its promise with `error`. */
  #abort(pending: Pending<Request, Response>, error: unknown): void {
    if (this.#pending.get(pending.id) !== pending) return;
    this.#end(pending);
    const cancel: Request | CalcCancel = { type: 'cancel', id: pending.id };
    pending.reject(error);
    try {
      if (pending.where === 'worker') this.#worker?.postMessage(cancel, []);
      else if (pending.where === 'main') void this.#fallback?.handle(cancel).catch(() => undefined);
    } catch {
      // Cancellation has already ended this request locally; a dead worker cannot revive it.
    }
  }
}

/** Validate transport envelopes before an untrusted worker message reaches request dispatch. */
function isResponse(value: unknown): value is CalcResponse {
  if (typeof value !== 'object' || value === null) return false;
  const m = value as Record<string, unknown>;
  if (m['type'] === 'ready') return typeof m['protocol'] === 'number';
  if (!Number.isSafeInteger(m['id']) || (m['id'] as number) <= 0) return false;
  if (m['type'] === 'error')
    return typeof m['name'] === 'string' && typeof m['message'] === 'string';
  return m['type'] === 'done' || m['type'] === 'progress' || m['type'] === 'cancelled';
}

// The optional worker entry must not evaluate core's registry/color tables just to log once.
type WarnFunction = (message: string) => void;
const defaultWarn: WarnFunction = (message) => console.warn(message);
const warnings = new WeakMap<WarnFunction, Set<string>>();
function warnOnce(key: string, message: string, warn: WarnFunction = defaultWarn): void {
  let seen = warnings.get(warn);
  if (!seen) warnings.set(warn, (seen = new Set()));
  if (seen.has(key)) return;
  seen.add(key);
  try {
    warn(message);
  } catch {
    /* Diagnostics cannot stop the fallback. */
  }
}
