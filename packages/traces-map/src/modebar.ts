import type { Chart } from '@mk7s/holochart-runtime';

export const mapModebarAction = new WeakMap<Chart, (zoomDelta: number) => void>();

function button(name: string, title: string, zoomDelta: number, ...paths: string[]) {
  return {
    name,
    title,
    aliases: zoomDelta ? [`${name.toLowerCase()}box`] : ['resetviewmapbox', 'resetview'],
    icon: { paths },
    click(chart: Chart) {
      mapModebarAction.get(chart)?.(zoomDelta);
    },
  };
}

export const mapModebarButtons = [
  [
    button(
      'zoomInMap',
      'Zoom in',
      1,
      'M3 3h18v18H3z M5 5v14h14V5z',
      'M11 7h2v4h4v2h-4v4h-2v-4H7v-2h4z',
    ),
    button('zoomOutMap', 'Zoom out', -1, 'M3 3h18v18H3z M5 5v14h14V5z', 'M7 11h10v2H7z'),
    button('resetViewMap', 'Reset view', 0, 'M12 3l9 8h-3v9h-4.5v-6h-3v6H6v-9H3z'),
  ],
];
