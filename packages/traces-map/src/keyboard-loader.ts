/** Keep the stop builders out of the tile-map entry and share them with the legacy trace names. */
export const loadMapKeyboard = () => import('./keyboard.ts').then((m) => m.mapKeyboardParts);
