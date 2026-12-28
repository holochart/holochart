/* global widgetTemplate, readHostTheme, watchHostTheme, streamlitTraceColors, loadAddons, installedTemplate */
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
 *   messages and are applied to every view of the model. They wait while no view has drawn the
 *   figure, and those sent before this script ran are recovered (`listen`).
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

/** The in-place updates Python sends as custom messages. */
const UPDATES = new Set(['restyle', 'relayout', 'extend', 'prepend']);

/** What the views of one model share. */
function newState() {
  return {
    views: new Set(),
    /** Whether Python has updated the figure in place. */
    dirty: false,
    /** The updated figure, kept when the last view that shows it closed. */
    snapshot: undefined,
    /** Updates that `snapshot`, or else the model's figure, lacks while no view has drawn it. */
    waiting: [],
    /** The number of the last numbered update received, and later ones that arrived before it. */
    seen: 0,
    early: new Map(),
    /** Stops listening. `stopWithViews` is set where no `initialize` hook does it. */
    stop: undefined,
    stopWithViews: undefined,
  };
}

/** State by model, for hosts that call `render` on the default export itself (Streamlit, Dash). */
const shared = new WeakMap();

function modelState(model) {
  let state = shared.get(model);
  if (!state) shared.set(model, (state = newState()));
  return state;
}

/**
 * Receive a model's messages for all of its views, before the first one too.
 *
 * A custom message is lost when nothing listens yet. So until Python hears `listening`, it numbers
 * its updates, keeps them, and syncs the first ones as the `_updates` trait, which a script that
 * starts later can read even while the kernel is busy. Its answer is the updates after `seen`, then
 * `resume`. An update that arrives after a gap waits for the trait or that answer to fill it.
 */
function listen(model, state) {
  function deliver(update) {
    state.dirty = true;
    if ([...state.views].some((view) => view.current)) state.snapshot = undefined;
    else state.waiting.push(update);
    for (const view of state.views) view.receive(update);
  }

  function deliverEarly() {
    for (let next; (next = state.early.get(state.seen + 1));) {
      state.early.delete(++state.seen);
      deliver(next);
    }
  }

  function receive(message, buffers) {
    const { seq } = message;
    if (seq === undefined) return deliver({ message, buffers });
    if (seq <= state.seen) return;
    state.early.set(seq, { message, buffers });
    deliverEarly();
  }

  function resume() {
    for (const seq of [...state.early.keys()].sort((a, b) => a - b)) {
      const update = state.early.get(seq);
      state.early.delete(seq);
      state.seen = seq;
      deliver(update);
    }
  }

  function readSynced() {
    const { after, list } = model.get('_updates') ?? {};
    if (!list) return;
    state.seen = Math.max(state.seen, after);
    for (const { buffers, ...message } of list) receive(message, buffers);
  }

  function figureChanged() {
    state.dirty = false;
    state.snapshot = undefined;
    state.waiting = [];
    state.early.clear();
  }

  function onMessage(message, buffers) {
    if (UPDATES.has(message?.type)) receive(message, buffers);
    else if (message?.type === 'resume') resume();
    else if (message?.type === 'describe' && Number.isSafeInteger(message.request_id)) {
      // One view answers: the first with a chart, or else the first.
      const views = [...state.views];
      const primary = views.find(({ chart }) => chart && !chart.destroyed) ?? views[0];
      void primary?.describe(message.request_id);
    }
  }

  model.on('change:figure', figureChanged);
  model.on('change:_updates', readSynced);
  model.on('msg:custom', onMessage);
  state.stop = () => {
    model.off('change:figure', figureChanged);
    model.off('change:_updates', readSynced);
    model.off('msg:custom', onMessage);
    state.stop = undefined;
  };
  if (model.get('_updates')) {
    readSynced();
    model.send({ event: 'listening', data: { seen: state.seen } });
  }
}

/** A binary buffer as the ArrayBuffer `figureFromJSON` accepts for general Plotly specs. */
function arrayBuffer(view) {
  if (view instanceof ArrayBuffer) return view;
  const { buffer, byteOffset, byteLength } = view;
  return byteOffset === 0 && byteLength === buffer.byteLength
    ? buffer
    : buffer.slice(byteOffset, byteOffset + byteLength);
}

