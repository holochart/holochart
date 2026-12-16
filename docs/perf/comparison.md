# Holochart, plotly.js and d3 compared

The same charts, from the same generated data, drawn by each library and moved with the same real mouse input (backlogv3 V3-W1). `pnpm bench:compare` writes this page and `comparison.json` next to it. **Generated: rerun the script instead of editing.**

> **Note:** The machine was busy (1-minute load average up to 57.6 on 32 cores): timings are pessimistic for every library. Rerun on an idle machine.
>
> **Note:** One machine only. Results on integrated graphics and phones will differ, and are not measured yet.

## Where Holochart is behind

- Scatter, 10,000 points, colour scale, first draw: Holochart 217 ms, d3 (Canvas 2D) 33.4 ms.
- Scatter, 10,000 points, colour scale, drag fps: Holochart 36.6 fps, d3 (SVG) 60.0 fps.
- Scatter, 100,000 points, colour scale, first draw: Holochart 407 ms, d3 (Canvas 2D) 65.8 ms.
- Scatter, 100,000 points, colour scale, drag fps: Holochart 44.2 fps, d3 (Canvas 2D) 56.4 fps.
- Scatter, 1,000,000 points, colour scale, JS heap growth: Holochart 84.7 MB, d3 (Canvas 2D) 28.1 MB.
- Scatter, 10,000,000 points, colour scale, drag fps: Holochart 35.7 fps, plotly.js (WebGL trace) 59.3 fps.
- Line, 1,000,000 samples, first draw: Holochart 505 ms, d3 (Canvas 2D) 91.9 ms.
- Line, 1,000,000 samples, JS heap growth: Holochart 64.2 MB, d3 (Canvas 2D) 16.1 MB.
- Heatmap, 1000 × 1000 cells, first draw: Holochart 260 ms, d3 (Canvas 2D) 136 ms.
- Heatmap, 1000 × 1000 cells, JS heap growth: Holochart 36.0 MB, d3 (Canvas 2D) 23.7 MB.
- Candlestick, 50,000 bars, JS heap growth: Holochart 37.8 MB, plotly.js 15.9 MB.
- 3D surface, 512 × 512 grid, drag fps: Holochart 51.3 fps, plotly.js 60.0 fps.
- Streaming line, 10,000-sample window, 20 samples appended per frame, first draw: Holochart 283 ms, d3 (Canvas 2D) 33.3 ms.

## Machine and versions

| Item                          | Value                                                                                                            |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| GPU (WebGL renderer)          | ANGLE (AMD, AMD Radeon RX 9070 XT (radeonsi gfx1201 ACO), OpenGL ES 3.2)                                         |
| Browser                       | Google Chrome 157.0.8103.38 (Playwright, headless)                                                               |
| OS                            | Linux 7.3.7-2-cachyos (x64)                                                                                      |
| CPU                           | AMD Ryzen 9 7950X 16-Core Processor (32 cores)                                                                   |
| Memory                        | 62 GB                                                                                                            |
| Load average (1 / 5 / 15 min) | before 57.60 / 39.51 / 31.09, after 20.97 / 19.16 / 23.60                                                        |
| Commit                        | 2f42238 (with uncommitted changes)                                                                               |
| Holochart script build        | `holochart.iife.min.js` sha256 f81b02c44386, built 2026-12-06T22:17:31Z                                          |
| Date                          | 2026-12-06T22:32:24Z                                                                                             |
| Holochart                     | 0.1.0-alpha.0 (this checkout)                                                                                    |
| plotly.js                     | 4.3.1                                                                                                            |
| plotly.js (WebGL trace)       | 4.3.1                                                                                                            |
| d3 (SVG)                      | 7.9.2                                                                                                            |
| d3 (Canvas 2D)                | 7.9.2                                                                                                            |
| Runs                          | 3 per library and scenario (medians below), each in a fresh browser; drag 3000 ms, wheel 2000 ms, stream 5000 ms |

## Bytes loaded

Every file the page fetched for the library: scripts, workers and fonts. Compressed sizes are gzip -9 and brotli -11 of each file.

