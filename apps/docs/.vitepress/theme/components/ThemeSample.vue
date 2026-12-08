<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { Chart, FigureInput, Template } from '@mk7s/holochart';

const props = defineProps<{
  data: NonNullable<FigureInput['data']>;
  template: Template;
  label: string;
}>();
const stage = ref<HTMLElement>();
const failed = ref(false);
let chart: Chart | undefined;
let observer: IntersectionObserver | undefined;
let disposed = false;

async function draw() {
  observer?.disconnect();
  try {
    const { createChart } = await import('@mk7s/holochart');
    if (disposed || !stage.value) return;
    chart = createChart(stage.value, {
      data: props.data,
      layout: {
        template: props.template,
        autosize: true,
        margin: { l: 40, r: 12, t: 12, b: 38 },
        showlegend: false,
      },
      config: { staticPlot: true, sharedRenderer: true, displayModeBar: false, responsive: true },
    });
    await chart.ready;
  } catch {
    if (!disposed) failed.value = true;
  }
}
watch(
  () => props.template,
  (template) => {
    void chart?.relayout({ template }).catch(() => {
      if (!disposed) failed.value = true;
    });
  },
);
onMounted(() => {
  if (!stage.value) return;
  observer = new IntersectionObserver(
    (entries) => {
      if (entries.some(({ isIntersecting }) => isIntersecting)) void draw();
    },
    { rootMargin: '160px' },
  );
  observer.observe(stage.value);
});
onBeforeUnmount(() => {
  disposed = true;
  observer?.disconnect();
  chart?.destroy();
});
</script>

<template>
  <div ref="stage" class="theme-sample" :aria-label="label"></div>
  <p v-if="failed" role="status">Could not draw this chart.</p>
</template>

<style scoped>
.theme-sample {
  width: 100%;
  height: 220px;
  margin-top: 0.3rem;
}
</style>
