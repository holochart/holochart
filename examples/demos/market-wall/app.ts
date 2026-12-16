import { createChart, streamTrace, type Chart, type TraceStream } from '@mk7s/holochart';
import { contextBudget } from '@mk7s/holochart-render';
import { gaussian, rng } from '../../_lib/rng.ts';
import { transcript } from '../../_lib/transcript.ts';
import type { ExampleHandle, ExampleMeta } from '../../_lib/types.ts';

/**
 * A market dashboard with 50 live charts on one page (backlogv3 V3-W5, reasons 1 and 4: big and
 * live, and many charts per page).
 *
 * - 48 candlestick cards, one per ticker. Prices tick four times a second; every two seconds
 *   (one simulated minute) a card closes its candle and appends it with `streamTrace`, which
 *   keeps the last 60 (`maxPoints`) and uploads only the new candle.
 * - An index line, the average of all 48, streamed four times a second with a sliding window.
 * - A market map: a treemap of the tickers by sector, sized by market value and coloured by the
 *   day's change, updated with `restyle` every two seconds.
 *
 * Fifty WebGL charts would be three times the browser's context limit. Here four charts own a
 * context and the rest draw through one shared renderer (ADR-023); cards scrolled out of view draw
 * nothing until they are back (`config.offscreen`). The prices are a seeded simulation.
 */
export const meta: ExampleMeta = {
  title: 'Market dashboard: 50 live charts on one page',
  description:
    '48 streaming candlestick cards, a live index and a treemap market map on one page, within the WebGL context budget.',
  tags: ['demo', 'candlestick', 'treemap', 'streaming', 'dashboard', 'showcase', 'no-visual-test'],
  size: { width: 1100, height: 900 },
};

const SECTORS = ['Compute', 'Health', 'Energy', 'Finance', 'Retail', 'Industry'] as const;
/** Made-up tickers: none is a real listing. */
const NAMES = [
  'QBIT',
  'NVLX',
  'CRSR',
  'DATM',
  'SYNQ',
  'PXEL',
  'LUMN',
  'OCTA',
  'GENO',
  'MEDX',
  'CURA',
  'VITL',
  'BIOQ',
  'NRVA',
  'HELX',
  'PLSE',
  'SOLR',
  'WNDY',
  'GRDX',
  'FUSN',
  'PTRL',
  'VOLT',
  'HYDR',
  'CRBN',
  'LEDG',
  'VLTX',
  'CRDT',
  'BNKR',
  'SWFT',
  'MINT',
  'YLDX',
  'ASST',
  'CART',
  'BRND',
  'MRKT',
  'SHPX',
  'DLVR',
  'FRSH',
  'STYL',
  'GRCR',
  'FORG',
  'ROBO',
  'RAIL',
  'AERO',
  'MACH',
  'STEL',
  'BLDR',
  'PORT',
];
const TICK_MS = 250;
/** Ticks per candle: one candle (a simulated minute) every 2 s. */
const TICKS_PER_CANDLE = 8;
const CANDLES = 60;
const UP = '#3ddc84';
const DOWN = '#ff5f56';

interface Ticker {
  name: string;
  sector: string;
  open: number;
  price: number;
  /** The candle being built. */
  o: number;
  h: number;
  l: number;
  /** Shares outstanding (millions), for the market map's sizes. */
  shares: number;
  vol: number;
}

const fmt2 = (v: number): string => v.toFixed(2);
const pct = (t: Ticker): number => ((t.price - t.open) / t.open) * 100;

