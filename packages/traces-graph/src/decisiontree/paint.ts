/**
 * The Canvas2D painting of a `decisiontree` for image exports (ADR-030): the DOM cards are not part
 * of the WebGL frame, so the view paints the same drawing onto the export canvas, from the same
 * layout (the measured card heights), colors and metrics (`theme.ts`) as the DOM. Text is plain
 * (rich-text markup is dropped) and wrapped with `measureText` at the card's inner width; every
 * card is clipped to its box, so a line that wraps differently from the browser never spills out.
 */
import type { DecisionNode } from './calc.ts';
import {
  ARROW,
  centerOffset,
  startScroll,
  type DecisionTreeLayout,
  type EdgeGeometry,
} from './layout.ts';
import { CARD_SPACING, cardStroke, edgeColor, type CardMetrics, type TreeColors } from './theme.ts';

export interface PaintInput {
  readonly nodes: readonly DecisionNode[];
  readonly layout: DecisionTreeLayout;
  readonly edges: readonly EdgeGeometry[];
  readonly colors: TreeColors;
  readonly metrics: CardMetrics;
  /** Where the drawing's origin is, in the coordinates of `g`. */
  readonly x: number;
  readonly y: number;
  /** Rich text → plain text, `<br>` as `\n`. */
  readonly plain: (text: string) => string;
}

type G = CanvasRenderingContext2D;

function font(px: number, family: string, weight = ''): string {
  return `${weight ? `${weight} ` : ''}${px}px ${family}`;
}

/** Break `text` into lines no wider than `width` (words first, then characters). */
export function wrapLines(
  measure: (s: string) => number,
  text: string,
  width: number,
  maxLines = Infinity,
): string[] {
  const out: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter((w) => w !== '')) {
      const next = line ? `${line} ${word}` : word;
      if (measure(next) <= width) {
        line = next;
        continue;
      }
      if (line) out.push(line);
      // A word longer than the line breaks anywhere.
      let rest = word;
      while (measure(rest) > width && rest.length > 1) {
        let cut = rest.length - 1;
        while (cut > 1 && measure(rest.slice(0, cut)) > width) cut--;
        out.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }
      line = rest;
    }
    out.push(line);
  }
  while (out.length > 1 && out[out.length - 1] === '') out.pop();
  if (out.length > maxLines) {
    const kept = out.slice(0, maxLines);
    let last = kept[maxLines - 1]!;
    while (last.length > 0 && measure(`${last}…`) > width) last = last.slice(0, -1);
    kept[maxLines - 1] = `${last.trimEnd()}…`;
    return kept;
  }
  return out;
}

function square(g: G, x: number, cy: number, color: string): void {
  g.fillStyle = color;
  g.fillRect(x, cy - 3, 6, 6);
}

function paintCard(g: G, node: DecisionNode, i: number, input: PaintInput): void {
  const { layout, colors, metrics: m, plain } = input;
  const x = input.x + layout.left[i]!;
  const y = input.y + layout.top[i]!;
  const w = layout.cardWidth;
  const h = layout.heights[i]!;
  const stroke = cardStroke(node, colors);
  const family = colors.fontFamily;
  g.save();
  g.globalAlpha = stroke.opacity;
  g.fillStyle = colors.card;
  g.fillRect(x, y, w, h);
  g.strokeStyle = stroke.color;
  g.lineWidth = 1;
  g.setLineDash(stroke.dashed ? [4, 3] : []);
  g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  g.setLineDash([]);
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();

  const left = x + 1 + m.padding;
  const right = x + w - 1 - m.padding;
  const inner = right - left;
  let cy = y + 1 + m.padding;
  g.textBaseline = 'middle';
  g.textAlign = 'left';

  // Head: id, kind and badge on one line.
  const mid = cy + m.headHeight / 2;
  g.font = font(m.font, family, 'bold');
  g.fillStyle = colors.text;
  g.fillText(node.label, left, mid);
  let hx = left + g.measureText(node.label).width + 6;
  g.font = font(m.tinyFont, family);
  if (node.kind) {
    square(g, hx, mid, colors.muted);
    g.fillStyle = colors.muted;
    g.fillText(node.kind, hx + 10, mid);
    hx += 10 + g.measureText(node.kind).width + 6;
  }
  if (node.status) {
    const tw = g.measureText(node.status).width;
    const bx = Math.max(hx, right - tw - 10);
    square(g, bx, mid, stroke.color);
    g.fillStyle = stroke.color;
    g.fillText(node.status, bx + 10, mid);
  }
  cy += m.headHeight;

  const lines = (text: string, px: number, lh: number, color: string, max?: number): void => {
    g.font = font(px, family);
    g.fillStyle = color;
    for (const line of wrapLines((s) => g.measureText(s).width, plain(text), inner, max)) {
      g.fillText(line, left, cy + lh / 2);
      cy += lh;
    }
  };
  if (node.text) {
    cy += m.textGap;
    lines(node.text, m.font, m.lineHeight, colors.text);
  }
  if (node.detail) {
    cy += CARD_SPACING.detailGap;
    lines(node.detail, m.smallFont, m.smallLineHeight, colors.muted);
  }
  if (node.progressText || node.href) {
    cy += CARD_SPACING.rowGap;
    g.font = font(m.smallFont, family);
    g.fillStyle = colors.text;
    const lead = node.progressText ? `${node.progressText}${node.href ? ' · ' : ''}` : '';
    const ty = cy + m.smallLineHeight / 2;
    g.fillText(lead, left, ty);
    if (node.href) {
      const lx = left + g.measureText(lead).width;
      const text = node.hrefText || 'open';
      g.fillText(text, lx, ty);
      g.fillRect(lx, ty + m.smallFont / 2 + 1, g.measureText(text).width, 1);
    }
    cy += m.smallLineHeight;
  }
  if (node.note) {
    cy += CARD_SPACING.rowGap;
    const top = cy;
    g.font = font(m.smallFont, family);
    g.fillStyle = colors.text;
    const note = wrapLines(
      (s) => g.measureText(s).width,
      plain(node.note),
      inner - CARD_SPACING.noteIndent,
      CARD_SPACING.noteLines,
    );
    for (const line of note) {
      g.fillText(line, left + CARD_SPACING.noteIndent, cy + m.smallLineHeight / 2);
      cy += m.smallLineHeight;
    }
    g.globalAlpha = stroke.opacity * 0.6;
    g.fillStyle = stroke.color;
    g.fillRect(left, top, CARD_SPACING.noteBar, cy - top);
    g.globalAlpha = stroke.opacity;
  }
  if (Number.isFinite(node.progress)) {
    cy += CARD_SPACING.rowGap + 2;
    g.fillStyle = colors.status.waiting;
    g.fillRect(left, cy, inner, CARD_SPACING.progressHeight);
    g.fillStyle = stroke.color;
    g.fillRect(left, cy, inner * node.progress, CARD_SPACING.progressHeight);
  }
  g.restore();
}

