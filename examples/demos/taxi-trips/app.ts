import { createChart, type Chart } from '@mk7s/holochart';
import { transcript } from '../../_lib/transcript.ts';
import type { ExampleHandle, ExampleMeta } from '../../_lib/types.ts';
import { generateTrips, TRIPS, tripsInHours, tripsPerHour, type Trips } from './city.mts';

/**
 * Ten million taxi pickups, panned and filtered live (backlogv3 V3-W5, reason 1: scale).
 *
 * - The map is one `scatter` trace of every pickup with `marker.aggregate: 'auto'` (V3-S1): the
 *   GPU bins the points into a per-pixel count and colours it on a log scale, so ten million
 *   points pan and zoom at full frame rate. Zoom in far enough and it turns back into markers.
 * - The hour filter (the sliders, the bars, or "Play the day") swaps the trace's `x` and `y` for
 *   the trips of those hours with `chart.restyle`. The trips are sorted by hour, so the new
 *   arrays are views into the full ones (`subarray`): nothing is copied or scanned in JavaScript.
 * - The status line reports how long the last filter took to draw.
 *
 * The trips are a seeded simulation (`city.mts`), generated in the browser in about a second.
 */
export const meta: ExampleMeta = {
  title: 'Ten million taxi pickups, panned and filtered live',
  description:
    'A simulated city of 10,000,000 taxi pickups drawn as GPU density, filtered by hour of day as you drag, with a screen-reader transcript.',
  tags: ['demo', 'scatter', 'density', 'performance', 'showcase', 'no-visual-test'],
  size: { width: 960, height: 760 },
};

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const hourLabel = (h: number): string => `${String(h).padStart(2, '0')}:00`;
const fmt = new Intl.NumberFormat('en-US');

