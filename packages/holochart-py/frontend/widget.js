/**
 * The notebook view (anywidget's `render`), shared by every Python host: Jupyter, marimo, Panel,
 * and the Streamlit and Dash components, which drive it through a small model adapter (`host.js`).
 *
 * - A view owns its chart; updates are serialized and coalesce while a render is pending.
 * - NumPy columns arrive as `{ dtype, bdata, shape }` with `bdata` a binary buffer (a DataView
 *   from the widget manager), never as JSON numbers.
 * - Clicks, hovers (when `hover_events` is on), selections and axis ranges go back to Python as
 *   synced traits and as `msg:custom` events, so callbacks fire on every click.
 * - Python's `restyle`, `relayout`, `extend_traces` and `prepend_traces` arrive as custom
 *   messages and are applied to every view of the model.
 */

/** Selections carry at most this many points with their values; indices are always complete. */
const MAX_POINTS = 1000;
/** Fields of a chart point that go to Python, when present. */
const POINT_FIELDS = [
  'x',
  'y',
  'z',
  'lat',
  'lon',
  'label',
  'value',
  'customdata',
  'text',
  'hovertext',
];

/** Per model: its live views, and the figure to start new views from once updates were applied. */
const shared = new WeakMap();

function modelState(model) {
  let state = shared.get(model);
  if (!state) {
    state = { views: new Set(), snapshot: undefined, dirty: false };
    shared.set(model, state);
  }
  return state;
}

/** A binary buffer as the ArrayBuffer `figureFromJSON` accepts (it copies it anyway). */
function arrayBuffer(view) {
  if (view instanceof ArrayBuffer) return view;
  const { buffer, byteOffset, byteLength } = view;
  return byteOffset === 0 && byteLength === buffer.byteLength
    ? buffer
    : buffer.slice(byteOffset, byteOffset + byteLength);
}

/**
 * Replace binary `bdata` (DataView, typed array) with ArrayBuffers, and `{ buffer: i }` references
 * of custom messages with `buffers[i]`. Returns new objects; the model's state is not modified.
 */
export function withBuffers(value, buffers = []) {
  if (Array.isArray(value)) return value.map((item) => withBuffers(item, buffers));
  if (value === null || typeof value !== 'object') return value;
  if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) return value;
  if (typeof value.dtype === 'string') {
    if (typeof value.buffer === 'number' && buffers[value.buffer] !== undefined) {
      const { buffer, ...spec } = value;
      return { ...spec, bdata: arrayBuffer(buffers[buffer]) };
    }
    if (value.bdata !== undefined && typeof value.bdata !== 'string') {
      return { ...value, bdata: arrayBuffer(value.bdata) };
    }
  }
  const out = {};
  for (const key of Object.keys(value)) out[key] = withBuffers(value[key], buffers);
  return out;
}

function jsonValue(value) {
  if (value === undefined) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'bigint') return Number(value);
  if (value instanceof Date) return value.toISOString();
  if (ArrayBuffer.isView(value)) return Array.from(value, jsonValue);
  if (Array.isArray(value)) return value.map(jsonValue);
  if (value !== null && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value)) out[key] = jsonValue(value[key]);
    return out;
  }
  return value;
}

/** A chart point as plain JSON, like Plotly's `clickData.points[i]`. */
export function pointJSON(point) {
  const out = { curveNumber: point.curveNumber, pointNumber: jsonValue(point.pointNumber) };
  if (point.pointNumbers) out.pointNumbers = Array.from(point.pointNumbers);
  for (const key of POINT_FIELDS) if (point[key] !== undefined) out[key] = jsonValue(point[key]);
  return out;
}

/**
 * A selection as `selected_data` (at most MAX_POINTS points, with the total and the box or lasso)
 * and its indices per trace as Int32Arrays, complete however many points were selected.
 */
