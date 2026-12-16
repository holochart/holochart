// @vitest-environment jsdom
import type { AxisInfo, ComponentDrawContext } from '@mk7s/holochart-runtime';
import { afterEach, expect, it, vi } from 'vitest';
import { annotationEditFields } from '../annotations/edit.ts';
import type { AnnotationGeometry } from '../annotations/layout.ts';
import { axisEditFields } from '../axes/edit.ts';
import type { LabelItem } from '../axes/geometry.ts';
import { legendEditFields } from '../legend/edit.ts';
import type { LegendEntry } from '../legend/layout.ts';
import { titleEditFields } from '../title/edit.ts';
import { editEnabled, updateEditControls } from './editing.ts';

const label: LabelItem = {
  text: 'Label',
  x: 24,
  y: 40,
  anchorX: 'left',
  anchorY: 'top',
  angle: 0,
  font: { family: 'sans-serif', size: 12 },
  color: [0, 0, 0, 1],
};

const box = { left: 20, top: 20, width: 100, height: 80 };

function setup(fullLayout: Record<string, unknown> = {}, config: object = {}) {
  const host = document.createElement('div');
  document.body.append(host);
  const relayout = vi.fn().mockResolvedValue(undefined);
  const restyle = vi.fn().mockResolvedValue(undefined);
  const add = vi.fn();
  const remove = vi.fn();
  const ctx = {
    add,
    remove,
    chart: { element: host, config, relayout, restyle },
    width: 500,
    height: 400,
    plotArea: { x: 50, y: 40, width: 200, height: 200 },
    fullConfig: { editable: true, edits: {} },
    fullLayout,
  } as unknown as ComponentDrawContext;
  return { ctx, host, relayout, restyle, add, remove };
}

function geometry(index: number, arrow = false): AnnotationGeometry {
  return {
    index,
    label,
    head: { x: 60, y: 50 },
    tail: { x: 40, y: 80 },
    box: { cx: 40, cy: 80 },
    arrow: arrow ? {} : undefined,
  } as AnnotationGeometry;
}

afterEach(() => {
  document.body.replaceChildren();
});

it('uses the most recent fields when the optional editor finishes loading', async () => {
  const { ctx, host, add, remove } = setup();
  const initial = updateEditControls(undefined, ctx, (module) =>
    module.titleEditFields(ctx, 'Before', label),
  )!;
  updateEditControls(initial, ctx, (module) => module.titleEditFields(ctx, 'After', label));
  expect(host.querySelector('button')).toBeNull();

  await add.mock.calls[0]![0].ready;
  expect(remove).toHaveBeenCalledWith(add.mock.calls[0]![0]);
  host.querySelector('button')!.click();
  expect(host.querySelector('textarea')?.value).toBe('After');
  expect(updateEditControls(initial, ctx, [])).toBeUndefined();
  expect(host.children).toHaveLength(0);
});

it('does not mount a pending editor after the view is disposed', async () => {
  const { ctx, host, add } = setup();
  const editor = updateEditControls(undefined, ctx, titleEditFields(ctx, 'Title', label))!;
  editor.dispose();
  await add.mock.calls[0]![0].ready;
  expect(host.children).toHaveLength(0);
});

it('respects editing opt-outs, static rendering and image exports', () => {
  const { ctx } = setup({}, { edits: { titleText: false } });
  expect(editEnabled(ctx, 'titleText')).toBe(false);
  expect(editEnabled(ctx, 'axisTitleText')).toBe(true);
  expect(editEnabled({ ...ctx, exporting: true }, 'axisTitleText')).toBe(false);
  expect(
    editEnabled({ ...ctx, fullConfig: { ...ctx.fullConfig!, staticPlot: true } }, 'axisTitleText'),
  ).toBe(false);
});

it('updates the layout keys of a chart title and a secondary axis title', () => {
  const { ctx, relayout } = setup();
  const axis = {
    id: 'y2',
    name: 'yaxis2',
    full: { title: { text: 'Old name' } },
  } as unknown as AxisInfo;
  const fields = [
    ...titleEditFields(ctx, 'Chart', label),
    ...axisEditFields(ctx, [{ axis, label }]),
  ];
  for (const field of fields) if ('commit' in field) field.commit('New name');
  expect(relayout).toHaveBeenNthCalledWith(1, { 'title.text': 'New name' }, { gui: true });
  expect(relayout).toHaveBeenNthCalledWith(2, { 'yaxis2.title.text': 'New name' }, { gui: true });
  expect(titleEditFields({ ...ctx, chart: undefined }, 'Chart', label)).toEqual([]);
  expect(axisEditFields({ ...ctx, chart: undefined }, [{ axis, label }])).toEqual([]);
});

it('maps annotation text and both arrow handles to the editable annotation index', async () => {
  const { ctx, relayout } = setup({ annotations: [{ _index: 2, text: 'Old note' }] });
  const move = vi.fn().mockResolvedValue(undefined);
  const fields = annotationEditFields(
    ctx,
    [geometry(-1), geometry(1), geometry(2, true)],
    { text: true, position: true, tail: true },
    move,
  );
  expect(fields.map((field) => field.key)).toEqual([
    'position-1',
    'annotations[2].text',
    'position-2',
    'tail-2',
  ]);
  for (const field of fields) {
    if ('commit' in field) field.commit('Revised');
    else await field.move(2, -3);
  }
  expect(relayout).toHaveBeenCalledWith({ 'annotations[2].text': 'Revised' }, { gui: true });
  expect(move.mock.calls).toEqual([
    [1, 'position', 2, -3],
    [2, 'position', 2, -3],
    [2, 'tail', 2, -3],
  ]);
  expect(
    annotationEditFields(ctx, [geometry(1)], { text: false, position: false, tail: true }, move),
  ).toEqual([]);
});

it('keeps a secondary scrolling legend and its trace edits independent', async () => {
  const { ctx, relayout, restyle } = setup({
    legend2: { title: { text: 'Group' }, x: 0.8, y: 0.7, xref: 'paper', yref: 'container' },
  });
  const entry = { index: 4, name: 'Revenue', markup: '<b>Revenue</b>' } as LegendEntry;
  const fields = legendEditFields(
    ctx,
    'legend2',
    box,
    [{ label }, { label, entry }, { label: { ...label, y: 200 }, entry }],
    5,
    true,
  );
  expect(fields.map((field) => field.key)).toEqual(['title', 'trace-4', 'position']);
  for (const field of fields) {
    if ('commit' in field) field.commit('Sales');
    else await field.move(20, 40);
  }
  expect(restyle).toHaveBeenCalledWith({ name: 'Sales' }, [4]);
  expect(relayout).toHaveBeenNthCalledWith(1, { 'legend2.title.text': 'Sales' }, { gui: true });
  expect(relayout).toHaveBeenNthCalledWith(
    2,
    { 'legend2.x': expect.closeTo(0.9), 'legend2.y': expect.closeTo(0.6) },
    { gui: true },
  );
});
