"""Types shared by the notebook and optional application adapters."""

from collections.abc import Mapping
from typing import Any, Protocol


class PlotlyFigure(Protocol):
    """The public Plotly figure interface the bridge consumes."""

    def to_plotly_json(self) -> Mapping[str, Any]: ...


# Figure values can contain arbitrary trace attributes and optional column types.
FigureInput = Mapping[str, Any] | str | PlotlyFigure
FigureState = dict[str, Any]
Options = Mapping[str, Any]
MimeData = dict[str, Any]
MimeBundle = MimeData | tuple[MimeData, MimeData] | None
