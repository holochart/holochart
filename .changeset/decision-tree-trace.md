---
'@mk7s/holochart': minor
'@mk7s/holochart-runtime': minor
'@mk7s/holochart-traces-graph': minor
---

New `decisiontree` trace (ADR-030), behind `@mk7s/holochart/decisiontree`: a top-down tree of
HTML cards from `ids` / `labels` / `parents`, each with an id, a kind, a status badge, a body,
details, a note, a link and a progress bar, joined by S-curved links labeled with the condition
that leads to each node. The status colors outlines, badges and links (`statusColors`): red and
dashed for a branch not taken, green when finished, amber in progress, plus waiting, queued and
failed. Cards keep their natural size and a larger tree scrolls; clicks, Enter and pointing emit
`click`, `hover` and `unhover`; image exports include the cards.

Traces can now draw real DOM: `TracePlotContext.domLayer()` gives a trace an element over its
domain that the runtime places and removes, and `TraceView.paintExport()` paints it into image
exports. The runtime also exports `appendRichText`. All three are experimental.
