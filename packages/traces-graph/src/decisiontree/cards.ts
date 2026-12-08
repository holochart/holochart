/**
 * The DOM of a `decisiontree` (ADR-030): one `<article>` card per node, an `<svg>` of links under
 * them and a `<span>` per link label, in a scroll container that fills the trace's DOM layer.
 *
 * Styles are one stylesheet per document (or shadow root), keyed by class names; what differs per
 * tree (font, colors, sizes) is set as CSS custom properties on the container, and what differs per
 * card (its status color) on the card. Text goes through text nodes and the runtime's rich-text
 * builder, never `innerHTML`.
 */
import { appendRichText } from '@mk7s/holochart-runtime';
import type { DecisionNode } from './calc.ts';
import { cardStroke, edgeColor, type CardMetrics, type TreeColors } from './theme.ts';
import { ARROW, type DecisionTreeLayout, type EdgeGeometry } from './layout.ts';

const SVG_NS = 'http://www.w3.org/2000/svg';
const STYLE_ID = 'holochart-decisiontree-style';

/** The stylesheet. Sizes come from the custom properties `treeVars` sets. */
export const DECISION_TREE_CSS = `
.hcdt-root{position:absolute;inset:0;overflow:auto;overscroll-behavior:contain;}
.hcdt-tree{position:relative;margin:0;padding:0;}
.hcdt-edges{position:absolute;left:0;top:0;overflow:visible;pointer-events:none;}
.hcdt-card{position:absolute;left:0;top:0;box-sizing:border-box;width:var(--hcdt-w);
padding:var(--hcdt-pad);border:1px solid var(--hcdt-c);background:var(--hcdt-card);
color:var(--hcdt-fg);font-family:var(--hcdt-ff);font-size:var(--hcdt-fs);
line-height:var(--hcdt-lh);text-align:left;overflow-wrap:anywhere;outline:none;}
.hcdt-card[data-dashed]{border-style:dashed;}
.hcdt-card:focus-visible{outline:2px solid var(--hcdt-c);outline-offset:2px;}
.hcdt-head{display:flex;align-items:center;gap:6px;height:var(--hcdt-head);
font-size:var(--hcdt-tiny);line-height:var(--hcdt-head);white-space:nowrap;}
.hcdt-id{font-weight:700;font-size:var(--hcdt-id);}
.hcdt-kind,.hcdt-badge{display:inline-flex;align-items:center;gap:4px;overflow:hidden;
text-overflow:ellipsis;}
.hcdt-kind{color:var(--hcdt-muted);}
.hcdt-kind::before,.hcdt-badge::before{content:"";flex:none;width:6px;height:6px;
background:currentColor;}
.hcdt-badge{margin-left:auto;color:var(--hcdt-c);}
.hcdt-text{margin:var(--hcdt-text-gap) 0 0;}
.hcdt-detail,.hcdt-row,.hcdt-note{font-size:var(--hcdt-small);line-height:var(--hcdt-small-lh);}
.hcdt-detail{margin:var(--hcdt-detail-gap) 0 0;color:var(--hcdt-muted);}
.hcdt-row{margin:var(--hcdt-row-gap) 0 0;}
.hcdt-row a{color:inherit;text-decoration:underline;text-underline-offset:3px;}
.hcdt-note{margin:var(--hcdt-row-gap) 0 0;padding-left:calc(var(--hcdt-note-indent) - 2px);
border-left:2px solid var(--hcdt-note-c);display:-webkit-box;-webkit-box-orient:vertical;
-webkit-line-clamp:2;line-clamp:2;overflow:hidden;}
.hcdt-progress{margin:calc(var(--hcdt-row-gap) + 2px) 0 0;height:3px;
background:var(--hcdt-track);}
.hcdt-progress>div{height:100%;background:var(--hcdt-c);}
.hcdt-label{position:absolute;left:0;top:0;transform:translate(-50%,-100%);
max-width:var(--hcdt-w);padding:0 4px;box-sizing:border-box;overflow:hidden;
text-overflow:ellipsis;white-space:nowrap;font-family:var(--hcdt-ff);
font-size:var(--hcdt-tiny);line-height:var(--hcdt-tiny-lh);color:var(--hcdt-muted);
background:var(--hcdt-paper);pointer-events:none;}
.hcdt-label[data-not-taken]{text-decoration:line-through;color:var(--hcdt-c);}
`;

