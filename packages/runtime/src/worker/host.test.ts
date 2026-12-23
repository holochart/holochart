import { afterEach, describe, expect, it, vi } from 'vitest';
import { CalcWorkerHost, isCalcAbort } from './host.ts';
import type { CalcWorkerOptions, CalcWorkerLike } from './types.ts';
import {
  CALC_PROTOCOL,
  prepareCalcTask,
  type CalcTaskMessage,
  type CalcTaskRequest,
  type CalcTaskResponse,
} from './protocol.ts';
import { createCalcHandler } from './handler.ts';
import { createPooledCalcHandler } from './pooled-handler.ts';

type Host = CalcWorkerHost<CalcTaskRequest, CalcTaskResponse>;
const hosts: Host[] = [];
let serial = 0;
afterEach(() => {
  for (const host of hosts.splice(0)) host.dispose();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function fixture(overrides: Partial<CalcWorkerOptions<CalcTaskRequest, CalcTaskResponse>> = {}) {
  const received: CalcTaskMessage[] = [];
  const worker: CalcWorkerLike<CalcTaskMessage> = {
    onmessage: null,
    onerror: null,
    terminate: vi.fn(),
    postMessage: vi.fn((message, transfer) => {
      received.push(structuredClone(message, { transfer }));
    }),
  };
  const host = new CalcWorkerHost<CalcTaskRequest, CalcTaskResponse>({
    protocol: CALC_PROTOCOL,
    name: `calc-test-${serial++}`,
    createWorker: () => worker,
    warn: vi.fn(),
    prepare: prepareCalcTask,
    createFallback: (post) =>
      createCalcHandler(
        {
          sum: {
            *run(input) {
              yield undefined;
              return (input as number[]).reduce((a, b) => a + b, 0);
            },
          },
        },
        post,
      ),
    ...overrides,
  });
  hosts.push(host);
  const send = (data: unknown) => worker.onmessage?.({ data });
  const ready = async () => {
    const start = host.start();
    send({ type: 'ready', protocol: CALC_PROTOCOL });
    await start;
  };
  return { host, worker, received, send, ready };
}

const request = { type: 'calc', task: 'sum', input: [1, 2, 3] } as const;

describe('shared calc transport', () => {
  it('ignores malformed messages, mismatched ids and repeated ready messages', async () => {
    const { host, send, ready } = fixture();
    await ready();
    const work = host.run(request);
    for (const data of [
      null,
      3,
      {},
      { type: 'ready', protocol: '1' },
      { type: 'done', id: 0 },
      { type: 'done', id: 1.5 },
      { type: 'other', id: 1 },
      { type: 'error', id: 1, name: 4 },
      { type: 'error', id: 1, name: 'Error', message: 2 },
      { type: 'done', id: 99 },
      { type: 'ready', protocol: CALC_PROTOCOL },
    ])
      send(data);
    expect(host.pending).toBe(1);
    send({ type: 'done', id: 1, result: 6, elapsed: 1 });
    expect(await work).toMatchObject({ result: 6 });
    expect(host.pending).toBe(0);
  });

  it('ends a request when a worker cancels it independently', async () => {
    const { host, ready, send } = fixture();
    await ready();
    const work = host.run(request);
    send({ type: 'cancelled', id: 1 });
    await expect(work).rejects.toMatchObject({ name: 'AbortError' });
    expect(host.pending).toBe(0);
  });

  it('dispose rejects a pending prewarm and ignores messages from the old worker', async () => {
    const { host, worker } = fixture();
    const waiting = host.start();
    const deliver = worker.onmessage!;
    host.dispose();
    await expect(waiting).rejects.toMatchObject({ name: 'AbortError' });
    deliver({ data: { type: 'ready', protocol: CALC_PROTOCOL } });
    expect(host.thread).toBeUndefined();
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

  it('rejects cancellation even when the worker can no longer accept its cancel', async () => {
    const { host, ready, worker } = fixture();
    await ready();
    const work = host.run(request, { owner: 'a' });
    worker.postMessage = () => {
      throw new Error('closed');
    };
    host.cancel('a');
    await expect(work).rejects.toMatchObject({ name: 'AbortError' });
    host.cancel('a');
    expect(host.pending).toBe(0);
  });

  it('uses sliced fallback for creation and transfer failures, retaining input', async () => {
    const first = fixture({
      createWorker: () => {
        throw 'blocked by CSP';
      },
    });
    expect(await first.host.start()).toBe('main');
    expect(await first.host.run(request)).toMatchObject({ result: 6 });
    const second = fixture({
      prepare: () => {
        throw new Error('cannot clone');
      },
    });
    await second.ready();
    expect(await second.host.run(request)).toMatchObject({ result: 6 });
    expect(request.input).toEqual([1, 2, 3]);
  });

  it('fails a moved request on a crash, and runs later requests on the main thread', async () => {
    const { host, worker, ready } = fixture();
    await ready();
    const work = host.run({ ...request, input: new Float64Array([1, 2]) }, { move: true });
    worker.onerror?.('lost');
    await expect(work).rejects.toThrow('failed: lost');
    expect(await host.run(request)).toMatchObject({ result: 6 });
  });

  it('runs requests on the main thread when a worker message cannot be read', async () => {
    const { host, worker, ready } = fixture();
    await ready();
    const work = host.run(request);
    worker.onmessageerror?.({});
    expect(await work).toMatchObject({ result: 6 });
    expect(host.thread).toBe('main');
  });

  it('rejects creation, synchronous and asynchronous fallback failures without leaking requests', async () => {
    const failures = [
      () => {
        throw new Error('factory failed');
      },
      () => ({
        handle: () => {
          throw new Error('sync failed');
        },
      }),
      () => ({ handle: () => Promise.reject(new Error('async failed')) }),
    ];
    for (const createFallback of failures) {
      const { host } = fixture({ createFallback });
      await expect(host.run(request, { thread: 'main' })).rejects.toThrow('failed');
      expect(host.pending).toBe(0);
    }
  });

  it('consumes rejection from a fallback that ignores cancellation', async () => {
    let fail!: (error: unknown) => void;
    const { host } = fixture({
      createFallback: () => ({
        handle: (message) => {
          if ((message as { type: string }).type === 'cancel')
            return Promise.reject(new Error('cancel failed'));
          return new Promise<void>((_, reject) => {
            fail = reject;
          });
        },
      }),
    });
    const work = host.run(request, { thread: 'main', owner: 'a' });
    host.cancel('a');
    await expect(work).rejects.toMatchObject({ name: 'AbortError' });
    fail(new Error('late fallback failure'));
    await Promise.resolve();
    expect(host.pending).toBe(0);
  });

  it('uses Error when DOMException is absent and recognizes abort causes', async () => {
    vi.stubGlobal('DOMException', undefined);
    const { host } = fixture();
    const work = host.run(request);
    host.cancel();
    const error = await work.catch((error: unknown) => error);
    expect(isCalcAbort(error)).toBe(true);
    expect(error).toBeInstanceOf(Error);
    for (const value of [null, 'AbortError', new Error('failure'), {}])
      expect(isCalcAbort(value)).toBe(false);
  });
});

describe('shared worker fallback warnings', () => {
  it('retires the fallback pool on disposal and recreates it for a later request', async () => {
    const handlers: ReturnType<typeof createCalcHandler>[] = [];
    const { host } = fixture({
      createFallback(post) {
        const handler = createPooledCalcHandler(
          {
            pool: {
              *run(_input, _signal, scratch) {
                scratch!.array(Float64Array, 10);
                yield;
                return 1;
              },
            },
          },
          post,
          { pause: () => Promise.resolve() },
        );
        handlers.push(handler);
        return handler;
      },
    });
    const request = { type: 'calc' as const, task: 'pool', input: null };
    await host.run(request, { thread: 'main' });
    expect(handlers[0]!.buffers.cachedBytes).toBe(80);
    host.dispose();
    expect(handlers[0]!.buffers.cachedBytes).toBe(0);
    await host.run(request, { thread: 'main' });
    expect(handlers).toHaveLength(2);
    expect(handlers[1]!.buffers.allocations).toBe(1);
  });

  it('warns once per sink across hosts and keeps independent sinks independent', async () => {
    const warn = vi.fn();
    const options = {
      name: 'shared-csp-warning',
      warn,
      createWorker: () => {
        throw new Error('CSP');
      },
    };
    const first = fixture(options);
    const second = fixture(options);
    await Promise.all([first.host.run(request), second.host.run(request)]);
    expect(warn).toHaveBeenCalledOnce();
    const independent = vi.fn();
    await fixture({ ...options, warn: independent }).host.run(request);
    expect(independent).toHaveBeenCalledOnce();
  });
});

describe('fallback diagnostic failures', () => {
  it('keeps the sliced fallback working if the caller warning sink throws', async () => {
    const { host } = fixture({
      createWorker: () => {
        throw new Error('CSP');
      },
      warn: () => {
        throw new Error('logging failed');
      },
    });
    expect(await host.start()).toBe('main');
    expect(await host.run(request)).toMatchObject({ result: 6 });
  });
});