const littleEndian = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;
const nativeTypes = {
  f8: Float64Array,
  f4: Float32Array,
  i4: Int32Array,
  u4: Uint32Array,
  i2: Int16Array,
  u2: Uint16Array,
  i1: Int8Array,
  u1: Uint8Array,
};

/** Python's one-dimensional little-endian numeric buffers can be used directly by the chart. */
function binaryColumn(spec, data) {
  if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) {
    const bytes = data instanceof ArrayBuffer ? new Uint8Array(data) : data;
    const ctor = Object.hasOwn(nativeTypes, spec.dtype) ? nativeTypes[spec.dtype] : undefined;
    const size = ctor?.BYTES_PER_ELEMENT;
    if (littleEndian && spec.shape === undefined && size && bytes.byteLength % size === 0) {
      if (bytes.byteOffset % size === 0) {
        return new ctor(bytes.buffer, bytes.byteOffset, bytes.byteLength / size);
      }
      return new ctor(arrayBuffer(bytes)); // This host delivered a misaligned view.
    }
    return { ...spec, bdata: arrayBuffer(bytes) };
  }
  return { ...spec, bdata: data };
}

/**
 * Resolve binary `bdata` and `{ buffer: i }` references to data arrays when possible, otherwise
 * supply `figureFromJSON` an ArrayBuffer. The model's state is not modified.
 */
export function withBuffers(value, buffers = []) {
  if (Array.isArray(value)) return value.map((item) => withBuffers(item, buffers));
  if (value === null || typeof value !== 'object') return value;
  if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) return value;
  if (typeof value.dtype === 'string') {
    if (typeof value.buffer === 'number' && buffers[value.buffer] !== undefined) {
      const { buffer, ...spec } = value;
      return binaryColumn(spec, buffers[buffer]);
    }
    if (value.bdata !== undefined && typeof value.bdata !== 'string') {
      return binaryColumn(value, value.bdata);
    }
  }
  return Object.fromEntries(
    Object.keys(value).map((key) => [key, withBuffers(value[key], buffers)]),
  );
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
    return structuredClone({
      data: chart.data,
      layout: chart.layout,
      frames: chart.frames,
      config: chart.config,
    });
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

/**
 * The module's default export: a function that anywidget and marimo call once per model, for hooks
 * that share that model's state. (They pass a new `model` object to every hook, so it can't be
 * the key.) Hosts with a model of their own call its `render`.
 */
export function createWidget(holochart) {
  const perModel = () => {
    const state = newState();
    return {
      initialize({ model }) {
        // Panel's model has no messages from Python.
        if (!model.get('_updates')) return undefined;
        listen(model, state);
        return () => state.stop?.();
      },
      render: ({ model, el }) => renderView(holochart, state, model, el),
    };
  };
  perModel.render = ({ model, el }) => renderView(holochart, modelState(model), model, el);
  return perModel;
}

