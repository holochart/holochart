<script setup lang="ts">
import { ref } from 'vue';
import { withBase } from 'vitepress';
import type { Chart } from '@mk7s/holochart';
import { countPrivateLink } from '../sharing-stats.ts';
import { copySlideWithFeedback, type SlideLook } from '../slide-clipboard.ts';
import SlideExportOptions from './SlideExportOptions.vue';

const props = defineProps<{ chart: () => Chart | undefined }>();
const status = ref('');
const link = ref('');
const componentCode = ref('');
const busy = ref(false);
const countLink = ref(false);
const slidePngRetry = ref(false);
const exportLook = ref<SlideLook>({});

async function share(
  action:
    | 'copy'
    | 'component'
    | 'playground'
    | 'publish'
    | 'png'
    | 'svg'
    | 'pptx'
    | 'slide'
    | 'slide-png',
) {
  if (busy.value) return;
  const chart = props.chart();
  if (!chart) {
    status.value = 'This example does not expose a shareable Holochart figure.';
    return;
  }
  status.value = '';
  busy.value = true;
  try {
    if (action === 'slide' || action === 'slide-png') {
      const doc = chart.element.ownerDocument;
      const pngOnly = action === 'slide-png';
      status.value = 'Preparing slide images…';
      slidePngRetry.value = false;
      const copied = await copySlideWithFeedback(
        doc,
        (options) => chart.toImage(options),
        pngOnly,
        exportLook.value,
      );
      status.value = copied.message;
      slidePngRetry.value = copied.retry;
      return;
    }
    if (action === 'png' || action === 'svg' || action === 'pptx') {
      await chart.downloadImage({ ...exportLook.value, format: action });
      return;
    }
    const [{ chartToSharePayload, createShareLink }, { default: info }] = await Promise.all([
      import('@mk7s/holochart/share'),
      import('@mk7s/holochart/package.json'),
    ]);
    const warnings: string[] = [];
    const payload = chartToSharePayload(chart, {
      holochart: info.version,
      onWarning: ({ message }) => warnings.push(message),
    });
    if (action === 'component') {
      componentCode.value = '';
      const [{ supportsSharedElement, sharedElementCode }, { builtins }] = await Promise.all([
        import('../viewer.ts'),
        import('@mk7s/holochart'),
      ]);
      if (
        !supportsSharedElement(payload.figure, (type) =>
          builtins.some((module) => 'type' in module && module.type === type),
        )
      ) {
        status.value = 'A standalone web component is unavailable for this chart.';
        return;
      }
      componentCode.value = sharedElementCode(payload, info.version);
      const copied = await navigator.clipboard?.writeText(componentCode.value).then(
        () => true,
        () => false,
      );
      status.value = [
        ...warnings,
        copied ? 'Web component code copied.' : 'Select the web component code to copy it.',
      ].join(' ');
      return;
    }
    const viewer = new URL(withBase('/v/'), location.origin);
    const result = await createShareLink(payload, viewer);
    if (warnings.length) status.value = warnings.join(' ');
    if (action === 'copy') {
      link.value = result.kind === 'link' ? result.url : '';
      if (!link.value) {
        status.value = 'Too large for a private link. Open in playground to publish or download.';
        return;
      }
      if (countLink.value) countPrivateLink();
      const copied = await navigator.clipboard?.writeText(link.value).then(
        () => true,
        () => false,
      );
      status.value = [status.value, copied ? 'Private link copied.' : 'Select the link to copy it.']
        .filter(Boolean)
        .join(' ');
      return;
    }
    const playground = new URL(withBase('/playground/'), location.origin);
    if (action === 'publish') playground.searchParams.set('publish', '1');
    if (result.kind === 'link') playground.hash = new URL(result.url).hash;
    else {
      // Same tab and origin, one read, no server and no private data in the query string.
      const key = crypto.randomUUID();
      sessionStorage.setItem(`holochart:handoff:${key}`, JSON.stringify(payload));
      playground.searchParams.set('handoff', key);
    }
    location.assign(playground);
  } catch (error) {
    status.value = error instanceof Error ? error.message : 'This chart could not be shared.';
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="example-share-actions">
    <button type="button" class="example-playground" :disabled="busy" @click="share('playground')">
      Open in playground
    </button>
    <details class="example-share">
      <summary>Share</summary>
      <div class="example-share-panel">
        <p>Private links do not upload the chart and show a generic preview in other apps.</p>
        <button type="button" :disabled="busy" @click="share('copy')">Copy private link</button>
        <label
          ><input v-model="countLink" type="checkbox" /> Include this action in anonymous
          totals</label
        >
        <button type="button" :disabled="busy" @click="share('publish')">
          Publish or get embed code…
        </button>
        <button type="button" :disabled="busy" @click="share('component')">
          Copy web component
        </button>
        <SlideExportOptions v-model="exportLook" :disabled="busy" />
        <button type="button" :disabled="busy" @click="share('slide')">Copy for slides</button>
        <button v-if="slidePngRetry" type="button" :disabled="busy" @click="share('slide-png')">
          Copy slide as PNG only
        </button>
        <button type="button" :disabled="busy" @click="share('png')">Download PNG</button>
        <button type="button" :disabled="busy" @click="share('svg')">Download SVG</button>
        <button type="button" :disabled="busy" @click="share('pptx')">Download PowerPoint</button>
        <input
          v-if="link"
          aria-label="Private link"
          readonly
          :value="link"
          @focus="($event.target as HTMLInputElement).select()"
        />
        <textarea
          v-if="componentCode"
          aria-label="Web component code"
          readonly
          rows="4"
          :value="componentCode"
          @focus="($event.target as HTMLTextAreaElement).select()"
        />
      </div>
    </details>
    <p v-if="status" class="example-share-status" role="status">{{ status }}</p>
  </div>
</template>

<style scoped>
.example-share-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0.5rem 0;
}
.example-playground {
  border: 1px solid var(--vp-c-divider);
  border-radius: 6px;
  padding: 5px 12px;
  color: var(--vp-c-brand-1);
}
.example-share-status {
  width: 100%;
  margin: 0;
}
.example-share {
  position: relative;
  z-index: 3;
  width: max-content;
}
.example-share summary {
  cursor: pointer;
  padding: 6px 12px;
  color: var(--vp-c-brand-1);
}
.example-share-panel {
  position: absolute;
  top: 100%;
  inset-inline-start: 0;
  width: min(20rem, 75vw);
  display: grid;
  gap: 5px;
  padding: 12px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  background: var(--vp-c-bg-elv);
}
.example-share-panel p {
  margin: 0;
  font-size: 13px;
  line-height: 1.45;
}
.example-share-panel button {
  padding: 5px;
  text-align: start;
  color: var(--vp-c-brand-1);
}
.example-share-panel input,
.example-share-panel textarea {
  min-width: 0;
}
</style>
