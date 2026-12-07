// @vitest-environment jsdom
import {
  installInteractionHarness,
  useSetup,
  chart,
  DOTS,
  cx,
  cy,
  canvas,
} from '../__testing__/interaction.ts';
import { describe, it, expect } from 'vitest';
import type { TraceModule } from '../contracts.ts';
import { createDotsModule, createLog, setup } from '../__testing__/fakes.ts';

installInteractionHarness();

describe('trace view pointer hook', () => {
  /** A dots-like trace type whose view consumes wheel events and records what it saw. */
  function scroller(type: string, seen: string[], consume: boolean): TraceModule {
    const dots = createDotsModule(createLog(), { cross: false });
    return {
      ...dots,
      type,
      plot: {
        create: () => ({
          update: () => undefined,
          handlePointer(e) {
            seen.push(`${type}:${e.type}`);
            return consume && e.type === 'wheel';
          },
        }),
      },
    } as TraceModule;
  }

  it('offers events after components, last trace first, and a consumed wheel skips scroll zoom', async () => {
    const seen: string[] = [];
    const s = setup({ width: 640, height: 400 });
    s.registry.register(scroller('lower', seen, true), scroller('upper', seen, false));
    useSetup(s);
    const c = await chart(
      [
        { ...DOTS, type: 'lower' },
        { ...DOTS, type: 'upper' },
      ],
      {},
      { scrollZoom: true },
      s,
    );
    const wheel = new WheelEvent('wheel', {
      clientX: cx(5),
      clientY: cy(50),
      deltaY: -20,
      bubbles: true,
      cancelable: true,
    });
    canvas(c).dispatchEvent(wheel);
    // The upper (later) trace sees it first and passes; the lower one consumes it.
    expect(seen.slice(-2)).toEqual(['upper:wheel', 'lower:wheel']);
    expect(c.axes.get('x')?.scale.range).toEqual([0, 10]);
  });
});
