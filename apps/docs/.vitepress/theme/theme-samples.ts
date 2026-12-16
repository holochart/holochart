import type { FigureInput } from '@mk7s/holochart-core';

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];

/** Identical data and presentation settings for every preview and generated theme. */
export const themeSamples = [
  {
    label: 'Line · Orders',
    data: [
      { type: 'scatter', mode: 'lines', x: months, y: [13, 12, 17, 22, 19, 24], name: 'Online' },
      { type: 'scatter', mode: 'lines', x: months, y: [9, 8, 11, 9, 14, 17], name: 'In store' },
    ],
  },
  {
    label: 'Bar · Sales by region',
    data: [
      { type: 'bar', x: ['West', 'North', 'East'], y: [12, 15, 8], name: '2025' },
      { type: 'bar', x: ['West', 'North', 'East'], y: [14, 18, 16], name: '2026' },
    ],
  },
  {
    label: 'Scatter · Distance and time',
    data: [
      {
        type: 'scatter',
        mode: 'markers',
        x: [1, 2, 3, 4, 6, 6.5],
        y: [8, 12, 9, 18, 20, 18],
        name: 'Rail',
      },
      {
        type: 'scatter',
        mode: 'markers',
        x: [2, 3, 5, 5.4, 7, 8],
        y: [14, 16, 21, 19, 24, 22],
        name: 'Road',
      },
    ],
  },
  {
    label: 'Heatmap · Activity',
    data: [
      {
        type: 'heatmap',
        x: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
        y: ['AM', 'PM', 'Eve'],
        z: [
          [2, 5, 6, 4, 3],
          [6, 9, 10, 8, 7],
          [3, 6, 8, 6, 4],
        ],
        showscale: false,
      },
    ],
  },
  {
    label: 'Histogram · Delivery times',
    data: [
      {
        type: 'histogram',
        x: [1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 5, 5, 6, 7],
        nbinsx: 7,
      },
    ],
  },
  {
    label: 'Pie · Budget split',
    data: [
      {
        type: 'pie',
        labels: ['Product', 'Support', 'People', 'Other'],
        values: [38, 26, 21, 15],
        hole: 0.35,
      },
    ],
  },
] satisfies readonly { label: string; data: NonNullable<FigureInput['data']> }[];
