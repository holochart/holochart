"""`Holochart`: a Dash component with dcc.Graph's figure, config and event props."""

from __future__ import annotations

from dash.development.base_component import Component, _explicitize_args

from ._encode import figure_state

# Dash serves component scripts from the Python package that registers them (`holochart`, see
# `_js_dist` in holochart/__init__.py). dash.js imports widget.js from beside itself.
_PROPS = [
    "id",
    "figure",
    "config",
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


class Holochart(Component):
    """A Holochart chart in a Dash layout.

    Use it where you use `dcc.Graph`: `figure` and `config` are the same, and so are the event
    props callbacks read (`clickData`, `hoverData`, `selectedData`, `relayoutData`). Also:
    `selectedPoints` (the selected indices by trace index, complete however many points),
    `axisRanges` (the range shown on every 2D axis), `height` in pixels (default 450) and
    `hoverEvents` (default True; False stops `hoverData` updates).
    """

    _children_props: list = []
    _base_nodes = ["children"]
    _namespace = "holochart"
    _type = "Holochart"

    @_explicitize_args
    def __init__(
        self,
        id=Component.UNDEFINED,
        figure=Component.UNDEFINED,
        config=Component.UNDEFINED,
        height=Component.UNDEFINED,
        hoverEvents=Component.UNDEFINED,
        className=Component.UNDEFINED,
        style=Component.UNDEFINED,
        clickData=Component.UNDEFINED,
        hoverData=Component.UNDEFINED,
        selectedData=Component.UNDEFINED,
        selectedPoints=Component.UNDEFINED,
        relayoutData=Component.UNDEFINED,
        axisRanges=Component.UNDEFINED,
        **kwargs,
    ):
        self._prop_names = list(_PROPS)
        self._valid_wildcard_attributes = []
        self.available_properties = list(_PROPS)
        self.available_wildcard_properties = []
        explicit = kwargs.pop("_explicit_args")
        values = {**locals(), **kwargs}
        args = {name: values[name] for name in explicit}
        if "figure" in args and args["figure"] is not None:
            # Dash props travel as JSON: numeric columns go as base64 typed-array specs.
            args["figure"] = _json_figure(args["figure"])
        super().__init__(**args)


def _json_figure(figure):
    import base64

    def to_json(value):
        if isinstance(value, dict):
            if isinstance(value.get("bdata"), memoryview):
                spec = dict(value)
                spec["bdata"] = base64.b64encode(value["bdata"]).decode("ascii")
                return spec
            return {k: to_json(v) for k, v in value.items()}
        if isinstance(value, list):
            return [to_json(v) for v in value]
        return value

    return to_json(figure_state(figure))
