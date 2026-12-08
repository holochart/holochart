"""`st_holochart(fig)`: a Holochart chart in a Streamlit app, with its events back in Python."""

from __future__ import annotations

import hashlib
from collections.abc import Callable
from pathlib import Path
from typing import Any, cast

import streamlit as st
import streamlit.components.v1 as components

from ._encode import figure_state, message
from ._theme import theme_preference
from ._types import FigureInput, FigureState, Options

_STATIC = Path(__file__).parent / "static"
_component: Callable[..., FigureState | None] | None = None


def _declare() -> Callable[..., FigureState | None]:
    global _component
    if _component is None:
        if not (_STATIC / "index.html").is_file():
            raise RuntimeError(
                "The Streamlit page is missing. Build/install holochart-py first; "
                "see packages/holochart-py/README.md."
            )
        _component = cast(
            Callable[..., FigureState | None],
            components.declare_component("holochart", path=str(_STATIC)),
        )
    return _component


def _figure_key(content: FigureState, buffers: list[memoryview]) -> str:
    digest = hashlib.blake2b(repr(content).encode(), digest_size=16)
    for buffer in buffers:
        digest.update(buffer)
    return digest.hexdigest()


def _theme_palettes() -> FigureState:
    """Components v1 sends host chrome, but not the palettes used by st.plotly_chart."""
    result: FigureState = {}
    for mode in ("", "light", "dark"):
        palettes = {}
        for kind in ("chartCategoricalColors", "chartSequentialColors", "chartDivergingColors"):
            try:
                values = st.get_option(f"theme.{mode + '.' if mode else ''}{kind}")
            except (KeyError, RuntimeError):
                continue  # older Streamlit versions do not expose these options
            if isinstance(values, (tuple, list)) and values:
                palettes[kind] = list(values)
        if mode:
            result[mode] = palettes
        else:
            result.update(palettes)
    return result


def st_holochart(
    figure: FigureInput,
    *,
    config: Options | None = None,
    width: int | None = None,
    height: int | None = None,
    hover_events: bool = False,
    key: str | None = None,
    theme: str | None = None,
) -> FigureState | None:
    """Draw `figure` (a Plotly Figure, dict or JSON string) and return what the user did.

    Returns None until the user clicks, selects or zooms; then a dict with `click_data`,
    `hover_data` (with `hover_events=True`), `selected_data`, `selected_points` (indices by trace
    index), `relayout_data` and `axis_ranges`, and the script reruns. Rerunning with the same
    figure keeps the chart and its zoom. Numeric columns are sent as binary data.
    """
    content, buffers = message({"figure": figure_state(figure)})
    args: dict[str, Any] = {
        "figure": content["figure"],
        "figure_key": _figure_key(content, buffers),
        "config": config or {},
        "theme": theme_preference(theme),
        "theme_palettes": _theme_palettes(),
        "width": width,
        "height": height,
        "hover_events": hover_events,
        "buffer_count": len(buffers),
    }
    for index, buffer in enumerate(buffers):
        args[f"buffer_{index}"] = bytes(buffer)
    return _declare()(**args, key=key, default=None)
