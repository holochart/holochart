---
title: Decision tree
description: Show a tree of questions and the paths between them as cards, colored by how far each branch has got.
status: complete
since: 0.1.0-alpha.1
chart: decisiontree
---

# Decision tree

<ChartOverview />

## Overview

A decision tree shows questions and the paths between them: an experiment campaign where each
run decides which runs come next, a triage flow, a plan with branches still open. Every node is a
card with a short id, a kind, a status badge, its question, a line of details, a note on what it
decided, a link and a progress bar. Links run from each card to the ones it leads to, labeled
with the rule that leads there. The status colors each card's outline and badge and the link into
it. Red and dashed means a branch was not taken, green means finished and amber means in
progress, so you can see at a glance which paths were followed and which are still open.

The cards are HTML at their natural size: text wraps and stays selectable, links are real links
and every card can take keyboard focus. A tree wider or taller than its chart scrolls, and starts
with its root in the middle. The tree is the `ids` / `labels` / `parents` of the hierarchical
traces, laid out like the `graph` trace's [tidy tree](/charts/graphs/graph).

Decision trees are not part of the full bundle. Add one import next to it, or register
`tracesDecisionTree` from `@mk7s/holochart-traces-graph` in a partial bundle:

```ts
import '@mk7s/holochart';
import '@mk7s/holochart/decisiontree';
```

Pick a different chart when:

- the tree has hundreds of nodes or more, or each node is a value rather than a paragraph: use a
  [network graph](/charts/graphs/graph) with `arrangement: 'tree'`, drawn in WebGL, with zoom
  and a level of detail;
- the question is how a whole splits into parts: use a [treemap](/charts/hierarchical/treemap),
  [sunburst](/charts/hierarchical/sunburst) or [icicle](/charts/hierarchical/icicle);
- what matters is how much flows along each path: use a [sankey](/charts/hierarchical/sankey).

## Minimal example

The figure sketch below shows the essential data shape. Open **Complete source** on the live
example for a runnable module with setup, dependencies and cleanup.

```ts
import { createChart } from '@mk7s/holochart';
import '@mk7s/holochart/decisiontree';

createChart(document.getElementById('chart')!, {
  data: [
    {
      type: 'decisiontree',
      labels: ['A', 'B', 'C'],
      parents: ['', 'A', 'A'],
      status: ['finished', 'not taken', 'in progress'],
      text: ['Is xs faster than rsync?', 'Do the skip settings help?', 'Does it hold elsewhere?'],
      edgeLabel: ['', 'xs behind', 'xs ahead'],
    },
  ],
});
```

<Example id="decisiontree/basic" />

## Data format

One row per node, as in the hierarchical traces. Every attribute below is an array with one value
per node; a node without a value leaves that part of its card out.

| Attribute                  | What it is                                                                                                                                                                                                    |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `labels`                   | The short id in bold at the top left (`'A'`, `'Bc'`). `''` shows no id, as for an end node.                                                                                                                   |
| `ids`                      | Unique ids, when labels repeat or are empty; without `labels`, cards show their ids.                                                                                                                          |
| `parents`                  | The parent of each node, as its id (`ids`, else `labels`); `''` for a root. Several roots make a forest.                                                                                                      |
| `kind`                     | A small tag after the id, such as `'start'` or `'confirm'`.                                                                                                                                                   |
| `status`                   | `'waiting'`, `'in progress'`, `'finished'`, `'not taken'`, `'queued'` or `'failed'`, or any other text, drawn neutral. Case and `-` / `_` do not matter (`'In-Progress'`); the badge shows the text as given. |
| `text`                     | The body, wrapped to the card width. Rich text (`<b>`, `<i>`, `<br>`, `<a href>`).                                                                                                                            |
| `detail`                   | A muted line under the body, such as the run and its duration.                                                                                                                                                |
| `note`                     | A quoted line with a bar in the status color, clamped to two lines (the whole note is its tooltip).                                                                                                           |
| `href`, `hrefText`         | A link at the bottom of the card and its text (default `'open'`). Only `http`, `https`, `mailto` and relative URLs are kept.                                                                                  |
| `progress`, `progressText` | A fraction from 0 to 1 drawn as a bar, and text in front of the link (`'sample 13 of 20'`).                                                                                                                   |
| `edgeLabel`                | The label of the link into each node: the rule or condition that leads to it.                                                                                                                                 |
| `customdata`               | Anything else per node, for events.                                                                                                                                                                           |

A parent id that is no row's id becomes a node of its own, after the rows, with its id as label
and no status. A row that names itself, or a chain of parents that comes back to its start, is cut
where it closes; the description counts the links cut.

## Variations

<ChartVariations />

### Every status

