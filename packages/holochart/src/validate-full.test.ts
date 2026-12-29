/** The full bundle's `validate` on a page that has made no chart yet (a fresh shared registry). */
import { expect, it } from 'vitest';
import { registry, validate } from './index.ts';

it('knows the hover and drag attributes before the first chart', () => {
  const layout = {
    spikedistance: 10,
    selectdirection: 'h',
    hoverlabel: { namelength: 5 },
    template: { layout: { hoverlabel: { align: 'left' } } },
  };
  expect(validate([], layout, registry.core)).toEqual([]);
});
