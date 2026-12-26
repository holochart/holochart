import { componentsReady, createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Font attributes of trace text (CHART-5): weight, style, variant, letter case, lines and shadow,
 * one value per label on points, bars, slices and tiles, and one for all in heatmap cells and a
 * table.
 */
export const meta: ExampleMeta = {
  title: 'Trace fonts: weight, case, lines and shadows',
  description:
    'Text of points, bars, slices, tiles, heatmap cells and a table with every font attribute, most with one value per label.',
  tags: ['dev', 'text', 'font', 'textfont'],
  size: { width: 860, height: 560 },
  // SDF text anti-aliasing varies slightly across GPUs.
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  const text = ['Bold name', 'Small caps', 'word caps', 'Struck out'];
  const perLabel = {
    size: 13,
    weight: ['bold', 'normal', 'normal', 'normal'],
    style: ['normal', 'normal', 'italic', 'normal'],
    variant: ['normal', 'small-caps', 'normal', 'normal'],
    textcase: ['upper', 'normal', 'word caps', 'normal'],
    lineposition: ['none', 'under', 'none', 'through'],
    shadow: ['none', 'none', '2px 2px 0px #a33', 'none'],
  } as const;
  const chart = createChart(el, {
    data: [
      {
        type: 'scatter',
        mode: 'markers+text',
        x: [1, 2, 3, 4],
        y: [1, 2, 1, 2],
        text,
        textposition: 'top center',
        textfont: perLabel,
      },
      {
        type: 'bar',
        orientation: 'h',
        x: [4, 5, 6, 5],
        y: text,
        text,
        textposition: 'inside',
        textfont: perLabel,
        xaxis: 'x2',
        yaxis: 'y2',
      },
      {
        type: 'heatmap',
        z: [
          [1, 2],
          [3, 4],
        ],
        texttemplate: 'cell %{z}',
        textfont: { textcase: 'upper', lineposition: 'under', weight: 'bold' },
        showscale: false,
        xaxis: 'x3',
        yaxis: 'y3',
      },
      {
        type: 'pie',
        labels: text,
        values: [4, 3, 3, 2],
        textinfo: 'label',
        textposition: 'inside',
        textfont: { ...perLabel, size: 11 },
        domain: { x: [0, 0.3], y: [0, 0.45] },
      },
      {
        type: 'treemap',
        labels: text,
        parents: ['', '', '', ''],
        values: [4, 3, 3, 2],
        textfont: perLabel,
        domain: { x: [0.35, 0.65], y: [0, 0.45] },
      },
      {
        type: 'table',
        header: {
          values: ['Header', 'Under'],
          font: { textcase: 'upper', lineposition: ['none', 'under'] },
        },
        cells: {
          values: [
            ['a', 'b'],
            ['c', 'd'],
          ],
          font: {
            variant: ['small-caps', 'normal'],
            lineposition: [['none'], ['over', 'through']],
          },
        },
        domain: { x: [0.7, 1], y: [0, 0.45] },
      },
    ],
    layout: {
      showlegend: false,
      margin: { l: 30, r: 20, t: 20, b: 20 },
      xaxis: { domain: [0, 0.3], range: [0, 5] },
      yaxis: { domain: [0.55, 1], range: [0, 3] },
      xaxis2: { domain: [0.35, 0.65], anchor: 'y2' },
      yaxis2: { domain: [0.55, 1], anchor: 'x2', showticklabels: false },
      xaxis3: { domain: [0.7, 1], anchor: 'y3' },
      yaxis3: { domain: [0.55, 1], anchor: 'x3' },
    },
  });
  return {
    ready: componentsReady(chart),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}
