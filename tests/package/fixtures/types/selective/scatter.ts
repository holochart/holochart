import { createChart, type Figure } from '@mk7s/holochart/core';
import '@mk7s/holochart/scatter';

const figure: Figure = { data: [{ x: [1, 2], y: [2, 1], mode: 'lines' }] };
createChart(document.body, figure);
createChart(document.body, { data: [{ type: 'scatter', x: [0], y: [1] }] });
// @ts-expect-error Bar is not registered by this program.
createChart(document.body, { data: [{ type: 'bar', y: [2] }] });
// @ts-expect-error Scatter coordinates are arrays, not scalar numbers.
createChart(document.body, { data: [{ type: 'scatter', x: 8 }] });
