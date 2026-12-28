import '@mk7s/holochart/distributions';
import type { ExampleHandle, ExampleMeta } from '../../_lib/types.ts';
import { CATEGORIES, DAYS_AT } from './analysis.mts';
import { mount } from './ui.mts';

/**
 * When in the year storms blow at each strength: a `ridgeline` with a row per category, each row the
 * density of the days on which a storm had that wind. `normalize: 'row'` gives every row the same
 * height, because there are seventy times as many readings at storm strength as at category 5.
 */
export const meta: ExampleMeta = {
  title: 'Hurricanes: the season by strength',
  description:
    'Days of the year with winds of each category as overlapping density curves, all centered on early September.',
  tags: ['demo', 'ridgeline', 'distribution', 'weather', 'hurricanes'],
  size: { width: 960, height: 480 },
  testTolerance: 0.004,
};

const MONTHS = ['May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Day of the year on which each of `MONTHS` starts. */
const STARTS = [120, 151, 181, 212, 243, 273, 304, 334];

export function run(el: HTMLElement): ExampleHandle {
  return mount(el, (narrow) => ({
    // A trace per row, so that each has its category's color; the last one is in front.
    data: CATEGORIES.map(({ short, color }, c) => ({
      type: 'ridgeline' as const,
      name: short,
      x: DAYS_AT[c]!,
      y: DAYS_AT[c]!.map(() => short),
      normalize: 'row' as const,
      overlap: 1.5,
      bandwidth: 6,
      fillcolor: color,
      line: { color: '#0a0a0f', width: 1.5 },
      hovertemplate: `<b>${CATEGORIES[c]!.name}</b><br>%{n} readings, six hours apart<extra></extra>`,
    })).reverse(),
    layout: {
      title: { text: narrow ? '' : 'Winds of every strength center on early September' },
      showlegend: false,
      margin: { l: 64, t: narrow ? 24 : 52 },
      xaxis: {
        range: [120, 365],
        tickvals: STARTS,
        ticktext: MONTHS.map((month) => (narrow ? month[0]! : `${month} 1`)),
        zeroline: false,
      },
      yaxis: {
        categoryorder: 'array',
        categoryarray: CATEGORIES.map((c) => c.short),
        showgrid: false,
      },
    },
  }));
}
