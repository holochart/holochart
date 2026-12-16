import type { mountSlideControls } from './slide-controls.ts';

type SlideControls = { mountSlideControls: typeof mountSlideControls };
let supplied: SlideControls | undefined;

/** The offline notebook bundle supplies its own companion. @internal */
export function provideSlideControls(controls: SlideControls) {
  supplied = controls;
}

export async function loadSlideControls(_doc: Document) {
  return (supplied ?? (await import('./slide-controls.ts'))).mountSlideControls;
}
