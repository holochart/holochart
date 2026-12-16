import { isPlainObject, type Template } from '@mk7s/holochart-core';

const candidates = new WeakMap<object, boolean>();

export function hasVariables(template: Template | null): boolean {
  if (!template) return false;
  const cached = candidates.get(template);
  if (cached !== undefined) return cached;
  const seen = new Set<object>();
  const find = (value: unknown): boolean => {
    if (typeof value === 'string') return value.trimStart().startsWith('var(');
    if ((!Array.isArray(value) && !isPlainObject(value)) || seen.has(value)) return false;
    seen.add(value);
    return Object.values(value).some(find);
  };
  const found = find(template);
  candidates.set(template, found);
  return found;
}
