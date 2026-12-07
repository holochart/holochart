"""The notebook widget: a figure in, events and selections back to Python."""

from __future__ import annotations

from collections.abc import Callable, Sequence
from pathlib import Path
from typing import Any

import anywidget
import traitlets

from ._encode import figure_state, message

_BUNDLE = Path(__file__).parent / "static/widget.js"

EventCallback = Callable[[Any], None]
_EVENTS = ("click", "hover", "selection", "relayout")


def _indices(buffer):
    """A selection's point indices as a NumPy array (a list without NumPy).

    The browser sends int32 bytes. Hosts that JSON-encode widget state instead (marimo) send the
    Int32Array as `{"0": i0, "1": i1, ...}`, and some send a plain list.
    """
    if isinstance(buffer, dict):
        buffer = [buffer[key] for key in sorted(buffer, key=int)]
    try:
        import numpy as np
    except ModuleNotFoundError:
        import array

        if isinstance(buffer, list):
            return [int(i) for i in buffer]
        return array.array("i", bytes(buffer)).tolist()
    if isinstance(buffer, list):
        return np.asarray(buffer, dtype="<i4")
    return np.frombuffer(buffer, dtype="<i4")


class HolochartWidget(anywidget.AnyWidget):
    """Display a dict, JSON string, or Plotly Figure with the bundled Holochart renderer.

    Assign a new `figure` or `config` to redraw the chart, or use `restyle`, `relayout`,
    `extend_traces` and `prepend_traces` to change it in place. NumPy, pandas, Polars and Arrow
    columns are sent as binary buffers, never as JSON numbers.

    What the user does in the chart comes back as traits, readable in the next cell, and as
    callbacks (`on_click`, `on_hover`, `on_selection`, `on_relayout`):

    - `click_data`, `hover_data` (only with `hover_events=True`), `selected_data` and
      `relayout_data`, shaped like Plotly's event data;
    - `selected_points`: the selected point indices of every trace, complete however many points
      were selected (`selected_data` lists at most 1,000 points with their values);
    - `axis_ranges`: the range shown on every 2D axis, after zooming and panning;
    - `render_info`: how long the last figure took to decode and draw in the browser.

    Width and height override figure dimensions when set; otherwise width fills the output and
    height defaults to 450 pixels.
    """

    _esm = _BUNDLE
    _view = traitlets.Unicode("chart").tag(sync=True)
    figure = traitlets.Any(default_value={}).tag(sync=True)
    config = traitlets.Dict(default_value={}).tag(sync=True)
    width = traitlets.Int(default_value=None, allow_none=True, min=1).tag(sync=True)
    height = traitlets.Int(default_value=None, allow_none=True, min=1).tag(sync=True)
    hover_events = traitlets.Bool(False, help="Send hover_data back to Python.").tag(sync=True)

    # Written by the browser (the widget manager uses set_trait, which read_only allows).
    click_data = traitlets.Dict(default_value=None, allow_none=True, read_only=True).tag(sync=True)
    hover_data = traitlets.Dict(default_value=None, allow_none=True, read_only=True).tag(sync=True)
    selected_data = traitlets.Dict(default_value=None, allow_none=True, read_only=True).tag(
        sync=True
    )
    relayout_data = traitlets.Dict(default_value=None, allow_none=True, read_only=True).tag(
        sync=True
    )
    axis_ranges = traitlets.Dict(default_value={}, read_only=True).tag(sync=True)
    render_info = traitlets.Dict(
        default_value={},
        read_only=True,
        help="The last draw: `ms` to decode and draw, `drawn_at` (epoch ms) when it was drawn.",
    ).tag(sync=True)
    _selected_indices = traitlets.Dict(default_value={}).tag(sync=True)

    def __init__(self, figure=None, *, config=None, width=None, height=None, **kwargs):
        if not _BUNDLE.is_file():
            raise RuntimeError(
                "The notebook bundle is missing. Build/install holochart-py first; "
                "see packages/holochart-py/README.md."
            )
        self._callbacks: dict[str, list[EventCallback]] = {name: [] for name in _EVENTS}
        super().__init__(
            figure={} if figure is None else figure,
            config={} if config is None else config,
            width=width,
            height=height,
            **kwargs,
        )
        self.on_msg(self._handle_event)

    @traitlets.validate("figure", "config")
    def _validate_figure(self, proposal):
        try:
            return figure_state(proposal["value"])
        except TypeError as error:
            raise traitlets.TraitError(str(error)) from error

    @traitlets.observe("figure")
    def _figure_replaced(self, _change):
        # The browser clears its selection when the figure is replaced.
        self.set_trait("selected_data", None)
        self._selected_indices = {}

    @property
    def selected_points(self) -> dict[int, Any]:
        """The selected point indices by trace index (NumPy arrays when NumPy is installed)."""
        return {int(curve): _indices(data) for curve, data in self._selected_indices.items()}

    # -- callbacks -------------------------------------------------------------------------

    def _on(self, event: str, callback: EventCallback, remove: bool) -> None:
        callbacks = self._callbacks[event]
        if remove:
            if callback in callbacks:
                callbacks.remove(callback)
        elif callback not in callbacks:
            callbacks.append(callback)

    def on_click(self, callback: EventCallback, remove: bool = False) -> None:
        """Call `callback(click_data)` on every click on data points."""
        self._on("click", callback, remove)

    def on_hover(self, callback: EventCallback, remove: bool = False) -> None:
        """Call `callback(hover_data)` as the pointer moves over points (turns on hover_events)."""
        if not remove:
            self.hover_events = True
        self._on("hover", callback, remove)

    def on_selection(self, callback: EventCallback, remove: bool = False) -> None:
        """Call `callback(selected_data)` when a selection ends, or with None when it is cleared."""
        self._on("selection", callback, remove)

    def on_relayout(self, callback: EventCallback, remove: bool = False) -> None:
        """Call `callback(relayout_data)` after a zoom, pan or other layout change."""
        self._on("relayout", callback, remove)

    def _handle_event(self, _widget, content, _buffers):
        if not isinstance(content, dict):
            return
        for callback in list(self._callbacks.get(content.get("event"), ())):
            callback(content.get("data"))

    # -- in-place updates ------------------------------------------------------------------

    def _update(self, kind: str, update: dict, **fields) -> None:
        content, buffers = message({"type": kind, "update": update, **fields})
        self.send(content, buffers)

    def restyle(self, update: dict, traces: int | Sequence[int] | None = None) -> None:
        """Change trace attributes in every view of this widget (Plotly's `restyle`)."""
        self._update("restyle", update, traces=traces)

    def relayout(self, update: dict) -> None:
        """Change layout attributes in every view of this widget (Plotly's `relayout`)."""
        self._update("relayout", update)

    def extend_traces(
        self, update: dict, traces: int | Sequence[int], max_points: int | dict | None = None
    ) -> None:
        """Append points to traces: `update` maps attributes to one array per trace."""
        self._update("extend", update, traces=traces, maxPoints=max_points)

    def prepend_traces(
        self, update: dict, traces: int | Sequence[int], max_points: int | dict | None = None
    ) -> None:
        """Insert points at the start of traces, like `extend_traces`."""
        self._update("prepend", update, traces=traces, maxPoints=max_points)
