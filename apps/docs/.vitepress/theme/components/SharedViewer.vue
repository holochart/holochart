<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { withBase } from 'vitepress';
import { isPlainObject, type FigureInput, type Issue } from '@mk7s/holochart-core';
import {
  createShareLink,
  createSharePayload,
  decodeShareFragment,
  decodeSharePayload,
  type SharePayload,
} from '@mk7s/holochart-core/share';
import packageInfo from '@mk7s/holochart/package.json';
import { THEMES } from '@mk7s/holochart-themes';
import {
  checkSharedFigureLimits,
  prepareSharedFigure,
  sharedElementCode,
  sharedFrameDocument,
  usesShared3D,
  usesSharedGeo,
  viewerTemplate,
  watchEmbedColorScheme,
} from '../viewer.ts';
import { countPrivateLink } from '../sharing-stats.ts';
import { receivePlaygroundTransfer } from '../playground-transfer.ts';
import type { PlaygroundSample } from '../playground-samples.ts';
import { copySlideWithFeedback, type SlideLook } from '../slide-clipboard.ts';
import PlaygroundCodeEditor from './PlaygroundCodeEditor.vue';
import SlideExportOptions from './SlideExportOptions.vue';
import PlotlyPreview from './PlotlyPreview.vue';

declare const __HOLOCHART_VIEWER_ASSET_DIR__: string;

const { playground = false } = defineProps<{ playground?: boolean }>();
const host = ref<HTMLElement>();
const source = ref('');
const javascriptSource = ref('');
const sourceFormat = ref<'holochart' | 'plotly' | 'javascript'>('holochart');
const selectedSample = ref<PlaygroundSample | ''>('');
const loadingSample = ref(false);
const importReport = ref<string[]>();
const importDiagnostics = ref<Issue[]>();
const originalPlotly = ref<string>();
const fragment = ref('');
const status = ref('');
const feedback = ref('');
const summary = ref<{
  label?: string;
  summary?: string;
  axes?: readonly string[];
  overview?: string;
}>();
const exporting = ref(false);
const slidePngRetry = ref(false);
const exportLook = ref<SlideLook>({});
const shareDialog = ref<HTMLDialogElement>();
const shareOpen = ref(false);
const shareLink = ref('');
const linkToSelect = ref('');
const publishedId = ref('');
const publishedEmbedUrl = ref('');
const embedded = ref(false);
const themeOnly = ref(false);
const countLink = ref(false);
const offerPublish = ref(false);
const publishing = ref(false);
const expiry = ref(0);
const published = ref<{ id: string; url: string; deleteToken?: string; embedUrl?: string }>();
const embedCode = ref('');
const componentCode = ref('');
const publishedViewerUrl = ref('');
const publicLink = computed(() => published.value?.url ?? publishedViewerUrl.value);
let canEmbed = false;
let currentPayload: SharePayload | undefined;
let deckSource: string | undefined;
let port: MessagePort | undefined;
let runningScript: AbortController | undefined;
const exportTypes = {
  png: 'image/png',
  svg: 'image/svg+xml',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
} as const;
type DownloadFormat = keyof typeof exportTypes;
let pendingDownload: DownloadFormat | undefined;
let copyingSlide: AbortController | undefined;
let cleanThemeListener: (() => void) | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let generation = 0;

const sample = {
  data: [{ type: 'bar', x: ['January', 'February', 'March'], y: [4, 6, 9] }],
  layout: { title: { text: 'Completed projects' } },
};

watch(sourceFormat, (format, previous) => {
  if (format === 'javascript' && !javascriptSource.value) {
    const figure =
      previous === 'holochart' && source.value.trim()
        ? source.value
        : JSON.stringify(currentPayload?.figure ?? sample, null, 2);
    javascriptSource.value = `export default defineFigure(${figure});\n`;
  }
});

function stop() {
  clearTimeout(timer);
  shareDialog.value?.close();
  runningScript?.abort();
  runningScript = undefined;
  cleanThemeListener?.();
  cleanThemeListener = undefined;
  copyingSlide?.abort();
  copyingSlide = undefined;
  port?.close();
  port = undefined;
  pendingDownload = undefined;
  host.value?.replaceChildren();
  summary.value = undefined;
  exporting.value = false;
  slidePngRetry.value = false;
  componentCode.value = '';
  embedCode.value = '';
  linkToSelect.value = '';
  offerPublish.value = false;
  canEmbed = false;
  currentPayload = undefined;
  deckSource = undefined;
  themeOnly.value = false;
}