The six statuses side by side, and one of a team's own (`'held'`), which is drawn neutral. Finished
is green, in progress amber with its progress bar, queued blue, failed red with a solid outline.
Waiting cards are dim and dashed, and branches not taken are red, dashed and faded, with their
link labels struck through.

<ExampleLink id="decisiontree/statuses" />

### A tree wider than its chart

Cards keep their size and the tree scrolls, as a page would, instead of shrinking until the text
cannot be read. It starts with the root in the middle; later updates keep the reader's scroll
position. A tree narrower than the chart is centered.

<ExampleLink id="decisiontree/wide" />

### Light theme

Cards take the paper color a shade darker, and the text color and font of the layout. Waiting
cards are a light gray on a light paper. `statusColors` sets the color of any status; here the
finished green is darker, so that it reads on white.

<ExampleLink id="decisiontree/light" />

### Exporting to an image

`chart.toImage` and the modebar's camera button include the cards: the trace paints the same tree
onto the export canvas. An export shows what a reader first sees, so for a tree wider than the
export, export at a larger `width`.

<ExampleLink id="export/decisiontree-image" />

## Styling

- **Status colors.** `statusColors.finished`, `.inProgress`, `.notTaken`, `.waiting`, `.queued`,
  `.failed` and `.other` (any other status). They color the outline, the badge, the note bar, the
  progress bar and the link into the card. Links into a waiting card or one with no known status
  take the muted text color.
- **Cards.** `card.width` (default 248 px), `card.padding` (15 px), `card.bgcolor` (default: the
  paper color, a little lighter on a dark paper and darker on a light one) and `card.font`
  (`family` and `color` from `layout.font`, `size` 13 px; the id, tags, details and labels are
  sized from it).
- **Spacing.** `levelGap` is the room between two levels, for the links and their labels
  (default 56 px); `nodeGap` the room between two cards on a level (20 px).
- **Themes.** Text, muted text and card colors come from the template's font and paper colors,
  so a decision tree follows [themes and templates](/customization/themes-templates).

```ts
import { createChart } from '@mk7s/holochart';
import '@mk7s/holochart/decisiontree';

createChart(document.getElementById('chart')!, {
  data: [
    {
      type: 'decisiontree',
      labels: ['A', 'B', 'C'],
      parents: ['', 'A', 'A'],
      status: ['finished', 'failed', 'queued'],
      text: ['Root question', 'Failed branch', 'Next up'],
      card: { width: 200, padding: 12, font: { size: 12 } },
      statusColors: { finished: '#2e8540', queued: '#5b8def' },
      levelGap: 64,
      nodeGap: 24,
    },
  ],
  layout: { template: 'plotly_white' },
});
```

## Interactivity

- **Events.** A click on a card, or Enter or Space on a focused card, emits the chart's `click`.
  Pointing at a card emits `hover`, and leaving it emits `unhover`. The event point has
  `curveNumber`, `pointNumber` (the row), `label`, `kind`, `status`, `text`, `customdata` and the
  card's `bbox`:

  ```ts
  chart.on('click', ({ points }) => {
    const node = points[0];
    if (node) console.log(node.label, node.status, node.customdata);
  });
  ```

- **Links** in cards open in a new tab and do not start a chart interaction. Presses, wheel and
  double clicks over the tree never zoom, pan or select. The scroll wheel scrolls the tree.
- **No hover labels.** The cards show their content already, so there are no hover labels.

## Performance notes

Each card is a few DOM elements, so a tree stays fast up to a few hundred nodes. The cards are
measured once per update, and again when a card changes size by itself (a web font arriving). For
thousands of nodes, use the [graph](/charts/graphs/graph) trace's tree arrangements, which draw in
WebGL.

## Accessibility notes

- The tree is `role="tree"` and every card a `treeitem` with its level (`aria-level`) and a name
  made of its id, kind, status and body. Cards are in the tab order; the progress bar is a
  `progressbar` with its value.
- The chart description says how many nodes and levels the tree has and how many have each
  status. The data table has one row per node: id, parent, status, the condition that leads to it
  and its body.
- Status is never told by color alone: every card has a badge with the status as text, and
  branches not taken and waiting cards are dashed as well as colored.

## Attribute reference

[Attribute reference](/reference/decisiontree)

## Related charts

- [Network graph](/charts/graphs/graph): any node-link diagram, trees included, in WebGL, for
  large trees and graphs with zoom.
- [Treemap](/charts/hierarchical/treemap), [sunburst](/charts/hierarchical/sunburst) and
  [icicle](/charts/hierarchical/icicle): the same `ids` / `parents` data as nested areas.
- [Sankey](/charts/hierarchical/sankey): flows through stages.

## Plotly migration notes

Plotly.js has no decision tree trace. The tree input (`ids`, `labels`, `parents`) is the same as
for Plotly's treemap, sunburst and icicle, so the same rows can be reused.
