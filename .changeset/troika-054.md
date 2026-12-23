---
'@mk7s/holochart-render': patch
---

Update troika-three-text to 0.54. Labels now draw in exactly the color they are given: dark ones could be
off by up to 6 of 255. A font that can't be loaded is reported in the console at once, with what to do
about it, instead of leaving text missing without a warning. A chart whose
drawing blocks the page for over 10 seconds no longer counts as ready before its text is there.
