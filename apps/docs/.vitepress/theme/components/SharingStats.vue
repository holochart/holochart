<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, nextTick } from 'vue';
import { withBase } from 'vitepress';
import type { Chart } from '@mk7s/holochart';
import ExampleShare from './ExampleShare.vue';

const events = {
  'link-made': 'Private links counted',
  published: 'Charts published',
  'embed-load': 'Embeds loaded',
  'preview-serve': 'Previews served',
  'attribution-click': 'Attribution clicks',
  'playground-open': 'Playground opens',
} as const;
type Row = { date: string } & Record<keyof typeof events, number>;
const rows = ref<Row[]>();
const container = ref<HTMLElement>();
const loading = ref(true);
const drawn = ref(false);
const controller = new AbortController();
let chart: Chart | undefined;

onMounted(async () => {
  try {
    const response = await fetch(withBase('/api/sharing-stats'), {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
    });
    if (!response.ok) return;
    const data = await response.json();
    if (!Array.isArray(data.days)) return;
    rows.value = data.days;
    await nextTick();
    const { createChart } = await import('@mk7s/holochart');
    if (!container.value || controller.signal.aborted || !rows.value) return;
    const day = rows.value.map((row) => row.date);
    chart = createChart(container.value, {
      data: Object.entries(events).map(([key, name]) => ({
        type: 'scatter',
        mode: 'lines+markers',
        name,
        x: day,
        y: rows.value!.map((row) => row[key as keyof typeof events] ?? 0),
      })),
      layout: { title: { text: 'Sharing activity by day' }, yaxis: { rangemode: 'tozero' } },
      config: { responsive: true },
    });
    await chart.ready;
    if (!controller.signal.aborted) drawn.value = true;
  } catch {
    // The source table remains available if the display cannot draw a chart.
  } finally {
    loading.value = false;
  }
});
onBeforeUnmount(() => {
  controller.abort();
  chart?.destroy();
});
</script>

<template>
  <p v-if="loading" role="status">Loading sharing totals…</p>
  <p v-else-if="!rows">This host does not expose sharing totals.</p>
  <template v-if="rows">
    <div ref="container" aria-label="Daily sharing activity" style="height: 390px"></div>
    <ExampleShare v-if="drawn" :chart="() => chart" />
    <details>
      <summary>Daily counts as a table</summary>
      <table>
        <caption>
          Daily sharing activity (UTC)
        </caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th v-for="event in events" :key="event" scope="col">{{ event }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in [...rows].reverse()" :key="row.date">
            <th scope="row">{{ row.date }}</th>
            <td v-for="(_, event) in events" :key="event">{{ row[event] }}</td>
          </tr>
        </tbody>
      </table>
    </details>
  </template>
</template>
