<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';
import type { Chart, FigureInput } from '@mk7s/holochart';

const props = defineProps<{ figure: FigureInput; thumbnail?: boolean }>();
const emit = defineEmits<{ ready: [chart: Chart, element: HTMLElement]; error: [error: string] }>();
const host = ref<HTMLElement>();
const message = ref('');
let generation = 0;
let chart: Chart | undefined;
let observed = false;

function reset() {
  generation++;
  chart?.destroy();
  chart = undefined;
}

watch(
  [host, () => props.figure],
  async ([el, figure]) => {
    if (!el) return;
    reset();
    message.value = '';
    const version = generation;
    try {
      const hc = await import('@mk7s/holochart');
      if (figure.data?.some((trace) => 'type' in trace && trace.type === 'scattergeo')) {
        await import('@mk7s/holochart/geo');
      }
      if (generation !== version || !el.isConnected) return;
      if (props.thumbnail && !observed && typeof IntersectionObserver !== 'undefined') {
        await new Promise<void>((resolve) => {
          const io = new IntersectionObserver((entries) => {
            if (entries.some((entry) => entry.isIntersecting)) {
              observed = true;
              stop();
            }
          });
          const stop = () => {
            io.disconnect();
            cancelObservation = undefined;
            resolve();
          };
          cancelObservation = stop;
          io.observe(el);
        });
      }
      if (generation !== version || !el.isConnected) return;
      chart = hc.createChart(el, {
        ...figure,
        layout: props.thumbnail
          ? {
              ...figure.layout,
              margin: { l: 28, b: 24, r: 8, t: 8 },
              showlegend: false,
              autosize: true,
            }
          : { ...figure.layout, autosize: true, dragmode: 'pan' },
        config: {
          untrusted: true,
          responsive: true,
          displayModeBar: !props.thumbnail,
          staticPlot: !!props.thumbnail,
          scrollZoom: !props.thumbnail,
          sharedRenderer: !!props.thumbnail,
        },
      });
      await chart.ready;
      if (generation === version && chart && !props.thumbnail) emit('ready', chart, el);
    } catch (error) {
      if (generation !== version) return;
      message.value = error instanceof Error ? error.message : String(error);
      emit('error', message.value);
    }
  },
  { flush: 'post' },
);

let cancelObservation: (() => void) | undefined;
watch(
  () => props.figure,
  () => cancelObservation?.(),
  { flush: 'sync' },
);
onBeforeUnmount(() => {
  cancelObservation?.();
  reset();
});
</script>

<template>
  <div class="open-plot" :class="{ thumbnail }">
    <div ref="host" class="plot-host" :aria-hidden="thumbnail || undefined"></div>
    <p v-if="message" class="plot-error" :role="thumbnail ? undefined : 'alert'">{{ message }}</p>
  </div>
</template>

<style scoped>
.open-plot {
  position: relative;
  width: 100%;
}
.plot-host {
  height: 420px;
  width: 100%;
}
.thumbnail .plot-host {
  height: 110px;
  pointer-events: none;
}
.plot-error {
  font-size: 0.9rem;
  color: var(--vp-c-danger-1);
}
</style>
