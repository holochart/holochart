---
title: Errors and warnings
description: Which Holochart calls reject, which only warn, and the error classes you can catch.
status: complete
---

# Errors and warnings

Holochart follows one rule: **a problem in the figure is a warning, a problem in the call is an
error.** A chart with a mistyped attribute still draws; a call that cannot do what it was asked
rejects.

## What happens when

| Situation                                                               | Result                                                                                                                                     |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Unknown attribute, invalid or out-of-range value, bad container         | Console warning, once per attribute path. The default is used and the chart draws.                                                         |
| Unknown trace type                                                      | Console warning, once. That trace is hidden; the rest of the chart draws.                                                                  |
| Deprecated attribute                                                    | Console warning, once. The attribute still works.                                                                                          |
| Any of the above with `config.strict: true`                             | The call rejects with a `ValidationError` for the first problem (deprecations still only warn).                                            |
| The browser has no WebGL2                                               | The call rejects with a `WebGLUnavailableError`, and the element shows a text description of the chart.                                    |
| A trace index out of range, mismatched `newIndices`                     | The call rejects with a `RangeError`.                                                                                                      |
| `extendTraces` on an attribute that is missing or not an array          | The call rejects with an `Error`.                                                                                                          |
| `toImage` with an invalid size, scale or format                         | Rejects with a `RangeError` (size, scale, image larger than the GPU can draw) or an `Error` (format).                                      |
| A functional call (`react`, `restyle`, …) on an element with no chart   | Rejects with an `Error` that says to call `newPlot` first.                                                                                 |
| An update or export on a destroyed chart                                | Rejects with an `Error` ("this chart has been destroyed").                                                                                 |
| A grid larger than the GPU's textures (heatmap, image, surface, volume) | Console warning, once. That trace is not drawn.                                                                                            |
| An event listener or callback of yours throws                           | Reported like an uncaught error (`reportError`), so it reaches the console and error trackers. The chart and the other listeners carry on. |
| The WebGL context is lost                                               | No error. The chart emits `webglcontextlost`, and redraws itself after `webglcontextrestored`.                                             |

The figure is validated when the chart is created, on `react`, when traces are added, and when
an update recalculates a trace or the layout. An update that only restyles, such as a `restyle`
of `marker.color`, is not validated again, so it neither warns nor rejects under `strict`. See
[Strict mode](/fundamentals/configuration#strict-mode-for-development).

Every call that draws returns a promise, and that promise is where errors arrive:

```ts
import { newPlot, ValidationError, WebGLUnavailableError } from '@mk7s/holochart';

try {
  await newPlot(el, data, layout, { strict: true });
} catch (error) {
  if (error instanceof WebGLUnavailableError) {
    // The element already shows the fallback text; offer a table or an image instead.
  } else if (error instanceof ValidationError) {
    console.error(error.issue.path, error.issue.message);
  } else {
    throw error;
  }
}
```

`createChart` is the one synchronous entry point. It throws `WebGLUnavailableError` directly,
because there is no chart to return; a strict-mode `ValidationError` rejects `chart.ready`.

## Error classes

All of Holochart's own errors extend `HolochartError`, so one `instanceof` check tells them apart
from everything else.

| Class                   | Thrown when                                                                                | Extra fields                                              |
| ----------------------- | ------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| `HolochartError`        | Base class.                                                                                |                                                           |
| `ValidationError`       | `config.strict` is on and the figure has a problem.                                        | `issue`: `path`, `message`, `code`, `value`, `suggestion` |
| `ChartError`            | A trace's calc or drawing threw after validation. <Since inline version="0.1.0-alpha.1" /> | `issue` (code `calc-failed` or `render-failed`), `cause`  |
| `WebGLUnavailableError` | No WebGL2 context could be created.                                                        | `cause`: the renderer's own error                         |

Argument errors use the built-in `RangeError` and `Error`.

## Strict mode in development

Warnings are easy to miss. Turn `config.strict` on in development and in tests so that a typo
fails loudly, and leave it off in production so that a bad value in user data cannot take a chart
down:

```ts
import { newPlot } from '@mk7s/holochart';

// Your bundler's development flag, e.g. `import.meta.env.DEV` in Vite.
declare const DEV: boolean;

await newPlot(el, data, layout, { strict: DEV });
```

## Unknown trace types

When a trace type is one of Holochart's own but its package was not registered (a
[partial bundle](../getting-started/installation), or the script build without the 3D add-on),
the warning names the package:

```text
[holochart] data[0].type: unknown trace type 'sankey': `sankey` is in
@mk7s/holochart-traces-hier; import it from there and call `register(sankey)` (the trace is hidden)
```

For any other name it suggests the nearest registered type.

## Issues and their fixes

`validate(data, layout, registry, { config })` returns every problem as an `Issue`, and so does
`onIssue`. A `ValidationError` or a `ChartError` carries one in `error.issue`, so one handler
covers all three:

