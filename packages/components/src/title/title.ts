/**
 * Figure title and subtitle (plan E5.1): `title.{text, font, x, y, xref, yref, xanchor, yanchor,
 * pad, automargin}` and `title.subtitle.{text, font}`, drawn as SDF text in the overlay.
 *
 * Core's base layout declares the original `title` attributes; this component re-declares the
 * container with `subtitle`, `pad` and `automargin` added (a component's layout attributes replace
 * the base container of the same name).
 */
import { attr, fontSchema, layoutSchema, type FullLayout } from '@mk7s/holochart-core';
import type { ViewportRect } from '@mk7s/holochart-render';
import type {
  ComponentDrawContext,
  ComponentModule,
  ComponentPointerEvent,
  ComponentUpdatePlan,
  ComponentView,
  MarginPush,
} from '@mk7s/holochart-runtime';
import type { LabelItem } from '../axes/geometry.ts';
import { TextBatch } from '../shared/batches.ts';
import { editEnabled, updateEditControls } from '../shared/editing.ts';
import { overlayTransform } from '../shared/host.ts';
import {
  handleLinkPointer,
  inheritFont,
  LINE_HEIGHT,
  measureStyled,
  oracleMeasure,
  rgba,
  styledText,
  textFont,
  type FullFont,
  type MeasureLine,
} from '../shared/text.ts';

const TITLE_EDIT = ['layout', 'plot'] as const;

/** The `title` container with subtitle, padding and automargin (plan E5.1). @internal */
export const titleAttributes = attr.object(
  {
    ...layoutSchema.children.title.children,
    subtitle: attr.object(
      {
        text: attr.string({ dflt: '', description: 'Subtitle text, drawn below the title.' }),
        font: fontSchema('Subtitle font. Defaults to `layout.font`.'),
      },
      { editType: TITLE_EDIT, description: 'Subtitle.' },
    ),
    pad: attr.object(
      {
        t: attr.number({ dflt: 0, description: 'Padding above the title, px (`yanchor: top`).' }),
        r: attr.number({
          dflt: 0,
          description: 'Padding right of the title, px (`xanchor: right`).',
        }),
        b: attr.number({
          dflt: 0,
          description: 'Padding below the title, px (`yanchor: bottom`).',
        }),
        l: attr.number({
          dflt: 0,
          description: 'Padding left of the title, px (`xanchor: left`).',
        }),
      },
      {
        editType: TITLE_EDIT,
        description: 'Padding between the title and its anchor, applied on the anchored side only.',
      },
    ),
    automargin: attr.boolean({
      dflt: false,
      description:
        'Grow the top margin so the title (and subtitle) fit. With `yref: paper` the title then sits right above the plot area.',
    }),
  },
  { editType: TITLE_EDIT, description: 'Figure title.' },
);

interface FullTitle {
  text: string;
  font: FullFont;
  x: number;
  y: number | 'auto';
  xref: 'container' | 'paper';
  yref: 'container' | 'paper';
  xanchor: 'auto' | 'left' | 'center' | 'right';
  yanchor: 'auto' | 'top' | 'middle' | 'bottom';
  subtitle: { text: string; font: Partial<FullFont> };
  pad: { t: number; r: number; b: number; l: number };
  automargin: boolean;
}

/** Gap between title and subtitle, px. */
const SUBTITLE_GAP = 2;

/** Ink above and below the baseline, and Plotly's gap from a title's ink to the subtitle, in em. */
const ASCENT = 0.905;
const DESCENT = 0.212;
const SUBTITLE_PADDING = 1.6;

/** Resolved title layout: labels in container px and the top-margin push. @internal */
export interface TitleLayout {
  labels: LabelItem[];
  push: MarginPush | undefined;
}

function titleOf(fullLayout: FullLayout): FullTitle | undefined {
  const t = fullLayout['title'] as FullTitle | undefined;
  return t && typeof t === 'object' ? t : undefined;
}

/** Height of the title + subtitle block and its pieces. */
function blocks(t: FullTitle, fullLayout: FullLayout, measure: MeasureLine) {
  const title = styledText(t.text, textFont(t.font));
  const base = fullLayout.font as FullFont;
  const plotly = fullLayout.margin.gutter === undefined;
  const subFull = inheritFont(
    t.subtitle?.font,
    plotly ? { ...base, size: Math.round(0.7 * t.font.size) } : base,
  );
  const subtitle = styledText(t.subtitle?.text ?? '', textFont(subFull));
  const main = measureStyled(title, measure);
  const sub = measureStyled(subtitle, measure);
  const gap = main.height > 0 && sub.height > 0 ? SUBTITLE_GAP : 0;
  return {
    text: title.text,
    subText: subtitle.text,
    font: title.font,
    subFont: subtitle.font,
    runs: title.runs,
    subRuns: subtitle.runs,
    subFull,
    main,
    sub,
    height: main.height + gap + sub.height,
    gap,
  };
}

