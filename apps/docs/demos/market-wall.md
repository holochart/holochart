---
title: Market dashboard with 50 live charts
description: Forty-eight streaming candlestick cards, a live index and a treemap market map on one page, all within the browser's WebGL context budget.
status: complete
aside: false
pageClass: hc-demo hc-ascii
---

<script setup>
import AsciiBanner from './components/AsciiBanner.vue';
</script>

<AsciiBanner
  text="50 CHARTS"
  path="showcase/03-market-wall"
  current="market-wall"
  :lines="[
    'charts ........ 48 candlestick cards, 1 index, 1 market map',
    'feed .......... 4 ticks a second, a candle every 2 s per card',
    'gpu ........... 4 contexts of their own, the rest through 1 shared renderer',
    'reasons 01+04 . big and live, and many charts on one page',
  ]"
/>

# A market dashboard with 50 live charts

<p class="hc-ascii-lede">
  Fifty WebGL charts would be three times what a browser allows on one page. Here they all
  stream at once: the status line counts the WebGL contexts and the chart updates each second.
  Scroll the cards and the ones out of view stop drawing until they come back.
</p>

<Example id="demos/market-wall/app" bare no-poster :height="1040" />

## How it works

- **Streaming is one call.** Each card gets a writer from `streamTrace(chart, 0, { maxPoints: 60 })`
  and pushes a closed candle every two seconds. The writer appends it, drops the oldest, and the
  candlestick view uploads only the ends of its buffers. The index streams four times a second
  with a sliding `window`.
- **The context budget.** Browsers keep about 16 live WebGL contexts per page and drop the oldest
  beyond that. Holochart gives the first four charts their own context and draws the rest through
  one shared renderer ([ADR-023](https://github.com/holochart/holochart/blob/main/docs/adr/023-shared-renderer-context-budget.md)).
- **Off-screen charts rest.** With the default `config.offscreen: 'release'`, a chart scrolled out
  of view draws no frames, and after 10 s frees its GPU buffers. Its updates wait until it scrolls
  back.
- **The map is a treemap.** Sectors contain tickers, sized by market value and coloured by the
  day's change on a diverging scale. A `restyle` every two seconds recolours it.

## Source and transcript {#source-and-transcript}

- Source: [`examples/demos/market-wall/app.ts`](https://github.com/holochart/holochart/blob/main/examples/demos/market-wall/app.ts).
- Screen-reader transcript: open **Screen-reader transcript** under the cards. It shows what
  `chart.describe()` returns for the market map, the index and the first six cards, and refreshes
  every few seconds while open. Each card has its own accessible description too.

## Data notes {#data-notes}

Prices are a seeded random walk, with sectors drifting together a little. The 48 tickers are made
up and none is a real listing. Each card starts with an hour of one-minute candles made the same
way. No market data is fetched.
