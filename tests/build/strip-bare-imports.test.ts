/**
 * Bundled declarations keep no bare package import: one left behind by dropped type-only imports
 * makes a consumer's `tsc` resolve the package, which fails for an optional peer dependency such as
 * `maplibre-gl` (`scripts/build/tsdown-preset.ts`).
 */
import { describe, expect, it } from 'vitest';
import { stripBareImports } from '../../scripts/build/tsdown-preset.ts';

describe('stripBareImports', () => {
  it('removes bare imports of packages and keeps everything else', () => {
    const code = [
      'import { Viewport } from "@mk7s/holochart-render";',
      'import "maplibre-gl";',
      "import '@mk7s/holochart-runtime/worker'",
      'import "./chunk-abc.js";',
      'import type { Map } from "maplibre-gl";',
      'export * from "@mk7s/holochart-traces-geo";',
      'declare const view: Viewport;',
      '',
    ].join('\n');
    expect(stripBareImports(code)).toBe(
      [
        'import { Viewport } from "@mk7s/holochart-render";',
        'import "./chunk-abc.js";',
        'import type { Map } from "maplibre-gl";',
        'export * from "@mk7s/holochart-traces-geo";',
        'declare const view: Viewport;',
        '',
      ].join('\n'),
    );
  });

  it('leaves an import inside a comment or string alone', () => {
    const code = ' * import "maplibre-gl";\nconst s = `import "x";`;\n';
    expect(stripBareImports(code)).toBe(code);
  });
});
