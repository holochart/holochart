---
'@mk7s/holochart': patch
'@mk7s/holochart-traces-basic': patch
'@mk7s/holochart-traces-finance': patch
'@mk7s/holochart-traces-hier': patch
'@mk7s/holochart-traces-sci': patch
'@mk7s/holochart-traces-stats': patch
---

Isolate the code that each trace needs so selecting one trace does not bring in sibling implementations. Share common chart math and rendering helpers without changing the family exports.
