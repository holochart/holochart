import type { FigureInput } from '@mk7s/holochart-core';
import { iris, prices, samples } from '@mk7s/holochart-examples/express/datasets.mts';

export type PlaygroundSample = 'flowers' | 'prices' | 'distributions';

export function playgroundSample(sample: PlaygroundSample): FigureInput {
  if (sample === 'flowers') {
    const flowers = iris();
    const groups = new Set(flowers.map(({ species }) => species));
    return {
      data: [...groups].map((species) => {
        const rows = flowers.filter((row) => row.species === species);
        return {
          type: 'scatter',
          mode: 'markers',
          name: species,
          x: rows.map((row) => row.sepal_length),
          y: rows.map((row) => row.petal_length),
        };
      }),
      layout: {
        title: { text: 'Synthetic flower measurements' },
        xaxis: { title: { text: 'Sepal length (cm)' } },
        yaxis: { title: { text: 'Petal length (cm)' } },
      },
    };
  }
  if (sample === 'prices') {
    const pricesByDate = prices();
    const tickers = new Set(pricesByDate.map(({ ticker }) => ticker));
    return {
      data: [...tickers].map((ticker) => {
        const rows = pricesByDate.filter((row) => row.ticker === ticker);
        return {
          type: 'scatter',
          mode: 'lines',
          name: ticker,
          x: rows.map((row) => row.date),
          y: rows.map((row) => row.close),
        };
      }),
      layout: {
        title: { text: 'Simulated closing prices' },
        xaxis: { type: 'date' },
        yaxis: { title: { text: 'Closing price' } },
      },
    };
  }
  const { values, labels } = samples();
  return {
    data: values.map((y, i) => ({ type: 'box', name: labels[i]!, y })),
    layout: { title: { text: 'Generated distributions' } },
  };
}
