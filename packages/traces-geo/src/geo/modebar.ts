import type { Chart } from '@mk7s/holochart-runtime';

export type GeoModebarAction = 'zoomIn' | 'zoomOut' | 'reset';

/** Views take care of in-flight wheel gestures and own the saved reset position. */
export const geoModebarAction = new WeakMap<Chart, (action: GeoModebarAction) => void>();

function button(name: string, title: string, action: GeoModebarAction, ...paths: string[]) {
  return {
    name,
    title,
    icon: { paths },
    click(chart: Chart): void {
      geoModebarAction.get(chart)?.(action);
    },
  };
}

export const geoModebarButtons = [
  [
    button(
      'zoomInGeo',
      'Zoom in',
      'zoomIn',
      'M3 3h18v18H3z M5 5v14h14V5z',
      'M11 7h2v4h4v2h-4v4h-2v-4H7v-2h4z',
    ),
    button('zoomOutGeo', 'Zoom out', 'zoomOut', 'M3 3h18v18H3z M5 5v14h14V5z', 'M7 11h10v2H7z'),
    button('resetGeo', 'Reset', 'reset', 'M12 3l9 8h-3v9h-4.5v-6h-3v6H6v-9H3z'),
  ],
];
