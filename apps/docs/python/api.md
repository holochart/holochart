---
title: Python API reference
description: Notebook bridge inputs, events and selections back to Python, in-place updates, binary columns, renderer registration, the compatibility report and lifecycle.
status: complete
---

# Python API reference

This reference follows the development bridge's public `holochart` exports and its widget and
renderer implementation. Complete [source installation](/getting-started/installation#python-and-jupyter-from-source)
before using these imports. The wheel's version follows the npm release it embeds
(`@mk7s/holochart` `0.1.0-alpha.3` becomes `0.1.0a3`); `holochart.__version__` and
`holochart.npm_version` report both. A source checkout that has not staged the browser assets
reports `0+unknown`.

<InstallStatus ecosystem="python" />

## HolochartWidget

```python
from holochart import HolochartWidget

chart = HolochartWidget(
    {"data": [{"type": "bar", "x": ["A", "B"], "y": [3, 5]}]},
    config={"displayModeBar": False},
    width=None,
    height=360,
)
```

Signature: `HolochartWidget(figure=None, *, config=None, width=None, height=None, static=False, **kwargs)`.
Additional keyword arguments are forwarded to the underlying anywidget/ipywidgets constructor.
Display with `display(chart)` in a notebook cell. A normal terminal can create the Python object
but cannot display its browser view.

| Input/property | Accepted value                                                 | Behavior                                                                                                    |
| -------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `figure`       | Mapping, JSON object string, or object with `to_plotly_json()` | Serialized to a JSON-safe dictionary; an omitted figure becomes `{}`.                                       |
| `config`       | Mapping or JSON object string                                  | Serialized to a dictionary; widget config overrides matching keys in `figure.config`.                       |
| `width`        | Positive integer or `None`                                     | Widget value overrides `figure.layout.width`; otherwise the output fills available width.                   |
| `height`       | Positive integer or `None`                                     | Widget value overrides `figure.layout.height`; otherwise height is 450 pixels.                              |
| `hover_events` | `bool` (default `False`)                                       | Send `hover_data` back to Python as the pointer moves. `on_hover` turns it on.                              |
| `static`       | `bool` or `"auto"` (default `False`)                           | Embed a PNG alongside the live widget. `True` requires the local exporter. `"auto"` uses it when available. |

`figure`, `config`, `width` and `height` synchronize with the browser view. Assign a replacement
value to update an existing output; nested in-place mutations do not emit traitlets changes.

```python
chart.figure = {"data": [{"type": "bar", "x": ["A", "B"], "y": [6, 10]}]}
chart.config = {"displayModeBar": True}
chart.height = 420
```

The bridge serializes inputs immediately. **Numeric columns travel as binary buffers**: NumPy
arrays, pandas Series (nullable `Int64`/`Float64` with missing values become `float64` with NaN),
Polars Series and Arrow arrays become typed-array specs `{dtype, bdata, shape}` whose `bdata` is
sent as a binary widget buffer and decoded straight into a typed array in the browser. 64-bit
integers become 32-bit when every value fits, otherwise `float64`, as plotly.py does. Dates,
strings and booleans stay JSON (Plotly's encoder handles dates when Plotly is installed).
Non-finite values in plain lists become `None`. Passing a JSON array, scalar, or a malformed JSON
string fails in Python; accepting a figure object does not verify browser trace compatibility
(use [`holochart.report`](#report)).

The view coalesces changes while a render is pending. It mounts with the public plotting API and
updates with `react`. A browser render exception displays an alert beginning with `Holochart:`;
the next successful replacement hides that alert. See [troubleshooting](/python/troubleshooting)
for host, data and bundle checks.

## Events back to Python {#events}

What the user does in the chart comes back as read-only traits, readable in the next cell and
observable with `chart.observe`, and as callbacks that run on every event:

| Trait             | Set when                                       | Shape                                                            |
| ----------------- | ---------------------------------------------- | ---------------------------------------------------------------- |
| `click_data`      | A click on data points                         | `{"points": [{curveNumber, pointNumber, x, y, …}]}`, as Plotly's |
| `hover_data`      | The pointer moves over points (`hover_events`) | Same as `click_data`, sent at most once per animation frame      |
| `selected_data`   | A box or lasso selection ends; `None` on clear | `{"points": [...], "point_count", "range" or "lassoPoints"}`     |
| `selected_points` | With `selected_data` (a property)              | `{trace index: NumPy int32 array}`, complete however many points |
| `relayout_data`   | A zoom, pan or other layout change             | The layout edits, as Plotly's `relayoutData`                     |
| `axis_ranges`     | After every draw and relayout                  | `{"xaxis": [start, end], "yaxis": [...], …}` for every 2D axis   |
| `render_info`     | After every draw                               | `{"ms": decode-and-draw time, "drawn_at": epoch ms}`             |

`selected_data["points"]` lists at most 1,000 points with their values; `selected_points` always
holds every selected index (sent as binary). Replacing `figure` clears both.

```python
chart = HolochartWidget(fig)
chart.on_click(lambda data: print("clicked", data["points"][0]["pointNumber"]))
chart.on_selection(lambda data: print(data and data["point_count"], "selected"))
display(chart)
# A later cell:
chart.selected_points  # {0: array([12, 40, 41, ...], dtype=int32)}
chart.axis_ranges      # {'xaxis': [0.5, 2.0], 'yaxis': [-1.2, 3.4]}
```

`on_click`, `on_hover`, `on_selection` and `on_relayout` take `(callback, remove=False)`; the
callback receives the same value as the trait. Callbacks run for every event, even a second click
on the same point, which a trait observer would not see.

## Read the rendered chart

After a `HolochartWidget` has drawn in a live notebook, request its description. IPykernel 7.4
and later can receive widget replies while a cell awaits the result.
[IPykernel 7.4 release notes](https://github.com/ipython/ipykernel/releases/tag/v7.4.0)

```python
description = await chart.describe()
print(description["label"])
print(description["overview"])
description["insights"]["view"]
```

The result includes the accessible label, summary, axes, trace descriptions and data tables.
`insights` contains structured facts for each shown trace and the current view's ranges,
selections, hidden traces and hovered points. If the widget is displayed more than once, the first
live view answers. Set `timeout` in seconds if your notebook needs longer than the default 10.

For kernels that queue widget replies until a cell finishes, run `pending = chart.describe()`
in one cell and read `pending.result()` in a later cell once `pending.done()` is true.

## In-place updates {#updates}

Assigning `figure` redraws the chart from the new figure. To change it in place, as Plotly's
functions do, call these; every view of the widget applies them:

```python
chart.restyle({"marker.color": "red"}, traces=0)
chart.relayout({"xaxis.range": [0, 10]})
chart.extend_traces({"x": [new_x], "y": [new_y]}, traces=[0], max_points=100_000)
chart.prepend_traces({"y": [[0, 1]]}, traces=[0])
```

Arrays in updates are sent as binary buffers like figure columns. `chart.figure` keeps the last
assigned figure; it does not record these updates. A view opened later (displaying the widget
again) starts from an open view's current chart, so it shows the updates too. Updates sent before
the widget is displayed, or in the same cell right after it, are kept until its first draw.
Reloading the page draws the assigned figure without them.

## register_renderer

```python
import plotly.graph_objects as go
from holochart import register_renderer

renderer = register_renderer(default=False, height=360, config={"displayModeBar": False})
fig = go.Figure(go.Scatter(x=[1, 2, 3], y=[3, 1, 4]))
fig.show(renderer="holochart")
```

Signature: `register_renderer(*, default=False, **kwargs)`. Requires the `[plotly]` extra.
Supported renderer options are `config`, `width`, `height` and `static`, passed to each created widget.
The renderer defaults to `static="auto"`.
It installs a renderer at `plotly.io.renderers["holochart"]` and returns that renderer object.
`default=True` also selects it as Plotly's default for subsequent `fig.show()` calls in this
kernel. Importing `holochart` alone does not change Plotly defaults. Calling it again replaces the
registered renderer (to change its options).

**Without importing holochart.** The installed wheel registers the `"holochart"` renderer (with
default options) whenever Plotly is imported, through a startup hook (`holochart-py.pth`) that
does nothing until `plotly.io` loads. So code that never imports holochart can switch with one
line:

```python
import plotly.io as pio
pio.renderers.default = "holochart"
```

The hook never selects the renderer by itself and loads anywidget only when a chart is shown. Set
the environment variable `HOLOCHART_NO_PLOTLY_HOOK=1` to turn it off. Editable installs
(`pip install -e`) include the hook too. Running from a source tree without installing does not;
call `register_renderer()` there.

Each `fig.show()` creates a new widget output. Keep a `HolochartWidget` when you need to replace
data in one existing output; changing the original Plotly Figure does not update a previous
renderer output. The renderer's implementation class is not a top-level public export.

## Static images and saved notebooks

In a native kernel with the local exporter installed, the Plotly renderer adds a PNG to each
widget output automatically. Use `static="auto"` on a directly constructed `HolochartWidget`
for the same behavior. Set `static=True` to require a PNG or `static=False` for a live-only output.
Run the chart cells again and save the notebook with its outputs. For a GitHub preview,
save without widget state or use the PNG-only output below. The image needs no kernel or WebGL.
It represents the Python figure when displayed, not later zooms or in-place changes in the live
view.

From the root of a source checkout, build the exporter and install its Chromium before starting
the notebook kernel:

```sh
pnpm exec turbo run build --filter=@mk7s/holochart-export
pnpm exec playwright install chromium
export HOLOCHART_EXPORT_CLI="$PWD/packages/export/dist/cli.js"
```

An installed `holochart` CLI on the kernel's `PATH` also works. These are optional dependencies
for generating images, not for live display or viewing a saved PNG.

```python
from IPython.display import Image, display
from holochart import to_image, write_image

display(Image(data=to_image(fig)))  # PNG-only notebook output
write_image(fig, "chart.png", width=800, height=450, scale=2)
```

`to_image(figure, *, format="png", width=None, height=None, scale=None, config=None)` returns
bytes. `write_image(figure, file, *, format=None, **options)` writes to a path and uses the
extension when `format` is omitted. Built-in charts can render to PNG, JPEG, WebP, SVG and PDF.
The exporter makes no remote requests. Use `data:` URLs for figure images.

If widget state was not saved, nbconvert HTML uses the PNG automatically. If widget state was
saved, nbconvert prefers the widget by default. Put PNG first to make a static HTML copy:

```sh
jupyter nbconvert --to html notebook.ipynb \
  --NbConvertBase.display_data_priority="['image/png','text/html','text/markdown','image/svg+xml','image/jpeg','text/plain']"
```

## Web pages {#html}

```python
from holochart import to_html, write_html

write_html(fig, "chart.html")                    # one file that works offline
write_html(fig, "chart.html", include_js="cdn")  # a small file that loads Holochart from jsDelivr
```

`to_html(figure, **options)` returns an interactive chart as text, and
`write_html(figure, file, **options)` writes it to a path. Neither needs Node, the exporter or a
widget manager. The page needs WebGL2, like every Holochart chart.

| Option            | Default | What it does                                                                                       |
| ----------------- | ------- | -------------------------------------------------------------------------------------------------- |
| `include_js`      | `True`  | `True` puts Holochart in the page, `"cdn"` loads this release from jsDelivr, `False` leaves it out |
| `full_html`       | `True`  | `False` returns a snippet to place in your own page                                                |
| `trace_types`     | `()`    | More trace types to load the code for, for later snippets on the same page                         |
| `width`, `height` | `None`  | Pixels or a CSS length such as `"60vh"`; else the figure's, else the full width and 450 pixels     |
| `config`          | `None`  | Merged over the figure's config                                                                    |
| `theme`           | `None`  | `"light"`, `"dark"` or a template name; otherwise the figure keeps its own                         |
| `title`           | `None`  | The browser tab's title; else the chart's title                                                    |
| `div_id`          | `None`  | The chart element's id; else a random one                                                          |

A page with Holochart inside is about 3 MB, or 4.6 MB for a tile map, and asks the network only
for map tiles and data addresses in the figure. A CDN page is about the size of its data. It needs
a release that is on npm.

The page has the code for the chart types its figure uses, and for scatter, bar, pie and table
charts. To place several charts on one page, let the first snippet load the library, and name the
other types that later snippets draw in `trace_types`:

```python
charts = [to_html(sales, full_html=False, trace_types=["choropleth"])]
charts.append(to_html(stores_map, full_html=False, include_js=False))
page = "<!doctype html><meta charset='utf-8'>" + "".join(charts)
```

The page's own scripts can use the library as `window.Holochart`, for example
`Holochart.getChart(element)`.

## report {#report}

```python
import holochart
holochart.report(fig)
```

`holochart.report(fig, **widget_options)` shows the figure drawn by Holochart, followed by every
attribute the bundled engine does not draw as Plotly does (the engine checks the figure in the
browser, so the list matches what is drawn). plotly.py's default template is counted, not
listed: Holochart keeps its own default look. The report links to a prefilled GitHub "Plotly
difference" issue holding the figure's structure with data arrays replaced by their length, the
versions, the browser and the list. **Opening the link sends nothing**; you review and submit it
on GitHub.

The returned `HolochartReport` is a `HolochartWidget` with `issues` (filled once it renders),
`ignored_template_attributes`, `markdown()` (the report as text) and `issue_url()`.

## Data apps

`holochart.streamlit.st_holochart`, `holochart.dash.Holochart`, `holochart.panel.HolochartPane`
and the widget itself in marimo bring the same chart and events to data apps. See
[Streamlit, Dash, marimo and Panel](/python/apps).

## Close and rerun

`chart.close()` is inherited from ipywidgets. Close the old widget before recreating it, and
remove observers from controls that you created. The browser disposes its chart and listeners
when the view is removed. Closing the Python widget does not clear the notebook cell's output
area; use notebook output controls or `clear_output(wait=True)` for that separate step.

```python
from IPython.display import clear_output

chart.close()
clear_output(wait=True)
```

The [slider notebook](/python/notebooks/widget-controls) demonstrates observer removal, view
cleanup, replacement updates and repeated execution in one kernel.

## Capabilities and runtime

The wheel embeds the matching runtime, default fonts and the code for every chart type. Scatter,
bar, pie and table charts are always there; the code for the others (statistical, scientific,
hierarchical, financial, 3D, maps, network graphs and tile maps) goes to the browser only with a
figure that uses it. A completed wheel does
not need Node or a runtime CDN at display time. Missing Unicode glyphs can still trigger fallback
font downloads; see [font troubleshooting](/python/troubleshooting#missing-characters-or-unexpected-font-requests).
Live display requires a notebook widget manager (or one of the [app components](/python/apps))
and WebGL2. Tile maps fetch their tiles from the map style's servers.
Consult the [compatibility reference](/reference/plotly-compat) and
[environment matrix](/python/environments).

Source definitions: `packages/holochart-py/src/holochart/` (`__init__.py`, `widget.py`,
`_encode.py`, `_html.py`, `renderer.py`, `_plotly_hook.py`, `report.py`, and the app components) and
`packages/holochart-py/frontend/`. The public exports are `HolochartWidget`, `HolochartReport`,
`register_renderer`, `report`, `set_theme`, `share`, `to_html`, `to_image`, `to_pptx`,
`write_html`, `write_image`, `__version__` and `npm_version`.

## Share a chart

```python
from holochart import share

print(share(fig))
```

The figure is placed in the URL fragment without a request. In a widget use
`widget.share()` for the Python figure with synced axis ranges. The browser Share button
captures the current chart, including changes only present in the browser.

`share(fig, publish=True, endpoint=…)` asks before uploading the full figure to a
[sharing service you run](/guides/sharing#publish-through-your-service). Give the address of its
`/api/shares` endpoint: there is no public service at the default one yet. The returned string has a `.delete_token` attribute for a new publication.
Store it separately if you need to remove the chart later.
