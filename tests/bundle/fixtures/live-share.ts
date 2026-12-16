import type * as Holochart from '../../../packages/holochart/src/index.ts';
import { startLiveDataset } from '../../../apps/docs/.vitepress/theme/live-share-data.ts';

declare global {
  interface Window {
    demoLiveShare: () => Promise<{ chart: Holochart.Chart; stop: () => void }>;
  }
}

window.demoLiveShare = async () => {
  const { Holochart: hc } = window as unknown as { Holochart: typeof Holochart };
  const el = document.getElementById('root')!;
  el.style.cssText = 'width:600px;height:360px';
  const figure: Holochart.FigureInput = {
    data: [{ type: 'bar', dataset: 'monthly', x: '@month', y: '@value' }],
    datasets: { monthly: { month: ['Apr', 'May'], value: [0, 0] } },
  };
  const chart = hc.createChart(el, figure);
  await chart.ready;
  const stop = startLiveDataset({
    url: 'https://fixture.example/monthly.csv',
    format: 'csv',
    allowedOrigins: ['https://fixture.example'],
    fetch: fetch.bind(window),
    intervalMs: 30_000,
    async onUpdate(monthly) {
      await chart.react({ ...figure, datasets: { monthly } });
      el.dataset['values'] = monthly['value']?.join(',');
    },
  });
  return { chart, stop };
};
