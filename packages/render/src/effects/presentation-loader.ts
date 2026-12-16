/**
 * Lazy loading of the presentation effects (V3-D3: contact shadows, ambient occlusion): the
 * chunk (`presentation.ts`) is fetched the first time a chart turns an effect on. Only the
 * loader and the chunk's types are exported statically. The script-tag build loads a companion
 * on first use after the 3D add-on registers its loader (`scripts/build/iife-split.ts`).
 */

/** The lazily loaded presentation effects (`presentation.ts`). */
export type PresentationModule = typeof import('./presentation.ts');
export type {
  AmbientOcclusionSpec,
  ContactShadowSpec,
  PresentationPass,
  PresentationSpec,
} from './presentation.ts';

let loading: Promise<PresentationModule> | null = null;

/** Load the presentation effects once (a failed load is retried by the next call). */
export function loadPresentationEffects(): Promise<PresentationModule> {
  loading ??= import('./presentation.ts').catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}
