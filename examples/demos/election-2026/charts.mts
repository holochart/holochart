import { createChart } from '@mk7s/holochart';
import type { ExampleHandle } from '../../_lib/types.ts';
import { chartConfig, frame, isNarrow, LOOK, segmented, settled } from '../openrouter/ui.mts';
import {
  STATES,
  HOUSE_HISTORY,
  REGIONS,
  YEARS,
  COLOR,
  SEQUENTIAL,
  DIVERGING,
  total,
  POPULATION,
  perSeat,
  margin2024,
  partyName,
  historySeats,
  regionStates,
  contestStates,
  scenarioShare,
  samplingHalfWidth,
  type State,
} from './analysis.mts';

type Spec = Record<string, unknown>;
export const TITLES = {
  overview: 'The federal ballot in four numbers',
  'senate-map': 'Where Senate seats are on the ballot',
  'senate-exposure': 'Senate seats on the ballot, by current affiliation',
  'senate-cycle': 'Why only part of the Senate is on the ballot',
  'senate-control': 'Scenario: the arithmetic of a Senate majority',
  'senate-flow': 'The Senate ballot by region and affiliation',
  'house-map': 'Every state’s House delegation',
  'seat-rank': 'The largest House delegations',
  delegations: 'One House, four regions, fifty states',
  'population-seats': 'Population and House seats',
  'people-per-seat': 'Average population per representative',
  'representation-box': 'Representation, region by region',
  'representation-violin': 'The distribution behind the regional summaries',
  'seat-histogram': 'How large is a typical delegation?',
  'seat-changes': 'The seats that moved after the 2020 Census',
  'apportionment-heatmap': 'Seven censuses of House representation',
  'regional-history': 'How the regional balance changed',
  'state-history': 'The largest delegations through time',
  'house-history': 'House election history, 1996–2024',
  'house-change': 'The change from one House election to the next',
  'house-table': 'The historical numbers, including unresolved seats',
  'past-margin-map': '2024 presidential margins: historical context',
  'past-close-races': 'The closest 2024 presidential state results',
  'vote-composition': 'The 2024 vote, including other candidates',
  'state-profiles': 'Fifty states on four parallel axes',
  'state-paths': 'State size, region and the Senate ballot',
  'regional-polar': 'House seats and Senate seats by region',
  'regional-3d': 'Regional House delegations in three dimensions',
  'population-3d': 'Population, House seats and 2024 presidential votes',
  'vote-contour': 'Scenario: turnout and support are different quantities',
  'vote-surface': 'Scenario: the turnout landscape in 3D',
  'sampling-error': 'Illustration: what a sampling interval does and does not say',
  'counting-order': 'Illustration: counting order can change the apparent lead',
} as const;
export type DemoId = keyof typeof TITLES;
const titleAxis = (text: string, rest: Spec = {}): Spec => ({ title: { text }, ...rest });
const regionColor = (s: State): string => COLOR[s.region as (typeof REGIONS)[number]];
const line = (x: unknown[], y: unknown[], name: string, color: string, extra: Spec = {}): Spec => ({
  type: 'scatter',
  mode: 'lines',
  x,
  y,
  name,
  line: { color, width: 2 },
  ...extra,
});
const hline = (y: number, color = LOOK.zero): Spec => ({
  type: 'line',
  xref: 'paper',
  x0: 0,
  x1: 1,
  y0: y,
  y1: y,
  line: { color, width: 1, dash: 'dot' },
});
const vline = (x: number): Spec => ({
  type: 'line',
  yref: 'paper',
  y0: 0,
  y1: 1,
  x0: x,
  x1: x,
  line: { color: LOOK.zero, width: 1, dash: 'dot' },
});
const note = (text: string): Spec => ({
  text,
  xref: 'paper',
  yref: 'paper',
  x: 0,
  y: 1.04,
  xanchor: 'left',
  yanchor: 'bottom',
  showarrow: false,
  font: { size: 10, color: LOOK.text },
});
const mapLayout = {
  scope: 'usa',
  projection: { type: 'albers usa' },
  showlakes: false,
  bgcolor: LOOK.bg,
  landcolor: LOOK.grid,
  subunitcolor: LOOK.bg,
};
const sorted = [...STATES].sort((a, b) => b.seats - a.seats || a.code.localeCompare(b.code));
const seriesColor = [COLOR.neutral, COLOR.Midwest, COLOR.South, COLOR.West, COLOR.D, COLOR.R];

