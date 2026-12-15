import { defineConfig } from 'tsdown';
import {
  DTS_OPTIONS,
  dtsWithoutBareImports,
  dtsWithoutMapComment,
} from '../../scripts/build/tsdown-preset.ts';

export default defineConfig({
  entry: { index: 'src/index.ts', cli: 'src/cli.ts' },
  format: 'esm',
  platform: 'node',
  target: 'node22',
  fixedExtension: false,
  sourcemap: true,
  dts: DTS_OPTIONS,
  plugins: [dtsWithoutMapComment(), dtsWithoutBareImports()],
});
