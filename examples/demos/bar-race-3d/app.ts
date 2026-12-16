import { createChart, type Frame, type LayoutAnnotation } from '@mk7s/holochart';
import { transcript } from '../../_lib/transcript.ts';
import type { ExampleHandle, ExampleMeta } from '../../_lib/types.ts';
import { AUTHOR_WEEKS, AUTHORS, authorColor, authorName } from '../openrouter/datasets.mts';

/**
 * A bar chart race that tilts into 3D at the end, and back (backlogv3 V3-W5, reason 2: 2D and 3D
 * in one model).
 *
 * - The race: OpenRouter's weekly tokens by model author (the snapshot of the OpenRouter demo),
 *   summed week by week. One `bar` trace with a bar per author; each animation frame moves every
 *   bar to its rank (`y`) and running total (`x`), and `animate` tweens between frames, so bars
 *   slide past each other.
 * - The tilt (V3-D1): one more frame turns `layout.view3d` on. The plot plane tilts and turns
 *   while the bars, which have `depth`, rise into blocks. "Flat" animates back.
 *
 * Plays once; the buttons replay the race or switch views. Reduced motion jumps to the end.
 */
export const meta: ExampleMeta = {
  title: 'A bar chart race that tilts into 3D',
  description:
    'Fifty-one weeks of OpenRouter tokens by model author as a bar chart race, then the same chart tilts into a 2.5D view and back.',
  tags: ['demo', 'bar', 'animation', 'view3d', 'from-flat-to-deep', 'showcase', 'no-visual-test'],
  size: { width: 960, height: 620 },
};

/** The top authors (the snapshot's `others` is not one author, so it does not race). */
const RACERS = AUTHORS.filter((a) => a !== 'others');
const STEP_MS = 260;
const RACE = {
  mode: 'immediate',
  frame: { duration: STEP_MS, redraw: false },
  transition: { duration: STEP_MS, easing: 'linear' },
} as const;
const TILT = {
  mode: 'immediate',
  frame: { duration: 1400, redraw: false },
  transition: { duration: 1400, easing: 'cubic-in-out' },
} as const;

const fmtT = (t: number): string => `${t >= 10 ? t.toFixed(1) : t.toFixed(2)}T`;
const fmtWeek = (iso: string): string =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });

/** Running totals by week: `totals[w][i]` for racer `i` after week `w`. */
function runningTotals(): number[][] {
  const sum = RACERS.map(() => 0);
  return AUTHOR_WEEKS.map((week) =>
    RACERS.map((a, i) => (sum[i] = sum[i]! + (week.tokensT[a] ?? 0))),
  );
}

export function run(el: HTMLElement): ExampleHandle {
  const doc = el.ownerDocument;
  el.style.cssText += ';display:flex;flex-direction:column;font:13px system-ui,sans-serif';
  const chartEl = doc.createElement('div');
  chartEl.style.cssText = 'flex:1;min-height:420px';
  el.appendChild(chartEl);

  const totals = runningTotals();
  const weeks = AUTHOR_WEEKS.map((w) => w.week);
  /** Rank of each racer in week `w`: 0 is the leader, drawn at the top. */
  const ranks = (w: number): number[] => {
    const order = RACERS.map((_, i) => i).sort((a, b) => totals[w]![b]! - totals[w]![a]!);
    const rank = new Array<number>(RACERS.length);
    order.forEach((i, r) => (rank[i] = r));
    return rank;
  };
  const step = (w: number) => ({
    x: totals[w]!,
    y: ranks(w).map((r) => RACERS.length - 1 - r),
    text: RACERS.map((a, i) => `${authorName(a)}  ${fmtT(totals[w]![i]!)}`),
  });
  const weekLabel = (w: number): LayoutAnnotation => ({
    text: `Week of ${fmtWeek(weeks[w]!)}`,
    x: 1,
    xref: 'paper',
    xanchor: 'right',
    y: 0.02,
    yref: 'paper',
    yanchor: 'bottom',
    showarrow: false,
    font: { size: 22, color: 'rgba(200,200,210,0.75)' },
  });
  const frames: Frame[] = weeks.map((_, w) => ({
    name: `w${w}`,
    data: [step(w)],
    traces: [0],
    // The x axis autoranges, so it grows with the leader as the bars move.
    layout: { annotations: [weekLabel(w)] },
  }));
  frames.push(
    { name: 'flat', layout: { view3d: { enabled: false } } },
    { name: '3d', layout: { view3d: { enabled: true, tilt: 32, rotation: -28 } } },
  );
  const last = weeks.length - 1;

  const chart = createChart(chartEl, {
    data: [
      {
        type: 'bar',
        orientation: 'h',
        name: 'Tokens so far',
        ...step(0),
        marker: { color: RACERS.map(authorColor) },
        textposition: 'auto',
        cliponaxis: false,
        insidetextanchor: 'start',
        textfont: { color: '#ffffff', size: 13 },
        width: 0.8,
        depth: '60%',
        bevel: { size: 2 },
        hovertemplate: '%{text}<extra></extra>',
      },
    ],
    layout: {
      title: { text: 'Tokens served on OpenRouter since Sep 2025, by model author' },
      margin: { l: 20, r: 120, t: 70, b: 40 },
      xaxis: { title: { text: 'Tokens, running total (trillions)' }, rangemode: 'tozero' },
      yaxis: { showticklabels: false, showgrid: false, range: [-0.6, RACERS.length - 0.4] },
      annotations: [weekLabel(0)],
      showlegend: false,
      updatemenus: [
        {
          type: 'buttons',
          direction: 'right',
          x: 0,
          xanchor: 'left',
          y: 1.13,
          buttons: [
            { label: '▶ Replay race', method: 'skip', args: [] },
            { label: 'Tilt into 3D', method: 'animate', args: [['3d'], TILT] },
            { label: 'Flat', method: 'animate', args: [['flat'], TILT] },
          ],
        },
      ],
      meta: {
        description: `Bar chart race of OpenRouter tokens by model author, ${fmtWeek(weeks[0]!)} to ${fmtWeek(weeks[last]!)}.`,
      },
    },
    frames,
    config: { responsive: true, displayModeBar: false },
  });

  let disposed = false;
  const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
  /** The race, then a tilt into 3D at the end. Replaying flattens first. */
  const race = async (): Promise<void> => {
    await chart.animate(['flat'], {
      ...TILT,
      frame: { duration: 600, redraw: false },
      transition: { duration: 600, easing: 'cubic-in-out' },
    });
    await chart.animate(['w0'], {
      mode: 'immediate',
      frame: { duration: 0, redraw: false },
      transition: { duration: 0 },
    });
    await wait(500);
    if (disposed) return;
    await chart.animate(
      frames.slice(0, weeks.length).map((f) => f.name!),
      RACE,
    );
    await wait(700);
    if (!disposed) await chart.animate(['3d'], TILT);
  };
  const off = chart.on('buttonclicked', ({ button }) => {
    if ((button as { label?: string }).label?.startsWith('▶')) void race().catch(() => undefined);
  });
  // Ready at the first draw: the race then plays on its own (about 15 s).
  const ready = chart.ready.then(() => {
    void race().catch(() => undefined);
  });

  const transcriptHandle = transcript(el, () => [{ label: 'Bar chart race', chart }], {
    refreshMs: 1500,
  });

  return {
    ready,
    renderer: chart.three.renderer,
    dispose() {
      disposed = true;
      off();
      transcriptHandle.dispose();
      chart.destroy();
      el.replaceChildren();
    },
  };
}
