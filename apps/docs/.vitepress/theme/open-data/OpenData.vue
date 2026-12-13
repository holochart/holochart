<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { withBase } from 'vitepress';
import type { Chart, FigureInput } from '@mk7s/holochart';
import packageInfo from '@mk7s/holochart/package.json';
import { aggregateFile, fileFromUrl, openFile } from './read.ts';
import type { AggregateResult } from './aggregate.ts';
import { cacheOpenPage } from './offline.ts';
import { aggregateFigure, planAggregate, rowsIncluded } from './aggregate-figure.ts';
import { type Kind, type OpenTable } from './model.ts';
import {
  chartInput,
  OPTIONAL,
  slotAllows,
  SLOTS,
  suggest,
  type Axes,
  type ChartKind,
  type Slot,
} from './suggest.ts';
import { figureFor } from './chart.ts';
import { pastedTable } from './paste.ts';
import { aggregateJavaScript, aggregatePython, embedCode, javascript, python } from './outputs.ts';
import OpenPlot from './OpenPlot.vue';
import { copySlideWithFeedback, type SlideLook } from '../slide-clipboard.ts';
import SlideExportOptions from '../components/SlideExportOptions.vue';

const table = shallowRef<OpenTable>();
const sourceFile = shallowRef<File>();
const fullScope = ref(true);
const measure = ref<'total' | 'count'>('total');
const summary = shallowRef<AggregateResult>();
const aggregateStatus = ref('');
const aggregateError = ref('');
const source = ref('');
const status = ref('Choose a file or paste a table to get started.');
const error = ref('');
const feedback = ref('');
const copyingSlide = ref(false);
const slidePngRetry = ref(false);
const exportLook = ref<SlideLook>({});
const pasted = ref('');
const url = ref('');
const urlName = ref('');
const remoteOpen = ref(false);
const typeOverrides = shallowRef<Record<string, Kind>>({});
const selected = ref<ChartKind>();
const axes = shallowRef<Axes>({});
const current = shallowRef<{ chart: Chart; el: HTMLElement }>();
const resultText = ref('');
const timings = ref<number>();
const suggestionMs = ref<number>();
let started = 0;
let request: AbortController | undefined;

const columns = computed(
  () =>
    table.value?.columns.map((column) => ({
      ...column,
      kind: typeOverrides.value[column.id] ?? column.kind,
    })) ?? [],
);
const choices = computed(() => (table.value ? suggest(columns.value, table.value.rowCount) : []));
const recipe = computed(() => choices.value.find((value) => value.kind === selected.value));
const active = computed(() => (recipe.value ? { ...recipe.value, axes: axes.value } : undefined));
const fullPlan = computed(() =>
  table.value && active.value
    ? planAggregate(table.value, active.value, typeOverrides.value)
    : undefined,
);
const usesFull = computed(() => fullScope.value && fullPlan.value !== undefined);
const totalsAvailable = computed(
  () => fullPlan.value?.kind === 'category' && fullPlan.value.y !== undefined,
);
const shownMeasure = computed(() => (totalsAvailable.value ? measure.value : 'count'));
const contributing = computed(() =>
  summary.value && fullPlan.value
    ? rowsIncluded(summary.value, fullPlan.value, shownMeasure.value)
    : undefined,
);
const input = computed(() =>
  table.value && active.value && !usesFull.value
    ? chartInput(table.value, columns.value, active.value)
    : undefined,
);
const plotted = computed<{ figure?: FigureInput; error?: string }>(() => {
  try {
    if (usesFull.value) {
      const plan = fullPlan.value;
      const result = summary.value;
      if (!plan || !result || result.kind !== plan.kind) return {};
      const labels = [
        columns.value[plan.x]?.label ?? 'X',
        'y' in plan && plan.y !== undefined ? (columns.value[plan.y]?.label ?? 'Y') : 'Y',
      ] as const;
      return { figure: aggregateFigure(result, labels, shownMeasure.value) };
    }
    return input.value && active.value ? { figure: figureFor(input.value, active.value) } : {};
  } catch (cause) {
    return { error: String(cause instanceof Error ? cause.message : cause) };
  }
});
const thumbnails = computed(() => {
  const dataset = table.value;
  if (!dataset) return [];
  return choices.value.slice(0, 4).map((choice) => {
    try {
      return {
        ...choice,
        preview: figureFor(chartInput(dataset, columns.value, choice, 300), choice),
      };
    } catch {
      return { ...choice, preview: undefined };
    }
  });
});
const SLOT_LABEL: Record<Slot, string> = {
  x: 'X',
  y: 'Y',
  z: 'Z',
  lat: 'Latitude',
  lon: 'Longitude',
  group: 'Group',
  detail: 'Nested group',
  value: 'Size',
  color: 'Color',
  facetCol: 'Facet',
};
const count = (n: number) => n.toLocaleString('en-US');

