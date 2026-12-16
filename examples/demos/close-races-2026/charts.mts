import { createChart } from '@mk7s/holochart';
import type { ExampleHandle } from '../../_lib/types.ts';
import { chartConfig, frame, isNarrow, LOOK, segmented, settled } from '../openrouter/ui.mts';
import {
  COLOR,
  DISTRICTS,
  DIVERGING,
  GENERIC,
  GOVERNORS,
  HOUSE_2024_CLOSEST,
  HOUSE_RATINGS,
  RATINGS,
  RATING_COLOR,
  SENATE,
  SENATE_CONTESTED,
  SENATE_HOLDOVER,
  cashShare,
  challenger,
  challengerParty,
  fmtMoney,
  label,
  leader,
  margin,
  median,
  pollMargins,
  polled,
  prevMargin,
  raceLeader,
  raceMargin,
  rating,
  ratingScore,
  simulateRaces,
  simulateSenate,
  undecided,
  type Race,
  type Rating,
} from './analysis.mts';

type Spec = Record<string, unknown>;
export const TITLES = {
  scoreboard: 'The closest margins on the 2026 ballot',
  'closest-ladder': 'Every competitive Senate and governor race, closest first',
  'senate-map': 'Competitive Senate races by current polling margin',
  'senate-ladder': 'Senate polling averages and the range of recent polls',
  'senate-shares': 'Senate support, including the undecided',
  'senate-poll-spread': 'How much recent Senate polls disagree',
  'senate-trend': 'Senate polling margins, month by month',
  'senate-polls': 'Every recent poll in the closest Senate races',
  'senate-shift': 'Senate: the last result for each seat versus the polls now',
  'senate-split': 'Senate polling versus the 2024 presidential margin',
  'senate-ratings': 'What three rating desks call each Senate race',
  'senate-balance': 'The Senate, seat by seat, by rating',
  'senate-flow': 'From sitting party to rating to polling leader',
  'senate-money': 'Senate fundraising in the competitive races',
  'senate-cash': 'Cash advantage and polling margin',
  'senate-forecast': 'Prediction-market prices in the competitive Senate races',
  'senate-sim': 'Illustration: how polling error spreads Senate outcomes',
  'senate-sim-races': 'Illustration: which races flip most often under polling error',
  'senate-profiles': 'Competitive Senate races on six axes',
  'senate-3d': 'Presidential margin, polling margin and cash in 3D',
  'gov-map': 'Competitive governor races by current polling margin',
  'gov-ladder': 'Governor polling averages and the range of recent polls',
  'gov-trend': 'Governor polling margins, month by month',
  'gov-shift': 'Governor: the last result versus the polls now',
  'gov-ratings': 'What three rating desks call each governor race',
  'house-balance': 'All 435 House seats by rating',
  'house-path': 'The House path to 218',
  'house-tossups': 'Toss-up and lean districts: president versus House in 2024',
  'house-treemap': 'Competitive House districts by rating and state',
  'house-states': 'Where the competitive House districts are',
  'house-table': 'The House toss-ups',
  'house-2024': 'How close the closest House races were in 2024',
  'generic-ballot': 'The national generic congressional ballot',
  'generic-margin': 'The generic-ballot margin over time',
} as const;
export type DemoId = keyof typeof TITLES;
export const VIEWS: Partial<Record<DemoId, readonly string[]>> = {
  'closest-ladder': ['Both', 'Senate', 'Governor'],
  'senate-money': ['Raised', 'Cash on hand'],
  'senate-sim': ['±3 pts', '±5 pts', '±7 pts'],
  'senate-sim-races': ['±3 pts', '±5 pts', '±7 pts'],
  'house-treemap': ['Treemap', 'Sunburst'],
};

const titleAxis = (text: string, rest: Spec = {}): Spec => ({ title: { text }, ...rest });
const marginAxis = (text = 'Margin, points (← D lead · R lead →)', rest: Spec = {}): Spec =>
  titleAxis(text, { zeroline: true, zerolinecolor: LOOK.zero, zerolinewidth: 2, ...rest });
const vline = (x: number, color: string = LOOK.zero, dash = 'dot'): Spec => ({
  type: 'line',
  yref: 'paper',
  y0: 0,
  y1: 1,
  x0: x,
  x1: x,
  line: { color, width: 1, dash },
});
const hline = (y: number, color: string = LOOK.zero, dash = 'dot'): Spec => ({
  type: 'line',
  xref: 'paper',
  x0: 0,
  x1: 1,
  y0: y,
  y1: y,
  line: { color, width: 1, dash },
});
/** A translucent ±`w`-point band around zero: "within a typical polling error". */
const closeBand = (w: number, axis: 'x' | 'y' = 'x'): Spec =>
  axis === 'x'
    ? {
        type: 'rect',
        yref: 'paper',
        y0: 0,
        y1: 1,
        x0: -w,
        x1: w,
        fillcolor: 'rgba(224,182,110,0.08)',
        line: { width: 0 },
        layer: 'below',
      }
    : {
        type: 'rect',
        xref: 'paper',
        x0: 0,
        x1: 1,
        y0: -w,
        y1: w,
        fillcolor: 'rgba(224,182,110,0.08)',
        line: { width: 0 },
        layer: 'below',
      };
const note = (text: string, y = 1.04): Spec => ({
  text,
  xref: 'paper',
  yref: 'paper',
  x: 0,
  y,
  xanchor: 'left',
  yanchor: 'bottom',
  showarrow: false,
  font: { size: 10, color: LOOK.text },
});
const sideColor = (m: number): string => (m < 0 ? COLOR.D : COLOR.R);
const mapLayout = {
  scope: 'usa',
  projection: { type: 'albers usa' },
  showlakes: false,
  bgcolor: LOOK.bg,
  landcolor: LOOK.grid,
  subunitcolor: LOOK.bg,
};
const candidates = (r: Race): string =>
  [r.dem && `${r.dem} (D)`, r.ind && `${r.ind} (I)`, r.rep && `${r.rep} (R)`]
    .filter(Boolean)
    .join(' vs ');

const SENATE_POLLED = polled(SENATE);
const GOV_POLLED = polled(GOVERNORS);
/** The closest races with enough individual polls to plot, for the race selector. */
export const POLL_RACES = SENATE_POLLED.filter((r) => r.polls.length >= 3).slice(0, 6);
const trendRaces = (races: Race[]): Race[] => races.filter((r) => r.trend.length >= 2).slice(0, 8);
const raceColors = [
  '#6ee7b7',
  '#e0b66e',
  '#72b8c9',
  '#b79cf0',
  '#f0a35e',
  '#8ac6a1',
  '#e58fc0',
  '#c9c96e',
];
const sigmaOf = (choice: string): number => Number(/\d+/.exec(choice)?.[0] ?? 5);

