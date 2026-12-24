/** Execution thread of a calc request. @experimental */
export type CalcThread = 'worker' | 'main';

/** Request identity, shared by calc protocols. @experimental */
export interface CalcRequest {
  readonly type: string;
  readonly id: number;
}

/** A cancellation sent to a worker or sliced fallback. @experimental */
export interface CalcCancel {
  readonly type: 'cancel';
  readonly id: number;
}

/** Shared response envelope; each algorithm adds its data to progress and done. @experimental */
export type CalcResponse =
  | { readonly type: 'ready'; readonly protocol: number }
  | { readonly type: 'progress'; readonly id: number }
  | { readonly type: 'done'; readonly id: number }
  | { readonly type: 'cancelled'; readonly id: number }
  | {
      readonly type: 'error';
      readonly id: number;
      readonly name: string;
      readonly message: string;
      readonly stack?: string;
    };

/** Minimal worker surface, also implemented by Node worker-thread adapters. @experimental */
export interface CalcWorkerLike<Message = unknown> {
  postMessage(message: Message, transfer: ArrayBuffer[]): void;
  terminate(): void;
  onmessage: ((event: { readonly data: unknown }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  /** A message arrived that could not be deserialized. */
  onmessageerror?: ((event: unknown) => void) | null;
}

/** Main-thread handler of the same protocol. Algorithms must yield between bounded slices. @experimental */
export interface CalcFallback {
  handle(message: unknown): Promise<void>;
  /** Abort active work and release caches when the host ends. */
  dispose?(): void;
}

/** Options shared by algorithm worker hosts. No blob workers or eval are used. @experimental */
export interface CalcWorkerOptions<Request extends CalcRequest, Response extends CalcResponse> {
  readonly protocol: number;
  readonly name: string;
  /** Factory with the literal module-worker URL in the algorithm package, or a CSP-safe hosted URL. */
  readonly createWorker: (url: string | URL | undefined) => CalcWorkerLike<Request | CalcCancel>;
  readonly url?: string | URL;
  readonly startTimeout?: number;
  readonly warn?: (message: string) => void;
  /** Copy input by default, transferring only private copies; move=true transfers caller ownership. */
  readonly prepare: (
    request: Request,
    move: boolean,
  ) => {
    readonly message: Request;
    readonly transfer: ArrayBuffer[];
  };
  readonly createFallback: (post: (response: Response) => void) => CalcFallback;
  readonly fallbackWarning?: (reason: string) => string;
  readonly cloneWarning?: (reason: string) => string;
  readonly failureMessage?: (reason: string) => string;
}

/** Per-request cancellation, ownership and notifications. @experimental */
export interface CalcRunOptions<Response extends CalcResponse> {
  readonly signal?: AbortSignal;
  readonly owner?: unknown;
  readonly move?: boolean;
  readonly thread?: 'auto' | 'main';
  readonly onProgress?: (
    response: Extract<Response, { type: 'progress' }>,
    thread: CalcThread,
  ) => void;
  readonly onDone?: (
    response: Extract<Response, { type: 'done' }>,
    info: { readonly thread: CalcThread; readonly total: number },
  ) => void;
}
