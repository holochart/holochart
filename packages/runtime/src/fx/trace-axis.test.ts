import { createScale, formatValue, type FullAxis, type FullTrace } from '@mk7s/holochart-core';
import { describe, expect, it } from 'vitest';
import type { AxisInfo } from '../contracts.ts';
import { traceAxis } from './coordinate-frame.ts';

function axis(letter: 'x' | 'y'): AxisInfo {
  const scale = createScale({ type: 'linear', range: [0, 10], length: 100 });
  return {
    id: letter,
    name: `${letter}axis`,
    letter,
    type: 'linear',
    full: { type: 'linear', hoverformat: '.1f' } as unknown as FullAxis,
    scale,
    start: 0,
    end: 100,
    l2c: (l) => scale.l2p(l),
  };
}

const text = (a: AxisInfo): string => formatValue(a.scale, a.full, 1.23456, true);

describe('traceAxis', () => {
  it("puts the trace's hover format over the axis', per letter", () => {
    const trace = { type: 'dots', yhoverformat: '$.3f' } as unknown as FullTrace;
    const [x, y] = [axis('x'), axis('y')];
    expect(traceAxis(x, trace)).toBe(x);
    expect(text(traceAxis(y, trace))).toBe('$1.235');
    expect(text(y)).toBe('1.2');
  });

  it('follows the axis and passes a missing one through', () => {
    const x = axis('x') as AxisInfo & { full: FullAxis };
    const own = traceAxis(x, { type: 'dots', xhoverformat: '.2f' } as unknown as FullTrace);
    x.full = { ...x.full, ticksuffix: ' km' } as FullAxis;
    expect(own.full['ticksuffix' as never]).toBe(' km');
    expect(own.l2c(5)).toBe(50);
    expect(traceAxis(undefined, { type: 'dots' } as unknown as FullTrace)).toBeUndefined();
  });
});