| Library                 | Charts | Files                                                                            | Raw     | gzip    | brotli  |
| ----------------------- | ------ | -------------------------------------------------------------------------------- | ------- | ------- | ------- |
| d3 (Canvas 2D)          | 2D     | `d3.min.js`                                                                      | 281 kB  | 93 kB   | 78 kB   |
| d3 (SVG)                | 2D     | `d3.min.js`                                                                      | 281 kB  | 93 kB   | 78 kB   |
| Holochart               | 2D     | `holochart.iife.min.js`, `texgyreheros-regular.otf`, `holochart-finance-view.js` | 2336 kB | 769 kB  | 616 kB  |
| Holochart               | 3D     | `holochart-3d.iife.min.js`, `holochart.iife.min.js`, `texgyreheros-regular.otf`  | 2665 kB | 883 kB  | 709 kB  |
| plotly.js               | 2D     | `plotly.min.js`                                                                  | 4821 kB | 1486 kB | 1121 kB |
| plotly.js               | 3D     | `plotly.min.js`                                                                  | 4821 kB | 1486 kB | 1121 kB |
| plotly.js (WebGL trace) | 2D     | `plotly.min.js`                                                                  | 4821 kB | 1486 kB | 1121 kB |

## Results

- **First draw**: from the library call to the second animation frame after it finished, plus `gl.finish()` on every WebGL context. Data generation is excluded.
- **Drag** and **wheel**: Playwright mouse input in the plot (a pan in 2D, an orbit in 3D; then wheel zoom), with fps from animation-frame intervals. Headless Chromium paces frames at 60 Hz, so 60 fps is the ceiling.
- **Settle**: from the last input until 500 ms pass with no frame over 25 ms. A library that moves a cached image during the drag and redraws on release shows a fast drag and a slow settle.
- **JS heap**: growth from before data generation to after the first draw, after garbage collection; it includes the generated data, the same for every library. GPU memory is not counted.

### Scatter, 10,000 points, colour scale

| Library                 | First draw | Drag fps (p95 frame) | Settle after drag | Wheel fps | Settle after wheel | JS heap |
| ----------------------- | ---------- | -------------------- | ----------------- | --------- | ------------------ | ------- |
| Holochart               | 217 ms     | 36.6 fps (16.8 ms)   | 10.3 ms           | 60.0 fps  | 32.9 ms            | 5.5 MB  |
| plotly.js               | 343 ms     | 53.8 fps (33.3 ms)   | 265 ms            | 6.0 fps   | 598 ms             | 3.1 MB  |
| plotly.js (WebGL trace) | 200 ms     | 59.3 fps (16.8 ms)   | 19.7 ms           | 60.0 fps  | 33.2 ms            | 4.8 MB  |
| d3 (SVG)                | 99.8 ms    | 60.0 fps (16.8 ms)   | 4.2 ms            | 53.1 fps  | 33.0 ms            | 0.6 MB  |
| d3 (Canvas 2D)          | 33.4 ms    | 59.7 fps (16.8 ms)   | 1.6 ms            | 60.0 fps  | 32.9 ms            | 0.4 MB  |

### Scatter, 100,000 points, colour scale

| Library                 | First draw | Drag fps (p95 frame) | Settle after drag | Wheel fps | Settle after wheel | JS heap |
| ----------------------- | ---------- | -------------------- | ----------------- | --------- | ------------------ | ------- |
| Holochart               | 407 ms     | 44.2 fps (16.8 ms)   | 14.4 ms           | 60.0 fps  | 33.0 ms            | 12.7 MB |
| plotly.js               | 3255 ms    | 6.9 fps (333 ms)     | 3584 ms           | 1.1 fps   | 5438 ms            | 21.8 MB |
| plotly.js (WebGL trace) | 475 ms     | 55.4 fps (16.8 ms)   | 49.1 ms           | 60.0 fps  | 33.1 ms            | 29.0 MB |
| d3 (SVG)                | 850 ms     | 19.8 fps (83.5 ms)   | 64.6 ms           | 30.0 fps  | 183 ms             | 6.1 MB  |
| d3 (Canvas 2D)          | 65.8 ms    | 56.4 fps (33.3 ms)   | 9.4 ms            | 59.5 fps  | 33.1 ms            | 2.9 MB  |

