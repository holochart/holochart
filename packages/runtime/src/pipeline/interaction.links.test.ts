import { describe, expect, it } from 'vitest';
import type { ComponentPointerEvent } from '../contracts.ts';
import { dispatchPointer } from './interaction-host.ts';
import type { ChartState } from './state.ts';

/** The fields of the chart state that `dispatchPointer` reads. */
function state(config: Record<string, unknown>, seen: (boolean | undefined)[]): ChartState {
  const view = { handlePointer: (e: ComponentPointerEvent) => (seen.push(e.openLinks), false) };
  return {
    figure: { data: [], layout: {}, config },
    componentOrder: [{ view }],
    traces: [{ view }],
  } as unknown as ChartState;
}

const event = (): ComponentPointerEvent => ({
  type: 'click',
  x: 0,
  y: 0,
  button: 0,
  shiftKey: false,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  native: undefined,
  cursor: undefined,
});

describe('links in pointer events (REVIEW-2)', () => {
  it("tells components and traces not to open links in an untrusted chart's figure", () => {
    const seen: (boolean | undefined)[] = [];
    dispatchPointer(state({ untrusted: true }, seen), event(), undefined);
    dispatchPointer(state({}, seen), event(), undefined);
    expect(seen).toEqual([false, false, true, true]);
  });
});
