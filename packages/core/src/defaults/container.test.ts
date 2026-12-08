import { expect, it } from 'vitest';
import { attr } from '../schema/attr.ts';
import { coerceContainer } from './container.ts';

it('applies root filters without filtering nested fields or losing override precedence', () => {
  const schema = attr.object({
    nested: attr.object({ left: attr.number({ dflt: 1 }), right: attr.number({ dflt: 2 }) }),
    skipped: attr.boolean({ dflt: true }),
  });
  const only = new Set(['nested']);
  expect(coerceContainer(schema, {}, {}, { only })).toEqual({ nested: { left: 1, right: 2 } });
  expect(
    coerceContainer(
      schema,
      { nested: { left: 10 } },
      {},
      { only, overrides: { 'nested.left': 11, 'nested.right': 12 } },
    ),
  ).toEqual({ nested: { left: 10, right: 12 } });
});

it('keeps empty item arrays independent and does not skip named template items', () => {
  const schema = attr.object({
    marks: attr.items({ x: attr.number({ dflt: 1 }) }, { itemName: 'mark' }),
  });
  const template = { markdefaults: { x: 2 } };
  const first = coerceContainer(schema, {}, {}, { template });
  const second = coerceContainer(schema, {}, {}, { template });
  expect(first['marks']).toEqual([]);
  expect(first['marks']).not.toBe(second['marks']);
  const templated = coerceContainer(
    schema,
    {},
    {},
    { template: { ...template, marks: [null, { name: 'reference' }] } },
  );
  expect(templated['marks']).toEqual([{ x: 2, templateitemname: 'reference', _index: -1 }]);
});
