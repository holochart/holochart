import type { TraceA11yParts } from '@mk7s/holochart-runtime';

/** Share the tile-map accessibility parts between the current and legacy trace names. */
export async function loadMapA11y(): Promise<TraceA11yParts> {
  const [{ mapKeyboardParts }, { mapDescriptions }] = await Promise.all([
    import('./keyboard.ts'),
    import('./descriptions.ts'),
  ]);
  return Object.fromEntries(
    Object.entries(mapDescriptions).map(([type, description]) => [
      type,
      { ...mapKeyboardParts[type], ...description },
    ]),
  );
}
