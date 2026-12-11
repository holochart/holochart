import { describe, expect, it } from 'vitest';
import { droppedAttributes, regressions, status, type MockResult } from '../report.ts';

function mock(id: string, issues: MockResult['issues'] = [], error?: string): MockResult {
  return { id, issues, error };
}

const unsupported = { code: 'unknown-trace-type', path: 'data[0].type', message: 'unsupported' };
const extra = (path: string) => ({ code: 'unknown-attribute', path, message: 'unknown' });

describe('Plotly corpus report', () => {
  it('records the worst render outcome per mock and gates downgrades even if another mock improves', () => {
    expect(status(mock('bad', [unsupported], 'no frame'))).toBe('render-error');
    expect(
      regressions({ a: 'clean', b: 'unsupported-trace', c: 'diagnostics', absent: 'clean' }, [
        mock('a', [extra('data[0].extra')]),
        mock('b'),
        mock('c', [unsupported]),
        mock('new'),
      ]),
    ).toEqual([
      'absent: missing from the run',
      'a: clean → diagnostics',
      'c: diagnostics → unsupported-trace',
      'new: missing from the baseline',
    ]);
  });

  it('counts an attribute once per mock across traces, containers and subplot numbering', () => {
    expect(
      droppedAttributes([
        mock('one', [
          extra('data[0].marker.gradient'),
          extra('data[1].marker.gradient'),
          extra('layout.xaxis2.tickson'),
        ]),
        mock('two', [extra('data[0].marker.gradient'), extra('layout.xaxis.tickson'), unsupported]),
      ]),
    ).toEqual([
      ['data[].marker.gradient', 2],
      ['layout.xaxis.tickson', 2],
    ]);
  });
});