function show(payload: SharePayload) {
  const node = host.value;
  if (!node) return;
  const figure = prepareSharedFigure(payload.figure ? payload : { ...payload, figure: sample });
  currentPayload = payload.figure ? payload : undefined;
  themeOnly.value = !payload.figure;
  const query = playground ? null : new URLSearchParams(location.search).get('theme');
  const hostScheme = watchEmbedColorScheme(window, updateTheme);
  const hasTheme = (name: string) => Object.hasOwn(THEMES, name);
  const readTemplate = () => viewerTemplate(payload, query, hostScheme.dark(), hasTheme);
  const original = figure.layout?.template;
  let template = readTemplate() ?? original;
  figure.layout = { ...figure.layout, template };
  function updateTheme() {
    const next = readTemplate() ?? original;
    if (next === template) return;
    template = next;
    port?.postMessage({ kind: 'theme', template });
  }
  cleanThemeListener = hostScheme.dispose;
  const assets = new URL(withBase(__HOLOCHART_VIEWER_ASSET_DIR__), location.origin);
  const iframe = document.createElement('iframe');
  iframe.sandbox.add('allow-scripts');
  iframe.referrerPolicy = 'no-referrer';
  iframe.title = 'Interactive Holochart';
  iframe.srcdoc = sharedFrameDocument(assets, usesShared3D(figure), usesSharedGeo(figure));
  status.value = 'Drawing the chart…';
  timer = setTimeout(() => {
    stop();
    status.value = 'The chart did not finish drawing. Try a smaller figure or check WebGL2.';
  }, 30_000);
  iframe.addEventListener(
    'load',
    () => {
      if (iframe.parentElement !== node) return;
      const channel = new MessageChannel();
      port = channel.port1;
      port.onmessage = ({ data }) => {
        switch (data?.kind) {
          case 'ready':
            clearTimeout(timer);
            status.value = '';
            summary.value = data.description;
            canEmbed = data.canEmbed === true;
            if (offerPublish.value) openShare();
            if (embedded.value)
              window.parent.postMessage({ type: 'holochart:viewer-ready' }, location.origin);
            break;
          case 'error':
            stop();
            status.value = data.message;
            break;
          case 'image': {
            const format = pendingDownload;
            if (!format || data.format !== format) return;
            pendingDownload = undefined;
            exporting.value = false;
            const prefix = `data:${exportTypes[format]};`;
            if (typeof data.image !== 'string' || !data.image.startsWith(prefix)) {
              feedback.value = 'The chart download was not returned in the requested format.';
              return;
            }
            const link = document.createElement('a');
            link.href = data.image;
            link.download = `holochart.${format}`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            break;
          }
          case 'download-error':
            if (!pendingDownload || data.format !== pendingDownload) return;
            pendingDownload = undefined;
            exporting.value = false;
            feedback.value = data.message;
            break;
        }
      };
      // An opaque sandbox has no target origin to name. Only this iframe receives the chart,
      // and its replies must use the private port, not a global window message listener.
      iframe.contentWindow?.postMessage(
        {
          kind: 'holochart:viewer',
          figure: { ...figure, layout: { ...figure.layout, template } },
          frame: payload.view?.frame,
        },
        '*',
        [channel.port2],
      );
    },
    { once: true },
  );
  node.replaceChildren(iframe);
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'This chart could not be opened.';
}

function publishedUrl(value: unknown, id: string) {
  if (typeof value !== 'string') return;
  try {
    const url = new URL(value);
    if (
      ['https:', 'http:'].includes(url.protocol) &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      url.pathname === withBase(`/c/${id}`)
    )
      return url.href;
  } catch {
    // Optional metadata from the publication service must not block an ordinary deck export.
  }
}

async function setPlaygroundLink(payload: SharePayload, attempt: number, updateHash: boolean) {
  const result = await createShareLink(payload, new URL(withBase('/v/'), location.origin));
  if (attempt !== generation) return;
  if (result.kind === 'too-large') {
    feedback.value =
      'This chart is too large for a private link. Publish a public link or download the chart.';
    return;
  }
  shareLink.value = result.url;
  if (!updateHash) return;
  fragment.value = new URL(result.url).hash;
  history.replaceState(
    history.state,
    '',
    `${location.pathname}${location.search}${fragment.value}`,
  );
}