/** A factory shared by canonical examples; each returns a complete runnable Holochart figure. */
export function figure(id: DemoId, narrow = false, choice = '', wins = 13): Spec {
  const layout: Spec = {
    title: { text: narrow ? '' : TITLES[id] },
    margin: { l: narrow ? 48 : 66, r: 24, t: narrow ? 32 : 66, b: 58 },
    legend: { orientation: 'h', x: 0, y: -0.18, font: { size: narrow ? 9 : 11 } },
    font: { size: narrow ? 10 : 12 },
    colorway: [...seriesColor],
  };
  let data: Spec[] = [];
  switch (id) {
    case 'overview': {
      const cards = [
        [435, 'House seats'],
        [35, 'Senate contests'],
        [218, 'House majority*'],
        [33, 'Regular Senate contests'],
      ] as const;
      data = cards.map(([value, text], i) => ({
        type: 'indicator',
        mode: 'number',
        value,
        title: { text, font: { size: narrow ? 10 : 13 } },
        number: { font: { size: narrow ? 29 : 48, color: COLOR.neutral } },
        domain: { x: [(i % 2) * 0.52, (i % 2) * 0.52 + 0.48], y: i < 2 ? [0.55, 1] : [0, 0.45] },
      }));
      layout['margin'] = { l: 12, r: 12, t: narrow ? 16 : 54, b: 12 };
      break;
    }
    case 'senate-map': {
      data = [
        ...(['D', 'R'] as const).map((p) => ({
          type: 'choropleth',
          name: partyName(p),
          locations: contestStates.filter((s) => s.senateParty === p).map((s) => s.code),
          locationmode: 'USA-states',
          z: contestStates.filter((s) => s.senateParty === p).map(() => 1),
          text: contestStates
            .filter((s) => s.senateParty === p)
            .map(
              (s) =>
                `${s.name} · ${partyName(p)}<br>${s.special ? 'Special election, Class III' : 'Regular election, Class II'}`,
            ),
          colorscale: [
            [0, COLOR[p]],
            [1, COLOR[p]],
          ],
          showscale: false,
          showlegend: true,
          marker: { line: { color: LOOK.bg, width: 1 } },
          hovertemplate: '%{text}<extra></extra>',
        })),
        {
          type: 'choropleth',
          name: 'No Senate contest',
          locations: STATES.filter((s) => !s.senateParty).map((s) => s.code),
          locationmode: 'USA-states',
          z: STATES.filter((s) => !s.senateParty).map(() => 0),
          colorscale: [
            [0, '#383b47'],
            [1, '#383b47'],
          ],
          showscale: false,
          showlegend: true,
          hovertemplate: '%{location}: no Senate contest<extra></extra>',
        },
      ];
      layout['geo'] = mapLayout;
      layout['margin'] = { l: 0, r: 0, t: narrow ? 12 : 58, b: 24 };
      break;
    }
    case 'senate-exposure':
      data = (['D', 'R'] as const).map((p) => ({
        type: 'bar',
        name: partyName(p),
        x: [...REGIONS],
        y: REGIONS.map(
          (r) => contestStates.filter((s) => s.region === r && s.senateParty === p).length,
        ),
        marker: { color: COLOR[p] },
        texttemplate: '%{y}',
        textposition: 'outside',
        cliponaxis: false,
        hovertemplate: '%{x}: %{y} seats<extra>%{fullData.name}</extra>',
      }));
      layout['barmode'] = 'group';
      layout['yaxis'] = titleAxis('Senate contests', {
        dtick: 2,
        rangemode: 'tozero',
        range: [0, 14],
      });
      break;
    case 'senate-cycle':
      data = [
        {
          type: 'pie',
          labels: ['Regular · Class II', 'Special · Class III', 'Not on the 2026 ballot'],
          values: [33, 2, 65],
          hole: 0.62,
          sort: false,
          marker: { colors: [COLOR.neutral, COLOR.South, '#383b47'] },
          textinfo: 'label+value',
          textposition: narrow ? 'inside' : 'outside',
          textfont: { size: narrow ? 10 : 12 },
          hovertemplate: '%{label}<br>%{value} of 100 seats<extra></extra>',
        },
      ];
      layout['showlegend'] = false;
      layout['margin'] = { l: 18, r: 18, t: narrow ? 12 : 62, b: 18 };
      break;
    case 'senate-control': {
      const d = 34 + wins;
      data = (['D', 'R'] as const).map((p) => {
        const start = p === 'D' ? 0 : d,
          end = p === 'D' ? d : 100;
        const indices = Array.from({ length: end - start }, (_, i) => start + i);
        return {
          type: 'scatter',
          mode: 'markers',
          name: p === 'D' ? `D-aligned: ${d}` : `R-aligned: ${100 - d}`,
          x: indices.map((i) => i % 10),
          y: indices.map((i) => 9 - Math.floor(i / 10)),
          text: indices.map(
            (i) => `Scenario seat ${i + 1}<br>${p === 'D' ? 'D' : 'R'}-aligned bloc`,
          ),
          marker: {
            color: COLOR[p],
            size: narrow ? 15 : 24,
            symbol: p === 'D' ? 'circle' : 'square',
          },
          hovertemplate: '%{text}<extra></extra>',
        };
      });
      layout['xaxis'] = { visible: false, range: [-1, 10] };
      layout['yaxis'] = { visible: false, range: [-1, 10] };
      layout['annotations'] = [
        note(
          `SCENARIO · D-aligned wins ${wins}/35 → ${d} seats; R-aligned wins ${35 - wins}/35 → ${100 - d}`,
        ),
      ];
      break;
    }
    case 'senate-flow': {
      const links = REGIONS.flatMap((r, i) =>
        (['D', 'R'] as const).map((p, j) => ({
          source: i,
          target: 4 + j,
          value: contestStates.filter((s) => s.region === r && s.senateParty === p).length,
        })),
      ).filter((l) => l.value > 0);
      data = [
        {
          type: 'sankey',
          valuesuffix: ' seats',
          node: {
            label: [...REGIONS, 'Democratic-held (13)', 'Republican-held (22)'],
            color: [...REGIONS.map((r) => COLOR[r]), COLOR.D, COLOR.R],
            pad: 24,
          },
          link: {
            source: links.map((l) => l.source),
            target: links.map((l) => l.target),
            value: links.map((l) => l.value),
          },
        },
      ];
      layout['margin'] = { l: narrow ? 8 : 24, r: narrow ? 8 : 24, t: narrow ? 24 : 62, b: 24 };
      break;
    }
    case 'house-map':
    case 'past-margin-map': {
      const past = id === 'past-margin-map',
        per = choice === 'Population / seat';
      data = [
        {
          type: 'choropleth',
          locationmode: 'USA-states',
          locations: STATES.map((s) => s.code),
          z: STATES.map((s) => (past ? margin2024(s) : per ? perSeat(s) : s.seats)),
          text: STATES.map((s) => s.name),
          colorscale: past ? DIVERGING : SEQUENTIAL,
          ...(past ? { zmin: -45, zmax: 45, zmid: 0 } : {}),
          marker: { line: { color: LOOK.bg, width: 0.8 } },
          colorbar: {
            title: { text: past ? 'R − D (pp)' : per ? 'People / seat' : 'House seats' },
            thickness: 12,
            len: 0.75,
            tickformat: per ? '~s' : undefined,
          },
          hovertemplate: past
            ? '%{text}<br>2024 presidential R − D: %{z:+.2f} pp<extra></extra>'
            : per
              ? '%{text}<br>%{z:,.0f} apportionment persons / seat<extra></extra>'
              : '%{text}<br>%{z} House seats<extra></extra>',
        },
      ];
      layout['geo'] = mapLayout;
      layout['margin'] = { l: 0, r: narrow ? 66 : 100, t: narrow ? 12 : 58, b: 12 };
      break;
    }
    case 'seat-rank':
    case 'people-per-seat':
    case 'past-close-races': {
      const per = id === 'people-per-seat',
        past = id === 'past-close-races';
      const rows = per
        ? [...STATES].sort((a, b) => perSeat(b) - perSeat(a))
        : past
          ? [...STATES]
              .sort((a, b) => Math.abs(margin2024(a)) - Math.abs(margin2024(b)))
              .slice(0, 12)
          : sorted.slice(0, 15);
      const value = (s: State): number => (per ? perSeat(s) : past ? margin2024(s) : s.seats);
      data = [
        {
          type: 'scatter',
          mode: 'lines',
          x: rows.flatMap((s) => [0, value(s), null]),
          y: rows.flatMap((s) => [s.code, s.code, null]),
          line: { color: LOOK.zero, width: 2 },
          hoverinfo: 'skip',
          showlegend: false,
        },
        {
          type: 'scatter',
          mode: 'markers',
          x: rows.map(value),
          y: rows.map((s) => s.code),
          text: rows.map((s) => s.name),
          marker: {
            size: per ? 7 : 11,
            color: rows.map((s) =>
              past ? (margin2024(s) < 0 ? COLOR.D : COLOR.R) : regionColor(s),
            ),
          },
          hovertemplate: `%{text}<br>%{x:${per ? ',.0f' : past ? '+.2f' : '.0f'}} ${per ? 'people / seat' : past ? 'pp, R − D (2024)' : 'House seats'}<extra></extra>`,
          showlegend: false,
        },
      ];
      layout['xaxis'] = titleAxis(
        per
          ? '2020 apportionment population / House seat'
          : past
            ? '2024 presidential margin (R − D), pp'
            : 'House seats',
        per ? { range: [500000, 1000000], tickformat: '~s' } : {},
      );
      layout['yaxis'] = {
        autorange: 'reversed',
        type: 'category',
        tickfont: { size: per ? 9 : 11 },
      };
      if (past) layout['shapes'] = [vline(0)];
      if (per) {
        data.shift();
        layout['shapes'] = [vline(POPULATION / 435)];
      }
      break;
    }
    case 'delegations': {
      const type = choice === 'Sunburst' ? 'sunburst' : choice === 'Icicle' ? 'icicle' : 'treemap';
      data = [
        {
          type,
          ids: ['US', ...REGIONS, ...STATES.map((s) => s.code)],
          labels: ['435 House seats', ...REGIONS, ...STATES.map((s) => s.code)],
          parents: ['', ...REGIONS.map(() => 'US'), ...STATES.map((s) => s.region)],
          values: [
            435,
            ...REGIONS.map((r) => total(regionStates(r).map((s) => s.seats))),
            ...STATES.map((s) => s.seats),
          ],
          branchvalues: 'total',
          marker: {
            colors: [LOOK.axis, ...REGIONS.map((r) => COLOR[r]), ...STATES.map(regionColor)],
            line: { color: LOOK.bg, width: 1 },
          },
          textinfo: 'label+value',
          textfont: { size: narrow ? 10 : 12 },
          hovertemplate: '%{label}<br>%{value} House seats<extra></extra>',
          ...(type === 'icicle' ? { tiling: { orientation: 'v' } } : {}),
        },
      ];
      layout['margin'] = { l: 8, r: 8, t: narrow ? 12 : 54, b: 8 };
      layout['uniformtext'] = { minsize: 9, mode: 'hide' };
      break;
    }
    case 'population-seats':
      data = REGIONS.map((r) => {
        const rows = regionStates(r);
        return {
          type: 'scatter',
          mode: 'markers',
          name: r,
          x: rows.map((s) => s.population / 1e6),
          y: rows.map((s) => s.seats),
          text: rows.map((s) => s.name),
          marker: {
            color: COLOR[r],
            size: rows.map((s) => 7 + Math.sqrt(s.seats) * 2),
            opacity: 0.85,
          },
          hovertemplate:
            '%{text}<br>%{x:.2f}M apportionment population<br>%{y} House seats<extra></extra>',
        };
      });
      layout['xaxis'] = titleAxis('2020 apportionment population (millions)');
      layout['yaxis'] = titleAxis('House seats', { rangemode: 'tozero' });
      break;
    case 'representation-box':
    case 'representation-violin':
      data = REGIONS.map((r) => ({
        type: id === 'representation-box' ? 'box' : 'violin',
        name: r,
        y: regionStates(r).map((s) => perSeat(s) / 1000),
        text: regionStates(r).map((s) => s.name),
        marker: { color: COLOR[r], size: 4 },
        line: { color: COLOR[r] },
        boxpoints: 'all',
        points: 'all',
        jitter: 0.25,
        ...(id === 'representation-violin'
          ? { box: { visible: true }, meanline: { visible: true }, spanmode: 'hard' }
          : {}),
        hovertemplate: '%{text}<br>%{y:.1f}k people / seat<extra></extra>',
      }));
      layout['yaxis'] = titleAxis('Apportionment persons / House seat (thousands)', {
        range: [500, 1000],
      });
      layout['showlegend'] = false;
      break;
    case 'seat-histogram':
      data = [
        {
          type: 'histogram',
          x: STATES.map((s) => s.seats),
          xbins: { start: 0.5, end: 55.5, size: 5 },
          marker: { color: COLOR.neutral, line: { color: LOOK.bg, width: 1 } },
          hovertemplate: '%{x}: %{y} states<extra></extra>',
        },
      ];
      layout['xaxis'] = titleAxis('House delegation size (bins of five seats)');
      layout['yaxis'] = titleAxis('Number of states', { dtick: 5 });
      break;
    case 'seat-changes': {
      const rows = STATES.filter((s) => s.change !== 0).sort(
        (a, b) => b.change - a.change || a.code.localeCompare(b.code),
      );
      data = [
        {
          type: 'waterfall',
          x: [...rows.map((s) => s.code), 'Net'],
          y: [...rows.map((s) => s.change), 0],
          measure: [...rows.map(() => 'relative'), 'total'],
          text: [...rows.map((s) => `${s.change > 0 ? '+' : ''}${s.change}`), '0'],
          textposition: 'outside',
          increasing: { marker: { color: COLOR.Midwest } },
          decreasing: { marker: { color: COLOR.South } },
          totals: { marker: { color: COLOR.neutral } },
          connector: { line: { color: COLOR.muted } },
          hovertemplate: '%{x}: %{y:+.0f} seats<extra></extra>',
        },
      ];
      layout['yaxis'] = titleAxis('Cumulative seats reallocated', { rangemode: 'tozero' });
      layout['xaxis'] = { tickangle: narrow ? -60 : 0 };
      break;
    }
    case 'apportionment-heatmap':
      data = [
        {
          type: 'heatmap',
          x: YEARS.map(String),
          y: STATES.map((s) => s.code),
          z: STATES.map((s) => YEARS.map((y) => historySeats(s, y))),
          colorscale: SEQUENTIAL,
          zmin: 0,
          zmax: 53,
          xgap: 2,
          ygap: 1,
          colorbar: { title: { text: 'Seats' }, thickness: 12 },
          hovertemplate: '%{y} · %{x} Census<br>%{z} House seats<extra></extra>',
        },
      ];
      layout['yaxis'] = { autorange: 'reversed', tickfont: { size: 9 }, dtick: 1 };
      layout['xaxis'] = {
        type: 'category',
        side: 'top',
        title: { text: 'Census year (allocation applies to following elections)' },
      };
      layout['margin'] = { l: 38, r: 62, t: narrow ? 58 : 90, b: 12 };
      break;
    case 'regional-history':
      data = REGIONS.map((r) =>
        line(
          YEARS,
          YEARS.map((y) => total(regionStates(r).map((s) => historySeats(s, y)))),
          r,
          COLOR[r],
          {
            stackgroup: 'regions',
            hovertemplate: `${r}<br>%{x} Census: %{y} House seats<extra></extra>`,
          },
        ),
      );
      layout['xaxis'] = titleAxis('Census year', { dtick: 10 });
      layout['yaxis'] = titleAxis('House seats', { range: [0, 435] });
      break;
    case 'state-history':
      data = sorted.slice(0, 6).map((s, i) => ({
        ...line(
          YEARS,
          YEARS.map((y) => historySeats(s, y)),
          s.name,
          seriesColor[i]!,
          {
            mode: 'lines+markers',
            hovertemplate: `${s.name}<br>%{x} Census: %{y} seats<extra></extra>`,
          },
        ),
      }));
      layout['xaxis'] = titleAxis('Census year', { dtick: 10 });
      layout['yaxis'] = titleAxis('House seats', { rangemode: 'tozero' });
      break;
    case 'house-history':
      data = (['D', 'R', 'other', 'unresolved'] as const).map((p) => ({
        type: 'bar',
        name:
          p === 'D'
            ? 'Democratic'
            : p === 'R'
              ? 'Republican'
              : p === 'other'
                ? 'Other affiliation'
                : 'Unresolved initially',
        x: HOUSE_HISTORY.map((h) => String(h.year)),
        y: HOUSE_HISTORY.map((h) => h[p]),
        marker: { color: p === 'unresolved' ? COLOR.muted : COLOR[p] },
        hovertemplate: '%{x}: %{y} seats<extra>%{fullData.name}</extra>',
      }));
      layout['barmode'] = 'stack';
      layout['xaxis'] = titleAxis('Election year', {
        type: 'category',
        tickangle: narrow ? -65 : -35,
      });
      layout['yaxis'] = titleAxis('House seats', { range: [0, 445] });
      layout['shapes'] = [hline(218)];
      break;
    case 'house-change': {
      const p = choice === 'Republican' ? 'R' : 'D';
      const rows = HOUSE_HISTORY.slice(1);
      const delta = rows.map((h, i) => h[p] - HOUSE_HISTORY[i]![p]);
      data = [
        {
          type: 'bar',
          x: rows.map((h) => String(h.year)),
          y: delta,
          marker: { color: COLOR[p] },
          text: delta.map((x) => `${x > 0 ? '+' : ''}${x}`),
          textposition: 'outside',
          cliponaxis: false,
          hovertemplate: `%{x}: %{y:+.0f} ${p} seats vs prior election<extra></extra>`,
        },
      ];
      layout['yaxis'] = titleAxis(`${p} seats gained / lost`, { range: [-75, 75] });
      layout['xaxis'] = { type: 'category', tickangle: -45 };
      break;
    }
    case 'house-table': {
      const cols = ['Election', 'Democratic', 'Republican', 'Other', 'Unresolved'];
      data = [
        {
          type: 'table',
          header: {
            values: narrow ? ['Year', 'D', 'R', 'Other', 'Unres.'] : cols,
            fill: { color: LOOK.axis },
            font: { color: LOOK.title, size: narrow ? 10 : 12 },
            align: 'center',
            height: 30,
          },
          cells: {
            values: [
              HOUSE_HISTORY.map((h) => String(h.year)),
              ...(['D', 'R', 'other', 'unresolved'] as const).map((p) =>
                HOUSE_HISTORY.map((h) => h[p]),
              ),
            ],
            fill: { color: [HOUSE_HISTORY.map((_, i) => (i % 2 ? LOOK.grid : LOOK.bg))] },
            font: { color: LOOK.text, size: narrow ? 10 : 12 },
            height: 26,
            align: 'center',
            line: { color: LOOK.axis, width: 0.5 },
          },
        },
      ];
      layout['margin'] = { l: 6, r: 6, t: narrow ? 12 : 58, b: 6 };
      break;
    }
    case 'vote-composition': {
      const rows =
        choice === 'Closest 12'
          ? [...STATES]
              .sort((a, b) => Math.abs(margin2024(a)) - Math.abs(margin2024(b)))
              .slice(0, 12)
          : sorted.slice(0, 12);
      data = (['D', 'R', 'other'] as const).map((p) => ({
        type: 'bar',
        orientation: 'h',
        name: p === 'D' ? 'Harris (D)' : p === 'R' ? 'Trump (R)' : 'Other / write-ins',
        y: rows.map((s) => s.code),
        x: rows.map(
          (s) =>
            (100 *
              (p === 'other'
                ? s.votes2024.total - s.votes2024.D - s.votes2024.R
                : s.votes2024[p])) /
            s.votes2024.total,
        ),
        marker: { color: COLOR[p] },
        hovertemplate: '%{y}: %{x:.2f}%<extra>%{fullData.name}</extra>',
      }));
      layout['barmode'] = 'stack';
      layout['xaxis'] = titleAxis('Share of all 2024 presidential votes (%)', { range: [0, 100] });
      layout['yaxis'] = { autorange: 'reversed' };
      break;
    }
    case 'state-profiles':
      data = [
        {
          type: 'parcoords',
          line: {
            color: STATES.map((s) => REGIONS.indexOf(s.region as (typeof REGIONS)[number])),
            colorscale: REGIONS.flatMap((r, i) => [
              [i / 4, COLOR[r]],
              [(i + 1) / 4, COLOR[r]],
            ]),
          },
          labelfont: { size: narrow ? 9 : 12 },
          tickfont: { size: 9 },
          dimensions: [
            { label: 'House seats', values: STATES.map((s) => s.seats) },
            { label: 'Population (M)', values: STATES.map((s) => s.population / 1e6) },
            { label: 'People / seat (k)', values: STATES.map((s) => perSeat(s) / 1000) },
            { label: '2024 votes (M)', values: STATES.map((s) => s.votes2024.total / 1e6) },
          ],
        },
      ];
      layout['margin'] = { l: narrow ? 32 : 64, r: narrow ? 32 : 64, t: narrow ? 55 : 90, b: 28 };
      break;
    case 'state-paths':
      data = [
        {
          type: 'parcats',
          dimensions: [
            { label: 'Census region', values: STATES.map((s) => s.region) },
            {
              label: 'House delegation',
              values: STATES.map((s) =>
                s.seats <= 3 ? '1–3 seats' : s.seats <= 9 ? '4–9 seats' : '10+ seats',
              ),
            },
            {
              label: '2026 Senate',
              values: STATES.map((s) =>
                s.special ? 'Special' : s.senateParty ? 'Regular' : 'No contest',
              ),
            },
          ],
          line: {
            color: STATES.map((s) => REGIONS.indexOf(s.region as (typeof REGIONS)[number])),
            colorscale: REGIONS.flatMap((r, i) => [
              [i / 4, COLOR[r]],
              [(i + 1) / 4, COLOR[r]],
            ]),
          },
          labelfont: { size: narrow ? 9 : 12 },
          tickfont: { size: narrow ? 8 : 11 },
        },
      ];
      layout['margin'] = { l: narrow ? 45 : 75, r: narrow ? 45 : 75, t: narrow ? 48 : 80, b: 28 };
      break;
    case 'regional-polar':
      data = [
        {
          type: 'barpolar',
          name: 'House seats (%)',
          theta: [...REGIONS],
          r: REGIONS.map((r) => (100 * total(regionStates(r).map((s) => s.seats))) / 435),
          marker: { color: COLOR.neutral },
          opacity: 0.85,
        },
        {
          type: 'barpolar',
          name: 'All Senate seats (%)',
          theta: [...REGIONS],
          r: REGIONS.map((r) => regionStates(r).length * 2),
          marker: { color: COLOR.Midwest },
          opacity: 0.7,
        },
      ];
      layout['polar'] = {
        barmode: 'overlay',
        radialaxis: { ticksuffix: '%', range: [0, 45] },
        angularaxis: { direction: 'clockwise' },
      };
      break;
    case 'regional-3d':
      data = [
        {
          type: 'bar3d',
          x: REGIONS.flatMap((r) => YEARS.map(() => r)),
          y: REGIONS.flatMap(() => YEARS),
          z: REGIONS.flatMap((r) =>
            YEARS.map((y) => total(regionStates(r).map((s) => historySeats(s, y)))),
          ),
          width: 0.6,
          depth: 6,
          marker: { color: REGIONS.flatMap((r) => YEARS.map(() => COLOR[r])) },
          hovertemplate: '%{x} · %{y} Census<br>%{z} House seats<extra></extra>',
        },
      ];
      layout['scene'] = {
        xaxis: titleAxis('Region', { type: 'category' }),
        yaxis: titleAxis('Census year', { dtick: 20 }),
        zaxis: titleAxis('House seats'),
        camera: { eye: { x: 1.4, y: -1.7, z: 1.1 } },
      };
      layout['margin'] = { l: 0, r: 0, t: narrow ? 12 : 58, b: 12 };
      break;
    case 'population-3d':
      data = REGIONS.map((r) => {
        const rows = regionStates(r);
        return {
          type: 'scatter3d',
          name: r,
          mode: 'markers',
          x: rows.map((s) => s.population / 1e6),
          y: rows.map((s) => s.votes2024.total / 1e6),
          z: rows.map((s) => s.seats),
          text: rows.map((s) => s.name),
          marker: { color: COLOR[r], size: 5 },
          hovertemplate:
            '%{text}<br>2020 population: %{x:.2f}M<br>2024 presidential votes: %{y:.2f}M<br>%{z} House seats<extra></extra>',
        };
      });
      layout['scene'] = {
        xaxis: titleAxis('2020 population (M)'),
        yaxis: titleAxis('2024 votes (M)'),
        zaxis: titleAxis('House seats'),
        camera: { eye: { x: 1.5, y: -1.6, z: 0.9 } },
      };
      layout['margin'] = { l: 0, r: 0, t: narrow ? 12 : 58, b: 12 };
      break;
    case 'vote-contour':
    case 'vote-surface': {
      const xs = Array.from({ length: 41 }, (_, i) => 40 + i / 2);
      const ys = Array.from({ length: 41 }, (_, i) => 40 + i);
      const z = ys.map((t) => xs.map((s) => scenarioShare(s / 100, t / 100) * 100));
      data = [
        {
          type: id === 'vote-surface' ? 'surface' : 'contour',
          x: xs,
          y: ys,
          z,
          colorscale: SEQUENTIAL,
          colorbar: { title: { text: 'A vote share (%)' }, thickness: 12, len: 0.7 },
          ...(id === 'vote-contour'
            ? { contours: { coloring: 'heatmap', showlabels: true, start: 30, end: 70, size: 5 } }
            : {}),
          hovertemplate:
            'SCENARIO<br>A eligible share: %{x:.1f}%<br>A turnout: %{y:.0f}% · B turnout: 60%<br>A vote share: %{z:.1f}%<extra></extra>',
        },
      ];
      if (id === 'vote-surface') {
        layout['scene'] = {
          xaxis: titleAxis('A eligible share (%)'),
          yaxis: titleAxis('A turnout (%)'),
          zaxis: titleAxis('A vote share (%)'),
          camera: { eye: { x: 1.4, y: -1.7, z: 0.9 } },
        };
        layout['margin'] = { l: 0, r: 85, t: narrow ? 18 : 58, b: 0 };
      } else {
        layout['xaxis'] = titleAxis('Group A share of eligible population (%)');
        layout['yaxis'] = titleAxis('Group A turnout (%)');
        layout['margin'] = { l: 58, r: 95, t: narrow ? 20 : 60, b: 60 };
      }
      break;
    }
    case 'sampling-error': {
      const ns = [400, 1000, 2500, 10000];
      data = [
        {
          type: 'scatter',
          mode: 'markers',
          x: ns.map(() => 50),
          y: ns.map((n) => `n = ${n.toLocaleString('en-US')}`),
          error_x: {
            type: 'data',
            array: ns.map((n) => 100 * samplingHalfWidth(0.5, n)),
            color: COLOR.neutral,
            thickness: 2,
            width: 7,
          },
          marker: { color: COLOR.neutral, size: 10 },
          customdata: ns.map((n) => (100 * samplingHalfWidth(0.5, n)).toFixed(2)),
          hovertemplate:
            '%{y}<br>Hypothetical 50% ± %{customdata} pp<br>Ideal 95% sampling interval<extra></extra>',
        },
      ];
      layout['xaxis'] = titleAxis('Hypothetical estimated support (%)', { range: [43, 57] });
      layout['yaxis'] = { autorange: 'reversed' };
      layout['shapes'] = [vline(50)];
      break;
    }
    case 'counting-order': {
      // Two batches of 50,000 votes: A wins 60% of batch 1 and 40% of batch 2.
      // Their final totals are identical. Neither batch represents real voting methods or places.
      const xs = Array.from({ length: 101 }, (_, i) => i);
      const path = (first: number): number[] =>
        xs.map((n) =>
          n === 0 ? NaN : n <= 50 ? first : (50 * first + (n - 50) * (100 - first)) / n,
        );
      data = [
        line(xs, path(60), 'A-leaning batch first', COLOR.Midwest),
        line(xs, path(40), 'B-leaning batch first', COLOR.South),
      ];
      layout['xaxis'] = titleAxis('Votes counted (% of a fixed 100,000 votes)', {
        range: [0, 100],
      });
      layout['yaxis'] = titleAxis('Group A share of counted votes (%)', { range: [35, 65] });
      layout['shapes'] = [hline(50)];
      break;
    }
  }
  return { data, layout, config: chartConfig(narrow) };
}

