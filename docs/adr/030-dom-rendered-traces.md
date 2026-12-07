# ADR-030: A trace may draw real DOM into a layer the runtime owns (`decisiontree`)

- **Status:** Proposed
- **Date:** 2026-10-19
- **Deciders:** the owner
- **Related stories:** the `decisiontree` trace; amends [ADR-005](005-webgl-sdf-text-with-dom-mirror.md);
  [ADR-019](019-runtime-package.md), [ADR-029](029-graph-traces.md)

## Context

A decision tree reads like a document: each node is a card with an id, a kind, a status badge, a
paragraph of question text, a muted meta line, a quoted decision, a link to the run and a progress
bar. The owner wants it to look like the experiment trees of the xsync dashboard, which are HTML.

The `graph` trace (ADR-029) lays out trees well, but its nodes are WebGL boxes around one label.
Getting the cards there would mean text wrapping inside rich labels (which `maxWidth` ignores
today), per-run backgrounds and borders for badges, clamped paragraphs, links that are focusable
and progress bars, all in SDF text and instanced rects. Each is possible; together they rebuild a
small HTML renderer.

ADR-005 settled that WebGL is the only text path and that the DOM mirror is the only DOM text,
for consistent rendering across charts, export and a11y. It said a DOM text mode "would need an
ADR of its own". This is that ADR, for one narrow case.

Three facts shape the decision.

- **The content is prose, not marks.** Nothing in a card maps a value to a position, a size or a
  color scale; it is laid out as text. The browser does that better than we would, with the
  reader's fonts, selection, find in page, links and screen readers for free.
- **Image export reads back the WebGL canvas** (`runtime/src/export/image.ts`). DOM is not part
  of the frame, so DOM content needs its own way into exports.
- **The trace contract has no DOM hook.** `TracePlotContext` offers GPU primitives only; the
  components that draw DOM (modebar, update menus, sliders) get `chart.element` through their own
  contract.

## Decision

- **We will let a trace draw real DOM into a layer the runtime owns**, through
  `TracePlotContext.domLayer()` (experimental). The runtime creates one absolutely placed element
  per trace view in `chart.element`, places it at the trace's domain on every update, keeps the
  host a positioning context while any layer exists, keeps pointer presses on it from starting a
  chart interaction, and removes it after `TraceView.dispose()`.
- **We will reach exports through a Canvas2D paint hook**, `TraceView.paintExport(g, rect)`
  (experimental). When a view of the export chart has one, `renderImage` draws the WebGL frame
  onto a 2D canvas, lets each such view paint itself over it in trace order (scaled by the export
  `scale`), and encodes that canvas. Canvas2D sees the fonts the document has loaded and never
  taints the canvas, which SVG `foreignObject` can in WebKit.
- **The first such trace is `decisiontree`**, in `@mk7s/holochart-traces-graph` behind its own
  subpath `@mk7s/holochart/decisiontree`. It is a `domain` trace: its cards keep their natural size
  and its layer scrolls natively when the tree is larger than the domain. There is no pan or zoom.
  It reuses the tree input and the tidy layout of `graph`, measuring card heights in the DOM before
  laying out.
- **The bar for using the DOM layer**: content that is read as text (paragraphs, links, controls),
  at counts where one element per item is cheap (hundreds, not hundreds of thousands). Data marks
  stay in WebGL, and so does any text that labels them.

## Consequences

### Positive

- The cards look and behave like the HTML they imitate: wrapped and clamped text, real links,
  keyboard focus, text selection and screen-reader semantics (`role="tree"`).
- No new text machinery in the renderer; the trace is mostly DOM code and a layout call.
- Exports include the cards.

### Negative

- Two renderings of one card: the DOM, and the Canvas2D painting for export. They can drift (line
  breaks from `measureText` against the browser's); tests compare both against the same layout.
- An export shows what fits in the domain at scroll 0. A larger tree needs a larger export size.
- The DOM layer sits above the canvas, so WebGL drawn later (components, hover labels in the
  overlay) can be covered by cards. Hover labels are DOM at a higher `z-index` and stay on top.
- Two more experimental members on the trace contract for the plugin API freeze to keep or
  replace (backlogv2 V2-B8).

### Follow-ups

- A shared DOM-to-canvas painter if a second DOM trace appears.
- Rich text runs in the Canvas2D painting (bold, italic, color) beyond plain lines.

## Alternatives considered

### Card nodes in the `graph` trace, in WebGL

Wrapped rich labels, badge backgrounds, clamped notes, link hit targets and progress bars as
primitives. Rejected: most of an HTML renderer, rebuilt, for a chart whose content is prose.

### DOM cards drawn by a component instead of a trace

A component already gets `chart.element`. Rejected: the cards are the trace's data. They need its
defaults, calc, describe, hover events and export, and a figure should not need a component for a
trace to show.

### SVG `foreignObject` for export

Serialize the layer to SVG and draw it as an image. Rejected for now: web fonts must be inlined
into the SVG, and WebKit has tainted canvases that draw `foreignObject`.

## References

- [ADR-005](005-webgl-sdf-text-with-dom-mirror.md): WebGL SDF text with a DOM mirror
- [ADR-029](029-graph-traces.md): graph traces and their tree layouts
- `packages/runtime/src/fx/labels.ts`: the hover label layer, the model for the DOM layer