async function openFragment() {
  const attempt = ++generation;
  stop();
  feedback.value = '';
  importReport.value = undefined;
  importDiagnostics.value = undefined;
  originalPlotly.value = undefined;
  sourceFormat.value = 'holochart';
  javascriptSource.value = '';
  shareLink.value = '';
  fragment.value = location.hash;
  publishedId.value = '';
  publishedEmbedUrl.value = '';
  publishedViewerUrl.value = '';
  status.value = 'Opening shared chart…';
  try {
    const query = new URLSearchParams(location.search);
    const handoff = playground && query.get('handoff');
    const transfer = playground && query.get('transfer');
    const id = fragment.value || handoff || transfer ? null : query.get('published');
    if (!fragment.value && !id && !handoff && !playground) {
      status.value = 'This link does not include a chart.';
      return;
    }
    let payload: SharePayload;
    if (fragment.value) payload = await decodeShareFragment(fragment.value);
    else if (handoff && /^[a-f0-9-]{36}$/.test(handoff)) {
      const key = `holochart:handoff:${handoff}`;
      const item = sessionStorage.getItem(key);
      sessionStorage.removeItem(key);
      query.delete('handoff');
      history.replaceState(
        history.state,
        '',
        `${location.pathname}${query.size ? `?${query}` : ''}`,
      );
      if (!item)
        throw new Error('This local figure is no longer available. Reopen it from the chart.');
      payload = decodeSharePayload(JSON.parse(item));
    } else if (transfer) {
      const from = query.get('from');
      query.delete('transfer');
      query.delete('from');
      history.replaceState(
        history.state,
        '',
        `${location.pathname}${query.size ? `?${query}` : ''}`,
      );
      payload = decodeSharePayload(await receivePlaygroundTransfer(window, transfer, from));
    } else if (id) {
      if (!/^[A-Za-z0-9_-]{43}$/.test(id))
        throw new Error('This published link has an invalid chart ID.');
      const response = await fetch(withBase(`/api/shares/${id}`));
      if (!response.ok)
        throw new Error(
          response.status === 410
            ? 'This published chart has been removed or has expired.'
            : 'This published chart could not be found.',
        );
      const result = await response.json();
      if (attempt !== generation) return;
      payload = decodeSharePayload(result.payload);
      if (typeof result.embedUrl === 'string') publishedEmbedUrl.value = result.embedUrl;
      deckSource = publishedUrl(result.url, id);
      publishedViewerUrl.value = deckSource ?? new URL(withBase(`/c/${id}`), location.origin).href;
    } else payload = createSharePayload(sample, { holochart: packageInfo.version });
    if (attempt !== generation) return;
    publishedId.value = id ?? '';
    if (playground && payload.figure) {
      const template = payload.theme?.template;
      const layout = isPlainObject(payload.figure.layout) ? payload.figure.layout : {};
      source.value = JSON.stringify(
        template === undefined
          ? payload.figure
          : { ...payload.figure, layout: { ...layout, template } },
        null,
        2,
      );
    }
    show(payload);
    if (playground && query.get('publish') === '1') offerPublish.value = true;
    if (playground) await setPlaygroundLink(payload, attempt, false);
    else if (fragment.value)
      shareLink.value = new URL(withBase('/v/') + fragment.value, location.origin).href;
  } catch (error) {
    if (attempt === generation) status.value = errorText(error);
  }
}