function renderView(holochart, state, model, el) {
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

  let disposed = false;
  let pending = false;
  let running = false;
  let mounted = false;
  /** Whether updates wait for an add-on. */
  let loading = false;
  let chart;
  let lastUpdate = Promise.resolve();
  /** Counts replacements of the figure: an update sent before one is not for the new figure. */
  let figureVersion = 0;
  /** The version the chart shows. While they differ, the chart is still the old figure's. */
  let drawnVersion = -1;
  /** The size last given to the chart from the model or the default, not by the figure. */
  let imposed = {};
  let themePending = false;
  let authorTemplate;
  let traceColorSlots = [];
  let themeKey;
  let changingTheme = false;
  function resolveTheme() {
    const streamlit = model.get('streamlit_theme');
    const theme = widgetTemplate(
      holochart,
      authorTemplate,
      model.get('theme') ?? 'default',
      readHostTheme(el, streamlit, model.get('panel_mode')),
      streamlit,
      model.get('streamlit_palettes'),
    );
    return { ...theme, template: installedTemplate(holochart, theme.template) };
  }
  const unwatchTheme = watchHostTheme(el, updateTheme);
  let unsubscribe = [];
  let ranges = {};
  let hoverFrame = 0;
  let hoverEvent;
  /** Updates for the chart being drawn, or for the one shown while it is redrawn. */
  let queue = [];
  const view = {
    get chart() {
      return chart;
    },
    get queue() {
      return queue;
    },
    /** Whether the chart shows the model's latest figure, with or without updates. */
    get current() {
      return mounted && !!chart && !chart.destroyed && drawnVersion === figureVersion;
    },
    receive(update) {
      queue.push(update);
      if (!running) applyQueue();
    },
    describe: publishDescription,
  };
  state.views.add(view);
  // Without an `initialize` hook, the first view starts listening and the last one stops.
  if (!state.stop) {
    listen(model, state);
    state.stopWithViews = state.stop;
  }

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
      if (changingTheme) return;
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
    // chart, or from the copy kept when the last one closed.
    if (state.dirty) {
      for (const other of state.views) {
        if (other !== view && other.current) {
          const copy = snapshotOf(other.chart);
          if (copy) {
            queue = [...other.queue];
            return copy;
          }
        }
      }
      queue = [...state.waiting];
      if (state.snapshot) return { ...state.snapshot };
    }
    return holochart.figureFromJSON(withBuffers(model.get('figure')));
  }

  /** The figure to redraw a mounted chart from, keeping Python's in-place updates. */
  function currentFigure() {
    const copy = state.dirty && view.current ? snapshotOf(chart) : undefined;
    if (!copy) return holochart.figureFromJSON(withBuffers(model.get('figure')));
    // The config is merged again below, from the figure's own and the model's.
    copy.config = model.get('figure')?.config;
    copy.layout = { ...copy.layout };
    const authored = model.get('figure')?.layout ?? {};
    for (const key of ['width', 'height']) {
      if (copy.layout[key] !== imposed[key]) continue; // changed by a relayout
      if (authored[key] === undefined) delete copy.layout[key];
      else copy.layout[key] = authored[key];
    }
    return copy;
  }

  async function drain() {
    running = true;
    while ((pending || themePending) && !disposed) {
      const themeOnly = !pending && mounted;
      pending = false;
      themePending = false;
      const started = performance.now();
      try {
        if (themeOnly) {
          const { template, colors } = resolveTheme();
          const key = JSON.stringify([template, colors]);
          if (themeKey !== key) {
            changingTheme = true;
            try {
              // Update the mounted chart. Do not re-decode binary arrays, overwrite live
              // traces, rerun Streamlit, or reset the user's range.
              const work = [
                chart.relayout({
                  template:
                    template === null || template === false
                      ? 'none'
                      : (template ?? holochart.registry.core.defaultTemplate ?? 'none'),
                }),
              ];
              for (const slot of traceColorSlots) {
                const value = colors?.[slot.slot] ?? slot.value;
                if (value === slot.value) continue;
                const current = slot.path
                  .split('.')
                  .reduce((v, k) => v?.[k], chart.data[slot.index]);
                if (current !== slot.value) continue; // an explicit edit wins
                work.push(chart.restyle({ [slot.path]: value }, [slot.index]));
                slot.value = value;
              }
              await Promise.all(work);
              themeKey = key;
            } finally {
              changingTheme = false;
            }
          }
          continue;
        }
        const addons = loadAddons(holochart, model.get('figure'), model.get('_addons'));
        if (addons) await addons;
        if (disposed) break;
        // figureFromJSON handles Plotly 6+'s {dtype, bdata, shape} NumPy encoding.
        const version = figureVersion;
        const figure = mounted ? currentFigure() : startFigure();
        const width = model.get('width') ?? figure.layout?.width;
        const height = model.get('height') ?? figure.layout?.height ?? 450;
        container.style.width = width == null ? '100%' : `${width}px`;
        container.style.height = `${height}px`;
        figure.layout = {
          ...figure.layout,
          ...(width == null ? {} : { width }),
          height,
        };
        imposed = { width: figure.layout.width, height };
        figure.config = { shareable: true, ...figure.config, ...model.get('config') };
        // Validate the author's figure before imposing the host's template.
        if (issueList) renderIssues(holochart, figure, issueList, model);
        authorTemplate = model.get('figure')?.layout?.template;
        const { template, colors } = resolveTheme();
        themeKey = JSON.stringify([template, colors]);
        figure.layout.template = template;
        traceColorSlots = [];
        if (colors) {
          const { traces, slots } = streamlitTraceColors(figure.data, colors);
          figure.data = traces;
          traceColorSlots = slots;
        }
        if (mounted) {
          chart = (await holochart.react(container, figure)) ?? chart;
        } else {
          chart = await holochart.newPlot(container, figure);
          mounted = true;
          if (!disposed) subscribe();
        }
        drawnVersion = version;
        if (view.current && !disposed) {
          applyQueue();
          state.snapshot = undefined;
          state.waiting = [];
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
        showError(error);
      }
    }
    running = false;
    applyQueue();
  }

  /** Apply the updates that arrived during a draw. They stay queued while there is no chart. */
  function applyQueue() {
    if (disposed || !view.current || loading) return;
    // An update can bring in a trace type of an add-on, which Python has synced before it.
    const addons = queue.length > 0 && loadAddons(holochart, undefined, model.get('_addons'));
    if (addons) {
      loading = true;
      void addons.catch(showError).then(() => {
        loading = false;
        // The template can style the new chart type. Then the queue is applied.
        if (mounted) updateTheme();
        else applyQueue();
      });
      return;
    }
    const updates = queue;
    queue = [];
    for (const { message, buffers } of updates) void apply(message, buffers);
  }

  async function apply(message, buffers) {
    try {
      const update = applyUpdate(holochart, container, message, buffers ?? []);
      lastUpdate = update.catch(() => undefined);
      await update;
      status.hidden = true;
      status.textContent = '';
    } catch (error) {
      showError(error);
    }
  }

  function showError(error) {
    if (disposed) return;
    status.textContent = `Holochart: ${error instanceof Error ? error.message : String(error)}`;
    status.hidden = false;
  }

  function update() {
    if (disposed) return;
    pending = true;
    if (!running) void drain();
  }

  function updateTheme() {
    if (disposed) return;
    themePending = true;
    if (!running) void drain();
  }

  function figureChanged() {
    queue = [];
    figureVersion++;
    update();
  }

  async function publishDescription(requestId) {
    // Describe the chart with the updates sent before this request.
    while ((running || loading) && !disposed)
      await new Promise((resolve) => setTimeout(resolve, 0));
    try {
      await lastUpdate;
      if (disposed) return;
      const [description, insights] = await Promise.all([chart?.describe(), chart?.insights()]);
      if (!description) throw new Error('The Holochart view has not drawn a chart.');
      const value = jsonValue({
        ...description,
        tables: description.tables.map(({ row: _row, ...table }) => table),
        insights,
      });
      if (!disposed) send('description', { request_id: requestId, value });
    } catch (error) {
      if (!disposed)
        send('description', {
          request_id: requestId,
          error: error instanceof Error ? error.message : String(error),
        });
    }
  }

  const events = ['change:config', 'change:width', 'change:height'];
  for (const event of events) model.on(event, update);
  const themeEvents = [
    'change:theme',
    'change:streamlit_theme',
    'change:streamlit_palettes',
    'change:panel_mode',
  ];
  for (const event of themeEvents) model.on(event, updateTheme);
  model.on('change:figure', figureChanged);
  update();

  return () => {
    disposed = true;
    if (hoverFrame) cancelAnimationFrame(hoverFrame);
    for (const off of unsubscribe) off();
    unsubscribe = [];
    state.views.delete(view);
    // Views that are left may close before they have drawn anything to copy.
    if (state.dirty && view.current && ![...state.views].some((other) => other.current)) {
      state.snapshot = snapshotOf(chart);
      state.waiting = queue;
    }
    unwatchTheme();
    for (const event of events) model.off(event, update);
    for (const event of themeEvents) model.off(event, updateTheme);
    model.off('change:figure', figureChanged);
    if (state.views.size === 0) state.stopWithViews?.();
    holochart.purge(container);
    container.remove();
    status.remove();
    issueList?.remove();
  };
}