/** Height of the title and subtitle as Plotly measures it: from the ink, not from line boxes. */
function inkHeight({ main, sub, font, subFont }: ReturnType<typeof blocks>): number {
  const ascent = Math.round(ASCENT * subFont.size);
  const ink = ({ height, lines }: { height: number; lines: number }, { size }: { size: number }) =>
    height > 0
      ? Math.round(ASCENT * size) + Math.round(DESCENT * size) + (lines - 1) * LINE_HEIGHT * size
      : 0;
  const gap = main.height > 0 && sub.height > 0 ? SUBTITLE_PADDING * subFont.size - ascent : 0;
  return ink(main, font) + gap + ink(sub, subFont);
}

/**
 * Title placement (Plotly semantics): `x`/`y` in container or paper fractions; `auto` anchors pick
 * left/center/right (top/middle/bottom) by thirds; `y: 'auto'` centers the block in the top
 * margin (or, with `automargin` and `yref: paper`, sets it right above the plot area). `pad`
 * applies on the anchored side.
 * @internal
 */
export function titleLayout(
  fullLayout: FullLayout,
  size: { width: number; height: number },
  plotArea: Readonly<ViewportRect>,
  margin: { t: number },
  measure: MeasureLine,
): TitleLayout {
  const t = titleOf(fullLayout);
  if (!t) return { labels: [], push: undefined };
  const b = blocks(t, fullLayout, measure);
  if (b.height <= 0) return { labels: [], push: undefined };

  const xanchor =
    t.xanchor !== 'auto' ? t.xanchor : t.x < 1 / 3 ? 'left' : t.x > 2 / 3 ? 'right' : 'center';
  let x = t.xref === 'paper' ? plotArea.x + t.x * plotArea.width : t.x * size.width;
  if (xanchor === 'left') x += t.pad.l;
  else if (xanchor === 'right') x -= t.pad.r;

  // Plotly: with `automargin` the title has a fixed place. A paper-referenced one sits right above
  // (`y: 1`) or below (`y: 0`) the plot area; a container-referenced one is at the top by default.
  const paper = t.yref === 'paper';
  const y0 = !t.automargin ? t.y : paper ? (t.y === 0 ? 0 : 1) : t.y === 'auto' ? 1 : t.y;

  const at = Number(y0);
  const yanchor =
    t.yanchor !== 'auto'
      ? t.yanchor
      : t.automargin
        ? (paper ? at > 0 : at < 0.5)
          ? 'bottom'
          : 'top'
        : at > 2 / 3
          ? 'top'
          : at < 1 / 3
            ? 'bottom'
            : 'middle';

  // The share of the block above its anchor.
  const above = yanchor === 'top' ? 0 : yanchor === 'bottom' ? 1 : 0.5;

  // The side a container-referenced title reserves room on, and the margin it needs there.
  const side = at > 0.5 ? 't' : 'b';
  const { gutter } = fullLayout.margin;
  const plotly = gutter === undefined;
  const height = plotly ? inkHeight(b) : b.height;
  const depth = paper
    ? height
    : side === 't'
      ? (1 - at) * size.height + (1 - above) * height
      : at * size.height + above * height;
  const need = Math.ceil(depth + t.pad.t + t.pad.b);
  // Plotly leaves a margin the title fits in alone, even when a legend then lies over the title.
  const pushes = t.automargin && (!plotly || need > fullLayout.margin[side]);

  // Top of the block, container px.
  let top = (margin.t - b.height) / 2;
  if (y0 !== 'auto') {
    top = paper ? plotArea.y + (1 - at) * plotArea.height : (1 - at) * size.height;
    top += (above ? 0 : t.pad.t) - (above === 1 ? t.pad.b : 0) - (plotly ? 0 : above * b.height);
  }
  let subTop = top + b.main.height + b.gap;
  if (plotly) {
    if (y0 === 'auto') top = margin.t / 2 + (t.yanchor === 'top' ? t.pad.t : 0);
    // `top` is Plotly's `y`: baselines are placed from there, by a share of the font size.
    const dy =
      y0 === 'auto' && above === 0.5 ? 0 : 0.7 * (1 - above) + (pushes ? 0.6 * (0.5 - above) : 0);
    const breaks = b.main.lines - 1;
    const several = pushes ? (at === 0 ? 1 : -1) * (LINE_HEIGHT * breaks + 0.35) : 0;
    const baseline = top + (breaks > 0 ? several : dy) * b.font.size;
    // A line box starts one font size above its baseline.
    top = baseline - b.font.size;
    if (b.text !== '') {
      const bottom = baseline + breaks * LINE_HEIGHT * b.font.size + DESCENT * b.font.size;
      subTop = bottom + (SUBTITLE_PADDING + (pushes ? dy : 0) - 1) * b.subFont.size;
    } else subTop = top;
  }

  // A horizontal colorbar over the plot area moves the title up (see `colorbarMarginPush`).
  top -= (fullLayout['_titleShift'] as number | undefined) ?? 0;

  const labels: LabelItem[] = [];
  if (b.text !== '') {
    labels.push({
      text: b.text,
      x,
      y: top,
      anchorX: xanchor,
      anchorY: 'top',
      angle: 0,
      font: b.font,
      color: rgba(t.font.color),
      ...(b.runs ? { runs: b.runs } : {}),
    });
  }
  if (b.subText !== '') {
    labels.push({
      text: b.subText,
      x,
      y: subTop,
      anchorX: xanchor,
      anchorY: 'top',
      angle: 0,
      font: b.subFont,
      color: rgba(b.subFull.color),
      ...(b.subRuns ? { runs: b.subRuns } : {}),
    });
  }

  let push: MarginPush | undefined;
  if (pushes) {
    // Plotly's `applyTitleAutoMargin`: a container-referenced title reserves its room on its side
    // (the upper or lower half it is in), on top of what other components push there, so a top
    // legend stacks under it; a paper-referenced one pushes like any other component.
    push = paper ? { [side]: need } : { [side]: need, reserved: true };
  }
  return { labels, push };
}