function ladder(races: Race[], narrow: boolean): Spec[] {
  const rows = [...races].reverse();
  const y = rows.map(label);
  const ranges = rows.map((r) => pollMargins(r));
  return [
    {
      type: 'scatter',
      mode: 'markers',
      name: 'Range of recent polls',
      x: rows.map((r, i) =>
        ranges[i]!.length ? (Math.min(...ranges[i]!) + Math.max(...ranges[i]!)) / 2 : null,
      ),
      y,
      marker: { size: 1, color: 'rgba(0,0,0,0)' },
      error_x: {
        type: 'data',
        symmetric: true,
        array: ranges.map((m) => (m.length ? (Math.max(...m) - Math.min(...m)) / 2 : 0)),
        color: LOOK.zero,
        thickness: narrow ? 6 : 10,
        width: 0,
      },
      hoverinfo: 'skip',
    },
    {
      type: 'scatter',
      mode: 'markers+text',
      name: 'Polling average',
      x: rows.map((r) => raceMargin(r)),
      y,
      text: rows.map((r) => raceLeader(r, raceMargin(r)!)),
      textposition: rows.map((r) => (raceMargin(r)! < 0 ? 'middle left' : 'middle right')),
      textfont: { size: narrow ? 9 : 11, color: LOOK.title },
      marker: {
        size: narrow ? 10 : 13,
        color: rows.map((r) => sideColor(raceMargin(r)!)),
        line: { color: LOOK.bg, width: 1.5 },
      },
      customdata: rows.map((r, i) => [
        candidates(r),
        r.avg!.source,
        r.avg!.date,
        ranges[i]!.length,
        ranges[i]!.length
          ? `${leader(Math.min(...ranges[i]!))} to ${leader(Math.max(...ranges[i]!))}`
          : 'n/a',
      ]),
      hovertemplate:
        '<b>%{y}</b><br>%{customdata[0]}<br>Average: %{text} (%{customdata[1]}, %{customdata[2]})' +
        '<br>%{customdata[3]} recent polls: %{customdata[4]}<extra></extra>',
    },
  ];
}

function marginMap(races: Race[]): Spec[] {
  return [
    {
      type: 'choropleth',
      locationmode: 'USA-states',
      locations: races.map((r) => r.code),
      z: races.map((r) => raceMargin(r)),
      zmin: -15,
      zmax: 15,
      zmid: 0,
      colorscale: DIVERGING,
      text: races.map(
        (r) =>
          `${label(r)}<br>${candidates(r)}<br>Polling: ${raceLeader(r, raceMargin(r)!)}<br>Cook: ${r.ratings.cook ?? 'n/a'}`,
      ),
      marker: { line: { color: LOOK.bg, width: 1 } },
      colorbar: { title: { text: 'R − D' }, ticksuffix: '', len: 0.7, thickness: 12 },
      hovertemplate: '%{text}<extra></extra>',
    },
  ];
}

function trendLines(races: Race[]): Spec[] {
  return trendRaces(races).map((r, i) => ({
    type: 'scatter',
    mode: 'lines+markers',
    name: r.code + (r.special ? '*' : ''),
    x: r.trend.map((t) => `${t.month.slice(0, 7)}-15`),
    y: r.trend.map((t) => margin(t)),
    line: { color: raceColors[i % raceColors.length], width: 2 },
    marker: { size: 6 },
    customdata: r.trend.map((t) => raceLeader(r, margin(t))),
    hovertemplate: `${label(r)} · %{x|%b %Y}<br>%{customdata}<extra></extra>`,
  }));
}

function shift(races: Race[], narrow: boolean): Spec[] {
  const rows = races.filter((r) => r.prev).reverse();
  const y = rows.map(label);
  return [
    {
      type: 'scatter',
      mode: 'lines',
      x: rows.flatMap((r) => [prevMargin(r), raceMargin(r), null]),
      y: rows.flatMap((r) => [label(r), label(r), null]),
      line: { color: LOOK.zero, width: narrow ? 2 : 3 },
      showlegend: false,
      hoverinfo: 'skip',
    },
    {
      type: 'scatter',
      mode: 'markers',
      name: 'Last result',
      x: rows.map(prevMargin),
      y,
      customdata: rows.map((r) => [r.prev!.year, leader(prevMargin(r)!)]),
      marker: { size: narrow ? 8 : 11, color: LOOK.bg, line: { color: LOOK.text, width: 2 } },
      hovertemplate: '%{y}<br>%{customdata[0]} result: %{customdata[1]}<extra></extra>',
    },
    {
      type: 'scatter',
      mode: 'markers',
      name: 'Polling average now',
      x: rows.map(raceMargin),
      y,
      customdata: rows.map((r) => raceLeader(r, raceMargin(r)!)),
      marker: { size: narrow ? 9 : 12, color: rows.map((r) => sideColor(raceMargin(r)!)) },
      hovertemplate: '%{y}<br>Polling now: %{customdata}<extra></extra>',
    },
  ];
}

function ratingHeat(races: Race[], narrow: boolean): Spec[] {
  const rows = [...races].reverse();
  const desks = [
    ['cook', 'Cook'],
    ['sabato', 'Sabato'],
    ['inside', 'Inside Elections'],
  ] as const;
  const cells = rows.map((r) => desks.map(([k]) => rating(r.ratings[k])));
  return [
    {
      type: 'heatmap',
      x: desks.map(([, t]) => t),
      y: rows.map(label),
      z: cells.map((row) => row.map(ratingScore)),
      zmin: -4,
      zmax: 4,
      colorscale: RATINGS.map((r, i) => [i / (RATINGS.length - 1), RATING_COLOR[r]]),
      text: cells.map((row) => row.map((r) => r ?? 'not rated')),
      texttemplate: '%{text}',
      textfont: { size: narrow ? 8 : 11, color: '#0a0a0f' },
      xgap: 2,
      ygap: 2,
      showscale: false,
      hovertemplate: '%{y} · %{x}: %{text}<extra></extra>',
    },
  ];
}

