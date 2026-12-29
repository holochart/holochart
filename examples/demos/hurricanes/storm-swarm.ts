import '@mk7s/holochart/distributions';
import type { ExampleHandle, ExampleMeta } from '../../_lib/types.ts';
import { CATEGORIES, FIRST, mph, STORMS, type Storm } from './analysis.mts';
import { mount } from './ui.mts';

/**
 * Every named storm of fifty seasons as one marker (`beeswarm`), by the strongest wind it reached,
 * with a row per decade. Winds are recorded in steps of 5 kt: the markers of one step are spread over
 * part of it, so that they form a swarm and not a column. `text` names the storm on hover.
 */
export const meta: ExampleMeta = {
  title: 'Hurricanes: every storm by its peak wind',
  description:
    'All 637 Atlantic storms of 1975 to 2024 as a beeswarm of peak winds, a row per decade, colored by category.',
  tags: ['demo', 'beeswarm', 'distribution', 'weather', 'hurricanes'],
  size: { width: 960, height: 620 },
  testTolerance: 0.004,
};

const decade = (season: number): string => {
  const from = FIRST + Math.floor((season - FIRST) / 10) * 10;
  return `${from}–${from + 9}`;
};

/** Shares of the 5 kt step that fill it evenly, for the storms of each row that share a wind. */
function spread(storms: readonly Storm[]): number[] {
  const seen = new Map<string, number>();
  return storms.map((s) => {
    const key = `${decade(s.season)} ${s.peak.wind}`;
    const i = seen.get(key) ?? 0;
    seen.set(key, i + 1);
    // Multiples of the golden ratio, from the middle of the step out.
    return (((0.5 + i * 0.618034) % 1) - 0.5) * 3.2;
  });
}

export function run(el: HTMLElement): ExampleHandle {
  const rows = [...new Set(STORMS.map((s) => decade(s.season)))];
  return mount(el, (narrow) => ({
    // A trace per category: a swarm has one color.
    data: CATEGORIES.map((category, c) => {
      const storms = STORMS.filter((s) => s.category === c);
      const offsets = spread(storms);
      return {
        type: 'beeswarm' as const,
        name: category.name,
        x: storms.map((s, i) => s.peak.wind + offsets[i]!),
        y: storms.map((s) => decade(s.season)),
        text: storms.map(
          (s) =>
            `<b>${s.name}</b>, ${s.season}<br>${category.name}, ` +
            `${s.peak.wind} kt (${mph(s.peak.wind)} mph)`,
        ),
        marker: { size: narrow ? 4 : 7, color: category.color },
        gap: narrow ? 0.5 : 1,
        hovertemplate: '%{text}<extra></extra>',
      };
    }),
    layout: {
      title: { text: narrow ? '' : 'The strongest wind of every storm' },
      showlegend: false,
      margin: { l: narrow ? 74 : 90, t: narrow ? 24 : 64 },
      xaxis: {
        title: { text: 'Highest sustained wind, knots' },
        tickvals: [34, 64, 83, 96, 113, 137],
        range: [28, 168],
        zeroline: false,
      },
      yaxis: { categoryorder: 'array', categoryarray: rows.reverse(), showgrid: false },
      annotations: narrow
        ? []
        : [34, 64, 83, 96, 113, 137].map((x, c) => ({
            x,
            y: 1,
            yref: 'paper' as const,
            yanchor: 'bottom' as const,
            xanchor: 'left' as const,
            showarrow: false,
            text: CATEGORIES[c]!.short,
            font: { size: 11, color: CATEGORIES[c]!.color },
          })),
    },
  }));
}