| Field        | What it holds                                                                             |
| ------------ | ----------------------------------------------------------------------------------------- |
| `path`       | Where the problem is: `data[0].marker.size`, `layout.xaxis2.range`, `config.scrollZoom`.  |
| `code`       | One of the codes below.                                                                   |
| `severity`   | `error` (the value was rejected) or `warning` (the value was used, or is probably wrong). |
| `message`    | The problem in words, with what the chart does about it.                                  |
| `value`      | The value as given.                                                                       |
| `expected`   | What would have been accepted, when that can be said.                                     |
| `suggestion` | The nearest valid name, for a misspelled attribute, trace type or template.               |
| `fix`        | A change that resolves the issue, where one exists: `{ patch, description, safe }`.       |
| `url`        | This page, at the code's anchor: `…/reference/errors#unknown-attribute`.                  |

`fix.patch` is a [JSON Patch](https://www.rfc-editor.org/rfc/rfc6902) on the figure
`{ data, layout, config }`, with JSON Pointer paths (`/data/0/marker/size`). `fix.safe` is `true`
when the patch only makes explicit what the chart does anyway (drop an attribute it ignores,
write a clamped value, fix the letter case of a name) and `false` when it is a guess (the nearest
enum value, a renamed attribute).

`repairFigure` applies the fixes for you and returns a repaired copy:

```ts
import { registry } from '@mk7s/holochart';
import { repairFigure, type RepairableFigure } from '@mk7s/holochart/validate';

declare const input: RepairableFigure; // the figure

const { figure, fixed, patch, remaining } = repairFigure(input, registry.core);
// Only safe fixes by default; `{ fixes: 'all' }` applies the guesses too.
```

`patch` is every change as one JSON Patch on the original figure; `remaining` is what validation
still reports. To check the data too, import `validate` from `@mk7s/holochart-core/diagnostics` and pass
`{ suspicious: true }`. The default chart bundle exposes schema validation only.

### `unknown-attribute` {#unknown-attribute}

The attribute does not exist where it was written, so the chart ignores it. The `suggestion` is
the nearest attribute name; the fix renames the key to it (a guess), or removes the key when
nothing is near or the right key is already there (safe). An attribute of a package that is not
registered (`layout.geo` without the geo package) has no fix: register the package.

### `invalid-value` {#invalid-value}

The value has the wrong type, is not one of the allowed values, or is out of range for an
attribute that does not clamp. The chart uses the default. For an enumerated or flag value the
fix replaces it with the nearest allowed one (`'line'` → `'lines'`; safe when only the letter case
differs); otherwise it removes the value, which keeps what the chart draws.

### `out-of-range` {#out-of-range}

A number outside the attribute's range, for an attribute that clamps. The chart uses the clamped
value; the fix writes that value into the figure.

### `invalid-container` {#invalid-container}

A value that should be an object or an array is not (`marker: 5`, `annotations: {}`, a trace that
is not an object). The chart ignores it; the fix removes it.

### `unknown-trace-type` {#unknown-trace-type}

The trace's `type` is not registered, so the trace is hidden. For one of Holochart's own types the
message names the package to register ([below](#unknown-trace-types)); for any other name the fix
replaces it with the nearest registered type (a guess).

### `unknown-template` {#unknown-template}

`layout.template` names a template that is not registered. The fix uses the nearest registered
name (a guess).

### `deprecated` {#deprecated}

The attribute still works, but will be removed; the message names what to use instead.

### `suspicious` {#suspicious}

A figure that is valid but probably does not show what was meant. Reported only by
`validate(…, { suspicious: true })`, which reads the data:

- a log axis with data at or below zero (those points are left out);
- numbers on an axis with `type: 'category'` (spaced evenly, not by size);
- a trace with no point inside a fixed `range` of its axis;
- a trace whose data is all empty or not numbers, or with `opacity: 0`;
- a pie, funnel area, sunburst, treemap or icicle with negative values.

Where a layout setting causes it, the fix removes the setting (a guess: the data may be what is
wrong).

### `calc-failed` {#calc-failed}

A trace's calc stage threw after the figure validated: the call that drew rejects with a
`ChartError` whose `issue.path` is the trace (`data[2]`) and whose `cause` is the original error.
Usually malformed data that validation does not read, such as a matrix with rows of different
lengths; otherwise a bug worth reporting.

### `render-failed` {#render-failed}

A trace's view threw while drawing, reported like `calc-failed`.

### `limit-exceeded` {#limit-exceeded}

With `config.untrusted`, the figure has more traces, a longer array or string, deeper nesting or
more values in all than the limits allow. The call rejects with a `ValidationError` before
anything is drawn. See [Figures from a model](../guides/csp#figures-from-a-model).

### `blocked-content` {#blocked-content}

With `config.untrusted`, a link, a URL outside `config.allowedOrigins`, or a custom modebar button
was removed from the figure. A warning: the rest of the chart draws. Traces of a
[dataset](/fundamentals/data-formats#datasets-from-a-url) whose URL was removed are empty.