async function run() {
  const attempt = ++generation;
  const format = sourceFormat.value;
  const script = javascriptSource.value;
  stop();
  feedback.value = '';
  importReport.value = undefined;
  importDiagnostics.value = undefined;
  originalPlotly.value = undefined;
  shareLink.value = '';
  fragment.value = '';
  publishedId.value = '';
  const query = new URLSearchParams(location.search);
  query.delete('published');
  history.replaceState(history.state, '', `${location.pathname}${query.size ? `?${query}` : ''}`);
  try {
    let input: FigureInput;
    if (format === 'javascript') {
      status.value = 'Running JavaScript…';
      const controller = new AbortController();
      runningScript = controller;
      try {
        const { runPlaygroundScript } = await import('../playground-script.ts');
        if (attempt !== generation) return;
        input = await runPlaygroundScript(script, controller.signal);
      } finally {
        if (runningScript === controller) runningScript = undefined;
      }
      if (attempt !== generation) return;
    } else input = JSON.parse(source.value) as FigureInput;
    if (format === 'plotly') {
      const sourcePayload = decodeSharePayload({
        v: 1,
        holochart: packageInfo.version,
        figure: input,
      });
      checkSharedFigureLimits(sourcePayload);
      status.value = 'Importing the Plotly figure…';
      const { convertPlotlyFigure, validateFigure } =
        await import('../../../../../packages/export/src/agent.ts');
      if (attempt !== generation) return;
      const { data, layout, config, frames, datasets } = input;
      const original = JSON.stringify({ data, layout, config, frames, datasets });
      const [{ figure, report }, validation] = await Promise.all([
        convertPlotlyFigure(original),
        validateFigure(original),
      ]);
      if (attempt !== generation) return;
      input = figure as unknown as FigureInput;
      originalPlotly.value = original;
      importDiagnostics.value = validation.issues;
      importReport.value = [
        ...report.renamed.map(({ path, from, to }) => `${path} — ${from} → ${to}`),
        ...report.rewritten.map(({ path, description }) => `${path} — ${description}`),
        ...[...report.hiddenTraces, ...report.droppedAttributes, ...report.changedValues].map(
          ({ path, message }) => `${path} — ${message}`,
        ),
      ];
    }
    const warnings: string[] = [];
    const payload = createSharePayload(input, {
      holochart: packageInfo.version,
      onWarning: ({ message }) => warnings.push(message),
    });
    if (format === 'javascript') source.value = JSON.stringify(payload.figure, null, 2);
    show(payload);
    if (warnings.length) feedback.value = warnings.join(' ');
    await setPlaygroundLink(payload, attempt, true);
  } catch (error) {
    if (attempt === generation) status.value = errorText(error);
  }
}

async function loadSample() {
  const sample = selectedSample.value;
  if (!sample || loadingSample.value || publishing.value) return;
  const before = generation;
  loadingSample.value = true;
  try {
    const { playgroundSample } = await import('../playground-samples.ts');
    if (before !== generation) return;
    sourceFormat.value = 'holochart';
    javascriptSource.value = '';
    source.value = JSON.stringify(playgroundSample(sample), null, 2);
    await run();
  } catch (error) {
    if (before === generation) status.value = errorText(error);
  } finally {
    loadingSample.value = false;
  }
}

function playgroundUrl() {
  const route = withBase('/playground/');
  if (publishedId.value)
    return new URL(`${route}?published=${publishedId.value}`, publishedViewerUrl.value).href;
  return route + fragment.value;
}

async function publish() {
  if (!currentPayload || !offerPublish.value || publishing.value) return;
  const payload = currentPayload;
  publishing.value = true;
  feedback.value = '';
  try {
    const response = await fetch(withBase('/api/shares'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        confirmPublic: true,
        payload,
        ...(expiry.value && { expiresInSeconds: expiry.value }),
      }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || typeof result.id !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(result.id))
      throw new Error(result.error ?? 'Publishing is not available on this host.');
    const url =
      publishedUrl(result.url, result.id) ??
      new URL(withBase(`/c/${result.id}`), location.origin).href;
    published.value = {
      id: result.id,
      url,
      deleteToken: result.deleteToken,
      embedUrl: result.embedUrl,
    };
    if (currentPayload === payload) deckSource = url;
    offerPublish.value = false;
    feedback.value = result.existing
      ? 'This chart was already published. Its owner keeps the delete token.'
      : 'Your public chart is ready.';
  } catch (error) {
    feedback.value = errorText(error);
  } finally {
    publishing.value = false;
  }
}

async function removePublished() {
  const item = published.value;
  if (!item?.deleteToken || publishing.value) return;
  publishing.value = true;
  try {
    const response = await fetch(withBase(`/api/shares/${item.id}`), {
      method: 'DELETE',
      headers: { authorization: `Bearer ${item.deleteToken}` },
    });
    if (!response.ok && response.status !== 410)
      throw new Error('This published chart could not be deleted.');
    published.value = undefined;
    if (deckSource?.endsWith(withBase(`/c/${item.id}`))) deckSource = undefined;
    embedCode.value = '';
    feedback.value = 'The public chart has been deleted.';
  } catch (error) {
    feedback.value = errorText(error);
  } finally {
    publishing.value = false;
  }
}