function choose(kind: ChartKind) {
  const choice = choices.value.find((r) => r.kind === kind);
  selected.value = choice?.kind;
  axes.value = { ...choice?.axes };
}

watch(
  choices,
  (list) => {
    if (list.length)
      choose(list.find((option) => option.kind === selected.value)?.kind ?? list[0]!.kind);
    else {
      selected.value = undefined;
      axes.value = {};
    }
  },
  { flush: 'sync' },
);
watch(plotted, () => {
  current.value = undefined;
  resultText.value = '';
  feedback.value = '';
});
watch(
  [sourceFile, () => (usesFull.value ? JSON.stringify(fullPlan.value) : '')],
  ([file, key], _, clean) => {
    summary.value = undefined;
    aggregateStatus.value = '';
    aggregateError.value = '';
    const plan = fullPlan.value;
    if (!file || !key || !plan) return;
    const controller = new AbortController();
    clean(() => controller.abort());
    aggregateStatus.value = 'Aggregating the full file…';
    void aggregateFile(
      file,
      plan,
      controller.signal,
      (rows) => {
        if (!controller.signal.aborted)
          aggregateStatus.value = `Aggregating the full file · ${count(rows)} rows read…`;
      },
      new URL(withBase('/open-data-assets/'), location.origin),
    ).then(
      (result) => {
        if (controller.signal.aborted) return;
        if (result.rowCount !== table.value?.rowCount) {
          aggregateStatus.value = '';
          aggregateError.value =
            'The file changed while it was open. Reopen it to calculate totals.';
          return;
        }
        summary.value = result;
        aggregateStatus.value = '';
      },
      (cause: unknown) => {
        if (controller.signal.aborted) return;
        aggregateStatus.value = '';
        aggregateError.value = message(cause);
      },
    );
  },
);
onMounted(() => void cacheOpenPage());
onBeforeUnmount(() => request?.abort());

