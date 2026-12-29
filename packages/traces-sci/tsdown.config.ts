import { defineConfig } from 'tsdown';
import { libraryConfig } from '../../scripts/build/tsdown-preset.ts';

/**
 * ESM + one bundled `index.d.ts` (ADR-015). `dist/index.js` has attribute-schema descriptions
 * stripped; `dist/index.development.js` keeps them (`development` export condition, ADR-020).
 * See scripts/build/tsdown-preset.ts.
 */
export default defineConfig(
  libraryConfig({
    types: {
      polar: 'src/polar/component.ts',
      ternary: 'src/ternary/component.ts',
      barpolar: 'src/barpolar/index.ts',
      carpet: 'src/carpet/index.ts',
      contour: 'src/contour/index.ts',
      contourcarpet: 'src/contourcarpet/index.ts',
      heatmap: 'src/heatmap/index.ts',
      image: 'src/image/index.ts',
      scattercarpet: 'src/scattercarpet/index.ts',
      scatterpolar: 'src/scatterpolar/index.ts',
      scatterternary: 'src/scatterternary/index.ts',
    },
    development: true,
  }),
);