function download(format: DownloadFormat) {
  if (!port || !summary.value || exporting.value) return;
  feedback.value = '';
  exporting.value = true;
  pendingDownload = format;
  port.postMessage({
    kind: 'download',
    ...exportLook.value,
    format,
    ...(format === 'pptx' && deckSource && { publishedUrl: deckSource }),
  });
}

async function copySlide(pngOnly = false) {
  const renderer = port;
  if (!renderer || !summary.value || exporting.value) return;
  const abort = new AbortController();
  copyingSlide = abort;
  exporting.value = true;
  slidePngRetry.value = false;
  feedback.value = 'Preparing slide images…';
  const copied = await copySlideWithFeedback(
    document,
    (options) =>
      new Promise((resolve, reject) => {
        if (abort.signal.aborted) return reject(abort.signal.reason);
        const channel = new MessageChannel();
        const dispose = () => {
          clearTimeout(timeout);
          abort.signal.removeEventListener('abort', cancel);
          channel.port1.close();
        };
        const cancel = () => {
          dispose();
          reject(new Error('The slide image was not returned.'));
        };
        const timeout = setTimeout(cancel, 30_000);
        abort.signal.addEventListener('abort', cancel, { once: true });
        channel.port1.onmessage = ({ data }) => {
          dispose();
          if (typeof data?.image === 'string') resolve(data.image);
          else reject(new Error('Could not render a slide image.'));
        };
        try {
          renderer.postMessage({ kind: 'slide-image', ...options }, [channel.port2]);
        } catch {
          channel.port2.close();
          cancel();
        }
      }),
    pngOnly,
    exportLook.value,
  );
  if (abort.signal.aborted) return;
  // A denied clipboard write can finish before its renderer promise does.
  abort.abort();
  copyingSlide = undefined;
  exporting.value = false;
  slidePngRetry.value = copied.retry;
  feedback.value = copied.message;
}

function openShare() {
  const dialog = shareDialog.value;
  if (!dialog || dialog.open) return;
  dialog.showModal();
  shareOpen.value = true;
}

async function copyLink(url: string, isPublic = false) {
  linkToSelect.value = '';
  try {
    await navigator.clipboard.writeText(url);
    if (!isPublic && countLink.value) countPrivateLink();
    feedback.value = isPublic ? 'Public link copied.' : 'Private link copied.';
  } catch {
    linkToSelect.value = url;
    feedback.value = 'Select the link to copy its URL.';
  }
}

async function copyEmbed() {
  const id = published.value?.id ?? publishedId.value;
  if (!/^[A-Za-z0-9_-]{43}$/.test(id)) return;
  const frame = document.createElement('iframe');
  const target = new URL(
    published.value?.embedUrl || publishedEmbedUrl.value || withBase(`/e/${id}`),
    location.origin,
  );
  const theme = new URLSearchParams(location.search).get('theme');
  if (theme) target.searchParams.set('theme', theme);
  if (!['https:', 'http:'].includes(target.protocol) || target.username || target.password) return;
  frame.src = target.href;
  frame.width = '800';
  frame.height = '450';
  frame.title = 'Interactive Holochart';
  frame.loading = 'lazy';
  frame.style.cssText = 'border:0;max-width:100%';
  embedCode.value = frame.outerHTML;
  const copied = await navigator.clipboard?.writeText(embedCode.value).then(
    () => true,
    () => false,
  );
  feedback.value = copied ? 'Embed code copied.' : 'Select the embed code to copy it.';
}

async function copyComponent() {
  const payload = currentPayload;
  if (!payload) return;
  if (!canEmbed) {
    feedback.value = 'This figure includes traces that the web component scripts cannot load.';
    return;
  }
  componentCode.value = sharedElementCode(payload, packageInfo.version);
  const copied = await navigator.clipboard?.writeText(componentCode.value).then(
    () => true,
    () => false,
  );
  if (currentPayload === payload) {
    feedback.value = copied
      ? 'Web component code copied.'
      : 'Select the web component code to copy it.';
  }
}

onMounted(() => {
  const query = new URLSearchParams(location.search);
  embedded.value =
    !playground &&
    window.parent !== window &&
    query.get('embed') === '1' &&
    (query.has('published') || Boolean(location.hash));
  if (embedded.value) document.documentElement.classList.add('hc-embedded-view');
  void openFragment();
  window.addEventListener('hashchange', openFragment);
});
onBeforeUnmount(() => {
  generation++;
  stop();
  window.removeEventListener('hashchange', openFragment);
  if (embedded.value) document.documentElement.classList.remove('hc-embedded-view');
});
</script>

