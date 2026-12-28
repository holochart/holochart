import type { ExampleHandle, ExampleMeta } from '../../_lib/types.ts';
import { SEASONS } from './analysis.mts';
import { mount } from './ui.mts';

/**
 * What each season was made of (`scatterternary`): the shares of its storms that stayed below
 * hurricane strength, became hurricanes of category 1 or 2, and became major ones. The size of a
 * marker is the number of storms, its color the season's energy.
 */
export const meta: ExampleMeta = {
  title: 'Hurricanes: what each season was made of',
  description:
    'Fifty Atlantic seasons on a triangle by the shares of storms, hurricanes and major hurricanes, colored by cyclone energy.',
  tags: ['demo', 'ternary', 'scatterternary', 'composition', 'weather', 'hurricanes'],
  size: { width: 960, height: 640 },
  testTolerance: 0.004,
};

/** Seasons the page names. */
const NAMED = new Set([1986, 1996, 2005, 2013, 2020]);

export function run(el: HTMLElement): ExampleHandle {
  const axis = (text: string) => ({
    title: { text },
    ticksuffix: '%',
    dtick: 20,
    layer: 'below traces' as const,
  });
  return mount(el, (narrow) => ({
    data: [
      {
        type: 'scatterternary',
        name: 'Seasons',
        mode: 'markers+text',
        a: SEASONS.map((s) => s.major),
        b: SEASONS.map((s) => s.weak),
        c: SEASONS.map((s) => s.hurricanes),
        text: SEASONS.map((s) =>
          NAMED.has(s.year) && !(narrow && s.year === 2020) ? String(s.year) : '',
        ),
        textposition: 'top center',
        textfont: { size: 12, color: '#eceef4' },
        customdata: SEASONS.map((s) => [s.year, s.weak, s.hurricanes, s.major, s.ace]),
        marker: {
          size: SEASONS.map((s) => s.storms),
          sizemode: 'area',
          sizeref: narrow ? 0.12 : 0.05,
          color: SEASONS.map((s) => s.ace),
          colorscale: 'Plasma',
          colorbar: { title: { text: 'Energy' }, thickness: 12, len: 0.7 },
          showscale: !narrow,
          line: { color: '#0a0a0f', width: 1 },
        },
        hovertemplate:
          '<b>%{customdata[0]}</b><br>%{customdata[1]} storms, %{customdata[2]} hurricanes, ' +
          '%{customdata[3]} major<br>Energy %{customdata[4]:.0f}<extra></extra>',
        showlegend: false,
      },
    ],
    layout: {
      title: { text: narrow ? '' : 'Busy seasons are not always fierce ones' },
      margin: { t: narrow ? 40 : 88, b: 56 },
      ternary: {
        sum: 100,
        aaxis: axis('Major hurricanes'),
        baxis: axis(narrow ? 'Storms' : 'Storms below<br>hurricane strength'),
        caxis: axis(narrow ? 'Cat 1–2' : 'Category 1–2<br>hurricanes'),
      },
    },
  }));
}
