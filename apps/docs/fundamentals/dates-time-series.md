---
title: Working with dates & time series
description: Plot dates and times, format date axes, navigate long series, and draw millions of points.
status: complete
---

# Working with dates & time series

Time series are ordinary [scatter](/charts/basic/scatter) or [bar](/charts/basic/bar) traces
whose x values are dates. Holochart detects dates, builds a date axis with calendar-aware ticks,
and gives you the navigation aids of Plotly: a range slider, range selector buttons, range breaks
for closed markets, period alignment for monthly or weekly data, and unified hover. Long series
stay fast: dense lines are decimated per pixel column, and a pan or zoom only re-reads the points
in view.

Prices with an open, high, low and close per period have chart types of their own:
[OHLC](/charts/financial/ohlc) and [candlestick](/charts/financial/candlestick) charts. They take
everything on this page (range breaks, period alignment, unified hover) and turn the range slider
on by default, as in Plotly.

## A basic time series

Give `x` as dates and the x axis becomes a date axis on its own (`xaxis.type: 'date'` forces it):

```ts
createChart(el, {
  data: [
    {
      type: 'scatter',
      mode: 'lines',
      x: ['2025-01-01', '2025-01-02', '2025-01-03', '2025-01-04'],
      y: [1200, 1260, 1190, 1310],
    },
  ],
});
```

<Example id="line/basic" />

Accepted date values, per point:

- **ISO strings**: `'2025-03-01'`, `'2025-03-01 14:30'`, `'2025-03-01T14:30:05.250'`. Plotly's
  date strings, read as UTC. A string that ends in `Z` or a UTC offset (`'2025-03-01T14:30+01:00'`)
  is converted to UTC, so that one is shown at 13:30.
- **`Date` objects**: their instant (`getTime()`), shown in UTC. Plotly shows a `Date` at the
  browser's local time instead.
- **Numbers** on a date axis: milliseconds since 1970-01-01 UTC (`Date.UTC(…)`, `Date.now()`). A
  `Float64Array` of milliseconds is the fastest input for long series: nothing is parsed.

