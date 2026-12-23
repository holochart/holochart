// @vitest-environment jsdom
import type { AxisInfo, ComponentDrawContext } from '@mk7s/holochart-runtime';
import { afterEach, expect, it, vi } from 'vitest';
import { annotationEditFields, moveAnnotation } from '../annotations/edit.ts';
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
    width: 40,
    height: 20,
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
  const at = { x: 0.5, y: 0.5, xref: 'paper', yref: 'paper' };
  const arrow = { ...at, showarrow: true, axref: 'pixel', ayref: 'pixel', ax: 25, ay: -30 };
  const { ctx, relayout } = setup({
    annotations: [
      { ...at, _index: 1, showarrow: false },
      { ...arrow, _index: 2, text: 'Old note' },
    ],
  });
  const fields = annotationEditFields(ctx, [geometry(-1), geometry(1), geometry(2, true)], {
    text: true,
    position: true,
    tail: true,
  });
  expect(fields.map((field) => field.key)).toEqual([
    'position-1',
    'annotations[2].text',
    'position-2',
    'tail-2',
  ]);
  for (const field of fields) {
    if ('commit' in field) field.commit('Revised');
    else await field.move(2, -4);
  }
  const moved = [expect.closeTo(0.51), expect.closeTo(0.52)];
  expect(relayout.mock.calls).toEqual([
    [{ 'annotations[1].x': moved[0], 'annotations[1].y': moved[1] }, { gui: true }],
    [{ 'annotations[2].text': 'Revised' }, { gui: true }],
    [{ 'annotations[2].x': moved[0], 'annotations[2].y': moved[1] }, { gui: true }],
    [{ 'annotations[2].ax': 27, 'annotations[2].ay': -34 }, { gui: true }],
  ]);
  const tails = { text: false, position: false, tail: true };
  expect(annotationEditFields(ctx, [geometry(1)], tails)).toEqual([]);
  expect(moveAnnotation(ctx, geometry(1), 'position', 0, 0)).toBeUndefined();
});

it('moves an auto-anchored annotation by exactly the distance dragged', () => {
  const at = { x: 0.6, y: 0.6, xref: 'paper', yref: 'paper', xanchor: 'auto', yanchor: 'auto' };
  const note = { ...at, _index: 1, showarrow: false, xshift: 0, yshift: 0 };
  const { ctx, relayout } = setup({ annotations: [note] });
  // A 40 × 20 px box centered at (170, 120) goes 40 px right and 40 px up, across two thirds.
  const g = { ...geometry(1), box: { ...geometry(1).box, cx: 170, cy: 120 } };
  void moveAnnotation(ctx, g, 'position', 40, -40);
  // Now anchored right and top: its right edge is at 230 px and its top edge at 70 px.
  expect(relayout).toHaveBeenCalledWith(
    { 'annotations[1].x': expect.closeTo(0.9), 'annotations[1].y': expect.closeTo(0.85) },
    { gui: true },
  );
});

it('moves an auto-anchored legend by exactly the distance dragged', async () => {
  const legend = { x: 0, y: 1, xref: 'paper', yref: 'paper', xanchor: 'auto', yanchor: 'auto' };
  const { ctx, relayout } = setup({ legend });
  // The 100 × 80 px box hangs from the top of the plot area; 80 px down it spans y 0.2 to 0.6,
  // which `auto` anchors at the bottom.
  const top = { ...box, left: 50, top: 40 };
  const [position] = legendEditFields(ctx, 'legend', top, [], 0, true);
  if (position && 'move' in position) await position.move(0, 80);
  expect(relayout).toHaveBeenCalledWith(
    { 'legend.x': 0, 'legend.y': expect.closeTo(0.2) },
    { gui: true },
  );
});

it('loads the edit controls again after a failed download', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const { ctx, host, add, remove } = setup();
  const failing = () => {
    throw new Error('offline');
  };
  const editor = updateEditControls(undefined, ctx, failing)!;
  // Readiness still resolves: a chart without its editor is drawn.
  await expect(add.mock.calls[0]![0].ready).resolves.toBeUndefined();
  expect(warn).toHaveBeenCalledOnce();
  expect(remove).toHaveBeenCalledOnce();
  expect(updateEditControls(editor, ctx, titleEditFields(ctx, 'Title', label))).toBe(editor);
  expect(host.querySelectorAll('button')).toHaveLength(1);
  warn.mockRestore();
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
  expect(restyle).toHaveBeenCalledWith({ name: 'Sales' }, [4], { gui: true });
  expect(relayout).toHaveBeenNthCalledWith(1, { 'legend2.title.text': 'Sales' }, { gui: true });
  expect(relayout).toHaveBeenNthCalledWith(
    2,
    { 'legend2.x': expect.closeTo(0.9), 'legend2.y': expect.closeTo(0.6) },
    { gui: true },
  );
});