export function run(el: HTMLElement): ExampleHandle {
  const doc = el.ownerDocument;
  el.style.cssText += ';display:flex;flex-direction:column;gap:8px;font:12px system-ui,sans-serif';
  const random = rng(50);
  const normal = gaussian(rng(51));

  const tickers: Ticker[] = NAMES.map((name, i) => {
    const price = 20 + random() * 280;
    return {
      name,
      sector: SECTORS[Math.floor(i / 8)]!,
      open: price,
      price,
      o: price,
      h: price,
      l: price,
      shares: 50 + random() * 900,
      vol: 0.0012 + random() * 0.0025,
    };
  });
  // Each sector drifts together a little, so the map shows sectors moving.
  const sectorDrift = new Map<string, number>(SECTORS.map((s) => [s, 0]));

  const status = doc.createElement('p');
  status.style.margin = '0';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'off');
  const top = doc.createElement('div');
  top.style.cssText = 'display:grid;grid-template-columns:3fr 2fr;gap:8px;height:300px;flex:none';
  const mapEl = doc.createElement('div');
  const indexEl = doc.createElement('div');
  top.append(mapEl, indexEl);
  const grid = doc.createElement('div');
  grid.style.cssText =
    'flex:1;min-height:0;overflow:auto;display:grid;gap:6px;align-content:start;' +
    'grid-template-columns:repeat(auto-fill,minmax(170px,1fr))';
  el.append(status, top, grid);

  // ---- history: an hour of one-minute candles before the page opened ---------------------------
  const history = tickers.map((t) => {
    const x: number[] = [];
    const open: number[] = [];
    const high: number[] = [];
    const low: number[] = [];
    const close: number[] = [];
    let p = t.price;
    for (let k = -CANDLES; k < 0; k++) {
      const o = p;
      let h = o;
      let l = o;
      for (let s = 0; s < TICKS_PER_CANDLE; s++) {
        p *= 1 + normal() * t.vol;
        h = Math.max(h, p);
        l = Math.min(l, p);
      }
      x.push(k);
      open.push(o);
      high.push(h);
      low.push(l);
      close.push(p);
    }
    t.open = open[0]!;
    t.price = t.o = t.h = t.l = p;
    return { x, open, high, low, close };
  });

  // ---- charts ----------------------------------------------------------------------------------
  const config = { responsive: true, displayModeBar: false } as const;
  const mapColors = (): number[] => tickers.map((t) => pct(t));
  const market = createChart(mapEl, {
    data: [
      {
        type: 'treemap',
        name: 'Market',
        labels: [...SECTORS, ...NAMES],
        parents: [...SECTORS.map(() => ''), ...tickers.map((t) => t.sector)],
        values: [...SECTORS.map(() => 0), ...tickers.map((t) => Math.round(t.shares * t.price))],
        marker: {
          colors: [...SECTORS.map(() => 0), ...mapColors()],
          colorscale: [
            [0, DOWN],
            [0.5, '#1c2128'],
            [1, UP],
          ],
          cmid: 0,
          cmin: -3,
          cmax: 3,
        },
        texttemplate: '%{label}',
        hovertemplate: '%{label}<extra></extra>',
        tiling: { pad: 1 },
      },
    ],
    layout: {
      title: { text: 'Market map · size: market value · colour: change today', font: { size: 12 } },
      margin: { l: 4, r: 4, t: 28, b: 4 },
      meta: {
        description: 'Treemap of 48 simulated tickers in 6 sectors, coloured by change today.',
      },
    },
    config,
  });

  const indexValue = (): number =>
    tickers.reduce((s, t) => s + t.price / t.open, 0) * (100 / tickers.length);
  const index = createChart(indexEl, {
    data: [
      {
        type: 'scatter',
        mode: 'lines',
        name: 'Index',
        x: [0],
        y: [indexValue()],
        line: { color: '#f5b52e', width: 1.5 },
      },
    ],
    layout: {
      title: { text: 'HOLO 48 index, 4 updates a second', font: { size: 12 } },
      margin: { l: 44, r: 8, t: 28, b: 24 },
      xaxis: { title: { text: '' }, ticksuffix: ' s' },
      yaxis: { tickformat: '.2f' },
      showlegend: false,
    },
    config,
  });
  const indexStream = streamTrace(index, 0, { maxPoints: 2400, window: 120 });

  const cards: { chart: Chart; stream: TraceStream; label: HTMLElement }[] = tickers.map((t, i) => {
    const card = doc.createElement('div');
    card.style.cssText = 'display:flex;flex-direction:column;height:118px';
    const label = doc.createElement('div');
    label.style.cssText =
      'display:flex;justify-content:space-between;font:11px ui-monospace,monospace';
    const host = doc.createElement('div');
    host.style.cssText = 'flex:1;min-height:0';
    card.append(label, host);
    grid.appendChild(card);
    const chart = createChart(host, {
      data: [
        {
          type: 'candlestick',
          name: t.name,
          ...history[i]!,
          increasing: { line: { color: UP, width: 1 }, fillcolor: UP },
          decreasing: { line: { color: DOWN, width: 1 }, fillcolor: DOWN },
          hoverinfo: 'y',
        },
      ],
      layout: {
        margin: { l: 34, r: 4, t: 2, b: 4 },
        showlegend: false,
        xaxis: { rangeslider: { visible: false }, showticklabels: false, showgrid: false },
        yaxis: { tickfont: { size: 8 }, nticks: 4 },
        meta: { description: `${t.name}, ${t.sector}: one-minute candles, simulated.` },
      },
      config,
    });
    return { chart, stream: streamTrace(chart, 0, { maxPoints: CANDLES }), label };
  });

  const labelCard = (i: number): void => {
    const t = tickers[i]!;
    const change = pct(t);
    const card = cards[i]!.label;
    card.replaceChildren();
    const name = doc.createElement('span');
    name.textContent = `${t.name} ${fmt2(t.price)}`;
    const delta = doc.createElement('span');
    delta.textContent = `${change >= 0 ? '+' : ''}${change.toFixed(2)}%`;
    delta.style.color = change >= 0 ? UP : DOWN;
    card.append(name, delta);
  };
  tickers.forEach((_, i) => labelCard(i));

  // ---- the feed ----------------------------------------------------------------------------------
  let tick = 0;
  let updates = 0;
  const started = performance.now();
  const timer = setInterval(() => {
    tick++;
    for (const s of SECTORS) sectorDrift.set(s, sectorDrift.get(s)! * 0.98 + normal() * 0.0004);
    tickers.forEach((t, i) => {
      t.price *= 1 + normal() * t.vol + sectorDrift.get(t.sector)!;
      t.h = Math.max(t.h, t.price);
      t.l = Math.min(t.l, t.price);
      // Cards close their candles at staggered ticks, so updates spread over the 2 s.
      if ((tick + i) % TICKS_PER_CANDLE === 0) {
        const minute = Math.floor((tick + i) / TICKS_PER_CANDLE);
        cards[i]!.stream.push({ x: minute, open: t.o, high: t.h, low: t.l, close: t.price });
        t.o = t.h = t.l = t.price;
        labelCard(i);
        updates++;
      }
    });
    indexStream.push({ x: (performance.now() - started) / 1000, y: indexValue() });
    updates++;
    if (tick % TICKS_PER_CANDLE === 0) {
      void market.restyle({ 'marker.colors': [[...SECTORS.map(() => 0), ...mapColors()]] }, [0]);
      updates++;
    }
  }, TICK_MS);

  let lastUpdates = 0;
  const report = setInterval(() => {
    const budget = contextBudget();
    status.textContent =
      `50 live charts · ${budget.total} WebGL contexts (${budget.chart} own, ${budget.shared} shared) · ` +
      `${updates - lastUpdates} chart updates in the last second · simulated prices, made-up tickers`;
    lastUpdates = updates;
  }, 1000);

  const all = (): Chart[] => [market, index, ...cards.map((c) => c.chart)];
  const transcriptHandle = transcript(
    el,
    () => [
      { label: 'Market map', chart: market },
      { label: 'Index', chart: index },
      ...cards.slice(0, 6).map((c, i) => ({ label: `Card ${tickers[i]!.name}`, chart: c.chart })),
    ],
    {
      summary:
        'Screen-reader transcript: what describe() says (map, index and the first six cards)',
    },
  );

  return {
    ready: Promise.all(all().map((c) => c.ready)).then(() => undefined),
    renderer: market.three.renderer,
    dispose() {
      clearInterval(timer);
      clearInterval(report);
      transcriptHandle.dispose();
      void indexStream.close().catch(() => undefined);
      for (const c of cards) void c.stream.close().catch(() => undefined);
      for (const c of all()) c.destroy();
      el.replaceChildren();
    },
  };
}
