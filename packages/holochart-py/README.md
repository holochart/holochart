# holochart-py

An [anywidget](https://anywidget.dev/) bridge for Holochart in JupyterLab, Jupyter Notebook,
notebook editors with an ipywidgets manager, marimo, and Streamlit, Dash and Panel apps. The
Python distribution is `holochart-py`; the import is `holochart`. Its version follows the npm
release it embeds (`@mk7s/holochart` `0.1.0-alpha.3` is `holochart-py` `0.1.0a3`).

The release workflow publishes it to PyPI after each npm release once PyPI publishing is switched
on (see `docs/release/releasing.md`); until then, install it from a clone.
It ships Holochart's runtime, the code for every chart type, and all four default font faces in
the wheel. A notebook gets the code for a chart type when a figure uses it. It needs no npm installation or CDN at runtime. Unicode characters missing from the
default font can still trigger Holochart's fallback font downloads.

## Use existing Plotly code

After installing `holochart-py[plotly]` (see the source install below), select the renderer
once per kernel:

```python
import holochart
import plotly.graph_objects as go

holochart.register_renderer(default=True)
fig = go.Figure(go.Scatter(x=[1, 2, 3], y=[2, 1, 4]))
fig.show()
```

An installed wheel also registers the renderer whenever Plotly is imported, so
`pio.renderers.default = "holochart"` works without importing holochart (set
`HOLOCHART_NO_PLOTLY_HOOK=1` to turn that off). `holochart.report(fig)` lists what Holochart does
not draw as Plotly does and links a prefilled GitHub issue (opening it sends nothing).

Registration does not change Plotly's default unless `default=True` is passed. To use it for
one output, call `holochart.register_renderer()` then `fig.show(renderer="holochart")`.
Importing `holochart` alone does not register or select a renderer. The renderer also works
with figures created by Plotly Express and with Plotly's implicit notebook display.

`fig.show(config={"displayModeBar": False}, width=800, height=400)` forwards config and
dimensions to the widget. `register_renderer(config=..., width=..., height=...)` sets defaults
for subsequent outputs; a per-show config replaces that renderer default.

## Use a widget directly

Plotly is optional when using JSON-safe dictionaries or JSON strings:

```python
from IPython.display import display
from holochart import HolochartWidget

chart = HolochartWidget(
    {"data": [{"type": "bar", "x": ["A", "B"], "y": [3, 5]}]},
    height=400,
)
display(chart)

# Replace the trait to redraw the existing output.
chart.figure = {"data": [{"type": "bar", "x": ["A", "B"], "y": [6, 2]}]}
chart.config = {"displayModeBar": False}
```

`HolochartWidget(fig)` also accepts a Plotly Figure. NumPy arrays and pandas, Polars and Arrow
columns are sent as binary buffers; dates and missing values in lists are serialized with
Plotly's encoder when installed, and Plotly's `{dtype, bdata, shape}` arrays are decoded by
Holochart. Mutating a figure dictionary in place does not notify the widget: assign a replacement,
or change the chart in place with `restyle`, `relayout`, `extend_traces` and `prepend_traces`.

You can also use a PyArrow table or a Polars DataFrame (with PyArrow installed) as a named
dataset and reference its columns without converting them to NumPy or Python lists first.

```python
import pyarrow.parquet as pq
from holochart import HolochartWidget

points = pq.read_table("points.parquet", columns=["x", "y"])
HolochartWidget({
    "datasets": {"points": points},
    "data": [{"type": "scatter", "mode": "markers", "dataset": "points",
              "x": "@x", "y": "@y", "marker": {"aggregate": "auto"}}],
})
```

For contiguous non-null integer columns up to 32 bits and 32/64-bit floating-point columns,
Python sends a view of Arrow's values buffer. The widget uses an aligned binary payload directly
as a typed array. Chunked, nullable, or unsupported types may need a copy or conversion. The
browser transport itself and uploading to WebGL are separate steps.

Clicks, hovers (`hover_events=True`), selections and zooms come back as traits (`click_data`,
`hover_data`, `selected_data`, `selected_points`, `relayout_data`, `axis_ranges`) and callbacks
(`on_click`, `on_hover`, `on_selection`, `on_relayout`).

Width fills the output by default; height defaults to 450 pixels. Figure layout dimensions
are respected unless the widget's `width` or `height` is set.

## Save a notebook with chart images

In a native Python kernel, opt in with `HolochartWidget(fig, static=True)` or
`holochart.register_renderer(default=True, static=True)` for Plotly's `fig.show()`. Run the chart
cells again and save the notebook **with outputs**. Each output contains a live widget and
an embedded PNG. For a GitHub preview, save without widget state or use the PNG-only display
below. The image needs no kernel, widget manager or GPU. A
[saved example](../../examples/notebooks/host-check/static-preview.ipynb) includes both MIME
types without widget state.

Image generation uses the local `@mk7s/holochart-export` CLI and its Playwright Chromium. If the
CLI isn't on the kernel's `PATH`, set `HOLOCHART_EXPORT_CLI` to its absolute path (the Node
entry point also works). From a source checkout, run the following from the repository root
before starting Jupyter, in addition to installing the Python bridge:

```sh
pnpm exec turbo run build --filter=@mk7s/holochart-export
pnpm exec playwright install chromium
export HOLOCHART_EXPORT_CLI="$PWD/packages/export/dist/cli.js"
```

Without `static=True`, live display needs neither Node nor headless Chromium. The PNG captures the
Python figure at display time. Live zooms, selections and in-place updates do not rewrite it.
To refresh the snapshot, assign the desired `chart.figure` and redisplay it, then save again.

`jupyter nbconvert --to html notebook.ipynb` uses the PNG if the notebook has no saved widget
state. If it contains widget state, prefer PNG explicitly to create HTML that does not need a
widget manager:

```sh
jupyter nbconvert --to html notebook.ipynb \
  --NbConvertBase.display_data_priority="['image/png','text/html','text/markdown','image/svg+xml','image/jpeg','text/plain']"
```

To publish a static-only output or export a file directly:

```python
from IPython.display import Image, display
from holochart import to_image, write_image

display(Image(data=to_image(fig)))
write_image(fig, "chart.png", width=800, height=450, scale=2)
```

The image exporter supports PNG, JPEG, WebP, SVG and PDF for built-in traces. It makes no remote
requests. Use embedded `data:` URLs for figure images. The native exporter cannot run in a
JupyterLite kernel, but previously saved PNG output requires no exporter or widget manager.

## Save an interactive web page

```python
from holochart import to_html, write_html

write_html(fig, "chart.html")                    # one file that works offline, about 3 MB
write_html(fig, "chart.html", include_js="cdn")  # a few kB: loads Holochart from jsDelivr
snippet = to_html(fig, full_html=False, include_js="cdn")
```

This needs no Node, exporter or widget manager.
[All options](https://mk7s.dev/holochart/python/api#html).

## Export a PowerPoint deck

Use the same CLI and native kernel as static image export. Pass one figure per slide and save
the returned PPTX bytes. Each chart is a picture with a PNG fallback, alt text and speaker notes.

```python
from pathlib import Path
from holochart import to_pptx

deck = to_pptx([revenue, costs], preset="slide-4:3", share_urls=[revenue_link, None])
Path("charts.pptx").write_bytes(deck)
```

For one figure, `write_image(fig, "chart.pptx")` also works. Published `/c/<id>` short links
make the chart picture clickable. No chart is uploaded.

## Data apps

`holochart.streamlit.st_holochart`, `holochart.dash.Holochart` (props as `dcc.Graph`),
`holochart.panel.HolochartPane` and `mo.ui.anywidget(HolochartWidget(fig))` in marimo draw the
same chart with the same events. Install the framework yourself.

This uses the same supported figure attributes as Holochart's browser bundle. It is not a
compatibility importer: unsupported Plotly traces/attributes retain Holochart's existing
behavior. Geographic maps, network graphs and tile maps are in the package too, and reach the
browser only for figures that use them. Tile maps fetch their tiles from the map style's servers.
Live output requires a working WebGL2 context and a notebook widget manager (or one of the app
components).

## Build and test from this repository

```sh
pnpm build:packages
python3 -m venv /tmp/holochart-py-dev
/tmp/holochart-py-dev/bin/python -m pip install -e 'packages/holochart-py[dev,check]'
/tmp/holochart-py-dev/bin/python -m pytest packages/holochart-py
(cd packages/holochart-py && /tmp/holochart-py-dev/bin/python -m ruff check src/holochart)
(cd packages/holochart-py && /tmp/holochart-py-dev/bin/python -m mypy)
/tmp/holochart-py-dev/bin/python -m build packages/holochart-py
pnpm exec playwright test -c tests/bundle/playwright.config.ts notebook
```

The Hatch build hook embeds the already-built npm assets without running Node or downloading
anything. Both wheel and sdist contain the generated module; building a wheel from the sdist
works outside this repository. Changes to the frontend require restaging/reinstalling:

```sh
python3 packages/holochart-py/build_assets.py
```

The wheel includes `py.typed`. CI checks the whole bridge in strict mypy mode against the
Python 3.10 language target and checks that a consumer can see the public types from the
installed wheel.

After the first npm release, assets can also come from an unpacked `@mk7s/holochart` tarball:
`python3 packages/holochart-py/build_assets.py --package /path/to/package`. The package directory
must include `package.json`, `dist/`, and `THIRD_PARTY_NOTICES.md`. Keep both IIFEs from the same
release. Source builds fail clearly if the assets are missing. PyPI publishing is a separate
release step; building this bridge does not publish either package. To build the release files
from a packed npm tarball and check them, as the release workflow does:

```sh
python packages/holochart-py/release_build.py --tarball /path/to/mk7s-holochart-X.tgz --out dist
```
