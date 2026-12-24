# Labels and the first frame (PERF-3), 2026-12-24

A chart draws its marks first and its labels a little later, and `chart.ready` waits for the
labels. This note says where that time goes once the default font is embedded (SPLIT-3), and which
ways to shorten it were tried. No code changed: none of them helped enough to keep.

## How it was measured

The script-tag pages of `pnpm bench:load`, first visits, 800×600, Chromium 159 with SwiftShader in a
4-core Linux container. Medians in ms from the end of the script to `chart.ready`, with the variants
loaded in turns. "Draws skipped" replaces the WebGL2 draw calls with nothing, which stands in for a
fast GPU: the software renderer takes over 100 ms for the first draw of some shaders. It is not a
measurement of a real GPU.

## What the embedded font gained

| Chart   | Before (`8321dc8a`) | Embedded font (`933fad8f`) | Before, draws skipped | Embedded font, draws skipped |
| ------- | ------------------: | -------------------------: | --------------------: | ---------------------------: |
| line    |                 509 |                        449 |                   240 |                          219 |
| heatmap |                 497 |                        462 |                   268 |                          247 |
| scatter |                 379 |                        370 |                   215 |                          194 |

11 loads each, 9 with draws skipped.

## Where the rest goes

With draws skipped, `ready` comes 100 to 180 ms after the first draw. In one timeline each of the
line and the bar chart:

- About 75 ms from creating the text worker until it has its two modules and the font, and the
  first labels are typeset.
- About 50 ms (line) to 100 ms (bar) for the glyphs' distance fields, 5 ms at a time so frames can run
  in between. This includes the software renderer's share, so a real GPU should need less.
- The text shader is not part of it. It is linked with the first frame, before any glyph exists, so
  `compileAsync` has nothing left to move for labels.

## What was tried

| Idea                                                 | Result                                                                                                                         |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Start the text worker when the chart is created      | Draws skipped: line, bar and pie within 3 ms, scatter −14, heatmap −23. With draws: −17 to +22. The main thread is busy anyway |
| Typeset on the main thread (`useWorker: false`)      | Draws skipped: −8 to −30. With draws: line, bar and scatter −6 to −44, pie +4, heatmap +94 and +115 in two runs                |
| The same with a CPU 4 times slower                   | Line +66, scatter −17 (5 loads each)                                                                                           |
| Make the glyphs without pauses between the 5 ms runs | −5 to +11 with draws skipped, −2 to +20 with draws                                                                             |
| Ship ready-made distance fields                      | Not built. About 1 kB per glyph after gzip: 21 kB for 22 glyphs (digits, signs, a few letters), 82 kB for 90                   |

Moving the distance fields to workers was tried on 2026-12-13, with mixed results
([PL-C2](../legacy/backlog-performance.md)).

## What is left

Only drawing the first labels with the browser's own font would remove the wait. It needs a change
to [ADR-005](../adr/005-webgl-sdf-text-with-dom-mirror.md), and labels would change shape when the
distance fields replace them. By the numbers above it could show labels about 100 to 180 ms earlier
in this container. Measure the same pages on a real GPU before deciding: the gain may be much smaller.