/** Controls update in place; examples own and release their chart and event listeners. */
export function runExample(el: HTMLElement, id: DemoId): ExampleHandle {
  const { chartEl, toolbar, dispose } = frame(el);
  const narrow = isNarrow(el);
  let choice = '',
    wins = 13;
  const chart = createChart(chartEl, figure(id, narrow, choice, wins));
  const options =
    id === 'delegations'
      ? ['Treemap', 'Sunburst', 'Icicle']
      : id === 'house-map'
        ? ['House seats', 'Population / seat']
        : id === 'house-change'
          ? ['Democratic', 'Republican']
          : id === 'vote-composition'
            ? ['Largest 12', 'Closest 12']
            : [];
  if (options.length)
    segmented(
      toolbar,
      'View',
      options.map((value) => ({ value, text: value })),
      (value) => {
        choice = value;
        void chart.react(figure(id, narrow, choice, wins));
      },
    );
  if (id === 'senate-control') {
    const label = document.createElement('label');
    label.style.cssText = `display:flex;align-items:center;gap:10px;flex-wrap:wrap;font:12px ${LOOK.font};color:${LOOK.text};width:100%;`;
    const caption = document.createElement('span');
    caption.textContent = 'Scenario · D-aligned wins';
    const input = document.createElement('input');
    input.type = 'range';
    input.min = '0';
    input.max = '35';
    input.step = '1';
    input.value = '13';
    input.setAttribute('aria-label', 'D-aligned wins among the 35 Senate contests');
    input.style.cssText = `flex:1;min-width:90px;accent-color:${COLOR.neutral};`;
    const output = document.createElement('output');
    output.textContent = '13 / 35';
    output.setAttribute('aria-live', 'polite');
    input.addEventListener('input', () => {
      wins = Number(input.value);
      output.textContent = `${wins} / 35`;
      void chart.react(figure(id, narrow, choice, wins));
    });
    label.append(caption, input, output);
    toolbar.append(label);
  }
  return {
    ready: settled(chart),
    renderer: chart.three.renderer,
    dispose: () => {
      chart.destroy();
      dispose();
    },
  };
}
