import { companion } from './companion.ts';

/**
 * Features the classic script fetches the first time a figure uses one. The build points their
 * dynamic imports here (`scripts/build/classic-feature-loader.ts`).
 */
const loaders = {
  objects: companion<object>('objects', 'HolochartObjects'),
  controls: companion<object>('controls', 'HolochartControls'),
  density: companion<object>('density', 'HolochartDensity'),
  animation: companion<object>('animation', 'HolochartAnimation'),
  datasets: companion<object>('datasets', 'HolochartDatasets'),
  editing: companion<object>('editing', 'HolochartEditing'),
};

export type ClassicFeature = keyof typeof loaders;

export const loadFeature = (name: ClassicFeature): Promise<object> => loaders[name].load();

/** Hands over a feature's module, for a host that inlines the companion in a scope of its own. */
export function provideFeature(name: ClassicFeature, module: object): void {
  loaders[name].provide(module);
}
