import { describe, expect, it } from 'vitest';
import type { LabelItem } from '../axes/geometry.ts';
import { labelLinkAt, toTextLabel } from './batches.ts';

const font = { family: 'sans-serif', size: 10, color: '#000' } as LabelItem['font'];
const link = { href: 'https://example.org', target: '_blank' };

function label(extra: Partial<LabelItem> = {}): LabelItem {
  return {
    text: 'go',
    x: 100,
    y: 50,
    anchorX: 'left',
    anchorY: 'middle',
    angle: 0,
    font,
    color: [0, 0, 0, 1],
    ...extra,
  };
}

describe('toTextLabel', () => {
  it('passes alignment and rich-text runs through only when the label has them', () => {
    const plain = toTextLabel(label());
    expect(plain).not.toHaveProperty('align');
    expect(plain).not.toHaveProperty('runs');
    const runs = [[{ text: 'go', link }]];
    const rich = toTextLabel(label({ align: 'right', runs }));
    expect(rich.align).toBe('right');
    expect(rich.runs).toBe(runs);
  });
});

describe('labelLinkAt', () => {
  const linked = label({ runs: [[{ text: 'go', link }]] });

  it('finds the link under a point, relative to the label position', () => {
    expect(labelLinkAt([linked], 102, 50)).toBe(link);
    expect(labelLinkAt([linked], 2, 50)).toBeNull();
  });

  it('skips labels without runs and checks the topmost label first', () => {
    const other = { href: 'https://other.example', target: '_self' };
    const top = label({ align: 'left', runs: [[{ text: 'go', link: other }]] });
    expect(labelLinkAt([label(), linked], 102, 50)).toBe(link);
    expect(labelLinkAt([linked, top], 102, 50)).toBe(other);
    expect(labelLinkAt([], 102, 50)).toBeNull();
  });
});
