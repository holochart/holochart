import { defineConfig } from 'tsdown';
import { libraryConfig } from '../../scripts/build/tsdown-preset.ts';

export default defineConfig(libraryConfig({ development: true }));
