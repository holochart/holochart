"""`HolochartPane`: a Holochart chart in a Panel app, with its events back in Python."""

from __future__ import annotations

from pathlib import Path
from typing import TYPE_CHECKING, Any

import panel as pn
import param
from panel.custom import AnyWidgetComponent
from panel.io.datamodel import PARAM_MAPPING

from ._addons import needed_addons, with_addons
from ._encode import figure_state
from ._theme import theme_preference
from ._types import FigureInput, FigureState

if TYPE_CHECKING:
    from .widget import SelectionIndices


def _bokeh_figure(figure: FigureInput) -> FigureState:
    """The widget's figure state for Bokeh, which sends `bytes` (not memoryviews) as binary."""

    def walk(value: Any) -> Any:
        if isinstance(value, memoryview):
            return value.tobytes()
        if isinstance(value, dict):
            return {key: walk(item) for key, item in value.items()}
        if isinstance(value, list):
            return [walk(item) for item in value]
        return value

    return {key: walk(value) for key, value in figure_state(figure).items()}


class _Figure(param.Dict):  # type: ignore[misc]  # Optional dependency.
    """Takes what the constructor takes: a Plotly Figure, dict or JSON string, kept as state."""

    def __set__(self, obj: Any, val: Any) -> None:
        state = {} if val is None else _bokeh_figure(val)
        # Before the figure, so that the browser has the code when it draws.
        needed = needed_addons(state)
        if not needed.issubset(obj._addons):
            obj._addons = with_addons(obj._addons, needed)
        super().__set__(obj, state)


# Panel looks the parameter's exact type up to choose the Bokeh property that syncs it.
PARAM_MAPPING[_Figure] = PARAM_MAPPING[param.Dict]

_BUNDLE = Path(__file__).parent / "static/widget.js"


class HolochartPane(AnyWidgetComponent):  # type: ignore[misc]  # Optional dependency.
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

    figure = _Figure(default={})
    config = param.Dict(default={})
    theme = param.String(default="default")
    panel_mode = param.Selector(default=None, objects=["light", "dark"], allow_None=True)
    hover_events = param.Boolean(default=False)
    click_data = param.Dict(default=None, allow_None=True)
    hover_data = param.Dict(default=None, allow_None=True)
    selected_data = param.Dict(default=None, allow_None=True)
    relayout_data = param.Dict(default=None, allow_None=True)
    axis_ranges = param.Dict(default={})
    render_info = param.Dict(default={})
    _selected_indices = param.Dict(default={})
    _addons = param.Dict(default={})

    def __init__(self, figure: FigureInput | None = None, **params: Any) -> None:
        if figure is not None:
            params["figure"] = figure
        params["theme"] = theme_preference(params.get("theme"))
        if "panel_mode" not in params:
            mode = pn.config.theme
            if mode in ("dark", "default"):
                params["panel_mode"] = "dark" if mode == "dark" else "light"
        super().__init__(**params)

    @param.depends("figure", watch=True, on_init=False)  # type: ignore[untyped-decorator]
    def _figure_replaced(self) -> None:
        # The browser clears its selection when the figure is replaced.
        self.param.update(selected_data=None, _selected_indices={})

    @property
    def selected_points(self) -> dict[int, SelectionIndices]:
        from .widget import _indices

        return {int(curve): _indices(data) for curve, data in self._selected_indices.items()}
