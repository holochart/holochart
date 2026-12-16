"""`Holochart`: a Dash component with dcc.Graph's figure, config and event props."""

from __future__ import annotations

from typing import Any, ClassVar

from dash.development.base_component import Component, _explicitize_args

from ._encode import figure_state
from ._theme import theme_preference
from ._types import FigureInput, FigureState

# Dash serves component scripts from the Python package that registers them (`holochart`, see
# `_js_dist` in holochart/__init__.py). dash.js imports widget.js from beside itself.
_PROPS = [
    "id",
    "figure",
    "config",
    "theme",
    "height",
    "hoverEvents",
    "className",
    "style",
    "clickData",
    "hoverData",
    "selectedData",
    "selectedPoints",
    "relayoutData",
    "axisRanges",
]


class Holochart(Component):  # type: ignore[misc]  # Optional dependency.
    """A Holochart chart in a Dash layout.

    Use it where you use `dcc.Graph`: `figure` and `config` are the same, and so are the event
    props callbacks read (`clickData`, `hoverData`, `selectedData`, `relayoutData`). Also:
    `selectedPoints` (the selected indices by trace index, complete however many points),
    `axisRanges` (the range shown on every 2D axis), `height` in pixels (default 450) and
    `hoverEvents` (default True; False stops `hoverData` updates).
    """

    _children_props: ClassVar[list[str]] = []
    _base_nodes: ClassVar[list[str]] = ["children"]
    _namespace = "holochart"
    _type = "Holochart"

    @_explicitize_args  # type: ignore[untyped-decorator]
    def __init__(
        self,
        id: str | FigureState | None = Component.UNDEFINED,
        figure: FigureInput | None = Component.UNDEFINED,
        config: FigureState | None = Component.UNDEFINED,
        height: int | None = Component.UNDEFINED,
        hoverEvents: bool | None = Component.UNDEFINED,
        className: str | None = Component.UNDEFINED,
        style: FigureState | None = Component.UNDEFINED,
        clickData: FigureState | None = Component.UNDEFINED,
        hoverData: FigureState | None = Component.UNDEFINED,
        selectedData: FigureState | None = Component.UNDEFINED,
        selectedPoints: FigureState | None = Component.UNDEFINED,
        relayoutData: FigureState | None = Component.UNDEFINED,
        axisRanges: FigureState | None = Component.UNDEFINED,
        theme: str | None = Component.UNDEFINED,
        **kwargs: Any,
    ) -> None:
        self._prop_names = list(_PROPS)
        self._valid_wildcard_attributes: list[str] = []
        self.available_properties = list(_PROPS)
        self.available_wildcard_properties: list[str] = []
        explicit = kwargs.pop("_explicit_args")
        values = {**locals(), **kwargs}
        args = {name: values[name] for name in explicit}
        if "figure" in args and args["figure"] is not None:
            # Dash props travel as JSON: numeric columns go as base64 typed-array specs.
            args["figure"] = _json_figure(args["figure"])
        args["theme"] = theme_preference(None if theme is Component.UNDEFINED else theme)
        super().__init__(**args)


def _json_figure(figure: FigureInput) -> FigureState:
    import base64

    def to_json(value: Any) -> Any:
        if isinstance(value, dict):
            if isinstance(value.get("bdata"), memoryview):
                spec = dict(value)
                spec["bdata"] = base64.b64encode(value["bdata"]).decode("ascii")
                return spec
            return {k: to_json(v) for k, v in value.items()}
        if isinstance(value, list):
            return [to_json(v) for v in value]
        return value

    return {key: to_json(value) for key, value in figure_state(figure).items()}