function paintEdge(g: G, e: EdgeGeometry, input: PaintInput): void {
  const node = input.nodes[e.child]!;
  const { colors, metrics: m } = input;
  const color = edgeColor(node, colors);
  const ox = input.x;
  const oy = input.y;
  const end = e.y1 - ARROW.length + 1;
  g.save();
  if (!node.taken) g.globalAlpha = 0.75;
  g.strokeStyle = color;
  g.lineWidth = 1.5;
  g.setLineDash(node.taken ? [] : [5, 4]);
  g.beginPath();
  g.moveTo(ox + e.x0, oy + e.y0);
  g.bezierCurveTo(ox + e.x0, oy + e.ym, ox + e.x1, oy + e.ym, ox + e.x1, oy + end);
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(ox + e.x1, oy + e.y1);
  g.lineTo(ox + e.x1 - ARROW.halfWidth, oy + e.y1 - ARROW.length);
  g.lineTo(ox + e.x1 + ARROW.halfWidth, oy + e.y1 - ARROW.length);
  g.closePath();
  g.fill();
  g.restore();
  if (!node.edgeLabel) return;
  // The label: centered above the arrowhead, on the paper color, struck through if not taken.
  g.save();
  g.font = font(m.tinyFont, colors.fontFamily);
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  const notTaken = node.look === 'not taken';
  let text = node.edgeLabel;
  const max = input.layout.cardWidth - 8;
  while (text.length > 1 && g.measureText(text).width > max) text = text.slice(0, -2) + '…';
  const tw = g.measureText(text).width;
  const bottom = oy + e.y1 - ARROW.length - 2;
  const cy = bottom - m.tinyLineHeight / 2;
  const cx = ox + e.x1;
  g.fillStyle = colors.paper;
  g.fillRect(cx - tw / 2 - 4, bottom - m.tinyLineHeight, tw + 8, m.tinyLineHeight);
  const ink = notTaken ? colors.status['not taken'] : colors.muted;
  g.fillStyle = ink;
  g.fillText(text, cx, cy);
  if (notTaken) g.fillRect(cx - tw / 2, cy, tw, 1);
  g.restore();
}

/** Paint the tree: links under the cards, as in the DOM. */
export function paintDecisionTree(g: G, input: PaintInput): void {
  for (const e of input.edges) paintEdge(g, e, input);
  input.nodes.forEach((node, i) => paintCard(g, node, i, input));
}

/** Paint the part of the layout visible in the scrolled DOM viewport (or its offscreen twin). */
export function paintDecisionTreeView(
  g: G,
  drawn: Omit<PaintInput, 'plain' | 'x' | 'y'>,
  plain: PaintInput['plain'],
  rect: { x: number; y: number },
  root: HTMLElement | undefined,
  width: number,
): void {
  const { layout, nodes } = drawn;
  // A disconnected chart cannot scroll; export the same first view a reader would see.
  const left = root?.isConnected
    ? root.scrollLeft
    : layout.width > width
      ? startScroll(nodes, layout, width)
      : 0;
  const x = rect.x + centerOffset(layout, width) - left;
  const y = rect.y - (root?.scrollTop ?? 0);
  paintDecisionTree(g, { ...drawn, x, y, plain });
}
