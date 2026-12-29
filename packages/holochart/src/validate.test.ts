/**
 * Checking figures on a page that has made no chart yet. Vitest isolates modules per file, so the
 * shared registry here is fresh.
 */
import { describe, expect, it } from 'vitest';

const HOVER_LAYOUT = {
  hoverdistance: 30,
  clickmode: 'event+select',
  hoverlabel: { bgcolor: 'white' },
  template: { layout: { hoverlabel: { align: 'left' } } },
};

describe('@mk7s/holochart/validate', () => {
  it('knows the hover and drag attributes before the first chart', async () => {
    const { registry } = await import('./core.ts');
    const { validate } = await import('./validate.ts');
    expect(validate([], HOVER_LAYOUT, registry.core)).toEqual([]);
  });

  it('repairs a figure', async () => {
    const { registry } = await import('./core.ts');
    const { repairFigure } = await import('./validate.ts');
    const input = { layout: { hoverlabel: { align: 'Left' } } };
    const { figure, fixed, remaining } = repairFigure(input, registry.core);
    expect(figure.layout.hoverlabel.align).toBe('left');
    expect(fixed).toHaveLength(1);
    expect(remaining).toEqual([]);
    expect(input.layout.hoverlabel.align).toBe('Left');
  });
});
