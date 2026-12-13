import { describe, expect, it } from 'vitest';
import { migrateFigure } from '../../scripts/migrate-figure.ts';

describe('saved figure migration', () => {
  it('updates layout templates and frame overrides while preserving figure text and numeric literals', () => {
    const source = `{
  "frames": [{"name":"later","layout":{"template":"holochart-dark"}}],
  "data": [{"name":"holochart-dark","y":[1e-6, 0.2000]}],
  "layout": {"template": "holochart-dark"}
}
`;
    expect(migrateFigure(source)).toBe(
      source
        .replace('"template":"holochart-dark"', '"template":"holochart"')
        .replace('"template": "holochart-dark"', '"template": "holochart"'),
    );
  });

  it('changes the old white template only when the caller identifies its source', () => {
    const current = '{"data":[],"layout":{"template":"holochart"}}';
    expect(migrateFigure(current)).toBe(current);
    expect(migrateFigure(current, true)).toBe(current.replace('"holochart"', '"plotly-classic"'));
    expect(() => migrateFigure('[]')).toThrow('Expected a saved figure JSON object.');
    expect(() => migrateFigure('{"layout":}')).toThrow(SyntaxError);
  });
});