<template>
  <main
    class="shared-viewer"
    :class="{ 'shared-playground': playground, 'shared-embedded': embedded }"
  >
    <header v-if="!embedded" class="viewer-toolbar">
      <h1>{{ playground ? 'Chart playground' : themeOnly ? 'Shared theme' : 'Shared chart' }}</h1>
      <a v-if="themeOnly" :href="withBase('/themes/builder/')">Build another theme</a>
    </header>
    <p v-if="themeOnly && !embedded" class="viewer-notice">
      This link contains a theme, not the data for a chart. The chart below is a sample.
    </p>
    <p v-if="feedback && !shareOpen" class="viewer-notice" role="status">{{ feedback }}</p>
    <div class="viewer-content" :class="{ 'viewer-compare': originalPlotly }">
      <section v-if="playground" class="viewer-editor" aria-label="Figure editor">
        <form class="viewer-actions" @submit.prevent="loadSample">
          <label for="playground-sample">Sample data</label>
          <select id="playground-sample" v-model="selectedSample" :disabled="loadingSample">
            <option value="">Choose a sample</option>
            <option value="flowers">Synthetic flower measurements</option>
            <option value="prices">Simulated closing prices</option>
            <option value="distributions">Generated distributions</option>
          </select>
          <button type="submit" :disabled="!selectedSample || loadingSample || publishing">
            Load sample
          </button>
        </form>
        <div class="viewer-actions">
          <label for="shared-figure-format">Input format</label>
          <select id="shared-figure-format" v-model="sourceFormat">
            <option value="holochart">Holochart JSON</option>
            <option value="plotly">Plotly JSON</option>
            <option value="javascript">JavaScript</option>
          </select>
        </div>
        <template v-if="sourceFormat === 'javascript'">
          <PlaygroundCodeEditor v-model="javascriptSource" />
          <p>
            Export a figure with <code>export default</code>. Share links contain the rendered
            figure.
          </p>
        </template>
        <template v-else>
          <label for="shared-figure-json">Figure JSON</label>
          <textarea id="shared-figure-json" v-model="source" spellcheck="false" />
        </template>
        <button type="button" :disabled="publishing" @click="run">Run figure</button>
      </section>
      <section class="viewer-pane">
        <h2 v-if="originalPlotly">Holochart</h2>
        <div class="viewer-preview">
          <div ref="host" class="viewer-plot" aria-label="Chart preview" />
          <!-- Over the empty plot, so that it doesn't move the page when it comes and goes. -->
          <p v-if="status" class="viewer-notice viewer-status" role="status">{{ status }}</p>
          <button
            v-if="summary"
            type="button"
            class="viewer-share-button"
            aria-haspopup="dialog"
            @click="openShare"
          >
            Share
          </button>
        </div>
        <dialog
          ref="shareDialog"
          aria-label="Share chart"
          class="viewer-share"
          @close="shareOpen = false"
        >
          <div class="viewer-share-heading">
            <h2>Share chart</h2>
            <form method="dialog"><button type="submit" autofocus>Close</button></form>
          </div>
          <div class="viewer-actions">
            <a
              v-if="!playground && !themeOnly"
              :href="playgroundUrl()"
              :target="embedded ? '_blank' : undefined"
              rel="noopener"
              >Open in playground</a
            >
            <a v-if="playground && shareLink" :href="shareLink">Open viewer link</a>
            <a
              v-if="!playground && !themeOnly && shareLink"
              :href="withBase('/playground/?publish=1') + fragment"
              :target="embedded ? '_blank' : undefined"
              rel="noopener"
              >Open playground to publish</a
            >
            <button v-if="shareLink" type="button" @click="copyLink(shareLink)">
              Copy private link
            </button>
            <label v-if="playground && shareLink"
              ><input v-model="countLink" type="checkbox" /> Include this action in anonymous
              totals</label
            >
            <a
              v-if="publicLink"
              :href="publicLink"
              :target="embedded ? '_blank' : undefined"
              rel="noopener"
              >Open public link</a
            >
            <button v-if="publicLink" type="button" @click="copyLink(publicLink, true)">
              Copy public link
            </button>
            <button v-if="publicLink" type="button" @click="copyEmbed">Copy embed code</button>
            <button
              v-if="playground && !themeOnly"
              type="button"
              :disabled="!summary || publishing"
              @click="offerPublish = !offerPublish"
            >
              Publish…
            </button>
            <button v-if="!themeOnly" type="button" :disabled="!summary" @click="copyComponent">
              Copy web component
            </button>
          </div>
          <section v-if="offerPublish" class="viewer-share-result" aria-label="Confirm publication">
            <p>
              Publishing uploads the entire figure and its data. Anyone with the link can view and
              download it.
            </p>
            <label for="publish-expiry">Public link expiry</label>
            <select id="publish-expiry" v-model="expiry">
              <option :value="0">No expiry</option>
              <option :value="86400">One day</option>
              <option :value="2592000">Thirty days</option>
            </select>
            <button type="button" :disabled="publishing" @click="publish">
              Upload public chart
            </button>
            <button type="button" :disabled="publishing" @click="offerPublish = false">
              Cancel
            </button>
          </section>
          <section
            v-if="published?.deleteToken"
            class="viewer-share-result"
            aria-label="Published link"
          >
            <p>Save this delete token. It is only shown after publishing.</p>
            <code>{{ published.deleteToken }}</code>
            <button type="button" :disabled="publishing" @click="removePublished">
              Delete public chart
            </button>
          </section>
          <div class="viewer-actions viewer-export-actions">
            <button type="button" :disabled="!summary || exporting" @click="download('png')">
              Download PNG
            </button>
            <button type="button" :disabled="!summary || exporting" @click="download('svg')">
              Download SVG
            </button>
            <button type="button" :disabled="!summary || exporting" @click="download('pptx')">
              Download PowerPoint
            </button>
            <SlideExportOptions v-model="exportLook" :disabled="!summary || exporting" />
            <button type="button" :disabled="!summary || exporting" @click="copySlide()">
              Copy for slides
            </button>
            <button
              v-if="slidePngRetry"
              type="button"
              :disabled="exporting"
              @click="copySlide(true)"
            >
              Copy slide as PNG only
            </button>
          </div>
          <p v-if="feedback && shareOpen" class="viewer-share-result" role="status">
            {{ feedback }}
          </p>
          <label v-if="linkToSelect" class="viewer-share-result">
            Chart link
            <input
              readonly
              :value="linkToSelect"
              @focus="($event.target as HTMLInputElement).select()"
            />
          </label>
          <label v-if="embedCode" class="viewer-share-result">
            Iframe code
            <input
              readonly
              :value="embedCode"
              @focus="($event.target as HTMLInputElement).select()"
            />
          </label>
          <label v-if="componentCode" class="viewer-share-result">
            Web component code
            <textarea
              readonly
              rows="5"
              :value="componentCode"
              @focus="($event.target as HTMLTextAreaElement).select()"
            />
          </label>
        </dialog>
      </section>
      <section v-if="originalPlotly" class="viewer-pane">
        <h2>Plotly</h2>
        <div class="viewer-plot viewer-plotly">
          <PlotlyPreview :figure="originalPlotly" />
        </div>
      </section>
    </div>
    <section v-if="importReport" class="viewer-summary" aria-label="Plotly import report">
      <h2>Plotly import report</h2>
      <ul v-if="importReport.length">
        <li v-for="(item, i) in importReport" :key="i">{{ item }}</li>
      </ul>
      <p v-else>Import complete.</p>
      <details v-if="importDiagnostics">
        <summary>Validation before conversion ({{ importDiagnostics.length }})</summary>
        <pre v-if="importDiagnostics.length">{{ JSON.stringify(importDiagnostics, null, 2) }}</pre>
        <p v-else>The figure passed validation.</p>
      </details>
    </section>
    <div class="viewer-description">
      <section v-if="summary" class="viewer-summary" aria-label="Chart description">
        <h2>{{ summary.label || 'Chart description' }}</h2>
        <p>{{ summary.summary }}</p>
        <p v-if="summary.overview">{{ summary.overview }}</p>
        <ul v-if="summary.axes?.length">
          <li v-for="(axis, i) in summary.axes" :key="i">{{ axis }}</li>
        </ul>
      </section>
    </div>
    <p v-if="!embedded" class="viewer-privacy">
      <template v-if="publishedId"
        >This chart was published and can be viewed by anyone with the link.</template
      >
      <template v-else
        >The figure stays in a private link and is not uploaded. Anyone with the link can read it.
        Other apps see only a generic preview.</template
      >
    </p>
  </main>
