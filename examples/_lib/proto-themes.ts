import { register } from '@mk7s/holochart';

/** Temporary: three candidate default looks (dark, dense, neon) for review. Not committed. */
interface Palette {
  bg: string;
  grid: string;
  line: string;
  zero: string;
  text: string;
  tick: string;
  title: string;
  accent: string;
  colorway: string[];
  seq: [number, string][];
}

const NEUTRAL = {
  bg: '#0a0a0f',
  grid: '#1a1a22',
  line: '#2c2c38',
  zero: '#3e3e4c',
  text: '#a4a7b5',
  tick: '#80838f',
  title: '#eceef4',
  accent: '#9962c0',
};
const PLASMA: [number, string][] = [
  [0, '#0d0221'],
  [0.3, '#6a00f4'],
  [0.6, '#ff2bd6'],
  [0.85, '#ff9e00'],
  [1, '#f9f871'],
];
const SPACE: [number, string][] = [
  [0, '#0b0f14'],
  [0.25, '#1f3b73'],
  [0.5, '#3fd0ff'],
  [0.75, '#4dff9a'],
  [1, '#f5ff8a'],
];
/** The user's colors, as given. */
const EXACT = ['#b5121d', '#233587', '#4f2a69', '#0d6e2a', '#bd4e09', '#0e6b6b', '#8a6a00', '#8c1a5b'];
/** Same hues, lightened to 4.5:1 contrast on the background. */
const LIFTED = ['#ea2a37', '#5e74d5', '#9962c0', '#118e36', '#cc540a', '#128b8b', '#997600', '#b8267e'];

const PALETTES: Record<string, Palette> = {
  exact: { ...NEUTRAL, colorway: EXACT, seq: PLASMA },
  lifted: { ...NEUTRAL, colorway: LIFTED, seq: PLASMA },
  'lifted-space': { ...NEUTRAL, colorway: LIFTED, seq: SPACE },
};

function axis(c: Palette): Record<string, unknown> {
  return {
    gridcolor: c.grid,
    linecolor: c.line,
    showline: true,
    zerolinecolor: c.zero,
    tickfont: { size: 8, color: c.tick },
    ticks: 'outside',
    ticklen: 3,
    tickcolor: c.line,
    nticks: 12,
    title: { font: { size: 9, color: c.text }, standoff: 4 },
    automargin: true,
  };
}

function template(c: Palette): Record<string, unknown> {
  return {
    layout: {
      font: { size: 9, color: c.text },
      paper_bgcolor: c.bg,
      plot_bgcolor: c.bg,
      colorway: c.colorway,
      colorscale: { sequential: c.seq },
      margin: { l: 34, r: 12, t: 30, b: 28, pad: 0 },
      title: { font: { size: 11, color: c.title }, x: 0.01, xanchor: 'left' },
      xaxis: axis(c),
      yaxis: axis(c),
      legend: {
        font: { size: 9, color: c.text },
        bgcolor: 'rgba(0,0,0,0)',
        itemwidth: 30,
        tracegroupgap: 4,
      },
      hoverlabel: { bgcolor: c.bg, bordercolor: c.accent, font: { size: 9, color: c.title } },
    },
    data: {
      scatter: [{ line: { width: 1.25 }, marker: { size: 4, line: { width: 0 } } }],
      bar: [{ marker: { line: { width: 0 } } }],
    },
  };
}

let done = false;
/** Register the `proto-*` templates once. */
export function registerProtoThemes(): void {
  if (done) return;
  done = true;
  for (const [name, c] of Object.entries(PALETTES)) {
    register({ kind: 'template', name: `proto-${name}`, template: template(c) as never });
  }
}
