---
'@mk7s/holochart-render': patch
---

Require exactly flatbush 4.6.2. The point index that picking prepares in steps follows that
version's internals, and flatbush 4.9 made it loop forever.
