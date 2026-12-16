# holochart-py

The Python bridge is not an npm package, so changesets do not cover it. Its version follows the
`@mk7s/holochart` release it embeds (0.1.0-alpha.N is 0.1.0aN).

## Unreleased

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