export function run(el: HTMLElement): ExampleHandle {
  const doc = el.ownerDocument;
  el.style.cssText += ';display:flex;flex-direction:column;font:13px system-ui,sans-serif;gap:6px';

  const controls = doc.createElement('div');
  controls.style.cssText = 'display:flex;flex-wrap:wrap;gap:12px;align-items:center';
  const slider = (label: string, value: number): HTMLInputElement => {
    const wrap = doc.createElement('label');
    wrap.style.cssText = 'display:flex;gap:6px;align-items:center';
    wrap.className = 'hc-control';
    const input = doc.createElement('input');
    input.type = 'range';
    input.min = '0';
    input.max = '23';
    input.step = '1';
    input.value = String(value);
    const out = doc.createElement('output');
    out.style.minWidth = '3.2em';
    out.textContent = hourLabel(value);
    input.addEventListener('input', () => (out.textContent = hourLabel(+input.value)));
    wrap.append(label, input, out);
    controls.appendChild(wrap);
    return input;
  };
  const from = slider('From', 0);
  const to = slider('To', 23);
  const play = doc.createElement('button');
  play.type = 'button';
  play.textContent = 'Play the day';
  const all = doc.createElement('button');
  all.type = 'button';
  all.textContent = 'All hours';
  play.className = all.className = 'hc-control';
  controls.append(play, all);
  const status = doc.createElement('p');
  status.style.margin = '0';
  status.setAttribute('role', 'status');
  status.textContent = `Generating ${fmt.format(TRIPS)} trips in your browser…`;

  const mapEl = doc.createElement('div');
  mapEl.style.cssText = 'flex:1;min-height:360px';
  const hoursEl = doc.createElement('div');
  hoursEl.style.cssText = 'height:170px;flex:none';
  el.append(controls, status, mapEl, hoursEl);

  let disposed = false;
  let map: Chart | undefined;
  let hours: Chart | undefined;
  let trips: Trips | undefined;
  let counts: number[] = [];
  let playing: ReturnType<typeof setInterval> | undefined;
  /** The filter being drawn, and one waiting behind it (only the latest is kept). */
  let drawing = false;
  let queued: [number, number] | undefined;

  const inRange = (h: number, a: number, b: number): boolean =>
    a <= b ? h >= a && h <= b : h >= a || h <= b;

  const filter = async (a: number, b: number): Promise<void> => {
    if (!map || !hours || !trips) return;
    if (drawing) {
      queued = [a, b];
      return;
    }
    drawing = true;
    const t0 = performance.now();
    const { x, y } = tripsInHours(trips, a, b);
    await map.restyle({ x: [x], y: [y], name: `${hourLabel(a)}–${hourLabel(b)}` }, [0]);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const ms = performance.now() - t0;
    void hours.restyle(
      { 'marker.color': [HOURS.map((h) => (inRange(h, a, b) ? '#f5b52e' : '#3b4252'))] },
      [0],
    );
    status.textContent =
      `${fmt.format(x.length)} of ${fmt.format(TRIPS)} trips, ` +
      (a === 0 && b === 23 ? 'all hours' : `picked up ${hourLabel(a)}–${hourLabel((b + 1) % 24)}`) +
      ` · filtered and drawn in ${Math.round(ms)} ms`;
    drawing = false;
    if (queued && !disposed) {
      const next = queued;
      queued = undefined;
      void filter(...next);
    }
  };

  const fromSliders = (): void => void filter(+from.value, +to.value);
  from.addEventListener('input', fromSliders);
  to.addEventListener('input', fromSliders);
  const setRange = (a: number, b: number): void => {
    from.value = String(a);
    to.value = String(b);
    from.dispatchEvent(new Event('input'));
    to.dispatchEvent(new Event('input'));
  };
  const stop = (): void => {
    if (playing !== undefined) clearInterval(playing);
    playing = undefined;
    play.textContent = 'Play the day';
  };
  play.addEventListener('click', () => {
    if (playing !== undefined) return stop();
    play.textContent = 'Stop';
    let h = 0;
    setRange(0, 1);
    playing = setInterval(() => {
      h = (h + 1) % 24;
      setRange(h, (h + 1) % 24);
    }, 450);
  });
  all.addEventListener('click', () => {
    stop();
    setRange(0, 23);
  });

  const transcriptHandle = transcript(el, () => [
    ...(map ? [{ label: 'Pickup map', chart: map }] : []),
    ...(hours ? [{ label: 'Trips by hour', chart: hours }] : []),
  ]);

  const ready = (async () => {
    // One hour per task, so the page stays responsive while ten million trips are made.
    trips = await generateTrips(TRIPS, (h) => {
      status.textContent = `Generating ${fmt.format(TRIPS)} trips in your browser… ${Math.round(((h + 1) / 24) * 100)}%`;
      return new Promise((resolve) => setTimeout(resolve, 0));
    });
    if (disposed) return;
    counts = tripsPerHour(trips);
    const t0 = performance.now();
    map = createChart(mapEl, {
      data: [
        {
          type: 'scatter',
          mode: 'markers',
          name: 'All hours',
          x: trips.x,
          y: trips.y,
          marker: { aggregate: 'auto', colorscale: 'Inferno', color: '#f5b52e', size: 3 },
          hovertemplate: 'Pickup at (%{x:.2f} km, %{y:.2f} km)<extra></extra>',
        },
      ],
      layout: {
        title: { text: `${fmt.format(TRIPS)} taxi pickups in a simulated city` },
        margin: { l: 56, r: 16, t: 40, b: 40 },
        xaxis: { title: { text: 'km east of midtown' }, range: [-9, 14], zeroline: false },
        yaxis: { title: { text: 'km north' }, range: [-12, 12], scaleanchor: 'x', zeroline: false },
        dragmode: 'pan',
        meta: {
          description:
            'Map of 10 million simulated taxi pickups, drawn as density: brighter means more pickups.',
        },
      },
      config: { responsive: true, scrollZoom: true },
    });
    hours = createChart(hoursEl, {
      data: [
        {
          type: 'bar',
          name: 'Trips',
          x: HOURS,
          y: counts,
          marker: { color: HOURS.map(() => '#f5b52e') },
          hovertemplate: '%{x}:00 · %{y:,} trips<extra></extra>',
        },
      ],
      layout: {
        title: {
          text: 'Trips by pickup hour (click a bar, or drag across bars)',
          font: { size: 12 },
        },
        margin: { l: 56, r: 16, t: 28, b: 30 },
        xaxis: { title: { text: '' }, dtick: 2, range: [-0.5, 23.5], fixedrange: true },
        yaxis: { fixedrange: true, tickformat: '.2s' },
        dragmode: 'select',
        selectdirection: 'h',
        showlegend: false,
      },
      config: { responsive: true, displayModeBar: false },
    });
    hours.on('click', ({ points }) => {
      const h = Number(points[0]?.x);
      if (Number.isInteger(h)) {
        stop();
        setRange(h, h);
      }
    });
    hours.on('selected', ({ range }) => {
      const r = range?.['x'];
      if (!r) return;
      const a = Math.max(0, Math.ceil(Number(r[0]) - 0.5));
      const b = Math.min(23, Math.floor(Number(r[1]) + 0.5));
      if (a <= b) {
        stop();
        setRange(a, b);
      }
    });
    await Promise.all([map.ready, hours.ready]);
    status.textContent =
      `${fmt.format(TRIPS)} of ${fmt.format(TRIPS)} trips, all hours · first draw ${Math.round(performance.now() - t0)} ms.` +
      ' Drag to pan, scroll to zoom; filter by hour below.';
  })();

  return {
    ready,
    get renderer() {
      return map?.three.renderer;
    },
    dispose() {
      disposed = true;
      stop();
      transcriptHandle.dispose();
      map?.destroy();
      hours?.destroy();
      el.replaceChildren();
    },
  };
}