function message(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

async function load(file: (signal: AbortSignal) => Promise<File>) {
  request?.abort();
  const attempt = (request = new AbortController());
  started = performance.now();
  sourceFile.value = undefined;
  fullScope.value = true;
  measure.value = 'total';
  table.value = undefined;
  selected.value = undefined;
  current.value = undefined;
  timings.value = undefined;
  suggestionMs.value = undefined;
  error.value = '';
  feedback.value = '';
  resultText.value = '';
  status.value = 'Opening data…';
  try {
    const resolved = await file(attempt.signal);
    attempt.signal.throwIfAborted();
    const result = await openFile(
      resolved,
      attempt.signal,
      (rows) => {
        if (request === attempt) status.value = `Read ${count(rows)} rows…`;
      },
      new URL(withBase('/open-data-assets/'), location.origin),
    );
    if (request !== attempt) return;
    source.value = resolved.name;
    typeOverrides.value = {};
    table.value = result;
    sourceFile.value = resolved;
    status.value = `Opened ${resolved.name} · ${count(result.rowCount)} rows`;
    await nextTick();
    if (request === attempt && choices.value.length)
      suggestionMs.value = performance.now() - started;
  } catch (cause) {
    if (request !== attempt) return;
    status.value = '';
    error.value = message(cause);
  } finally {
    if (request === attempt) request = undefined;
  }
}

function local(file: File | undefined) {
  if (file) void load(async () => file);
}

function setType(id: string, value: string) {
  if (value === 'numeric' || value === 'date' || value === 'categorical') {
    typeOverrides.value = { ...typeOverrides.value, [id]: value };
  }
}

function fromPaste(text: string) {
  if (!text.trim()) return;
  pasted.value = text;
  local(new File([text], 'Pasted cells.tsv'));
}

function paste(event: ClipboardEvent) {
  const data = event.clipboardData;
  if (!data) return;
  const value = pastedTable(data.getData('text/plain'), data.getData('text/html'), document);
  if (!value.trim()) return;
  event.preventDefault();
  fromPaste(value);
}

function setPlot(chart: Chart, el: HTMLElement) {
  current.value = { chart, el };
  timings.value ??= performance.now() - started;
}

async function output(kind: 'json' | 'javascript' | 'python' | 'link' | 'embed') {
  const plottedNow = current.value;
  const snapshot = input.value;
  const chosen = active.value;
  const asAggregate = usesFull.value;
  if (!plottedNow || !chosen || (!snapshot && !asAggregate)) return;
  resultText.value = '';
  feedback.value = '';
  try {
    const hc = await import('@mk7s/holochart');
    if (plottedNow !== current.value) return;
    let value: string;
    if (kind === 'json') value = JSON.stringify(hc.chartToJSON(plottedNow.chart), null, 2);
    else if (kind === 'javascript')
      value = snapshot
        ? javascript(snapshot, chosen)
        : aggregateJavaScript(hc.chartToJSON(plottedNow.chart));
    else if (kind === 'python')
      value = snapshot
        ? python(snapshot, chosen)
        : aggregatePython(hc.chartToJSON(plottedNow.chart));
    else {
      const { chartToSharePayload, createShareLink } = await import('@mk7s/holochart/share');
      const payload = chartToSharePayload(plottedNow.chart, { holochart: packageInfo.version });
      const share = await createShareLink(payload, new URL(withBase('/v/'), location.origin));
      if (plottedNow !== current.value) return;
      if (share.kind === 'too-large') {
        feedback.value =
          'This chart is too large for a private link. Copy its code or download an image.';
        return;
      }
      value = kind === 'embed' ? embedCode(share.url) : share.url;
    }
    resultText.value = value;
    try {
      await navigator.clipboard.writeText(value);
      feedback.value =
        kind === 'link' || kind === 'embed'
          ? 'Copied. Anyone with the link or embed can read the displayed chart data.'
          : 'Copied to clipboard.';
    } catch {
      feedback.value = 'Select and copy the text below.';
    }
  } catch (cause) {
    feedback.value = message(cause);
  }
}

async function exportImage(format: 'png' | 'svg' | 'pptx') {
  const plot = current.value;
  if (!plot) return;
  try {
    const hc = await import('@mk7s/holochart');
    if (current.value === plot)
      await hc.downloadImage(plot.el, { ...exportLook.value, format, filename: 'holochart' });
  } catch (cause) {
    feedback.value = message(cause);
  }
}

async function copyImage(pngOnly = false) {
  const plot = current.value;
  if (!plot || copyingSlide.value) return;
  const doc = plot.el.ownerDocument;
  copyingSlide.value = true;
  slidePngRetry.value = false;
  feedback.value = 'Preparing slide images…';
  const copied = await copySlideWithFeedback(
    doc,
    (options) => plot.chart.toImage(options),
    pngOnly,
    exportLook.value,
  );
  feedback.value = copied.message;
  slidePngRetry.value = copied.retry;
  copyingSlide.value = false;
}
</script>

<template>
  <main class="open-data">
    <header>
      <a class="back-link" :href="withBase('/')">← Holochart</a>
      <p class="eyebrow">Data to chart</p>
      <h1>Open data</h1>
      <p>
        Start with a file or a range of spreadsheet cells. Holochart reads your data in this browser
        and suggests charts. Nothing is uploaded.
      </p>
    </header>
    <section class="inputs" aria-label="Add data">
      <div class="drop-zone" @dragover.prevent @drop.prevent="local($event.dataTransfer?.files[0])">
        <label for="open-file"><strong>Drop a data file</strong> or choose one</label>
        <input
          id="open-file"
          type="file"
          accept=".csv,.tsv,.json,.parquet,.arrow,.ipc,.feather,.xlsx,.xls,.numbers"
          @change="
            local(($event.target as HTMLInputElement).files?.[0]);
            ($event.target as HTMLInputElement).value = '';
          "
        />
        <span>CSV, TSV, JSON records, Parquet and Arrow IPC</span>
        <span>Open each file type online once to use it after an offline reload.</span>
      </div>
      <form class="paste-zone" @submit.prevent="fromPaste(pasted)">
        <label for="open-paste"><strong>Paste spreadsheet cells</strong></label>
        <textarea
          id="open-paste"
          v-model="pasted"
          rows="3"
          placeholder="Include the header row"
          @paste="paste"
        ></textarea>
        <button type="submit" :disabled="!pasted.trim()">Chart pasted cells</button>
      </form>
    </section>
    <details @toggle="remoteOpen = ($event.target as HTMLDetailsElement).open">
      <summary>Open a file URL</summary>
      <form class="url-row" @submit.prevent="load((signal) => fileFromUrl(url, signal, urlName))">
        <label
          >File URL
          <input
            v-model="url"
            type="url"
            placeholder="https://example.com/data.csv"
            :required="remoteOpen"
        /></label>
        <label>File name hint <input v-model="urlName" placeholder="data.csv (optional)" /></label>
        <button type="submit">Open URL</button>
      </form>
      <small
        >The file host must allow cross-origin reads. The browser contacts that host only if you
        open a URL.</small
      >
    </details>
    <p v-if="status" class="status" role="status">{{ status }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>

    <template v-if="table">
      <section class="workspace">
        <aside aria-labelledby="open-columns">
          <h2 id="open-columns">Columns</h2>
          <p v-if="table.statistics === 'sample'">
            Column statistics are estimated from the Parquet sample.
          </p>
          <div v-for="column in columns" :key="column.id" class="column">
            <label :for="`type-${column.id}`"
              ><strong>{{ column.label }}</strong></label
            >
            <select
              :id="`type-${column.id}`"
              :value="column.kind"
              @change="setType(column.id, ($event.target as HTMLSelectElement).value)"
            >
              <option value="numeric">Number</option>
              <option value="date">Date</option>
              <option value="categorical">Category</option>
            </select>
            <small
              >{{ count(column.missing) }} missing · {{ column.distinctCapped ? 'at least ' : ''
              }}{{ count(column.distinct) }} distinct</small
            >
            <small v-if="column.min !== undefined"
              >Inferred range {{ column.min }} to {{ column.max }}</small
            >
          </div>
        </aside>
        <section aria-labelledby="open-suggestions">
          <h2 id="open-suggestions">Suggested charts</h2>
          <p v-if="!choices.length">
            No chartable values were found. Try correcting a column type.
          </p>
          <div v-if="thumbnails.length" class="suggestions">
            <button
              v-for="choice in thumbnails"
              :key="choice.kind"
              type="button"
              :aria-pressed="choice.kind === selected"
              @click="choose(choice.kind)"
            >
              <strong>{{ choice.title }}</strong>
              <OpenPlot v-if="choice.preview" :figure="choice.preview" thumbnail />
            </button>
          </div>
          <template v-if="active">
            <div class="axis-controls">
              <label
                >Chart
                <select
                  id="open-chart-kind"
                  :value="selected"
                  @change="choose(($event.target as HTMLSelectElement).value as ChartKind)"
                >
                  <option v-for="option in choices" :key="option.kind" :value="option.kind">
                    {{ option.title }}
                  </option>
                </select></label
              >
              <label v-if="fullPlan"
                >Data scope
                <select id="open-data-scope" v-model="fullScope">
                  <option :value="true">Full file</option>
                  <option :value="false">Sample preview</option>
                </select>
              </label>
              <label v-if="usesFull && totalsAvailable"
                >Measure
                <select id="open-measure" v-model="measure">
                  <option value="total">Sum of values</option>
                  <option value="count">Row count</option>
                </select>
              </label>
              <label
                v-for="slot in SLOTS[active.kind].filter(
                  (slot) =>
                    !((usesFull || active?.density) && (slot === 'color' || slot === 'facetCol')),
                )"
                :key="slot"
              >
                {{ SLOT_LABEL[slot] }}
                <select
                  :value="axes[slot] ?? ''"
                  @change="
                    axes = {
                      ...axes,
                      [slot]: ($event.target as HTMLSelectElement).value || undefined,
                    }
                  "
                >
                  <option v-if="OPTIONAL.has(slot)" value="">None</option>
                  <option
                    v-for="column in columns.filter(
                      (column) => active && slotAllows(active, slot, column),
                    )"
                    :key="column.id"
                    :value="column.id"
                  >
                    {{ column.label }}
                  </option>
                </select>
              </label>
            </div>
            <p v-if="aggregateStatus" role="status">{{ aggregateStatus }}</p>
            <p v-if="aggregateError" class="error" role="alert">{{ aggregateError }}</p>
            <p
              v-if="usesFull && summary && contributing !== undefined"
              class="scope"
              data-testid="open-aggregate"
              :data-source-rows="summary.rowCount"
              :data-included-rows="contributing"
            >
              Full file · {{ count(summary.rowCount) }} rows scanned ·
              {{ count(contributing) }} included.
              <template v-if="contributing !== summary.rowCount">
                Rows missing a required value or with invalid values are excluded.</template
              >
            </p>
            <p class="scope" v-if="input && input.rows.length < table.rowCount">
              Chart uses {{ count(input.rows.length) }} of {{ count(table.rowCount) }} rows. Counts
              and totals describe the displayed rows only.
            </p>
            <p v-if="plotted.error" class="error" role="alert">{{ plotted.error }}</p>
            <OpenPlot v-if="plotted.figure" :figure="plotted.figure" @ready="setPlot" />
            <p
              v-if="timings !== undefined"
              class="scope"
              data-testid="open-timing"
              :data-read-ms="table.readMs"
              :data-first-chart-ms="timings"
              :data-first-suggestion-ms="suggestionMs"
              :data-aggregate-ms="usesFull ? summary?.elapsedMs : undefined"
              :data-aggregation-kind="usesFull ? summary?.kind : undefined"
            >
              Read and profile {{ Math.round(table.readMs) }} ms · first suggestion
              {{ Math.round(suggestionMs ?? table.readMs) }} ms · first chart
              {{ Math.round(timings) }} ms
            </p>
            <div class="actions">
              <button
                v-for="item in [
                  { key: 'json', text: 'Copy figure JSON' },
                  { key: 'javascript', text: 'Copy JavaScript' },
                  { key: 'python', text: 'Copy Python' },
                  { key: 'link', text: 'Copy private link' },
                  { key: 'embed', text: 'Copy embed code' },
                ] as const"
                :key="item.key"
                type="button"
                :disabled="!current"
                @click="output(item.key)"
              >
                {{ item.text }}
              </button>
              <SlideExportOptions v-model="exportLook" :disabled="!current || copyingSlide" />
              <button type="button" :disabled="!current || copyingSlide" @click="copyImage()">
                Copy for slides
              </button>
              <button
                v-if="slidePngRetry"
                type="button"
                :disabled="!current || copyingSlide"
                @click="copyImage(true)"
              >
                Copy slide as PNG only
              </button>
              <button type="button" :disabled="!current" @click="exportImage('png')">
                Download PNG
              </button>
              <button type="button" :disabled="!current" @click="exportImage('svg')">
                Download SVG
              </button>
              <button type="button" :disabled="!current" @click="exportImage('pptx')">
                Download PowerPoint
              </button>
            </div>
            <p v-if="feedback" role="status">{{ feedback }}</p>
            <textarea
              v-if="resultText"
              :value="resultText"
              readonly
              rows="4"
              aria-label="Chart output"
            ></textarea>
          </template>
        </section>
      </section>
      <details class="data-preview">
        <summary>Preview rows from {{ source }}</summary>
        <div class="preview-scroll">
          <table>
            <thead>
              <tr>
                <th v-for="column in columns" :key="column.id" scope="col">{{ column.label }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, i) in table.rows.slice(0, 12)" :key="i">
                <td v-for="(value, j) in row" :key="j">{{ value ?? '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </details>
    </template>
  </main>
</template>

<style scoped>
.open-data {
  max-width: 1240px;
  margin: 0 auto;
  padding: clamp(18px, 4vw, 55px);
}
header {
  max-width: 740px;
  margin-bottom: 26px;
}
h1 {
  font-size: clamp(2rem, 5vw, 3.5rem);
  font-weight: 730;
  line-height: 1.1;
}
h2 {
  margin-bottom: 12px;
  font-weight: 650;
  font-size: 1.25rem;
}
p {
  margin: 10px 0;
}
.eyebrow {
  color: var(--vp-c-brand-1);
  font-size: 0.82rem;
  text-transform: uppercase;
  letter-spacing: 0.12em;
}
.back-link {
  font-size: 0.88rem;
  color: var(--vp-c-text-2);
}
.inputs,
.workspace {
  display: grid;
  gap: 16px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.workspace {
  grid-template-columns: minmax(180px, 0.45fr) minmax(0, 1.55fr);
  margin-top: 22px;
}
.drop-zone,
.paste-zone,
aside {
  border: 1px solid var(--vp-c-divider);
  border-radius: 10px;
  padding: 16px;
}
.drop-zone {
  border-style: dashed;
}
.drop-zone > *,
.paste-zone > *,
.column > small {
  display: block;
}
.drop-zone > *,
.paste-zone > *,
.column {
  margin-bottom: 8px;
}
details {
  margin-top: 15px;
}
summary {
  cursor: pointer;
}
.column {
  border-top: 1px solid var(--vp-c-divider);
  padding-top: 8px;
  overflow-wrap: anywhere;
}
.column select {
  margin-left: 8px;
  max-width: 100%;
}
small,
.scope,
.drop-zone span {
  color: var(--vp-c-text-2);
  font-size: 0.88rem;
}
input:not([type='file']),
textarea,
select,
button {
  border: 1px solid var(--vp-c-divider);
  border-radius: 6px;
  padding: 6px 9px;
  color: var(--vp-c-text-1);
  background: var(--vp-c-bg-soft);
}
textarea {
  width: 100%;
  resize: vertical;
}
button {
  cursor: pointer;
}
button[aria-pressed='true'],
button:hover:not(:disabled) {
  border-color: var(--vp-c-brand-1);
}
button:disabled {
  opacity: 0.55;
  cursor: default;
}
.axis-controls,
.actions,
.url-row {
  display: flex;
  gap: 8px 14px;
  flex-wrap: wrap;
  align-items: center;
  margin: 12px 0;
}
.axis-controls select {
  max-width: 210px;
}
.suggestions {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 8px;
}
.suggestions button {
  padding: 4px;
  font-size: 0.85rem;
}
.preview-scroll {
  overflow: auto;
}
th,
td {
  padding: 5px 12px;
  border-bottom: 1px solid var(--vp-c-divider);
  text-align: left;
}
.error {
  color: var(--vp-c-danger-1);
}
@media (max-width: 680px) {
  .inputs,
  .workspace {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
