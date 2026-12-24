/**
 * The `reviewed: YYYY-MM-DD` frontmatter field: the day the host versions, measurements or
 * comparisons on a page were last checked. For pages whose facts age without a change here.
 */

/** Months after which the quality report lists a page for another look. */
export const REVIEW_MONTHS = 6;

/** The field as `YYYY-MM-DD`, or `undefined` when it is no such date. YAML reads it as a `Date`. */
export function reviewedDate(value: unknown): string | undefined {
  const text = value instanceof Date ? value.toISOString() : String(value ?? '');
  const day = /^(\d{4}-\d{2}-\d{2})(T00:00:00(\.000)?Z)?$/.exec(text)?.[1];
  const time = Date.parse(`${day}T00:00:00Z`);
  // `Date.parse` moves 2026-02-30 to March in some engines and rejects it in others.
  return day && !Number.isNaN(time) && new Date(time).toISOString().startsWith(day)
    ? day
    : undefined;
}

/** Whether the facts were last checked more than `REVIEW_MONTHS` ago. */
export function isOverdue(day: string, now: Date): boolean {
  const limit = new Date(now);
  limit.setUTCMonth(limit.getUTCMonth() - REVIEW_MONTHS);
  return Date.parse(`${day}T00:00:00Z`) < limit.getTime();
}
