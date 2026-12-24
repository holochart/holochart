import { describe, expect, it } from 'vitest';
import { isOverdue, reviewedDate } from '../../apps/docs/.vitepress/reviewed.ts';
import { lintPage, parsePage } from '../../apps/docs/scripts/lint-pages.ts';

describe('`reviewed:` dates (backlog-docs.md KEEP-8)', () => {
  it('reads the day as text, as a YAML date and as that date in the page data', () => {
    expect(reviewedDate('2026-12-07')).toBe('2026-12-07');
    expect(reviewedDate(new Date('2026-12-07'))).toBe('2026-12-07');
    expect(reviewedDate('2026-12-07T00:00:00.000Z')).toBe('2026-12-07');
    for (const wrong of [undefined, '', 'December 2026', '2026-13-01', '2026-02-30', '2026-12'])
      expect(reviewedDate(wrong)).toBeUndefined();
  });

  it('asks for another look after six months', () => {
    const now = new Date('2027-06-08T12:00Z');
    expect(isOverdue('2026-12-07', now)).toBe(true);
    expect(isOverdue('2026-12-09', now)).toBe(false);
  });

  it('rejects a wrong or future date in a page', () => {
    const lint = (day: string) => {
      const source = `---\ntitle: T\nstatus: complete\nreviewed: ${day}\n---\n\n# T\n`;
      return lintPage(parsePage('guides/t.md', source), new Set()).map((f) => f.message);
    };
    expect(lint('2026-12-07')).toEqual([]);
    for (const wrong of ['last week', '2999-01-01'])
      expect(lint(wrong)).toEqual([expect.stringContaining('`reviewed` must be')]);
  });
});