### Scatter, 1,000,000 points, colour scale

| Library                 | First draw | Drag fps (p95 frame) | Settle after drag | Wheel fps | Settle after wheel | JS heap |
| ----------------------- | ---------- | -------------------- | ----------------- | --------- | ------------------ | ------- |
| Holochart               | 357 ms     | 57.1 fps (16.8 ms)   | 15.6 ms           | 60.0 fps  | 32.8 ms            | 84.7 MB |
| plotly.js (WebGL trace) | 3484 ms    | 60.0 fps (16.8 ms)   | 169 ms            | 47.7 fps  | 216 ms             | 262 MB  |
| d3 (Canvas 2D)          | 627 ms     | 5.3 fps (783 ms)     | 41.5 ms           | 5.6 fps   | 400 ms             | 28.1 MB |

Not run: plotly.js. One SVG element per point does not finish at this size.

Not run: d3 (SVG). One SVG element per point does not finish at this size.

### Scatter, 10,000,000 points, colour scale

| Library                 | First draw                                         | Drag fps (p95 frame) | Settle after drag | Wheel fps | Settle after wheel | JS heap |
| ----------------------- | -------------------------------------------------- | -------------------- | ----------------- | --------- | ------------------ | ------- |
| Holochart               | 1984 ms                                            | 35.7 fps (16.8 ms)   | 515 ms            | 59.0 fps  | 816 ms             | 805 MB  |
| plotly.js (WebGL trace) | 35110 ms                                           | 59.3 fps (16.8 ms)   | 1521 ms           | 59.0 fps  | 1348 ms            | 2660 MB |
| d3 (Canvas 2D)          | did not finish: The drag did not change the chart. |                      |                   |           |                    |         |

Not run: plotly.js. One SVG element per point does not finish at this size.

Not run: d3 (SVG). One SVG element per point does not finish at this size.

### Line, 1,000,000 samples

| Library                 | First draw | Drag fps (p95 frame) | Settle after drag | Wheel fps | Settle after wheel | JS heap |
| ----------------------- | ---------- | -------------------- | ----------------- | --------- | ------------------ | ------- |
| Holochart               | 505 ms     | 57.5 fps (16.8 ms)   | 14.3 ms           | 60.0 fps  | 33.0 ms            | 64.2 MB |
| plotly.js               | 292 ms     | 59.7 fps (16.8 ms)   | 117 ms            | 60.0 fps  | 216 ms             | 84.8 MB |
| plotly.js (WebGL trace) | 601 ms     | 52.7 fps (16.8 ms)   | 852 ms            | 60.0 fps  | 33.0 ms            | 228 MB  |
| d3 (SVG)                | 416 ms     | 20.3 fps (100 ms)    | 13.4 ms           | 59.5 fps  | 33.1 ms            | 16.1 MB |
| d3 (Canvas 2D)          | 91.9 ms    | 60.0 fps (16.7 ms)   | 14.6 ms           | 60.0 fps  | 32.9 ms            | 16.1 MB |

### Heatmap, 1000 × 1000 cells

| Library        | First draw | Drag fps (p95 frame) | Settle after drag | Wheel fps | Settle after wheel | JS heap |
| -------------- | ---------- | -------------------- | ----------------- | --------- | ------------------ | ------- |
| Holochart      | 260 ms     | 60.0 fps (16.7 ms)   | 2.6 ms            | 60.0 fps  | 33.1 ms            | 36.0 MB |
| plotly.js      | 302 ms     | 59.3 fps (16.8 ms)   | 149 ms            | 60.0 fps  | 183 ms             | 40.6 MB |
| d3 (Canvas 2D) | 136 ms     | 60.0 fps (16.8 ms)   | 4.5 ms            | 60.0 fps  | 33.1 ms            | 23.7 MB |