</template>

<style scoped>
.shared-viewer {
  padding: 20px clamp(14px, 3vw, 44px);
  min-height: calc(100dvh - var(--vp-nav-height));
}
.viewer-toolbar,
.viewer-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
.viewer-toolbar {
  justify-content: space-between;
  margin-bottom: 12px;
}
.viewer-toolbar h1 {
  font-size: 24px;
  font-weight: 650;
}
.shared-viewer button,
.viewer-toolbar a,
.viewer-actions a {
  border: 1px solid var(--vp-c-divider);
  border-radius: 6px;
  padding: 8px 12px;
  color: var(--vp-c-text-1);
  background: var(--vp-c-bg-soft);
}
.shared-viewer button:disabled {
  opacity: 0.5;
  cursor: default;
}
.viewer-content {
  display: flex;
  gap: 12px;
}
.viewer-pane {
  flex: 1;
  min-width: 0;
}
.viewer-pane h2 {
  margin-bottom: 6px;
  font-weight: 650;
}
.viewer-compare {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.viewer-compare .viewer-editor {
  grid-column: 1 / -1;
  width: 100%;
}
.viewer-plot {
  position: relative;
  height: clamp(300px, 69dvh, 1100px);
  background: var(--vp-c-bg-soft);
}
.viewer-plotly :deep(p) {
  position: absolute;
  padding: 8px;
  background: var(--vp-c-bg-soft);
}
.viewer-plot :deep(iframe) {
  width: 100%;
  height: 100%;
  display: block;
  border: 0;
}
.viewer-editor {
  width: min(34vw, 480px);
  display: grid;
  gap: 8px;
  grid-template-rows: auto auto auto 1fr auto;
}
.viewer-editor textarea {
  min-height: 160px;
  resize: vertical;
  width: 100%;
  padding: 8px;
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  font-family: monospace;
}
.viewer-preview {
  position: relative;
}
.viewer-share-button {
  position: absolute;
  inset-inline-end: 8px;
  inset-block-end: 8px;
}
.viewer-share {
  margin: auto;
  width: min(calc(100% - 24px), 34rem);
  max-height: calc(100% - 24px);
  padding: 16px;
  overflow: auto;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  color: var(--vp-c-text-1);
  background: var(--vp-c-bg);
}
.viewer-share-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}
.viewer-export-actions,
.viewer-share-result {
  margin-top: 12px;
}
label.viewer-share-result {
  display: grid;
  gap: 4px;
}
.viewer-share-result input,
.viewer-share-result textarea {
  width: 100%;
  padding: 4px;
  font-family: monospace;
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
}
.viewer-share-result textarea {
  resize: vertical;
}
.viewer-notice,
.viewer-summary,
.viewer-privacy {
  margin-block: 12px;
}
.viewer-status {
  position: absolute;
  inset: 0 0 auto;
  margin: 0;
  padding: 8px 12px;
  background: var(--vp-c-bg-soft);
}
/* Room for a short description, which arrives with the chart: the text below stays in place. */
.viewer-description {
  min-height: 132px;
}
.viewer-summary h2 {
  font-size: 18px;
  font-weight: 650;
}
.viewer-summary ul {
  list-style: disc;
  padding-inline-start: 22px;
}
.viewer-privacy {
  color: var(--vp-c-text-2);
}
.shared-embedded {
  padding: 0;
  min-height: 0;
}
.shared-embedded .viewer-description {
  min-height: 0;
}
.shared-embedded .viewer-plot {
  height: 100dvh;
}
.shared-embedded .viewer-notice,
.shared-embedded .viewer-summary {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
:global(.hc-embedded-view #VPContent) {
  padding: 0;
}
:global(.hc-embedded-view .VPNav),
:global(.hc-embedded-view .VPFooter) {
  display: none;
}
@media (max-width: 690px) {
  .viewer-content {
    flex-direction: column;
  }
  .viewer-compare {
    grid-template-columns: minmax(0, 1fr);
  }
  .viewer-editor {
    width: 100%;
  }
  .viewer-plot {
    flex: auto;
    width: 100%;
  }
}
</style>