class TitleView implements ComponentView {
  readonly #text: TextBatch;
  #editor: ReturnType<typeof updateEditControls>;
  #label: LabelItem | undefined;

  constructor(ctx: ComponentDrawContext) {
    this.#text = new TextBatch(ctx, ctx.primitives, ctx.overlay);
    this.#draw(ctx);
  }

  update(ctx: ComponentDrawContext, plan: ComponentUpdatePlan): void {
    if (plan.layout || plan.stages.has('plot') || plan.stages.has('style')) this.#draw(ctx);
    else this.#syncEditor(ctx);
  }

  #draw(ctx: ComponentDrawContext): void {
    const lay = titleLayout(ctx.fullLayout, ctx, ctx.plotArea, ctx.margin, oracleMeasure);
    this.#text.setTransform(overlayTransform(ctx.height));
    this.#text.set(lay.labels);
    this.#label = lay.labels[0];
    this.#syncEditor(ctx);
  }

  #syncEditor(ctx: ComponentDrawContext): void {
    const title = titleOf(ctx.fullLayout);
    const label = this.#label;
    this.#editor = updateEditControls(
      this.#editor,
      ctx,
      label && title?.text && editEnabled(ctx, 'titleText')
        ? ({ titleEditFields }) => titleEditFields(ctx, title.text, label)
        : [],
    );
  }

  handlePointer(event: ComponentPointerEvent): boolean {
    return (
      handleLinkPointer(event, this.#text.linkAt(event.x, event.y)) ||
      (this.#editor?.handlePointer(event) ?? false)
    );
  }

  dispose(): void {
    this.#editor?.dispose();
  }
}

/** The figure title component (`layout.title`, E5.1). */
export const titleComponent: ComponentModule = {
  name: 'title',
  order: 10,
  // Subtitle font fields left unset inherit `layout.font` when drawn (nothing extra to default).
  layoutSchema: { title: titleAttributes },
  pushMargin(ctx) {
    const t = titleOf(ctx.fullLayout);
    if (!t?.automargin) return undefined;
    // The push only depends on text sizes, so no plot area is needed.
    return titleLayout(
      ctx.fullLayout,
      ctx,
      { x: 0, y: 0, width: ctx.width, height: ctx.height },
      { t: 0 },
      oracleMeasure,
    ).push;
  },
  draw: {
    create: (ctx) => new TitleView(ctx),
  },
};
