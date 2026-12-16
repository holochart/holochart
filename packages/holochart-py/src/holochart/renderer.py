"""A Plotly MIME renderer that displays a live anywidget view."""

from typing import Any, Literal

import plotly.io as pio
from plotly.io.base_renderers import MimetypeRenderer

from ._types import FigureInput, MimeData, Options


class HolochartRenderer(MimetypeRenderer):  # type: ignore[misc]  # Plotly has no stubs.
    def __init__(
        self,
        *,
        config: Options | None = None,
        width: int | None = None,
        height: int | None = None,
        static: bool | Literal["auto"] = "auto",
        theme: str | None = None,
    ) -> None:
        self.config = config
        self.width = width
        self.height = height
        self.static = static
        self.theme = theme

    def to_mimebundle(self, fig_dict: FigureInput) -> MimeData:
        # Imported on first use: Plotly registers this renderer at import time (see
        # _plotly_hook.py), and anywidget should load only when a chart is shown.
        from .widget import HolochartWidget

        widget = HolochartWidget(
            fig_dict, config=self.config, width=self.width, height=self.height,
            static=self.static, theme=self.theme
        )
        try:
            bundle = widget._repr_mimebundle_()
        except Exception:
            widget.close()
            raise
        # ipywidgets versions return either data or (data, metadata).
        return bundle[0] if isinstance(bundle, tuple) else (bundle or {})


def register_renderer(*, default: bool = False, **kwargs: Any) -> HolochartRenderer:
    """Register Plotly's 'holochart' renderer; with default=True, select it for fig.show()."""
    renderer = HolochartRenderer(**kwargs)
    pio.renderers["holochart"] = renderer
    if default:
        pio.renderers.default = "holochart"
    return renderer
