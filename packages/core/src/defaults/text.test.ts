import { describe, expect, it } from 'vitest';
import { fixtureRegistry } from '../__fixtures__/modules.ts';
import { supplyDefaults } from './supply-defaults.ts';
import type { FullLayout, FullTrace } from './types.ts';
import { supplyTexts } from './text.ts';

const texts = (layout: Record<string, unknown>, data: Record<string, unknown>[] = []) => {
  supplyTexts(layout as unknown as FullLayout, data as unknown as FullTrace[]);
  return { layout, data };
};

describe('placeholder titles', () => {
  it('hides what the chart editor writes into empty titles, and nothing else', () => {
    const { layout, data } = texts(
      {
        title: {
          text: 'Click to enter Plot title',
          subtitle: { text: 'Click to enter Plot subtitle' },
        },
        xaxis2: { title: { text: 'Click to enter X2 axis title' } },
        yaxis: { title: { text: 'Click to enter' } },
        coloraxis: { colorbar: { title: { text: 'Click to enter Colorscale title' } } },
      },
      [{ marker: { colorbar: { title: { text: 'Click to enter Colorscale title' } } } }],
    );
    expect(layout).toEqual({
      title: { text: '', subtitle: { text: '' } },
      xaxis2: { title: { text: '' } },
      yaxis: { title: { text: 'Click to enter' } },
      coloraxis: { colorbar: { title: { text: '' } } },
    });
    expect(data).toEqual([{ marker: { colorbar: { title: { text: '' } } } }]);
  });
});

describe('meta in texts', () => {
  it('fills titles, labels and trace names, and leaves the input alone', () => {
    const figure = {
      data: [{ y: [1], name: '%{meta.city} %{layout.meta[0]}', meta: { city: 'Oslo' } }],
      layout: {
        meta: ['A', 'B'],
        title: { text: '%{meta[1]} and %{data[0].meta.city}%{meta[9]}%{}%{meta[}' },
        xaxis: { title: { text: '%{meta[0]}' } },
      },
    };
    const before = structuredClone(figure);
    const { fullData, fullLayout } = supplyDefaults(figure, fixtureRegistry(), {
      onIssue: () => {},
    });
    expect(fullData[0]?.name).toBe('Oslo A');
    expect(fullLayout.title?.text).toBe('B and Oslo');
    expect((fullLayout.xaxis?.title as { text: string }).text).toBe('A');
    expect(figure).toEqual(before);
  });

  it("uses the layout's meta in a trace without its own", () => {
    const { data } = texts({ meta: { unit: 'kg' } }, [
      { name: '%{meta.unit}', colorbar: { title: { text: 'in %{meta.unit}' } } },
    ]);
    expect(data).toEqual([{ name: 'kg', colorbar: { title: { text: 'in kg' } } }]);
  });

  it('fills lists but no argument of a button, and nothing without meta', () => {
    const menu = { label: '%{meta}', args: [{ text: '%{meta}' }] };
    const { layout } = texts({ meta: 'M', updatemenus: [{ buttons: [menu] }] });
    expect(layout['updatemenus']).toEqual([
      { buttons: [{ label: 'M', args: [{ text: '%{meta}' }] }] },
    ]);
    expect(texts({ title: { text: '%{meta}' } }, [{ name: '%{meta}' }])).toEqual({
      layout: { title: { text: '%{meta}' } },
      data: [{ name: '%{meta}' }],
    });
  });
});