/** Insert the stylesheet once where it reaches `el`: its shadow root, else the document head. */
export function ensureTreeStyle(el: HTMLElement): void {
  const doc = el.ownerDocument;
  const root = el.getRootNode();
  const inShadow = typeof ShadowRoot !== 'undefined' && root instanceof ShadowRoot;
  const scope: Document | ShadowRoot = inShadow ? root : doc;
  if (scope.getElementById?.(STYLE_ID) ?? doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = STYLE_ID;
  style.textContent = DECISION_TREE_CSS;
  if (inShadow) root.appendChild(style);
  else (doc.head ?? doc.documentElement).appendChild(style);
}

/** The per-tree custom properties. */
export function treeVars(el: HTMLElement, colors: TreeColors, m: CardMetrics): void {
  const vars: Record<string, string> = {
    '--hcdt-w': `${m.width}px`,
    '--hcdt-pad': `${m.padding}px`,
    '--hcdt-ff': colors.fontFamily,
    '--hcdt-fs': `${m.font}px`,
    '--hcdt-lh': `${m.lineHeight}px`,
    '--hcdt-id': `${m.idFont}px`,
    '--hcdt-tiny': `${m.tinyFont}px`,
    '--hcdt-tiny-lh': `${m.tinyLineHeight}px`,
    '--hcdt-small': `${m.smallFont}px`,
    '--hcdt-small-lh': `${m.smallLineHeight}px`,
    '--hcdt-head': `${m.headHeight}px`,
    '--hcdt-text-gap': `${m.textGap}px`,
    '--hcdt-detail-gap': `${m.detailGap}px`,
    '--hcdt-row-gap': `${m.rowGap}px`,
    '--hcdt-note-indent': `${m.noteIndent}px`,
    '--hcdt-fg': colors.text,
    '--hcdt-muted': colors.muted,
    '--hcdt-card': colors.card,
    '--hcdt-paper': colors.paper,
    '--hcdt-track': colors.status.waiting,
  };
  for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v);
}

function child<K extends keyof HTMLElementTagNameMap>(
  parent: HTMLElement,
  tag: K,
  className?: string,
): HTMLElementTagNameMap[K] {
  const el = parent.ownerDocument.createElement(tag);
  if (className) el.className = className;
  parent.appendChild(el);
  return el;
}

/** The accessible name of a card: its id, kind, status and body as plain text. */
export function cardName(node: DecisionNode, plain: (s: string) => string): string {
  return [node.label, node.kind, node.status, plain(node.text)].filter((s) => s !== '').join(', ');
}

