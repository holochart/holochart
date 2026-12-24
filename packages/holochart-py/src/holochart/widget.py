"""The notebook widget: a figure in, events and selections back to Python."""

from __future__ import annotations

import asyncio
import json
from base64 import b64encode
from collections.abc import Callable, Mapping, Sequence
from pathlib import Path
from typing import TYPE_CHECKING, Any, Literal, cast, overload

import anywidget
import traitlets

from ._addons import addons_for_update, needed_addons, with_addons
from ._encode import figure_state, message
from ._theme import theme_preference
from ._types import FigureInput, FigureState, MimeBundle, Options

if TYPE_CHECKING:
    from numpy import int32
    from numpy.typing import NDArray

    from ._share import PublishedLink

    SelectionIndices = list[int] | NDArray[int32]

_BUNDLE = Path(__file__).parent / "static/widget.js"

EventCallback = Callable[[Any], None]
MaxPoints = int | Mapping[str, int | Sequence[int]]
_EVENTS = ("click", "hover", "selection", "relayout")

# How much of the updates sent before the view listens is synced as a trait. All of them up to
# _SYNC_ALL bytes, then only when they have doubled: a stream is resent at most twice over.
_SYNC_ALL = 16_384
_SYNC_MAX = 8_388_608


def _indices(buffer: Any) -> SelectionIndices:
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

    Use `await widget.describe()` to read the accessible description and structured insights
    from the displayed chart.

    Width and height override figure dimensions when set; otherwise width fills the output and
    height defaults to 450 pixels.

    With `static=True`, displaying the widget also embeds a PNG of the Python figure for
    viewers without a widget manager. This uses the optional local headless export CLI.
    `static="auto"` embeds the PNG when local export succeeds.
    """

    _esm = _BUNDLE
    _view = traitlets.Unicode("chart").tag(sync=True)
    figure = traitlets.Any(default_value={}).tag(sync=True)
    config = traitlets.Dict(default_value={}).tag(sync=True)
    theme = traitlets.Unicode("default").tag(sync=True)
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
    # Code for the chart types the main bundle leaves out (frontend/addons.js), by add-on name.
    _addons = traitlets.Dict(default_value={}).tag(sync=True)
    # In-place updates sent before the view listens: `list`, numbered from `after` + 1.
    _updates = traitlets.Dict(default_value={}).tag(sync=True)

    def __init__(
        self,
        figure: FigureInput | None = None,
        *,
        config: Options | None = None,
        width: int | None = None,
        height: int | None = None,
        static: bool | Literal["auto"] = False,
        theme: str | None = None,
        **kwargs: Any,
    ) -> None:
        if not _BUNDLE.is_file():
            raise RuntimeError(
                "The notebook bundle is missing. Build/install holochart-py first; "
                "see packages/holochart-py/README.md."
            )
        self._callbacks: dict[str, list[EventCallback]] = {name: [] for name in _EVENTS}
        self._description_requests: dict[int, asyncio.Future[dict[str, Any]]] = {}
        self._description_id = 0
        self._static = static
        # Until the view says it is listening, custom messages may reach nobody: keep them.
        self._listening = False
        self._sequence = 0
        self._unheard: list[tuple[dict[str, Any], list[bytes]]] = []
        self._unheard_size = 0
        self._synced_size = 0
        super().__init__(
            figure={} if figure is None else figure,
            config={} if config is None else config,
            theme=theme_preference(theme),
            width=width,
            height=height,
            **kwargs,
        )
        self.on_msg(self._handle_event)

    # Older widget managers also return a bare MIME dict.
    def _repr_mimebundle_(self, **kwargs: Any) -> MimeBundle:  # type: ignore[override]
        bundle = cast(MimeBundle, super()._repr_mimebundle_(**kwargs))
        include, exclude = kwargs.get("include"), kwargs.get("exclude")
        if not self._static or (include is not None and "image/png" not in include) or (
            exclude is not None and "image/png" in exclude
        ):
            return bundle

        from ._export import _export_cli_available, to_image

        automatic = self._static == "auto"
        if automatic and not _export_cli_available():
            return bundle

        config = self.config if self.config else None
        layout = self.figure.get("layout") or {}
        try:
            png = to_image(
                self.figure, width=self.width, height=self.height or layout.get("height") or 450,
                config=config,
            )
        except (RuntimeError, ValueError, TypeError):
            if automatic:
                return bundle
            raise
        png_data = {"image/png": b64encode(png).decode("ascii")}
        if isinstance(bundle, tuple):
            data, metadata = bundle
            return {**data, **png_data}, metadata
        return {**(bundle or {}), **png_data}

    @traitlets.validate("figure", "config")
    def _validate_figure(self, proposal: Any) -> FigureState:
        try:
            state = figure_state(proposal["value"])
        except TypeError as error:
            raise traitlets.TraitError(str(error)) from error
        if proposal["trait"].name == "figure":
            # Before the figure is set, so that the browser has the code when it draws.
            self._require_addons(needed_addons(state))
        return state

    def _require_addons(self, needed: set[str]) -> None:
        if not needed.issubset(self._addons):
            self._addons = with_addons(self._addons, needed)

    @traitlets.observe("figure")
    def _figure_replaced(self, _change: Mapping[str, Any]) -> None:
        # The browser clears its selection when the figure is replaced.
        self.set_trait("selected_data", None)
        self._selected_indices = {}
        self._forget_updates()  # They were for the previous figure.

    @overload
    def share(self, *, publish: Literal[True], **options: Any) -> PublishedLink: ...

    @overload
    def share(self, *, publish: bool = False, **options: Any) -> str: ...

    def share(self, **options: Any) -> str:
        """Share the Python figure state, including synced axis ranges when present."""
        from ._share import share

        figure = {**self.figure, "config": {**(self.figure.get("config") or {}), **self.config}}
        if self.axis_ranges:
            layout = dict(figure.get("layout") or {})
            for axis, bounds in self.axis_ranges.items():
                if isinstance(bounds, (list, tuple)) and len(bounds) == 2:
                    layout[axis] = {**(layout.get(axis) or {}), "range": list(bounds), "autorange": False}
            figure["layout"] = layout
        return share(figure, **options)

    def describe(self, *, timeout: float = 10.0) -> asyncio.Future[dict[str, Any]]:
        """Request the accessible description and `insights` of the first live notebook view.

        Display the widget in a notebook first. The returned future resolves to the rendered
        chart's description, including in-place changes and the current view. It raises
        `TimeoutError` if the view does not respond within `timeout` seconds.
        """
        loop = asyncio.get_running_loop()
        pending: asyncio.Future[dict[str, Any]] = loop.create_future()
        self._description_id += 1
        request_id = self._description_id

        def expire() -> None:
            if not pending.done():
                pending.set_exception(
                    TimeoutError(
                        "The Holochart view did not respond. Display the widget in a live notebook first."
                    )
                )

        expiry = loop.call_later(timeout, expire)
        self._description_requests[request_id] = pending

        def forget(_future: asyncio.Future[dict[str, Any]]) -> None:
            expiry.cancel()
            del self._description_requests[request_id]

        pending.add_done_callback(forget)
        try:
            self.send({"type": "describe", "request_id": request_id})
        except BaseException:
            pending.cancel()
            raise
        return pending

    @property
    def selected_points(self) -> dict[int, SelectionIndices]:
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

    def _handle_event(self, _widget: Any, content: Any, _buffers: Any) -> None:
        if not isinstance(content, dict):
            return
        event = content.get("event")
        if not isinstance(event, str):
            return
        if event == "description":
            result = content.get("data")
            if not isinstance(result, dict):
                return
            request_id = result.get("request_id")
            pending = self._description_requests.get(request_id) if type(request_id) is int else None
            if pending is None or pending.done():
                return
            value = result.get("value")
            if isinstance(value, dict):
                pending.set_result(value)
            else:
                pending.set_exception(RuntimeError(str(result.get("error") or "No chart description.")))
            return
        if event == "listening":
            self._view_listens(content.get("data"))
            return
        for callback in list(self._callbacks.get(event, [])):
            callback(content.get("data"))

    # -- in-place updates ------------------------------------------------------------------

    def _update(self, kind: str, update: Options, **fields: Any) -> None:
        content, buffers = message({"type": kind, "update": update, **fields})
        self._require_addons(addons_for_update(kind, content["update"]))
        if self._listening:
            self.send(content, buffers)
            return
        # A view may be listening already, but it can't tell us before the cell ends.
        self._sequence += 1
        content["seq"] = self._sequence
        kept = [bytes(buffer) for buffer in buffers]  # The array may change before it is resent.
        self._unheard.append((content, kept))
        self._unheard_size += len(json.dumps(content)) + sum(map(len, kept))
        self.send(content, kept)
        if self._unheard_size <= _SYNC_ALL or (
            2 * self._synced_size <= self._unheard_size <= _SYNC_MAX
        ):
            self._synced_size = self._unheard_size
            self._updates = {
                "after": self._unheard[0][0]["seq"] - 1,
                "list": [{**kept_message, "buffers": data} for kept_message, data in self._unheard],
            }

    def _forget_updates(self) -> None:
        self._unheard = []
        self._unheard_size = self._synced_size = 0
        self._updates = {}

    def _view_listens(self, data: Any) -> None:
        """Send the updates the view has not seen. From now on, messages reach it directly."""
        seen = data.get("seen") if isinstance(data, dict) else None
        for content, buffers in self._unheard:
            if not isinstance(seen, int) or content["seq"] > seen:
                self.send(content, buffers)
        self.send({"type": "resume"})
        self._listening = True
        self._forget_updates()

    def restyle(self, update: Options, traces: int | Sequence[int] | None = None) -> None:
        """Change trace attributes in every view of this widget (Plotly's `restyle`)."""
        self._update("restyle", update, traces=traces)

    def relayout(self, update: Options) -> None:
        """Change layout attributes in every view of this widget (Plotly's `relayout`)."""
        self._update("relayout", update)

    def extend_traces(
        self,
        update: Options,
        traces: int | Sequence[int],
        max_points: MaxPoints | None = None,
    ) -> None:
        """Append points to traces: `update` maps attributes to one array per trace."""
        self._update("extend", update, traces=traces, maxPoints=max_points)

    def prepend_traces(
        self,
        update: Options,
        traces: int | Sequence[int],
        max_points: MaxPoints | None = None,
    ) -> None:
        """Insert points at the start of traces, like `extend_traces`."""
        self._update("prepend", update, traces=traces, maxPoints=max_points)
