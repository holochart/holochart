import type { ComponentView } from '@mk7s/holochart-runtime';
import { companion } from './companion.ts';

/** The classic host supplies the module. The component supplies the constructor arguments. */
interface ColorbarViewModule {
  ColorbarView: new (...args: never[]) => ComponentView;
}

const loader = companion<ColorbarViewModule>('colorbar', 'HolochartColorbar');

export const provideColorbarView = loader.provide;
export const loadColorbarView = loader.load;
