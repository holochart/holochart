/**
 * Every issue code has an anchor on the errors page, which is where `issue.url` points
 * (backlogv3 V3-AG5).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ERRORS_URL } from '../../packages/core/src/validate/issues.ts';

const source = readFileSync(path.resolve('packages/core/src/validate/issues.ts'), 'utf8');
const union = /export type IssueCode =([\s\S]*?);/.exec(source)?.[1] ?? '';
const codes = [...union.matchAll(/\|\s*'([a-z-]+)'/g)].map((m) => m[1] as string);
const page = readFileSync(path.resolve('apps/docs/reference/errors.md'), 'utf8');

describe('issue codes', () => {
  it('are read from the IssueCode union', () => {
    expect(codes).toContain('unknown-attribute');
    expect(codes).toContain('suspicious');
  });

  it.each(codes)('%s has an anchor on the errors page', (code) => {
    expect(page).toContain(`{#${code}}`);
  });

  it('point at the published errors page', () => {
    expect(ERRORS_URL).toBe('https://mk7s.dev/holochart/reference/errors');
  });
});
