# holochart-py

The Python bridge is not an npm package, so changesets do not cover it. Its version follows the
`@mk7s/holochart` release it embeds (0.1.0-alpha.N is 0.1.0aN).

## Unreleased

- A chart in a dark Panel app no longer stays white when Panel's stylesheet loads after it.
- `extend_traces`, `restyle` and similar updates no longer get lost when a widget's views close
  while one of them is still drawing. The next view started from the figure without them.
- Notebooks, app components and `to_html` pages get the code for statistical, scientific,
  hierarchical, financial and 3D charts only with a figure that uses it. The script every figure
  needs went from 3.6 to 2.7 MB. On a page of `to_html` snippets, name the chart types of later
  snippets in the first one's `trace_types`.
- Holochart Express isn't in the page's `window.Holochart` anymore. Build figures in Python, with
  Plotly Express for example.
- Candlestick and OHLC charts draw in notebooks and offline pages. They were blank, because their
  code was missing from the bundle.
- `holochart.report()` works more than once in a session. The second call raised "'module' object
  is not callable".
- Geographic maps (`scattergeo`, `choropleth`), network graphs (`graph`, `chord`, `decisiontree`,
  `graph3d`) and tile maps (`scattermap`, `choroplethmap`, `densitymap` and their `mapbox` names)
  draw in notebooks and in the app components. Their code is in the package and goes to the
  browser only with a figure that needs it, so other notebooks don't grow.
- `to_html` and `write_html` make an interactive web page or a snippet from a figure: one file
  that works offline, or a small one that loads Holochart from a CDN (`include_js="cdn"`).
- Sankey diagrams draw in notebooks, and so do contact shadows (`layout.effects`). Their code was
  missing from the bundle.
- `restyle`, `relayout`, `extend_traces` and `prepend_traces` work before the widget is displayed
  and right after it in the same cell. Those updates were lost without an error. In Jupyter and
  marimo, displaying an updated widget again shows its updates; it showed the assigned figure.
- Changing `config`, `width` or `height` keeps what `restyle`, `relayout`, `extend_traces` and
  `prepend_traces` changed. It went back to the assigned figure before.
- An in-place update sent just before a new `figure` no longer changes the new figure, and one sent
  just after it no longer lets a second view start from the old figure.
- Masked NumPy values are gaps. The masked numbers were drawn. Empty two-dimensional arrays and
  zero-dimensional arrays no longer raise.
- `HolochartPane.figure` takes a Plotly Figure or JSON string after construction too, and sends
  arrays in every trace as binary. A new figure clears `selected_data` and `selected_points`.
- Dash: `Holochart` follows changes of `height`, and of any prop while its script is loading. It
  shows an error when the script can't load.
- Streamlit: `st_holochart` no longer returns the previous figure's click or selection with an
  event on the new one.
- `await widget.describe()` returns the mounted chart's accessible description and structured
  insights, including its visible ranges, selections and hidden traces.
- Marimo widgets use the host's theme colors for the chart background and labels.
- The wheel includes `py.typed`. CI checks the bridge with Ruff and strict mypy and verifies
  that a project using the installed wheel can see the public Python types.
- Published to PyPI by the release workflow after each npm release (trusted publishing, sdist
  and a wheel built from it, install-tested before upload), once `PYPI_PUBLISHING` is switched on.
- `pio.renderers.default = "holochart"` works without importing holochart: the wheel registers
  the renderer when Plotly is imported (`HOLOCHART_NO_PLOTLY_HOOK=1` turns it off).
- `holochart.report(fig)`: what Holochart does not draw as Plotly does, from the engine itself,
  with a link to a prefilled GitHub issue.
- Clicks, hovers, selections and zooms come back to Python as traits (`click_data`,
  `hover_data`, `selected_data`, `selected_points`, `relayout_data`, `axis_ranges`,
  `render_info`) and callbacks (`on_click`, `on_hover`, `on_selection`, `on_relayout`).
- `restyle`, `relayout`, `extend_traces` and `prepend_traces` change a chart in place.
- NumPy arrays and pandas, Polars and Arrow columns are sent as binary buffers, not JSON.
- Streamlit (`holochart.streamlit.st_holochart`), Dash (`holochart.dash.Holochart`), Panel
  (`holochart.panel.HolochartPane`) and marimo (`mo.ui.anywidget(HolochartWidget(fig))`).
  `st_holochart` draws figures that carry Streamlit's placeholder Plotly template with plotly.py's
  default template instead.
- Uses only Plotly's public renderer API.
- The Plotly renderer embeds a static PNG alongside the widget when the local export CLI and
  Chromium can render the figure. `static=False` skips the PNG and `static=True` requires it.
  Widgets constructed directly can request the same behavior with `static="auto"`.
  `to_image` and `write_image` use the locally installed headless export CLI.
