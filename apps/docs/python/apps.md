---
title: Streamlit, Dash, marimo and Panel
description: The Holochart chart in Python data apps, with clicks, selections and zooms back in Python.
status: complete
---

# Streamlit, Dash, marimo and Panel

The same chart as the notebook widget, in four data-app frameworks. Each sends clicks,
selections and zooms back to Python, and each takes a Plotly Figure, a dict or a JSON string.
Install the framework yourself; `holochart-py` does not depend on any of them.

<InstallStatus ecosystem="python" />

| Framework | Import                                         | Events back to Python                                          |
| --------- | ---------------------------------------------- | -------------------------------------------------------------- |
| Streamlit | `from holochart.streamlit import st_holochart` | The return value, on the rerun after a click, select or zoom   |
| Dash      | `from holochart.dash import Holochart`         | `clickData`, `selectedData`, … props, as with `dcc.Graph`      |
| marimo    | `mo.ui.anywidget(HolochartWidget(fig))`        | The widget's traits, reactive in other cells                   |
| Panel     | `from holochart.panel import HolochartPane`    | `click_data`, `selected_data`, … params, for `pn.bind`/watches |

The event values are the notebook widget's, described in the
[API reference](/python/api#events): `click_data`, `hover_data`, `selected_data`,
`selected_points` (every selected index by trace), `relayout_data` and `axis_ranges`.

Every change to Holochart is checked by clicking a point and box-selecting two in a browser, with
Streamlit 1.69, Dash 4.5, marimo 0.26 and Panel 1.12 (Bokeh 3.10); other versions may need changes.

## Streamlit

```python
import plotly.express as px
import streamlit as st
from holochart.streamlit import st_holochart

fig = px.scatter(px.data.iris(), x="sepal_width", y="sepal_length", color="species")
fig.update_layout(dragmode="select")
event = st_holochart(fig, height=450, key="iris")
if event and event["selected_points"]:
    st.write(f"{sum(len(v) for v in event['selected_points'].values())} points selected")
```

`st_holochart(figure, *, config=None, width=None, height=None, hover_events=False, key=None, theme=None)`
returns `None` until the user clicks, selects or zooms; then the script reruns and it returns a
dict of the event values. A rerun with the same figure keeps the chart and its zoom; a changed
figure redraws it. Numeric columns are sent as binary arguments, not JSON. With
`hover_events=True` every hover reruns the script, so leave it off unless you need it.
`selected_points` arrives as lists keyed by trace index as a string (`{"0": [0, 1]}`).

Importing Streamlit makes its own Plotly template the default. Holochart fills in its
color placeholders from the active host theme. On Streamlit versions whose iframe message
does not carry chart palettes, the Python bridge forwards the categorical, sequential, and
diverging colors from app configuration. A figure with a different explicit Plotly template
keeps that template unless you pass `theme="auto"`.

The widget, Streamlit function, Dash component, and Panel pane all accept `theme="auto"`.
Use `holochart.set_theme("auto")` to opt in for new charts across these hosts. Figures without
a template already follow the host by default. Use `theme="default"` to keep that per-figure
behavior. Set `theme="light"`, `theme="dark"`, or a built-in template name to fix a chart's look.

Holochart reads CSS from notebook and app hosts where it is available. In Dash that includes the
colors of a Bootstrap theme (`--bs-body-bg`, `--bs-body-color`, `--bs-border-color`), and a change of
`data-bs-theme`; in Panel, the colors of its light and dark themes. For GPU text, a
non-bundled font family still needs a [registered font file](/fundamentals/styling-themes#web-fonts)
to render with that exact face.

## Dash

```python
import plotly.express as px
from dash import Dash, Input, Output, html
from holochart.dash import Holochart

app = Dash()
fig = px.scatter(px.data.iris(), x="sepal_width", y="sepal_length", color="species")
app.layout = html.Div([Holochart(id="chart", figure=fig, height=450), html.Pre(id="out")])


@app.callback(Output("out", "children"), Input("chart", "clickData"))
def show(click):
    return str(click and click["points"][0])


app.run()
```

`Holochart` takes the props of `dcc.Graph` that matter for a chart (`id`, `figure`, `config`,
`style`, `className`) and sets the same event props (`clickData`, `hoverData`, `selectedData`,
`relayoutData`), so callbacks written for `dcc.Graph` work after changing the component. It
adds `selectedPoints` (every selected index by trace, as lists), `axisRanges`, `height`
(pixels, default 450) and `hoverEvents` (default `True`). Dash sends props as JSON, so NumPy
columns travel as base64 typed-array specs (still not JSON numbers).

## marimo

```python
import marimo as mo
import plotly.express as px
from holochart import HolochartWidget

fig = px.scatter(px.data.iris(), x="sepal_width", y="sepal_length", color="species")
chart = mo.ui.anywidget(HolochartWidget(fig))
chart
```

```python
# Another cell reruns when the selection changes:
chart.value["selected_data"]
```

marimo runs anywidgets directly; `chart.value` holds the synced traits. Read
`chart.widget.selected_points` for the indices as NumPy arrays. marimo hands the browser's
binary selection indices to Python as JSON, so a selection of many points costs more there than
in Jupyter.

## Panel

```python
import panel as pn
import plotly.express as px
from holochart.panel import HolochartPane

pn.extension()
fig = px.scatter(px.data.iris(), x="sepal_width", y="sepal_length", color="species")
chart = HolochartPane(fig, height=450, sizing_mode="stretch_width")


def describe(selected):
    return f"{selected['point_count']} points selected" if selected else "Select points"


pn.Column(chart, pn.bind(describe, chart.param.selected_data)).servable()
```

`HolochartPane(figure, **params)` is a Panel `AnyWidgetComponent` running the notebook widget's
browser code. Its `figure`, `config` and `hover_events` params drive the chart; `click_data`,
`hover_data`, `selected_data`, `relayout_data`, `axis_ranges` and `render_info` update as the user
interacts, and `selected_points` gives the indices as NumPy arrays. Bokeh carries numeric
columns as bytes. The pane loads the prebuilt browser bundle as it is (Panel's own transpiling of
anywidget code breaks the chart's worker code).