Not run: d3 (SVG). One SVG element per point does not finish at this size.

### Candlestick, 50,000 bars

| Library   | First draw | Drag fps (p95 frame) | Settle after drag | Wheel fps | Settle after wheel | JS heap |
| --------- | ---------- | -------------------- | ----------------- | --------- | ------------------ | ------- |
| Holochart | 284 ms     | 59.7 fps (16.8 ms)   | 13.3 ms           | 55.0 fps  | 32.9 ms            | 37.8 MB |
| plotly.js | 1112 ms    | 9.5 fps (300 ms)     | 1381 ms           | 3.4 fps   | 1084 ms            | 15.9 MB |

### 3D scatter, 100,000 points

| Library   | First draw | Drag fps (p95 frame) | Settle after drag | Wheel fps | Settle after wheel | JS heap |
| --------- | ---------- | -------------------- | ----------------- | --------- | ------------------ | ------- |
| Holochart | 277 ms     | 60.0 fps (16.7 ms)   | 3.2 ms            | 59.0 fps  | 32.9 ms            | 14.2 MB |
| plotly.js | 1894 ms    | 48.7 fps (16.8 ms)   | 20.8 ms           | 60.0 fps  | 33.0 ms            | 640 MB  |

### 3D scatter, 1,000,000 points

| Library   | First draw | Drag fps (p95 frame) | Settle after drag | Wheel fps | Settle after wheel | JS heap |
| --------- | ---------- | -------------------- | ----------------- | --------- | ------------------ | ------- |
| Holochart | 424 ms     | 60.0 fps (16.8 ms)   | 6.4 ms            | 60.0 fps  | 33.0 ms            | 117 MB  |
| plotly.js | 9167 ms    | 57.4 fps (16.8 ms)   | 1.9 ms            | 60.0 fps  | 566 ms             | 6078 MB |

### 3D surface, 512 × 512 grid

| Library   | First draw | Drag fps (p95 frame) | Settle after drag | Wheel fps | Settle after wheel | JS heap |
| --------- | ---------- | -------------------- | ----------------- | --------- | ------------------ | ------- |
| Holochart | 303 ms     | 51.3 fps (16.8 ms)   | 4.1 ms            | 60.0 fps  | 33.0 ms            | 12.7 MB |
| plotly.js | 499 ms     | 60.0 fps (16.7 ms)   | 22.8 ms           | 60.0 fps  | 33.1 ms            | 117 MB  |

### Dashboard, 24 scatter charts of 10,000 points

| Library                 | First draw (all charts) | WebGL contexts lost | JS heap |
| ----------------------- | ----------------------- | ------------------- | ------- |
| Holochart               | 567 ms                  | 0                   | 24.9 MB |
| plotly.js               | 6949 ms                 | 0                   | 45.6 MB |
| plotly.js (WebGL trace) | 1853 ms                 | 32                  | 60.2 MB |

### Streaming line, 10,000-sample window, 20 samples appended per frame

| Library                 | First draw | Streaming fps | Append call p50 | JS heap |
| ----------------------- | ---------- | ------------- | --------------- | ------- |
| Holochart               | 283 ms     | 60.0 fps      | 0.2 ms          | 5.7 MB  |
| plotly.js               | 66.7 ms    | 50.4 fps      | 11.5 ms         | 2.1 MB  |
| plotly.js (WebGL trace) | 151 ms     | 60.0 fps      | 9.3 ms          | 3.9 MB  |
| d3 (SVG)                | 33.3 ms    | 54.0 fps      | 3.6 ms          | 0.4 MB  |
| d3 (Canvas 2D)          | 33.3 ms    | 47.8 fps      | 0.9 ms          | 0.2 MB  |

## Not measured yet

- Hover latency, selection, and memory on the GPU.
- Machines other than this one: an integrated-graphics laptop and a phone (backlogv3 V3-W1).
- ECharts and Chart.js, which the "Why Holochart" feature matrix compares without numbers.
