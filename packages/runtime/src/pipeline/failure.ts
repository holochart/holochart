/**
 * A trace that fails after validation reports in the shape validation does (backlogv3 V3-AG5):
 * a `ChartError` whose `issue` names the trace, so one handler covers both.
 */
import { ChartError, HolochartError, issueUrl, type IssueCode } from '@mk7s/holochart-core';

/**
 * The error to throw for a trace whose calc or view threw. An abort, and Holochart's own errors
 * (a `ValidationError`, a `WebGLUnavailableError`), pass through unchanged.
 */
export function traceFailure(
  error: unknown,
  index: number,
  type: string,
  stage: 'calc' | 'render',
  signal?: AbortSignal,
): unknown {
  if (signal?.aborted === true || error instanceof HolochartError) return error;
  const code: IssueCode = stage === 'calc' ? 'calc-failed' : 'render-failed';
  const reason = error instanceof Error ? error.message : String(error);
  return new ChartError(
    {
      path: `data[${index}]`,
      message: `the ${type} trace failed while ${stage === 'calc' ? 'computing its points' : 'drawing'}: ${reason}`,
      value: type,
      code,
      severity: 'error',
      url: issueUrl(code),
    },
    error,
  );
}
