import { describe, expect, it } from 'vitest';
import { keyOf, treeParents } from './tree-input.ts';

describe('keyOf', () => {
  it('keeps numbers, strings and booleans, and drops empty values', () => {
    expect(keyOf(0)).toBe('0');
    expect(keyOf('a')).toBe('a');
    expect(keyOf(true)).toBe('true');
    expect(keyOf('')).toBeUndefined();
    expect(keyOf(null)).toBeUndefined();
    expect(keyOf({})).toBeUndefined();
  });
});

describe('treeParents', () => {
  it('links rows by id, else by label', () => {
    const t = treeParents(['r', undefined, 'c'], ['R', 'b', 'C'], ['', 'r', 'b'], 3);
    expect([...t.parent]).toEqual([-1, 0, 1]);
    expect(t.implied).toEqual([]);
    expect(t.dropped).toBe(0);
  });

  it('adds a node for a parent that is no row, after the rows', () => {
    const t = treeParents(undefined, ['a', 'b'], ['root', 'root'], 2);
    expect([...t.parent]).toEqual([2, 2, -1]);
    expect(t.implied).toEqual(['root']);
  });

  it('attaches children to the first row of a repeated id', () => {
    const t = treeParents(undefined, ['a', 'a', 'b'], ['', '', 'a'], 3);
    expect([...t.parent]).toEqual([-1, -1, 0]);
  });

  it('cuts a row naming itself and a cycle where it closes', () => {
    const self = treeParents(undefined, ['a'], ['a'], 1);
    expect([...self.parent]).toEqual([-1]);
    expect(self.dropped).toBe(1);
    const cycle = treeParents(undefined, ['a', 'b', 'c'], ['c', 'a', 'b'], 3);
    expect([...cycle.parent].filter((p) => p < 0)).toHaveLength(1);
    expect(cycle.dropped).toBe(1);
  });
});