An axis shows UTC, the same for every viewer, unless the layout names a
[time zone](#time-zones).

Evenly spaced series can skip `x` entirely: `x0: '2025-01-01', dx: 86_400_000` puts point `i` at
`x0 + i·dx` (in milliseconds on a date axis).

## Date formatting

Date axes pick their tick spacing (years, months, days, hours down to milliseconds) and a label
format for it on their own. Change them with:

- [`tickformat`](/reference/layout#xaxis.tickformat): a d3-time-format string such as
  `'%b %Y'` (Mar 2025), `'%d %b'` (01 Mar), `'%H:%M'` or `'%Y-%m-%d'`. `%{x|…}` in a
  `hovertemplate` uses the same codes for the hover label.
- [`tickformatstops`](/reference/layout#xaxis.tickformatstops): a different format per zoom
  level, chosen by the tick spacing in milliseconds (`dtickrange`), so ticks read `2025`,
  `Mar 2025`, `01 Mar` or `14:00` as you zoom in.
- [`dtick`](/reference/layout#xaxis.dtick): a fixed step, in milliseconds or as `'M1'`, `'M3'`,
  `'M12'` for months; `tick0` sets where steps start.
- [`ticklabelmode: 'period'`](/reference/layout#xaxis.ticklabelmode): center each label in the
  period it names (a month label in the middle of its month) instead of on its first instant.
- [`hoverformat`](/reference/layout#xaxis.hoverformat): the date format of hover labels (and of
  the title of a unified hover label).

```ts
createChart(el, {
  data: [
    {
      type: 'scatter',
      mode: 'lines',
      x: ['2025-01-01', '2025-02-01', '2025-03-01', '2025-04-01'],
      y: [42, 47, 45, 51],
      hovertemplate: '%{x|%A %d %B %Y}<br>%{y} orders<extra></extra>',
    },
  ],
  layout: {
    xaxis: {
      ticklabelmode: 'period',
      tickformatstops: [
        { dtickrange: [null, 86_400_000], value: '%H:%M' },
        { dtickrange: [86_400_000, 'M1'], value: '%d %b' },
        { dtickrange: ['M1', 'M12'], value: '%b %Y' },
        { dtickrange: ['M12', null], value: '%Y' },
      ],
    },
  },
});
```

<Example id="timeseries/date-formatting" />

## Time zones

[`layout.timezone`](/reference/layout#timezone) shows dates on the clocks of a place: an IANA name
such as `'America/New_York'`, or `'local'` for the zone of the person looking at the chart. The
offsets come from the browser, daylight saving included.

```ts
createChart(el, {
  data: [
    {
      type: 'scatter',
      x: ['2024-03-09T13:00Z', '2024-03-10T12:00Z'], // 08:00 in New York on both days
      y: [96, 97],
      hovertemplate: '%{x|%a %H:%M} (UTC%{x|%Z})<extra></extra>',
    },
  ],
  layout: { timezone: 'America/New_York' },
});
```

<Example id="timeseries/time-zones" />

- **What follows the zone:** ticks and their labels, hover labels, dates in templates
  (`%{x|%H:%M}`), the steps of range selector buttons, and the patterns of
  [range breaks](#range-breaks). `tick0` and break `values` are read as times in the zone, so
  `tick0: '2024-01-01 09:00'` means 09:00 on its clocks.
- **What stays in UTC:** the data, `range`, `tickvals`, shapes and annotations, and the values in
  events. A date string without an offset is UTC: write `Z` or the offset to be clear. Histogram
  bins and `xperiod` also group by UTC days and months.
- **When clocks change,** daily ticks stay at midnight and hourly ticks stay an hour apart. The hour
  that is skipped has no tick, and the hour that occurs twice has two with the same label.
- **Dates without a time are midnight UTC,** which is the evening before in America. Leave daily
  data in UTC.
- An unknown name logs a warning and shows UTC. With the separate packages, call
  `registerTimeZones()` from `@mk7s/holochart-core` once.

## Range slider and range selector

[`xaxis.rangeslider`](/reference/layout#xaxis.rangeslider) adds an overview of the whole series
under the axis, with a window over the range in view that you drag to pan and resize to zoom.
[`xaxis.rangeselector`](/reference/layout#xaxis.rangeselector) adds preset buttons (last month,
year to date, all). Both are described in detail under
[Layout, axes & subplots](/fundamentals/layout-axes-subplots#range-slider-and-range-selector).

```ts
createChart(el, {
  data: [{ type: 'scatter', mode: 'lines', x: ['2024-01-02', '2024-12-31'], y: [182, 239] }],
  layout: {
    xaxis: {
      rangeslider: {},
      rangeselector: {
        buttons: [
          { count: 1, label: '1m', step: 'month', stepmode: 'backward' },
          { count: 6, label: '6m', step: 'month', stepmode: 'backward' },
          { count: 1, label: 'YTD', step: 'year', stepmode: 'todate' },
          { step: 'all' },
        ],
      },
    },
  },
});
```

<Example id="timeseries/range-slider" />

## Range breaks

[`rangebreaks`](/reference/layout#xaxis.rangebreaks) hide weekends, nights and holidays, so a
trading chart has no flat stretches where the market was closed. Patterns use UTC days and hours, or
those of `layout.timezone`.
See [Range breaks](/fundamentals/layout-axes-subplots#range-breaks) for every kind of break.

```ts
createChart(el, {
  data: [
    { type: 'scatter', mode: 'lines', x: ['2025-03-07 15:00', '2025-03-10 10:00'], y: [1, 2] },
  ],
  layout: {
    xaxis: {
      rangebreaks: [
        { bounds: ['sat', 'mon'] }, // weekends
        { bounds: [17, 9], pattern: 'hour' }, // 17:00 to 09:00
      ],
    },
  },
});
```

<Example id="timeseries/business-hours" />

Financial charts use the same breaks: see
[candlesticks on a trading calendar](/charts/financial/candlestick#range-breaks-and-range-selector)
and [intraday candles](/charts/financial/candlestick#intraday-candles-with-overnight-breaks).

## Period alignment

Values that stand for a whole period (a month's total, a week's average) are usually stamped with
the period's first day. [`xperiod`](/reference/scatter#xperiod) tells the trace how long a period
is (in milliseconds, or `'M1'` for a month, `'M3'` for a quarter, `'M12'` for a year) and
[`xperiodalignment`](/reference/scatter#xperiodalignment) where to draw each value in it:
`'start'`, `'middle'` or `'end'`. [`xperiod0`](/reference/scatter#xperiod0) sets where periods
start (for example a Monday for weeks). Hover still shows the value's own date. Bars take the
same attributes ([monthly bars](/charts/basic/bar#monthly-bars-with-periods)).

```ts
createChart(el, {
  data: [
    {
      type: 'scatter',
      x: ['2025-01-01', '2025-02-01', '2025-03-01'],
      y: [120, 135, 128],
      xperiod: 'M1',
      xperiodalignment: 'middle',
    },
  ],
  layout: { xaxis: { dtick: 'M1', ticklabelmode: 'period' } },
});
```

<Example id="timeseries/period-alignment" />

## Unified hover

With [`hovermode: 'x unified'`](/reference/layout#hovermode) one hover label lists every series
at the date under the pointer, with a vertical spike line through the plot. It suits several
series that share their dates, such as prices, sensor channels or KPIs.

```ts
createChart(el, {
  data: [
    { type: 'scatter', mode: 'lines', name: 'North', x: ['2025-01-01', '2025-01-02'], y: [3, 4] },
    { type: 'scatter', mode: 'lines', name: 'South', x: ['2025-01-01', '2025-01-02'], y: [2, 5] },
  ],
  layout: { hovermode: 'x unified' },
});
```

<Example id="timeseries/unified-hover" />

## Long and dense series

A line with more points than pixels is drawn through a min/max level of detail: per pixel column
only the first, lowest, highest and last point are kept, so the line looks the same as with every
point (each column keeps its full vertical extent and the points where the line enters and leaves
it) at a fraction of the vertices. For long lines (100,000 points or more) the columns come from a
multi-resolution pyramid built once per data set, and only the view plus one view width on each
side is uploaded: a pan or zoom re-reads a few thousand pyramid entries instead of the whole
series, so a decade of one-minute bars (2.6 million points) pans smoothly.

<Example id="timeseries/minute-bars" />

What to know:

- **It is automatic.** It applies to `mode: 'lines'` (and the line of `'lines+markers'`) when x
  increases along the data, with `line.shape: 'linear'`, on any axis type. Step shapes (`'hv'`,
  `'vh'`, `'hvh'`, `'vhv'`) are decimated only from 100,000 points, through the pyramid; shorter
  step lines are drawn whole. Set [`line.simplify: false`](/reference/scatter#line.simplify)
  to draw every vertex (Plotly's attribute: it simplifies SVG paths there, and is on by default in
  both).
- **Only drawing is decimated.** Hover, click, selection, `fill` and markers use every point.
  Gaps (`null`, `NaN`) still break the line; `connectgaps` works as usual.
- **Some lines are drawn whole instead:** x not sorted (a line that goes back in x), dashed lines
  (the dash pattern would restart at the edge of the drawn window), stacked traces
  (`stackgroup`), and splines (`line.shape: 'spline'` is decimated over the whole trace, and
  rebuilt when the zoom changes by 2× or more).
- **Streaming works.** [`extendTraces`](/fundamentals/updating-charts) and `prependTraces` rebuild
  only the pyramid chunks at the edited ends.
- **Pass typed arrays.** A `Float64Array` of millisecond timestamps and one of values skip date
  parsing: they are copied with one native call instead of being read value by value.
- **Cost.** Building the pyramid of 2.6 million points takes about 50 ms, once per data set; a
  zoom step then costs 1–5 ms and a pan usually nothing (the drawn window is re-read only after
  panning a view width).
- The pyramid code is loaded on first use (a separate chunk of about 2 kB); until it arrives the
  line is decimated over the whole trace, and `chart.ready` waits for it.

See the [performance guide](/guides/performance) for other large-data techniques.

## Plotly differences

- A `Date` object is shown at its UTC time. Plotly shows it at the browser's local time. Date
  strings without a UTC offset are read alike in both.
- [`layout.timezone`](#time-zones) is Holochart's own. Plotly ignores it and shows UTC.
- Plotly's `line.simplify` removes nearly collinear SVG path points; Holochart uses it to switch
  min/max decimation, with the same default (`true`).
