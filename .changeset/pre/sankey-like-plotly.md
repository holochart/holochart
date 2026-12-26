---
'@mk7s/holochart-traces-hier': minor
'@mk7s/holochart': minor
---

`sankey`: nodes and links are placed as in Plotly, which uses a newer layout method than Holochart
did. Nodes can change their order within a column, diagrams with cycles are drawn smaller with
compact loops, and positions set with `node.x` and `node.y` are kept inside the domain. Links up to
1 px thick get a 1 px outline in their own color, so they stay visible.
