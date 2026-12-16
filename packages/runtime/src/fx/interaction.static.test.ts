// @vitest-environment jsdom
import {
  installInteractionHarness,
  chart,
  DOTS,
  record,
  fire,
  cx,
  cy,
  frame,
} from '../__testing__/interaction.ts';
import { describe, it, expect } from 'vitest';

installInteractionHarness();

describe('static plots', () => {
  it('attach no interaction with config.staticPlot', async () => {
    const c = await chart([DOTS], {}, { staticPlot: true });
    const log = record(c, 'hover');
    fire(c, 'pointermove', cx(5), cy(50));
    frame();
    expect(log).toHaveLength(0);
    expect(c.element.querySelector('.holochart-fx')).toBeNull();
  });
});
