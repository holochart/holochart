/** Validation issue types (plan E1.3). */
import { HolochartError } from '../errors.ts';

/** What kind of problem an issue describes. */
export type IssueCode =
  | 'unknown-attribute'
  | 'invalid-value'
  | 'out-of-range'
  | 'invalid-container'
  | 'unknown-trace-type'
  | 'unknown-template'
  | 'deprecated'
  /** Valid, but probably not what was meant (a log axis with data at or below zero, …). */
  | 'suspicious'
  /** A trace's calc stage threw after the figure validated (a {@link ChartError}). */
  | 'calc-failed'
  /** A trace's view threw while drawing (a {@link ChartError}). */
  | 'render-failed'
  /** An untrusted figure is too large or too deep (`config.untrusted`). */
  | 'limit-exceeded'
  /** A link, a URL or markup was removed from an untrusted figure (`config.untrusted`). */
  | 'blocked-content';

/** One operation of a JSON Patch (RFC 6902), on the figure `{ data, layout, config }`. */
export type PatchOp =
  | { readonly op: 'add' | 'replace'; readonly path: string; readonly value: unknown }
  | { readonly op: 'remove'; readonly path: string }
  | { readonly op: 'move'; readonly from: string; readonly path: string };

/** A change that resolves an {@link Issue}, as a JSON Patch an agent or a tool can apply. */
export interface IssueFix {
  /** Paths are JSON Pointers into the figure, e.g. `/data/0/marker/size`. */
  readonly patch: readonly PatchOp[];
  /** What the patch does, in words: `rename 'colr' to 'color'`. */
  readonly description: string;
  /**
   * `true` when the patch only makes explicit what the chart does anyway (drop an attribute it
   * ignores, clamp a value it clamps, fix the letter case of a name). `false` when it guesses at
   * what was meant (the nearest enum value, a misspelled attribute name). `repairFigure` applies
   * only safe fixes unless asked for all.
   */
  readonly safe: boolean;
}

/** The page that explains every issue code; each code has an anchor of its own name. */
export const ERRORS_URL = 'https://mk7s.dev/holochart/reference/errors';

/** The docs URL for an issue code: `…/reference/errors#unknown-attribute`. */
export function issueUrl(code: IssueCode): string {
  return `${ERRORS_URL}#${code}`;
}

/**
 * One problem found in a figure.
 *
 * - `error` — the value was rejected and a default is used instead.
 * - `warning` — the value was used, possibly adjusted (clamped), or the attribute is unknown or
 *   deprecated.
 */
export interface Issue {
  /** Full path, e.g. `data[0].marker.size`, `layout.xaxis2.range`, `config.scrollZoom`. */
  path: string;
  message: string;
  /** The offending value. */
  value: unknown;
  /** What would have been accepted. */
  expected?: string;
  code: IssueCode;
  severity: 'error' | 'warning';
  /** "Did you mean" suggestion for unknown attributes, trace types and templates. */
  suggestion?: string;
  /** A JSON Patch that resolves the issue, where one exists. */
  fix?: IssueFix;
  /** The docs anchor for `code` ({@link issueUrl}). */
  url?: string;
}

/** Thrown by supply-defaults in `config.strict` mode, carrying the first issue. */
export class ValidationError extends HolochartError {
  readonly issue: Issue;
  constructor(issue: Issue) {
    super(`${issue.path}: ${issue.message}`);
    this.name = 'ValidationError';
    this.issue = issue;
  }
}

/**
 * A trace that failed after the figure validated: its calc or its view threw. Rejects the call
 * that drew (`chart.ready`, `react`, …) with the same {@link Issue} shape as validation, so one
 * handler covers both; `cause` is the original error.
 */
export class ChartError extends HolochartError {
  readonly issue: Issue;
  constructor(issue: Issue, cause: unknown) {
    super(`${issue.path}: ${issue.message}`, { cause });
    this.name = 'ChartError';
    this.issue = issue;
  }
}

/** Format an issue for console output. */
export function formatIssue(issue: Issue): string {
  return `[holochart] ${issue.path}: ${issue.message}`;
}
