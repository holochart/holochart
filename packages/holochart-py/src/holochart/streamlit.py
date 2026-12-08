"""`st_holochart(fig)`: a Holochart chart in a Streamlit app, with its events back in Python."""

from __future__ import annotations

import hashlib
from pathlib import Path
from typing import Any

import streamlit.components.v1 as components

from ._encode import encode, figure_state, message

_STATIC = Path(__file__).parent / "static"
_component = None


def _declare():
    global _component
    if _component is None:
        if not (_STATIC / "index.html").is_file():
            raise RuntimeError(
                "The Streamlit page is missing. Build/install holochart-py first; "
                "see packages/holochart-py/README.md."
            )
        _component = components.declare_component("holochart", path=str(_STATIC))
    return _component


def _figure_key(content: dict, buffers: list[memoryview]) -> str:
    digest = hashlib.blake2b(repr(content).encode(), digest_size=16)
    for buffer in buffers:
        digest.update(buffer)
    return digest.hexdigest()


def _plotly_template(state: dict) -> dict:
    """Swap Streamlit's placeholder Plotly template for plotly.py's own default.

    Importing Streamlit makes "streamlit" the default Plotly template. Its colors are placeholders
    (`#000001` to `#000040`) that `st.plotly_chart` swaps for theme colors in the browser; drawn
    as they are, every trace would be near-black. A template the figure sets itself is kept.
    """
    layout = state.get("layout")
    template = layout.get("template") if isinstance(layout, dict) else None
    colorway = (template or {}).get("layout", {}).get("colorway") or []
    if not colorway or str(colorway[0]).lower() != "#000001":
        return state
    try:
        import plotly.io as pio

        plotly_template = encode(pio.templates["plotly"].to_plotly_json())
    except (ImportError, KeyError):
        plotly_template = None
    layout = dict(layout)
    if plotly_template is None:
        layout.pop("template", None)
    else:
        layout["template"] = plotly_template
    return {**state, "layout": layout}


def st_holochart(
    figure: Any,
    *,
    config: dict | None = None,
    width: int | None = None,
    height: int | None = None,
    hover_events: bool = False,
    key: str | None = None,
) -> dict | None:
    """Draw `figure` (a Plotly Figure, dict or JSON string) and return what the user did.

    Returns None until the user clicks, selects or zooms; then a dict with `click_data`,
    `hover_data` (with `hover_events=True`), `selected_data`, `selected_points` (indices by trace
    index), `relayout_data` and `axis_ranges`, and the script reruns. Rerunning with the same
    figure keeps the chart and its zoom. Numeric columns are sent as binary data.
    """
    content, buffers = message({"figure": _plotly_template(figure_state(figure))})
    args: dict[str, Any] = {
        "figure": content["figure"],
        "figure_key": _figure_key(content, buffers),
        "config": config or {},
        "width": width,
        "height": height,
        "hover_events": hover_events,
        "buffer_count": len(buffers),
    }
    for index, buffer in enumerate(buffers):
        args[f"buffer_{index}"] = bytes(buffer)
    return _declare()(**args, key=key, default=None)