/** Fill `card` (an `<article>`) with the content of `node`. */
export function fillCard(
  card: HTMLElement,
  node: DecisionNode,
  colors: TreeColors,
  plain: (s: string) => string,
): void {
  card.replaceChildren();
  card.className = 'hcdt-card';
  const stroke = cardStroke(node, colors);
  card.style.setProperty('--hcdt-c', stroke.color);
  card.style.setProperty('--hcdt-note-c', stroke.color);
  card.style.opacity = stroke.opacity === 1 ? '' : String(stroke.opacity);
  if (stroke.dashed) card.dataset['dashed'] = '';
  else delete card.dataset['dashed'];
  card.dataset['status'] = node.look;
  card.setAttribute('role', 'treeitem');
  card.setAttribute('aria-level', String(node.depth + 1));
  card.setAttribute('aria-label', cardName(node, plain));
  card.tabIndex = 0;

  const head = child(card, 'div', 'hcdt-head');
  child(head, 'span', 'hcdt-id').textContent = node.label;
  if (node.kind) child(head, 'span', 'hcdt-kind').textContent = node.kind;
  if (node.status) child(head, 'span', 'hcdt-badge').textContent = node.status;
  if (node.text) appendRichText(child(card, 'p', 'hcdt-text'), node.text);
  if (node.detail) appendRichText(child(card, 'p', 'hcdt-detail'), node.detail);
  if (node.progressText || node.href) {
    const row = child(card, 'p', 'hcdt-row');
    if (node.progressText) {
      row.append(node.progressText);
      if (node.href) row.append(' · ');
    }
    if (node.href) {
      const a = child(row, 'a');
      a.href = node.href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = node.hrefText || 'open';
    }
  }
  if (node.note) {
    const note = child(card, 'p', 'hcdt-note');
    appendRichText(note, node.note);
    note.title = plain(node.note);
  }
  if (Number.isFinite(node.progress)) {
    const bar = child(card, 'div', 'hcdt-progress');
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-valuemin', '0');
    bar.setAttribute('aria-valuemax', '100');
    bar.setAttribute('aria-valuenow', String(Math.round(node.progress * 100)));
    child(bar, 'div').style.width = `${node.progress * 100}%`;
  }
}

/** The SVG path of a link: an S-curve that leaves the parent and enters the child vertically. */
export function edgePath(e: EdgeGeometry): string {
  const end = e.y1 - ARROW.length + 1;
  return `M ${e.x0} ${e.y0} C ${e.x0} ${e.ym}, ${e.x1} ${e.ym}, ${e.x1} ${end}`;
}

/** The SVG path of a link's arrowhead, its tip on the child's top edge. */
export function arrowPath(e: EdgeGeometry): string {
  const b = e.y1 - ARROW.length;
  return `M ${e.x1} ${e.y1} L ${e.x1 - ARROW.halfWidth} ${b} L ${e.x1 + ARROW.halfWidth} ${b} Z`;
}

/** Draw the links and their labels into `svg` and `labels` (both emptied first). */
export function drawEdges(
  svg: SVGSVGElement,
  labels: HTMLElement,
  nodes: readonly DecisionNode[],
  edges: readonly EdgeGeometry[],
  layout: DecisionTreeLayout,
  colors: TreeColors,
): void {
  const doc = svg.ownerDocument;
  svg.replaceChildren();
  labels.replaceChildren();
  svg.setAttribute('width', String(layout.width));
  svg.setAttribute('height', String(layout.height));
  svg.setAttribute('aria-hidden', 'true');
  for (const e of edges) {
    const node = nodes[e.child]!;
    const color = edgeColor(node, colors);
    const g = doc.createElementNS(SVG_NS, 'g');
    g.setAttribute('data-child', String(e.child));
    if (!node.taken) g.setAttribute('opacity', '0.75');
    const line = doc.createElementNS(SVG_NS, 'path');
    line.setAttribute('d', edgePath(e));
    line.setAttribute('fill', 'none');
    line.setAttribute('stroke', color);
    line.setAttribute('stroke-width', '1.5');
    if (!node.taken) line.setAttribute('stroke-dasharray', '5 4');
    const head = doc.createElementNS(SVG_NS, 'path');
    head.setAttribute('d', arrowPath(e));
    head.setAttribute('fill', color);
    g.append(line, head);
    svg.appendChild(g);
    if (node.edgeLabel) {
      const label = doc.createElement('span');
      label.className = 'hcdt-label';
      label.textContent = node.edgeLabel;
      label.style.left = `${e.x1}px`;
      label.style.top = `${e.y1 - ARROW.length - 2}px`;
      if (node.look === 'not taken') {
        label.dataset['notTaken'] = '';
        label.style.setProperty('--hcdt-c', colors.status['not taken']);
      }
      labels.appendChild(label);
    }
  }
}