/** A complete Holochart figure for one demo chart. */
export function figure(id: DemoId, narrow = false, choice = ''): Spec {
  const layout: Spec = {
    title: { text: narrow ? '' : TITLES[id] },
    margin: { l: narrow ? 48 : 66, r: 24, t: narrow ? 32 : 66, b: 58 },
    legend: { orientation: 'h', x: 0, y: -0.16, font: { size: narrow ? 9 : 11 } },
    font: { size: narrow ? 10 : 12 },
    hovermode: 'closest',
  };
  let data: Spec[] = [];
  const view = choice || VIEWS[id]?.[0] || '';
  switch (id) {
    case 'scoreboard': {
      const closestSen = SENATE_POLLED[0];
      const closestGov = GOV_POLLED[0];
      const generic = GENERIC.points.at(-1);
      const tossups =
        HOUSE_RATINGS.counts['Toss-up'] ??
        DISTRICTS.filter((d) => rating(d.cook) === 'Toss-up').length;
      const within3 = [...SENATE_POLLED, ...GOV_POLLED].filter(
        (r) => Math.abs(raceMargin(r)!) < 3,
      ).length;
      const cards: [number, string, string][] = [
        [
          Math.abs(raceMargin(closestSen!) ?? 0),
          `Closest Senate gap<br>${closestSen?.name ?? ''}`,
          ' pts',
        ],
        [
          Math.abs(raceMargin(closestGov!) ?? 0),
          `Closest governor gap<br>${closestGov?.name ?? ''}`,
          ' pts',
        ],
        [tossups, 'House toss-ups<br>(Cook)', ''],
        [within3, 'Statewide races<br>within 3 points', ''],
      ];
      data = cards.map(([value, text, suffix], i) => ({
        type: 'indicator',
        mode: 'number',
        value,
        number: {
          suffix,
          valueformat: suffix ? '.1f' : 'd',
          font: { size: narrow ? 28 : 46, color: i < 2 ? COLOR.tossup : COLOR.neutral },
        },
        title: { text, font: { size: narrow ? 9 : 12 } },
        domain: narrow
          ? { x: [(i % 2) * 0.52, (i % 2) * 0.52 + 0.48], y: i < 2 ? [0.55, 1] : [0, 0.45] }
          : { x: [i * 0.25, i * 0.25 + 0.23], y: [0, 1] },
      }));
      if (generic)
        layout['annotations'] = [
          note(`Generic ballot (${GENERIC.source}): ${leader(generic.R - generic.D)}`, -0.02),
        ];
      layout['margin'] = { l: 12, r: 12, t: narrow ? 16 : 54, b: 24 };
      break;
    }
    case 'closest-ladder': {
      const rows = [
        ...(view === 'Governor' ? [] : SENATE_POLLED),
        ...(view === 'Senate' ? [] : GOV_POLLED),
      ].sort((a, b) => Math.abs(raceMargin(b)!) - Math.abs(raceMargin(a)!));
      data = (['Senate', 'Governor'] as const).map((office) => {
        const rs = rows.filter((r) => r.office === office);
        return {
          type: 'scatter',
          mode: 'markers',
          name: office,
          x: rs.map((r) => raceMargin(r)),
          y: rs.map(
            (r) => `${r.code} ${office === 'Senate' ? 'Sen' : 'Gov'}${r.special ? '*' : ''}`,
          ),
          customdata: rs.map((r) => [label(r), candidates(r), raceLeader(r, raceMargin(r)!)]),
          marker: {
            size: narrow ? 10 : 13,
            color: COLOR[office],
            symbol: office === 'Senate' ? 'circle' : 'diamond',
            line: { color: LOOK.bg, width: 1 },
          },
          hovertemplate: `<b>%{customdata[0]} ${office.toLowerCase()}</b><br>%{customdata[1]}<br>Polling: %{customdata[2]}<extra></extra>`,
        };
      });
      layout['yaxis'] = {
        type: 'category',
        categoryorder: 'array',
        categoryarray: rows.map(
          (r) => `${r.code} ${r.office === 'Senate' ? 'Sen' : 'Gov'}${r.special ? '*' : ''}`,
        ),
        tickfont: { size: narrow ? 8 : 10 },
      };
      layout['xaxis'] = marginAxis();
      layout['shapes'] = [closeBand(3)];
      layout['annotations'] = [note('Shaded: within 3 points · * special election')];
      layout['margin'] = { l: narrow ? 58 : 76, r: 24, t: narrow ? 36 : 76, b: 64 };
      break;
    }
    case 'senate-map':
    case 'gov-map':
      data = marginMap(id === 'senate-map' ? SENATE_POLLED : GOV_POLLED);
      layout['geo'] = mapLayout;
      layout['margin'] = { l: 0, r: 0, t: narrow ? 12 : 58, b: 12 };
      break;
    case 'senate-ladder':
    case 'gov-ladder':
      data = ladder(id === 'senate-ladder' ? SENATE_POLLED : GOV_POLLED, narrow);
      layout['xaxis'] = marginAxis();
      layout['yaxis'] = { type: 'category', tickfont: { size: narrow ? 9 : 11 } };
      layout['shapes'] = [closeBand(3)];
      layout['showlegend'] = !narrow;
      layout['margin'] = { l: narrow ? 92 : 140, r: 30, t: narrow ? 20 : 66, b: 64 };
      break;
    case 'senate-shares': {
      const rows = [...SENATE_POLLED].reverse();
      const y = rows.map(label);
      data = [
        { name: 'Democrat / independent', x: rows.map((r) => challenger(r.avg!)), color: COLOR.D },
        { name: 'Undecided / other', x: rows.map((r) => undecided(r.avg!)), color: '#3a3d4a' },
        { name: 'Republican', x: rows.map((r) => r.avg!.R), color: COLOR.R },
      ].map((s) => ({
        type: 'bar',
        orientation: 'h',
        name: s.name,
        x: s.x,
        y,
        marker: {
          color: s.name.startsWith('Democrat')
            ? rows.map((r) => COLOR[challengerParty(r)])
            : s.color,
        },
        texttemplate: '%{x:.0f}%',
        textposition: 'inside',
        insidetextanchor: 'middle',
        hovertemplate: `%{y}<br>${s.name}: %{x:.1f}%<extra></extra>`,
      }));
      layout['barmode'] = 'stack';
      layout['xaxis'] = titleAxis('Share in the polling average (%)', {
        range: [0, 100],
        ticksuffix: '%',
      });
      layout['shapes'] = [vline(50, LOOK.text)];
      layout['margin'] = { l: narrow ? 92 : 140, r: 20, t: narrow ? 20 : 66, b: 64 };
      break;
    }
    case 'senate-poll-spread': {
      const rows = SENATE_POLLED.filter((r) => r.polls.length >= 2);
      data = rows.map((r) => ({
        type: 'box',
        name: r.code + (r.special ? '*' : ''),
        y: pollMargins(r),
        boxpoints: 'all',
        jitter: 0.4,
        pointpos: 0,
        marker: { color: sideColor(raceMargin(r)!), size: 6, opacity: 0.9 },
        line: { color: LOOK.text, width: 1 },
        fillcolor: 'rgba(164,167,181,0.08)',
        text: r.polls.map(
          (p) =>
            `${p.pollster} · ${p.end}${p.n ? ` · n=${p.n} ${p.pop ?? ''}` : ''}<br>${raceLeader(r, margin(p))}`,
        ),
        hovertemplate: `<b>${label(r)}</b><br>%{text}<extra></extra>`,
      }));
      layout['showlegend'] = false;
      layout['yaxis'] = marginAxis('Poll margin, points (← D · R →)');
      layout['shapes'] = [closeBand(3, 'y')];
      break;
    }
    case 'senate-trend':
    case 'gov-trend':
      data = trendLines(id === 'senate-trend' ? SENATE_POLLED : GOV_POLLED);
      layout['yaxis'] = marginAxis('Monthly polling margin (← D · R →)');
      layout['xaxis'] = { type: 'date', tickformat: '%b' };
      layout['shapes'] = [closeBand(3, 'y')];
      break;
    case 'senate-polls': {
      const race = POLL_RACES.find((r) => r.code === choice) ?? POLL_RACES[0];
      if (!race) break;
      const polls = [...race.polls].sort((a, b) => a.end.localeCompare(b.end));
      const sides = [
        [
          'D',
          race.ind ? `${race.ind} (I)` : `${race.dem ?? 'Democrat'} (D)`,
          race.ind ? COLOR.I : COLOR.D,
        ],
        ['R', `${race.rep ?? 'Republican'} (R)`, COLOR.R],
      ] as const;
      data = sides.flatMap(([k, name, color]) => {
        const share = (p: { D: number; R: number; I?: number | null }): number =>
          k === 'R' ? p.R : challenger(p);
        return [
          {
            type: 'scatter',
            mode: 'markers',
            name,
            x: polls.map((p) => p.end),
            y: polls.map(share),
            error_y: {
              type: 'data',
              array: polls.map((p) => p.moe ?? 0),
              color,
              thickness: 1,
              width: 3,
            },
            text: polls.map(
              (p) =>
                `${p.pollster}${p.n ? ` · n=${p.n} ${p.pop ?? ''}` : ''}${p.moe ? ` · ±${p.moe}` : ''}`,
            ),
            marker: { color, size: 9, opacity: 0.85 },
            hovertemplate: `%{text}<br>%{x|%b %d}: ${name} %{y}%<extra></extra>`,
          },
          ...(race.trend.length
            ? [
                {
                  type: 'scatter',
                  mode: 'lines',
                  name: `${k === 'R' ? 'R' : race.ind ? 'I' : 'D'} monthly average`,
                  x: race.trend.map((t) => `${t.month.slice(0, 7)}-15`),
                  y: race.trend.map(share),
                  line: { color, width: 2, dash: 'dot' },
                  hovertemplate: `%{x|%b} average: %{y:.1f}%<extra></extra>`,
                },
              ]
            : []),
        ];
      });
      layout['xaxis'] = { type: 'date', tickformat: '%b %d' };
      layout['yaxis'] = titleAxis('Candidate share (%)', { ticksuffix: '%' });
      layout['annotations'] = [
        note(`${label(race)} · bars show each poll's reported margin of error`),
      ];
      break;
    }
    case 'senate-shift':
    case 'gov-shift':
      data = shift(id === 'senate-shift' ? SENATE_POLLED : GOV_POLLED, narrow);
      layout['xaxis'] = marginAxis();
      layout['yaxis'] = { type: 'category', tickfont: { size: narrow ? 9 : 11 } };
      layout['margin'] = { l: narrow ? 92 : 140, r: 24, t: narrow ? 20 : 66, b: 64 };
      break;
    case 'senate-split': {
      const rows = SENATE_POLLED.filter((r) => r.pres2024 !== null);
      const lim = Math.ceil(
        Math.max(12, ...rows.flatMap((r) => [Math.abs(r.pres2024!), Math.abs(raceMargin(r)!)])) + 2,
      );
      data = [
        {
          type: 'scatter',
          mode: 'lines',
          name: 'Same as 2024 president',
          x: [-lim, lim],
          y: [-lim, lim],
          line: { color: LOOK.zero, dash: 'dash', width: 1 },
          hoverinfo: 'skip',
        },
        {
          type: 'scatter',
          mode: 'markers+text',
          name: 'Senate race',
          x: rows.map((r) => r.pres2024),
          y: rows.map(raceMargin),
          text: rows.map((r) => r.code),
          textposition: 'top center',
          textfont: { size: 10, color: LOOK.title },
          customdata: rows.map((r) => [
            label(r),
            leader(r.pres2024!),
            raceLeader(r, raceMargin(r)!),
            (raceMargin(r)! - r.pres2024!).toFixed(1),
          ]),
          marker: {
            size: 12,
            color: rows.map((r) => sideColor(raceMargin(r)!)),
            line: { color: LOOK.bg, width: 1 },
          },
          hovertemplate:
            '<b>%{customdata[0]}</b><br>2024 president: %{customdata[1]}<br>Senate polling: %{customdata[2]}<br>Difference: %{customdata[3]} pts<extra></extra>',
        },
      ];
      layout['xaxis'] = marginAxis('2024 presidential margin (← D · R →)', { range: [-lim, lim] });
      layout['yaxis'] = marginAxis('2026 Senate polling margin', { range: [-lim, lim] });
      layout['annotations'] = [
        note(
          'Below the diagonal: the Democrat or independent runs ahead of the 2024 Democratic ticket',
        ),
      ];
      break;
    }
    case 'senate-ratings':
    case 'gov-ratings':
      data = ratingHeat(id === 'senate-ratings' ? SENATE_POLLED : GOV_POLLED, narrow);
      layout['margin'] = { l: narrow ? 92 : 140, r: 16, t: narrow ? 20 : 66, b: 30 };
      layout['xaxis'] = { side: 'top', tickfont: { size: narrow ? 9 : 11 } };
      break;
    case 'senate-balance': {
      const cook = (side: 'D' | 'R', lvl: string[]): number =>
        SENATE.filter((r) => {
          const c = rating(r.ratings.cook);
          return c !== null && lvl.includes(c) && c.endsWith(side);
        }).length;
      const unrated = (p: 'D' | 'R'): number =>
        SENATE_CONTESTED[p] -
        SENATE.filter(
          (r) =>
            (p === 'D' ? r.holder !== 'R' : r.holder === 'R') && rating(r.ratings.cook) !== null,
        ).length;
      const segments: [string, number, string][] = [
        ['Not up · D-aligned', SENATE_HOLDOVER.D, '#24375f'],
        ['Solid D (not rated competitive)', unrated('D'), RATING_COLOR['Solid D']],
        ['Likely / solid D', cook('D', ['Likely D', 'Solid D']), RATING_COLOR['Likely D']],
        ['Lean / tilt D', cook('D', ['Lean D', 'Tilt D']), RATING_COLOR['Lean D']],
        [
          'Toss-up',
          SENATE.filter((r) => rating(r.ratings.cook) === 'Toss-up').length,
          RATING_COLOR['Toss-up'],
        ],
        ['Lean / tilt R', cook('R', ['Lean R', 'Tilt R']), RATING_COLOR['Lean R']],
        ['Likely / solid R', cook('R', ['Likely R', 'Solid R']), RATING_COLOR['Likely R']],
        ['Solid R (not rated competitive)', unrated('R'), RATING_COLOR['Solid R']],
        ['Not up · R', SENATE_HOLDOVER.R, '#5e2626'],
      ];
      data = segments
        .filter(([, n]) => n > 0)
        .map(([name, n, color]) => ({
          type: 'bar',
          orientation: 'h',
          name,
          x: [n],
          y: ['Senate'],
          marker: { color, line: { color: LOOK.bg, width: 1 } },
          text: [String(n)],
          textposition: 'inside',
          insidetextanchor: 'middle',
          hovertemplate: `${name}: %{x} seats<extra></extra>`,
        }));
      layout['barmode'] = 'stack';
      layout['xaxis'] = titleAxis('Seats', { range: [0, 100], dtick: 10 });
      layout['yaxis'] = { visible: false };
      layout['shapes'] = [vline(50, LOOK.title, 'dash'), vline(51, LOOK.title, 'dot')];
      layout['annotations'] = [
        note(
          'Cook ratings for contested seats; unrated contests counted with the sitting party · lines at 50 and 51',
        ),
      ];
      layout['legend'] = { orientation: 'h', x: 0, y: -0.35, font: { size: narrow ? 9 : 10 } };
      layout['margin'] = { l: 16, r: 16, t: narrow ? 36 : 76, b: narrow ? 120 : 110 };
      break;
    }
    case 'senate-flow': {
      const holders = ['D-held', 'R-held'];
      const rates = ['Lean / likely D', 'Toss-up', 'Lean / likely R'];
      const leaders = ['D / I leads polls', 'R leads polls'];
      const rateOf = (r: Race): number => {
        const s = ratingScore(rating(r.ratings.cook)) ?? 0;
        return s < 0 ? 0 : s === 0 ? 1 : 2;
      };
      const links = new Map<string, number>();
      const add = (a: number, b: number): void => {
        links.set(`${a}-${b}`, (links.get(`${a}-${b}`) ?? 0) + 1);
      };
      for (const r of SENATE_POLLED) {
        add(r.holder === 'R' ? 1 : 0, 2 + rateOf(r));
        add(2 + rateOf(r), 5 + (raceMargin(r)! < 0 ? 0 : 1));
      }
      const entries = [...links].map(
        ([k, v]) => [...k.split('-').map(Number), v] as [number, number, number],
      );
      data = [
        {
          type: 'sankey',
          valuesuffix: ' races',
          node: {
            label: [...holders, ...rates, ...leaders],
            color: [
              COLOR.D,
              COLOR.R,
              RATING_COLOR['Lean D'],
              RATING_COLOR['Toss-up'],
              RATING_COLOR['Lean R'],
              COLOR.D,
              COLOR.R,
            ],
            pad: 22,
          },
          link: {
            source: entries.map((e) => e[0]),
            target: entries.map((e) => e[1]),
            value: entries.map((e) => e[2]),
          },
        },
      ];
      layout['margin'] = { l: narrow ? 8 : 24, r: narrow ? 8 : 24, t: narrow ? 24 : 62, b: 24 };
      break;
    }
    case 'senate-money': {
      const rows = SENATE_POLLED.filter((r) => r.money).reverse();
      const key = view === 'Cash on hand' ? 'cash' : 'raised';
      data = (['dem', 'rep'] as const).map((side) => ({
        type: 'bar',
        orientation: 'h',
        name: side === 'dem' ? 'Democrat / independent' : 'Republican',
        x: rows.map((r) => (r.money![side][key] ?? 0) / 1e6),
        y: rows.map(label),
        marker: { color: side === 'dem' ? rows.map((r) => COLOR[challengerParty(r)]) : COLOR.R },
        customdata: rows.map((r) => [
          side === 'dem' ? (r.ind ?? r.dem) : r.rep,
          fmtMoney(r.money![side][key]),
          r.money!.date,
        ]),
        hovertemplate: `%{y} · %{customdata[0]}<br>${view}: %{customdata[1]} (FEC, through %{customdata[2]})<extra></extra>`,
      }));
      layout['barmode'] = 'group';
      layout['xaxis'] = titleAxis(`${view} ($ millions)`, { tickprefix: '$', ticksuffix: 'M' });
      layout['margin'] = { l: narrow ? 92 : 140, r: 20, t: narrow ? 20 : 66, b: 64 };
      break;
    }
    case 'senate-cash': {
      const rows = SENATE_POLLED.filter((r) => cashShare(r) !== null);
      const total = rows.map((r) => (r.money!.dem.cash ?? 0) + (r.money!.rep.cash ?? 0));
      data = [
        {
          type: 'scatter',
          mode: 'markers+text',
          x: rows.map(cashShare),
          y: rows.map(raceMargin),
          text: rows.map((r) => r.code),
          textposition: 'middle center',
          textfont: { size: 9, color: '#0a0a0f' },
          customdata: rows.map((r, i) => [
            label(r),
            fmtMoney(r.money!.dem.cash),
            fmtMoney(r.money!.rep.cash),
            raceLeader(r, raceMargin(r)!),
            fmtMoney(total[i]),
          ]),
          marker: {
            size: total.map((t) => 14 + Math.sqrt(t / 1e6) * 4),
            color: rows.map((r) => sideColor(raceMargin(r)!)),
            opacity: 0.85,
            line: { color: LOOK.bg, width: 1 },
          },
          hovertemplate:
            '<b>%{customdata[0]}</b><br>Cash on hand: D/I %{customdata[1]} · R %{customdata[2]}<br>Combined %{customdata[4]}<br>Polling: %{customdata[3]}<extra></extra>',
        },
      ];
      layout['xaxis'] = titleAxis('Democrat / independent share of combined cash on hand (%)', {
        ticksuffix: '%',
      });
      layout['yaxis'] = marginAxis('Polling margin (← D · R →)');
      layout['shapes'] = [vline(50), closeBand(3, 'y')];
      layout['showlegend'] = false;
      break;
    }
    case 'senate-forecast': {
      const rows = SENATE_POLLED.filter((r) => r.forecast).reverse();
      data = [
        { name: 'Democrat / independent', k: 'D' as const },
        { name: 'Republican', k: 'R' as const },
      ].map(({ name, k }) => ({
        type: 'bar',
        orientation: 'h',
        name,
        x: rows.map((r) => (k === 'D' ? r.forecast!.pD : 100 - r.forecast!.pD)),
        y: rows.map(label),
        marker: { color: k === 'D' ? rows.map((r) => COLOR[challengerParty(r)]) : COLOR.R },
        texttemplate: '%{x:.0f}%',
        textposition: 'inside',
        insidetextanchor: 'middle',
        customdata: rows.map((r) => r.forecast!.source),
        hovertemplate: `%{y}<br>${name}: %{x:.0f}% (%{customdata})<extra></extra>`,
      }));
      layout['barmode'] = 'stack';
      layout['xaxis'] = titleAxis('Market-implied chance of winning (%)', {
        range: [0, 100],
        ticksuffix: '%',
      });
      layout['shapes'] = [vline(50, LOOK.title)];
      layout['margin'] = { l: narrow ? 92 : 140, r: 20, t: narrow ? 20 : 66, b: 64 };
      break;
    }
    case 'senate-sim': {
      const sigma = sigmaOf(view);
      const seats = simulateSenate(sigma);
      const share = (pred: (s: number) => boolean): number =>
        (100 * seats.filter(pred).length) / seats.length;
      data = [
        {
          type: 'histogram',
          x: seats,
          xbins: { start: 39.5, end: 62.5, size: 1 },
          histnorm: 'percent',
          marker: {
            color: Array.from({ length: 23 }, (_, i) =>
              40 + i >= 51 ? COLOR.D : 40 + i === 50 ? COLOR.tossup : COLOR.R,
            ),
            line: { color: LOOK.bg, width: 1 },
          },
          hovertemplate: '%{x} D-aligned seats: %{y:.1f}% of draws<extra></extra>',
        },
      ];
      layout['xaxis'] = titleAxis('Democratic-aligned Senate seats after the election', {
        dtick: 2,
      });
      layout['yaxis'] = titleAxis('Share of simulated draws', { ticksuffix: '%' });
      layout['bargap'] = 0.05;
      layout['annotations'] = [
        note(
          `ILLUSTRATION, NOT A FORECAST · polls shifted by ±${sigma} pts typical error · ` +
            `51+ D: ${share((s) => s >= 51).toFixed(0)}% · 50–50: ${share((s) => s === 50).toFixed(0)}% · 51+ R: ${share((s) => s <= 49).toFixed(0)}%`,
        ),
      ];
      layout['shapes'] = [vline(50.5, LOOK.title, 'dash')];
      break;
    }
    case 'senate-sim-races': {
      const sigma = sigmaOf(view);
      const p = simulateRaces(sigma);
      const rows = SENATE.map((r, i) => ({ r, p: 100 * p[i]! }))
        .filter(({ p }) => p > 1 && p < 99)
        .sort((a, b) => Math.abs(a.p - 50) - Math.abs(b.p - 50))
        .reverse();
      data = [
        {
          type: 'bar',
          orientation: 'h',
          x: rows.map((x) => x.p - 50),
          base: 50,
          y: rows.map(({ r }) => label(r)),
          marker: { color: rows.map(({ p }) => (p > 50 ? COLOR.D : COLOR.R)) },
          customdata: rows.map(({ r, p }) => [
            p.toFixed(0),
            (100 - p).toFixed(0),
            r.avg ? raceLeader(r, raceMargin(r)!) : `no average · Cook ${r.ratings.cook}`,
          ]),
          hovertemplate:
            '%{y}<br>D/I ahead in %{customdata[0]}% of draws · R in %{customdata[1]}%<br>Input: %{customdata[2]}<extra></extra>',
        },
      ];
      layout['xaxis'] = titleAxis('Share of draws with the Democrat or independent ahead (%)', {
        range: [0, 100],
        ticksuffix: '%',
      });
      layout['shapes'] = [vline(50, LOOK.title)];
      layout['annotations'] = [
        note(`ILLUSTRATION, NOT A FORECAST · same draws as the seat histogram, ±${sigma} pts`),
      ];
      layout['margin'] = { l: narrow ? 92 : 140, r: 20, t: narrow ? 36 : 76, b: 58 };
      layout['showlegend'] = false;
      break;
    }
    case 'senate-profiles': {
      const rows = SENATE_POLLED.filter((r) => r.pres2024 !== null);
      data = [
        {
          type: 'parcoords',
          line: { color: rows.map(raceMargin), colorscale: DIVERGING, cmin: -15, cmax: 15 },
          labelfont: { size: narrow ? 9 : 12 },
          tickfont: { size: 9 },
          dimensions: [
            { label: '2024 president', values: rows.map((r) => r.pres2024!) },
            { label: 'Last seat result', values: rows.map((r) => prevMargin(r) ?? 0) },
            { label: 'Polling margin', values: rows.map((r) => raceMargin(r)!) },
            { label: 'Undecided %', values: rows.map((r) => undecided(r.avg!)) },
            { label: 'D/I cash share %', values: rows.map((r) => cashShare(r) ?? 50) },
            { label: 'Recent polls', values: rows.map((r) => r.polls.length) },
          ],
        },
      ];
      layout['margin'] = { l: narrow ? 32 : 64, r: narrow ? 32 : 64, t: narrow ? 55 : 90, b: 28 };
      break;
    }
    case 'senate-3d': {
      const rows = SENATE_POLLED.filter((r) => r.pres2024 !== null && cashShare(r) !== null);
      data = [
        {
          type: 'scatter3d',
          mode: 'markers+text',
          x: rows.map((r) => r.pres2024),
          y: rows.map(raceMargin),
          z: rows.map(cashShare),
          text: rows.map((r) => r.code),
          customdata: rows.map(label),
          marker: { size: 6, color: rows.map((r) => sideColor(raceMargin(r)!)) },
          textfont: { color: LOOK.title, size: 10 },
          hovertemplate:
            '%{customdata}<br>2024 president: %{x:+.1f}<br>Polling: %{y:+.1f}<br>D/I cash share: %{z:.0f}%<extra></extra>',
        },
      ];
      layout['scene'] = {
        xaxis: titleAxis('2024 pres. (R − D)'),
        yaxis: titleAxis('Polling (R − D)'),
        zaxis: titleAxis('D/I cash share %'),
        camera: { eye: { x: 1.5, y: -1.6, z: 0.9 } },
      };
      layout['margin'] = { l: 0, r: 0, t: narrow ? 12 : 58, b: 12 };
      break;
    }
    case 'house-balance':
    case 'house-path': {
      const order = [
        'Solid D',
        'Likely D',
        'Lean D',
        'Toss-up',
        'Lean R',
        'Likely R',
        'Solid R',
      ] as const;
      const counts = order.map((k) => HOUSE_RATINGS.counts[k] ?? 0);
      if (id === 'house-balance') {
        data = order.map((k, i) => ({
          type: 'bar',
          orientation: 'h',
          name: k,
          x: [counts[i]],
          y: ['House'],
          marker: { color: RATING_COLOR[k as Rating], line: { color: LOOK.bg, width: 1 } },
          text: [String(counts[i])],
          textposition: 'inside',
          insidetextanchor: 'middle',
          hovertemplate: `${k}: %{x} seats<extra></extra>`,
        }));
        layout['barmode'] = 'stack';
        layout['xaxis'] = titleAxis('Seats', { range: [0, 435], dtick: 50 });
        layout['yaxis'] = { visible: false };
        layout['shapes'] = [vline(217.5, LOOK.title, 'dash')];
        layout['annotations'] = [
          note(`${HOUSE_RATINGS.source}, ${HOUSE_RATINGS.date} · dashed line: 218 for a majority`),
        ];
        layout['margin'] = { l: 16, r: 16, t: narrow ? 36 : 76, b: 90 };
      } else {
        const dBase = counts[0]! + counts[1]! + counts[2]!;
        const rBase = counts[4]! + counts[5]! + counts[6]!;
        data = [
          {
            type: 'waterfall',
            orientation: 'v',
            x: ['Solid D', 'Likely D', 'Lean D', 'D at least', 'Needed for 218'],
            measure: ['relative', 'relative', 'relative', 'total', 'relative'],
            y: [counts[0], counts[1], counts[2], 0, Math.max(0, 218 - dBase)],
            text: [counts[0], counts[1], counts[2], dBase, Math.max(0, 218 - dBase)].map(String),
            textposition: 'outside',
            name: 'Democratic path',
            increasing: { marker: { color: COLOR.D } },
            totals: { marker: { color: '#2f56b0' } },
            connector: { line: { color: LOOK.zero } },
            hovertemplate: '%{x}: %{text}<extra>D path</extra>',
          },
          {
            type: 'waterfall',
            orientation: 'v',
            x: ['Solid R', 'Likely R', 'Lean R', 'R at least', 'Needed for 218 '],
            measure: ['relative', 'relative', 'relative', 'total', 'relative'],
            y: [counts[6], counts[5], counts[4], 0, Math.max(0, 218 - rBase)],
            text: [counts[6], counts[5], counts[4], rBase, Math.max(0, 218 - rBase)].map(String),
            textposition: 'outside',
            name: 'Republican path',
            increasing: { marker: { color: COLOR.R } },
            totals: { marker: { color: '#a83636' } },
            connector: { line: { color: LOOK.zero } },
            hovertemplate: '%{x}: %{text}<extra>R path</extra>',
          },
        ];
        layout['yaxis'] = titleAxis('Seats', { range: [0, 250] });
        layout['shapes'] = [hline(218, LOOK.title, 'dash')];
        layout['annotations'] = [
          note(`Toss-ups available: ${counts[3]} · ${HOUSE_RATINGS.source}, ${HOUSE_RATINGS.date}`),
        ];
        layout['xaxis'] = { tickfont: { size: narrow ? 8 : 11 } };
      }
      break;
    }
    case 'house-tossups': {
      const rows = DISTRICTS.filter((d) => d.pres2024 !== null && d.house2024 !== null);
      data = (['D', 'R', null] as const)
        .map((p) => {
          const rs = rows.filter((d) => d.holder === p);
          return {
            type: 'scatter',
            mode: 'markers+text',
            name: p === 'D' ? 'D-held' : p === 'R' ? 'R-held' : 'Open / new',
            x: rs.map((d) => d.pres2024),
            y: rs.map((d) => d.house2024),
            text: rs.map((d) => d.code),
            textposition: 'top center',
            textfont: { size: 8, color: LOOK.text },
            customdata: rs.map((d) => [
              d.cook,
              d.incumbent ?? 'open',
              leader(d.pres2024!),
              leader(d.house2024!),
            ]),
            marker: {
              size: 10,
              color: p ? COLOR[p] : COLOR.I,
              symbol: rs.map((d) => (rating(d.cook) === 'Toss-up' ? 'diamond' : 'circle')),
              line: { color: LOOK.bg, width: 1 },
            },
            hovertemplate:
              '<b>%{text}</b> · %{customdata[0]}<br>Incumbent: %{customdata[1]}<br>2024 president: %{customdata[2]}<br>2024 House: %{customdata[3]}<extra></extra>',
          };
        })
        .filter((t) => (t.x as unknown[]).length);
      layout['xaxis'] = marginAxis('2024 presidential margin in the district (← D · R →)');
      layout['yaxis'] = marginAxis('2024 House margin (← D · R →)');
      layout['shapes'] = [closeBand(5), closeBand(5, 'y')];
      layout['annotations'] = [note('Diamonds: Toss-up · circles: Lean')];
      break;
    }
    case 'house-treemap': {
      const rated = DISTRICTS.map((d) => ({ d, r: rating(d.cook) ?? 'Toss-up' }));
      const groups = [...new Set(rated.map((x) => x.r))].sort(
        (a, b) => RATINGS.indexOf(a) - RATINGS.indexOf(b),
      );
      const states = [...new Set(rated.map((x) => `${x.r}|${x.d.state}`))];
      data = [
        {
          type: view === 'Sunburst' ? 'sunburst' : 'treemap',
          ids: ['all', ...groups, ...states, ...rated.map((x) => x.d.code)],
          labels: [
            `${rated.length} districts`,
            ...groups,
            ...states.map((s) => s.split('|')[1]),
            ...rated.map((x) => x.d.code),
          ],
          parents: [
            '',
            ...groups.map(() => 'all'),
            ...states.map((s) => s.split('|')[0]),
            ...rated.map((x) => `${x.r}|${x.d.state}`),
          ],
          values: [
            rated.length,
            ...groups.map((g) => rated.filter((x) => x.r === g).length),
            ...states.map((s) => rated.filter((x) => `${x.r}|${x.d.state}` === s).length),
            ...rated.map(() => 1),
          ],
          branchvalues: 'total',
          marker: {
            colors: [
              LOOK.axis,
              ...groups.map((g) => RATING_COLOR[g]),
              ...states.map((s) => RATING_COLOR[s.split('|')[0] as Rating]),
              ...rated.map((x) => (x.d.holder ? COLOR[x.d.holder] : COLOR.I)),
            ],
            line: { color: LOOK.bg, width: 1 },
          },
          textinfo: 'label+value',
          textfont: { size: narrow ? 9 : 12 },
          hovertemplate: '%{label}<br>%{value} districts<extra></extra>',
        },
      ];
      layout['margin'] = { l: 8, r: 8, t: narrow ? 12 : 54, b: 8 };
      layout['uniformtext'] = { minsize: 8, mode: 'hide' };
      break;
    }
    case 'house-states': {
      const states = [...new Set(DISTRICTS.map((d) => d.state))];
      const count = (s: string, pred: (d: (typeof DISTRICTS)[number]) => boolean): number =>
        DISTRICTS.filter((d) => d.state === s && pred(d)).length;
      const order = [...states].sort(
        (a, b) => count(b, () => true) - count(a, () => true) || a.localeCompare(b),
      );
      data = [
        ['D-held', (d: (typeof DISTRICTS)[number]) => d.holder === 'D', COLOR.D],
        ['R-held', (d: (typeof DISTRICTS)[number]) => d.holder === 'R', COLOR.R],
        ['Open / new', (d: (typeof DISTRICTS)[number]) => d.holder === null, COLOR.I],
      ].map(([name, pred, color]) => ({
        type: 'bar',
        name,
        x: order,
        y: order.map((s) => count(s, pred as (d: (typeof DISTRICTS)[number]) => boolean)),
        marker: { color },
        hovertemplate: `%{x}: %{y} ${name} competitive districts<extra></extra>`,
      }));
      layout['barmode'] = 'stack';
      layout['yaxis'] = titleAxis('Toss-up and lean districts', { dtick: 1 });
      layout['xaxis'] = { tickfont: { size: narrow ? 8 : 11 } };
      break;
    }
    case 'house-table': {
      const rows = DISTRICTS.filter((d) => rating(d.cook) === 'Toss-up').sort((a, b) =>
        a.code.localeCompare(b.code),
      );
      const cols = narrow
        ? ['District', 'Held', '2024 pres.', '2024 House']
        : ['District', 'Held by', 'Democrat', 'Republican', '2024 president', '2024 House'];
      const values = narrow
        ? [
            rows.map((d) => d.code),
            rows.map((d) => d.holder ?? 'open'),
            rows.map((d) => (d.pres2024 === null ? '—' : leader(d.pres2024))),
            rows.map((d) => (d.house2024 === null ? '—' : leader(d.house2024))),
          ]
        : [
            rows.map((d) => d.code),
            rows.map((d) => (d.holder ? `${d.holder} · ${d.incumbent ?? 'open'}` : 'open')),
            rows.map((d) => d.dem ?? '—'),
            rows.map((d) => d.rep ?? '—'),
            rows.map((d) => (d.pres2024 === null ? '—' : leader(d.pres2024))),
            rows.map((d) => (d.house2024 === null ? '—' : leader(d.house2024))),
          ];
      data = [
        {
          type: 'table',
          columnwidth: narrow ? [1, 1, 1, 1] : [0.7, 1.6, 1.4, 1.4, 1, 1],
          header: {
            values: cols,
            fill: { color: LOOK.axis },
            font: { color: LOOK.title, size: narrow ? 10 : 12 },
            align: 'left',
            height: 30,
          },
          cells: {
            values,
            fill: { color: [rows.map((_, i) => (i % 2 ? LOOK.grid : LOOK.bg))] },
            font: { color: LOOK.text, size: narrow ? 10 : 12 },
            height: 26,
            align: 'left',
            line: { color: LOOK.axis, width: 0.5 },
          },
        },
      ];
      layout['margin'] = { l: 6, r: 6, t: narrow ? 12 : 58, b: 6 };
      break;
    }
    case 'house-2024': {
      const rows = [...HOUSE_2024_CLOSEST].sort((a, b) => b.votes - a.votes);
      data = [
        {
          type: 'bar',
          orientation: 'h',
          x: rows.map((r) => r.votes),
          y: rows.map((r) => r.code),
          marker: { color: rows.map((r) => COLOR[r.party]) },
          text: rows.map(
            (r) => `${r.votes.toLocaleString('en-US')} votes · ${r.points.toFixed(2)} pts`,
          ),
          textposition: 'outside',
          cliponaxis: false,
          customdata: rows.map((r) => (r.party === 'D' ? 'Democrat won' : 'Republican won')),
          hovertemplate: '%{y}: %{customdata}<br>%{text}<extra></extra>',
        },
      ];
      layout['xaxis'] = titleAxis('Winning margin in votes (log scale)', { type: 'log' });
      layout['yaxis'] = { type: 'category', tickfont: { size: narrow ? 9 : 11 } };
      layout['margin'] = { l: 70, r: narrow ? 30 : 160, t: narrow ? 20 : 66, b: 58 };
      layout['showlegend'] = false;
      break;
    }
    case 'generic-ballot':
      data = (['D', 'R'] as const).map((p) => ({
        type: 'scatter',
        mode: 'lines+markers',
        name: p === 'D' ? 'Democrats' : 'Republicans',
        x: GENERIC.points.map((g) => g.date),
        y: GENERIC.points.map((g) => g[p]),
        line: { color: COLOR[p], width: 2.5, shape: 'spline' },
        marker: { size: 5 },
        hovertemplate: `%{x|%b %d}: ${p === 'D' ? 'Democrats' : 'Republicans'} %{y:.1f}%<extra></extra>`,
      }));
      layout['xaxis'] = { type: 'date', tickformat: '%b' };
      layout['yaxis'] = titleAxis('Share in the average (%)', { ticksuffix: '%' });
      layout['annotations'] = [note(`Source: ${GENERIC.source}`)];
      break;
    case 'generic-margin': {
      const m = GENERIC.points.map((g) => g.R - g.D);
      data = [
        {
          type: 'scatter',
          mode: 'lines',
          fill: 'tozeroy',
          x: GENERIC.points.map((g) => g.date),
          y: m,
          line: { color: median(m) < 0 ? COLOR.D : COLOR.R, width: 2 },
          fillcolor: median(m) < 0 ? 'rgba(110,159,255,0.25)' : 'rgba(240,128,128,0.25)',
          customdata: m.map(leader),
          hovertemplate: '%{x|%b %d}: %{customdata}<extra></extra>',
        },
      ];
      layout['xaxis'] = { type: 'date', tickformat: '%b' };
      layout['yaxis'] = marginAxis('Generic-ballot margin (← D · R →)');
      layout['showlegend'] = false;
      break;
    }
  }
  return { data, layout, config: chartConfig(narrow) };
}

export function runExample(el: HTMLElement, id: DemoId): ExampleHandle {
  const { chartEl, toolbar, dispose } = frame(el);
  const narrow = isNarrow(el);
  const options = id === 'senate-polls' ? POLL_RACES.map((r) => r.code) : (VIEWS[id] ?? []);
  let choice = options[0] ?? '';
  const chart = createChart(chartEl, figure(id, narrow, choice));
  if (options.length)
    segmented(
      toolbar,
      id === 'senate-polls' ? 'Race' : id.startsWith('senate-sim') ? 'Polling error' : 'View',
      options.map((value) => ({ value, text: value })),
      (value) => {
        choice = value;
        void chart.react(figure(id, narrow, choice));
      },
    );
  return {
    ready: settled(chart),
    renderer: chart.three.renderer,
    dispose: () => {
      chart.destroy();
      dispose();
    },
  };
}
