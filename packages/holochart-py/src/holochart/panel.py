"""`HolochartPane`: a Holochart chart in a Panel app, with its events back in Python."""

from __future__ import annotations

from pathlib import Path

import param
from panel.custom import AnyWidgetComponent

from ._encode import figure_state


def _bokeh_figure(figure) -> dict:
    """The widget's figure state for Bokeh, which sends `bytes` (not memoryviews) as binary."""

    def walk(value):
        if isinstance(value, memoryview):
            return value.tobytes()
        if isinstance(value, dict):
            return {key: walk(item) for key, item in value.items()}
        if isinstance(value, list):
            return [walk(item) for item in value]
        return value

    return walk(figure_state(figure))

_BUNDLE = Path(__file__).parent / "static/widget.js"


class HolochartPane(AnyWidgetComponent):
    """A Holochart chart in Panel: the notebook widget's view, synced through Panel's params.

    `figure` takes a Plotly Figure, dict or JSON string. `click_data`, `hover_data` (with
    `hover_events=True`), `selected_data`, `relayout_data` and `axis_ranges` update as the user
    interacts; watch them with `pn.bind` or `.param.watch`. `selected_points` gives the selected
    indices by trace index.
    """

    # A prebuilt bundle: Panel serves it as is. Given only as `_esm`, Panel transpiles it in the
    # browser, which breaks the code the engine runs in its text worker.
    _esm = _BUNDLE
    _bundle = _BUNDLE

    figure = param.Dict(default={})
    config = param.Dict(default={})
    hover_events = param.Boolean(default=False)
    click_data = param.Dict(default=None, allow_None=True)
    hover_data = param.Dict(default=None, allow_None=True)
    selected_data = param.Dict(default=None, allow_None=True)
    relayout_data = param.Dict(default=None, allow_None=True)
    axis_ranges = param.Dict(default={})
    render_info = param.Dict(default={})
    _selected_indices = param.Dict(default={})

    def __init__(self, figure=None, **params):
        if figure is not None:
            params["figure"] = _bokeh_figure(figure)
        super().__init__(**params)

    @param.depends("figure", watch=True, on_init=False)
    def _normalize_figure(self):
        # Assigning a Plotly Figure (or JSON) later normalizes it like the constructor does.
        if not isinstance(self.figure, dict) or _has_raw_arrays(self.figure):
            self.figure = _bokeh_figure(self.figure)

    @property
    def selected_points(self):
        from .widget import _indices

        return {int(curve): _indices(data) for curve, data in self._selected_indices.items()}


def _has_raw_arrays(value) -> bool:
    if isinstance(value, dict):
        return any(_has_raw_arrays(v) for v in value.values())
    if isinstance(value, list):
        return any(_has_raw_arrays(v) for v in value[:1])
    if isinstance(value, memoryview):
        return True
    return type(value).__module__.split(".")[0] in ("numpy", "pandas", "polars", "pyarrow")