export function selectionJSON(event) {
  const indices = new Map();
  for (const point of event.points) {
    const numbers = point.pointNumbers ?? [point.pointNumber];
    let list = indices.get(point.curveNumber);
    if (!list) indices.set(point.curveNumber, (list = []));
    for (const n of numbers) if (typeof n === 'number') list.push(n);
  }
  const data = {
    points: event.points.slice(0, MAX_POINTS).map(pointJSON),
    point_count: event.points.length,
  };
  if (event.range) data.range = jsonValue(event.range);
  if (event.lassoPoints) data.lassoPoints = jsonValue(event.lassoPoints);
  const byTrace = {};
  for (const [curve, list] of indices) byTrace[String(curve)] = Int32Array.from(list);
  return { data, indices: byTrace };
}

/** The shown range of every 2D axis, from the solved layout: `{ xaxis: [a, b], … }`. */
export function axisRanges(chart) {
  const layout = chart?.fullLayout;
  const out = {};
  if (!layout) return out;
  for (const key of Object.keys(layout)) {
    if (!/^[xy]axis\d*$/.test(key)) continue;
    const range = layout[key]?.range;
    if (Array.isArray(range) && range.length === 2) out[key] = jsonValue(range);
  }
  return out;
}

function sameRanges(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Apply one Python update message to a chart element. */
async function applyUpdate(holochart, el, message, buffers) {
  const update = withBuffers(message.update ?? {}, buffers);
  // Decode typed-array specs anywhere in the update (figureFromJSON accepts any figure object).
  const decoded = holochart.figureFromJSON({ update }).update;
  switch (message.type) {
    case 'restyle':
      return holochart.restyle(el, decoded, message.traces ?? undefined);
    case 'relayout':
      return holochart.relayout(el, decoded);
    case 'extend':
      return holochart.extendTraces(el, decoded, message.traces, message.maxPoints ?? undefined);
    case 'prepend':
      return holochart.prependTraces(el, decoded, message.traces, message.maxPoints ?? undefined);
    default:
      return undefined;
  }
}

/** A copy of a chart's current input figure, to start later views from. */
function snapshotOf(chart) {
  try {
    return structuredClone({ data: chart.data, layout: chart.layout, frames: chart.frames });
  } catch {
    return undefined;
  }
}

/** Report mode (`holochart.report(fig)`): the engine's own validation issues for the figure. */
function renderIssues(holochart, figure, list, model) {
  const issues = holochart.validate(
    figure.data ?? [],
    figure.layout ?? {},
    holochart.registry.core,
    {
      config: figure.config,
    },
  );
  // plotly.py adds its whole default template; Holochart uses its own look, so those paths are
  // counted, not listed.
  const template = issues.filter((issue) => issue.path.startsWith('layout.template'));
  const rest = issues.filter((issue) => !issue.path.startsWith('layout.template'));
  list.replaceChildren();
  const heading = document.createElement('p');
  heading.textContent =
    rest.length === 0
      ? 'Holochart understands every attribute of this figure.'
      : `${rest.length} attribute${rest.length === 1 ? '' : 's'} Holochart does not draw as Plotly does:`;
  list.append(heading);
  const ul = document.createElement('ul');
  for (const issue of rest.slice(0, 200)) {
    const li = document.createElement('li');
    const code = document.createElement('code');
    code.textContent = issue.path;
    li.append(
      code,
      ` ${issue.message}${issue.suggestion ? ` (did you mean ${issue.suggestion}?)` : ''}`,
    );
    ul.append(li);
  }
  if (rest.length > 0) list.append(ul);
  if (template.length > 0) {
    const note = document.createElement('p');
    note.textContent = `${template.length} template attribute${template.length === 1 ? '' : 's'} ignored (Holochart keeps its own default look).`;
    list.append(note);
  }
  model.set?.(
    'issues',
    rest.map((issue) => ({
      path: issue.path,
      message: issue.message,
      code: issue.code,
      severity: issue.severity,
      ...(issue.suggestion ? { suggestion: issue.suggestion } : {}),
    })),
  );
  model.set?.('ignored_template_attributes', template.length);
  model.save_changes?.();

  const report = model.get('_report');
  if (report?.issue_url && report.fields) {
    list.append(issueLink(report, rest));
  }
}

/**
 * A link to a prefilled "Plotly difference" issue. Opening it sends nothing: GitHub shows the
 * form, and the user reviews and submits it.
 */
export function issueLink(report, issues, userAgent = globalThis.navigator?.userAgent ?? '') {
  const fields = { ...report.fields };
  if (issues.length > 0) {
    const listed = issues
      .slice(0, 40)
      .map((issue) => `- \`${issue.path}\` ${issue.message}`)
      .join('\n');
    fields['holochart-behavior'] = `${listed}\n\n${fields['holochart-behavior'] ?? ''}`;
  }
  if (userAgent) fields.environment = userAgent;
  const p = document.createElement('p');
  const a = document.createElement('a');
  a.href = `${report.issue_url}?${new URLSearchParams(fields)}`;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.textContent = 'Report a difference on GitHub';
  p.append(
    a,
    ' (opens a prefilled issue: the figure without its data arrays, versions and the list above;',
    ' nothing is sent until you submit it).',
  );
  return p;
}

export function createWidget(holochart) {
  return {
    render({ model, el }) {
      const container = document.createElement('div');
      const status = document.createElement('div');
      status.setAttribute('role', 'alert');
      status.hidden = true;
      el.append(container, status);
      const reportMode = model.get('_view') === 'report';
      const issueList = reportMode ? document.createElement('div') : undefined;
      if (issueList) {
        issueList.className = 'holochart-report';
        el.append(issueList);
      }

      const state = modelState(model);
      let disposed = false;
      let pending = false;
      let running = false;
      let mounted = false;
      let chart;
      let unsubscribe = [];
      let ranges = {};
      let hoverFrame = 0;
      let hoverEvent;
      const view = {
        get chart() {
          return chart;
        },
        el: container,
      };
      state.views.add(view);

      function send(event, data) {
        model.send?.({ event, data });
      }

      function publishRanges() {
        if (!chart || disposed) return;
        const next = axisRanges(chart);
        if (sameRanges(next, ranges)) return;
        ranges = next;
        model.set?.('axis_ranges', next);
        model.save_changes?.();
      }

      function flushHover() {
        hoverFrame = 0;
        if (disposed || !hoverEvent) return;
        const data = { points: hoverEvent.points.slice(0, MAX_POINTS).map(pointJSON) };
        hoverEvent = undefined;
        model.set?.('hover_data', data);
        model.save_changes?.();
        send('hover', data);
      }

      function subscribe() {
        for (const off of unsubscribe) off();
        unsubscribe = [];
        if (!chart || typeof chart.on !== 'function' || !model.set) return;
        const on = (type, listener) => unsubscribe.push(chart.on(type, listener));
        on('click', (event) => {
          const data = { points: event.points.map(pointJSON) };
          model.set('click_data', data);
          model.save_changes?.();
          send('click', data);
        });
        on('hover', (event) => {
          if (!model.get('hover_events')) return;
          hoverEvent = event;
          if (!hoverFrame) hoverFrame = requestAnimationFrame(flushHover);
        });
        on('selected', (event) => {
          const { data, indices } = selectionJSON(event);
          model.set('selected_data', data);
          model.set('_selected_indices', indices);
          model.save_changes?.();
          send('selection', data);
        });
        on('deselect', () => {
          model.set('selected_data', null);
          model.set('_selected_indices', {});
          model.save_changes?.();
          send('selection', null);
        });
        on('relayout', (update) => {
          const data = jsonValue(update);
          model.set('relayout_data', data);
          publishRanges();
          model.save_changes?.();
          send('relayout', data);
        });
        on('afterplot', publishRanges);
      }

      function startFigure() {
        // A later view of a model that Python has updated in place starts from a live view's
        // chart, or from the copy kept when the last view closed.
        if (state.dirty) {
          for (const other of state.views) {
            if (other !== view && other.chart && !other.chart.destroyed) {
              const copy = snapshotOf(other.chart);
              if (copy) return copy;
            }
          }
          if (state.snapshot) return state.snapshot;
        }
        return holochart.figureFromJSON(withBuffers(model.get('figure')));
      }

      async function drain() {
        running = true;
        while (pending && !disposed) {
          pending = false;
          const started = performance.now();
          try {
            // figureFromJSON handles Plotly 6+'s {dtype, bdata, shape} NumPy encoding.
            const figure = mounted
              ? holochart.figureFromJSON(withBuffers(model.get('figure')))
              : startFigure();
            const width = model.get('width') ?? figure.layout?.width;
            const height = model.get('height') ?? figure.layout?.height ?? 450;
            container.style.width = width == null ? '100%' : `${width}px`;
            container.style.height = `${height}px`;
            figure.layout = {
              ...figure.layout,
              ...(width == null ? {} : { width }),
              height,
            };
            figure.config = { ...figure.config, ...model.get('config') };
            // Validate before drawing, so a figure that fails to draw is still reported.
            if (issueList) renderIssues(holochart, figure, issueList, model);
            if (mounted) {
              chart = (await holochart.react(container, figure)) ?? chart;
            } else {
              chart = await holochart.newPlot(container, figure);
              mounted = true;
              if (!disposed) subscribe();
            }
            if (!disposed) {
              status.hidden = true;
              status.textContent = '';
              publishRanges();
              // How long decoding and the first frame took, and when it was drawn (epoch ms,
              // for timing a figure from Python's side on the same machine).
              model.set?.('render_info', {
                ms: Math.round((performance.now() - started) * 10) / 10,
                drawn_at: Date.now(),
              });
              model.save_changes?.();
            }
          } catch (error) {
            holochart.purge(container);
            for (const off of unsubscribe) off();
            unsubscribe = [];
            chart = undefined;
            mounted = false;
            if (!disposed) {
              status.textContent = `Holochart: ${error instanceof Error ? error.message : String(error)}`;
              status.hidden = false;
            }
          }
        }
        running = false;
      }

      function update() {
        if (disposed) return;
        pending = true;
        if (!running) void drain();
      }

      function figureChanged() {
        state.dirty = false;
        state.snapshot = undefined;
        update();
      }

      async function onMessage(message, buffers) {
        if (disposed || !message || typeof message.type !== 'string') return;
        state.dirty = true;
        state.snapshot = undefined;
        // Wait for a pending render so the update lands on the chart it was meant for.
        while (running && !disposed) await new Promise((resolve) => setTimeout(resolve, 0));
        if (!mounted || disposed) return;
        try {
          await applyUpdate(holochart, container, message, buffers ?? []);
        } catch (error) {
          status.textContent = `Holochart: ${error instanceof Error ? error.message : String(error)}`;
          status.hidden = false;
        }
      }

      const events = ['change:config', 'change:width', 'change:height'];
      for (const event of events) model.on(event, update);
      model.on('change:figure', figureChanged);
      model.on('msg:custom', onMessage);
      update();

      return () => {
        disposed = true;
        if (hoverFrame) cancelAnimationFrame(hoverFrame);
        for (const off of unsubscribe) off();
        unsubscribe = [];
        state.views.delete(view);
        if (state.dirty && state.views.size === 0 && chart && !chart.destroyed) {
          state.snapshot = snapshotOf(chart);
        }
        for (const event of events) model.off(event, update);
        model.off('change:figure', figureChanged);
        model.off('msg:custom', onMessage);
        holochart.purge(container);
        container.remove();
        status.remove();
        issueList?.remove();
      };
    },
  };
}
