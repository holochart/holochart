/**
 * The look of a `decisiontree` (ADR-030) as plain values, shared by the DOM cards (`cards.ts`) and
 * the Canvas2D painting for image export (`paint.ts`), so that the two agree: colors resolved from
 * the defaulted trace and layout, and the metrics of a card (font sizes, line heights, gaps).
 */
import { toRGBA, type FullLayout, type FullTrace } from '@mk7s/holochart-core';
import { backgroundOf } from '../graph/defaults.ts';
import type { DecisionStatus } from './attributes.ts';
import type { DecisionNode } from './calc.ts';

/** A card's vertical metrics in CSS px, from the body font size. */
export interface CardMetrics {
  readonly width: number;
  readonly padding: number;
  /** Body text. */
  readonly font: number;
  readonly lineHeight: number;
  /** The id at the top left. */
  readonly idFont: number;
  /** Kind tag, badge and edge labels. */
  readonly tinyFont: number;
  readonly tinyLineHeight: number;
  /** Detail, note and link lines. */
  readonly smallFont: number;
  readonly smallLineHeight: number;
  /** Height of the head row (id, kind, badge). */
  readonly headHeight: number;
  /** Space above the body, the detail line, the link row, the note and the progress bar. */
  readonly textGap: number;
  readonly detailGap: number;
  readonly rowGap: number;
  readonly progressHeight: number;
  /** The note's bar and the space after it. */
  readonly noteBar: number;
  readonly noteIndent: number;
  /** Lines a note keeps before it is cut with an ellipsis. */
  readonly noteLines: number;
}

export function cardMetrics(width: number, padding: number, font: number): CardMetrics {
  const tinyFont = Math.max(8, Math.round(font * 0.77));
  const smallFont = Math.max(9, Math.round(font * 0.85));
  return {
    width,
    padding,
    font,
    lineHeight: Math.round(font * 1.6 * 10) / 10,
    idFont: font,
    tinyFont,
    tinyLineHeight: Math.round(tinyFont * 1.3),
    smallFont,
    smallLineHeight: Math.round(smallFont * 1.4 * 10) / 10,
    headHeight: Math.round(font * 1.25),
    textGap: Math.round(font * 0.6),
    detailGap: 4,
    rowGap: 6,
    progressHeight: 3,
    noteBar: 2,
    noteIndent: 9,
    noteLines: 2,
  };
}

/** The colors of a tree, as CSS colors. */
export interface TreeColors {
  /** What the cards sit on (edge labels are backed with it). */
  readonly paper: string;
  readonly card: string;
  readonly text: string;
  readonly muted: string;
  readonly fontFamily: string;
  readonly status: Readonly<Record<DecisionStatus | 'other', string>>;
}

/** `a` moved `t` (0–1) of the way to `b`, as `rgb()`. */
export function mixColors(a: string, b: string, t: number): string {
  const ca = toRGBA(a) ?? [0, 0, 0, 1];
  const cb = toRGBA(b) ?? [1, 1, 1, 1];
  const ch = (i: number): number => Math.round((ca[i]! + (cb[i]! - ca[i]!) * t) * 255);
  return `rgb(${ch(0)}, ${ch(1)}, ${ch(2)})`;
}

/** `color` at `alpha` opacity, as `rgba()`. */
export function withAlpha(color: string, alpha: number): string {
  const c = toRGBA(color) ?? [0.5, 0.5, 0.5, 1];
  const ch = (v: number): number => Math.round(v * 255);
  return `rgba(${ch(c[0])}, ${ch(c[1])}, ${ch(c[2])}, ${Math.round(alpha * c[3] * 1000) / 1000})`;
}

type Container = Readonly<Record<string, unknown>>;

function container(v: unknown): Container {
  return v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Container) : {};
}

function str(v: unknown, fallback: string): string {
  return typeof v === 'string' && v !== '' ? v : fallback;
}

function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

/** The look of the trace: colors and card metrics. */
export function treeLook(
  trace: FullTrace,
  fullLayout: FullLayout,
): { colors: TreeColors; metrics: CardMetrics; levelGap: number; nodeGap: number } {
  const card = container(trace['card']);
  const font = container(card['font']);
  const sc = container(trace['statusColors']);
  const paper = backgroundOf(fullLayout);
  const text = str(font['color'], str(fullLayout.font.color, '#444'));
  const colors: TreeColors = {
    paper,
    card: str(card['bgcolor'], paper),
    text,
    muted: mixColors(text, paper, 0.38),
    fontFamily: str(font['family'], fullLayout.font.family),
    status: {
      waiting: str(sc['waiting'], '#3a4236'),
      'in progress': str(sc['inProgress'], '#ff8000'),
      finished: str(sc['finished'], '#77b780'),
      'not taken': str(sc['notTaken'], '#ca8177'),
      queued: str(sc['queued'], '#0055ff'),
      failed: str(sc['failed'], '#d0504a'),
      other: str(sc['other'], '#7d8578'),
    },
  };
  return {
    colors,
    metrics: cardMetrics(num(card['width'], 248), num(card['padding'], 15), num(font['size'], 13)),
    levelGap: num(trace['levelGap'], 56),
    nodeGap: num(trace['nodeGap'], 20),
  };
}

/** How a card's outline is drawn. */
export interface CardStroke {
  readonly color: string;
  readonly dashed: boolean;
  readonly opacity: number;
}

/** The outline of a card: dashed and faded for branches not taken or failed, dimmed while waiting. */
export function cardStroke(node: DecisionNode, colors: TreeColors): CardStroke {
  const color = colors.status[node.look];
  switch (node.look) {
    case 'not taken':
      return { color: withAlpha(color, 0.75), dashed: true, opacity: 0.6 };
    case 'failed':
      return { color, dashed: false, opacity: 0.85 };
    case 'waiting':
      return { color, dashed: true, opacity: 0.78 };
    default:
      return { color, dashed: false, opacity: 1 };
  }
}

/**
 * The color of the link into `node`: its status color, or the muted text color for a waiting node
 * or one with no known status (whose outline colors are too faint for a line).
 */
export function edgeColor(node: DecisionNode, colors: TreeColors): string {
  return node.look === 'waiting' || node.look === 'other'
    ? withAlpha(colors.muted, 0.7)
    : colors.status[node.look];
}
