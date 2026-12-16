import { ChartError, HolochartError } from '@mk7s/holochart-core';
import { describe, expect, it } from 'vitest';
import { traceFailure } from './failure.ts';

describe('trace failures', () => {
  it('preserves intentional errors and the cause of an aborted calculation', () => {
    const existing = new HolochartError('existing chart error');
    expect(traceFailure(existing, 1, 'scatter', 'render')).toBe(existing);
    const abort = AbortSignal.abort(new Error('superseded'));
    expect(traceFailure(abort.reason, 1, 'scatter', 'calc', abort)).toBe(abort.reason);
  });

  it('reports the trace and stage when a renderer throws a non-Error value', () => {
    const failure = traceFailure('context reset', 2, 'bar', 'render');
    expect(failure).toBeInstanceOf(ChartError);
    expect(failure).toMatchObject({
      cause: 'context reset',
      issue: {
        code: 'render-failed',
        path: 'data[2]',
        message: expect.stringContaining('drawing: context reset'),
      },
    });
  });
});
