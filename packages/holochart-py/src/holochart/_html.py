"""Web pages from Python figures: `to_html` and `write_html`."""

from __future__ import annotations

import html
import json
import os
import re
import uuid
from collections.abc import Iterable, Mapping
from pathlib import Path
from typing import Any, Literal

from . import npm_version
from ._addons import (
    GEO_DETAIL,
    SCENE_TRACES,
    addon_source,
    addons_for_types,
    needed_addons,
)
from ._addons import trace_types as figure_traces
from ._encode import figure_state
from ._export import _encode_buffer
from ._theme import theme_preference
from ._types import FigureInput, FigureState, Options

IncludeJs = bool | Literal["cdn"]

_BUNDLE = Path(__file__).parent / "static/widget.js"
_CDN = "https://cdn.jsdelivr.net/npm/@mk7s/holochart@{version}/dist/holochart{part}.iife.min.js"
_DEFAULT_HEIGHT = 450

# The bundle keeps the library to itself in a notebook. A page shares it, so that charts written
# with include_js=False can use it, and so that scripts on the page can.
_INSTALL = """
window.Holochart = holochart;
// Later scripts don't wait for this one, so they read the promise.
window.holochartReady = loadAddons(
  holochart,
  undefined,
  JSON.parse(document.getElementById(%s).textContent),
);
"""

_DRAW = """
const chart = document.getElementById(%(id)s);
try {
  if (!window.Holochart) throw new Error('the page does not load Holochart before this chart.');
  await window.holochartReady;
  const figure = JSON.parse(document.getElementById(%(data)s).textContent);
  await Holochart.newPlot(chart, Holochart.figureFromJSON(figure));
} catch (error) {
  chart.setAttribute('role', 'alert');
  chart.textContent = `Holochart: ${error instanceof Error ? error.message : error}`;
}
"""


def _json(value: Any) -> str:
    """JSON that can stand in a <script>: nothing in it can close the element or open a comment."""
    text = json.dumps(value, default=_encode_buffer, ensure_ascii=False, separators=(",", ":"))
    # `<` only occurs inside JSON strings.
    return text.replace("<", "\\u003c")


def _module(source: str) -> str:
    return f'<script type="module">{source}</script>\n'


def _data(element_id: str, value: Any) -> str:
    return f'<script type="application/json" id="{element_id}">{_json(value)}</script>\n'


def _length(value: float | str | None, default: str) -> str:
    """A CSS length: numbers are pixels, and a string such as "60vh" stays as it is."""
    if value is None:
        return default
    if isinstance(value, str):
        return value
    return f"{value:g}px"


def _library(include_js: IncludeJs, types: set[str], detailed: bool, div_id: str) -> str:
    """The elements that define `window.Holochart` with the code for these trace types."""
    if include_js is False:
        return ""
    if include_js == "cdn":
        if npm_version == "0+unknown":
            raise RuntimeError(
                "This source checkout has no Holochart version to load from the CDN. Run "
                "`python build_assets.py` first."
            )
        # Graph and tile map scripts load by themselves, and so does the detailed basemap.
        parts = [""]
        if not SCENE_TRACES.isdisjoint(types):
            parts.append("-3d")
        if "geo" in addons_for_types(types):
            parts.append("-geo")
        urls = [_CDN.format(version=npm_version, part=part) for part in parts]
        return "".join(f'<script src="{url}"></script>\n' for url in urls)
    if include_js is not True:
        raise ValueError(f'include_js must be True, False or "cdn", not {include_js!r}.')
    if not _BUNDLE.is_file():
        raise RuntimeError(
            "The notebook bundle is missing. Build/install holochart-py first; "
            "see packages/holochart-py/README.md."
        )
    names = addons_for_types(types) | ({GEO_DETAIL} if detailed else set())
    addons_id = f"{div_id}-addons"
    bundle = _BUNDLE.read_text(encoding="utf-8")
    return _data(addons_id, {name: addon_source(name) for name in sorted(names)}) + _module(
        bundle + _INSTALL % json.dumps(addons_id)
    )


def _figure(figure: FigureInput, config: Options | None, theme: str | None) -> FigureState:
    state = figure_state(figure)
    state["config"] = {
        "responsive": True,
        "shareable": True,
        **(state.get("config") or {}),
        **(figure_state(config) if config else {}),
    }
    preference = theme_preference(theme)
    if preference not in ("default", "auto"):
        named = {"dark": "holochart", "light": "plotly_white"}
        template = named.get(preference, preference)
        state["layout"] = {**(state.get("layout") or {}), "template": template}
    return state


def to_html(
    figure: FigureInput,
    *,
    config: Options | None = None,
    include_js: IncludeJs = True,
    full_html: bool = True,
    width: float | str | None = None,
    height: float | str | None = None,
    title: str | None = None,
    theme: str | None = None,
    div_id: str | None = None,
    trace_types: Iterable[str] = (),
) -> str:
    """An interactive chart as an HTML page, or as a snippet with `full_html=False`.

    `include_js` says where Holochart's code comes from:

    - `True` (the default) puts it in the page, about 4 MB, with the fonts and the code for the
      figure's chart types. The page then works offline, except for map tiles and data addresses.
    - `"cdn"` loads this release from jsDelivr, so the page is about the size of its data.
    - `False` leaves it out, for a snippet on a page where an earlier snippet or your own script
      tag loads it.

    The code covers the trace types of this figure. If later snippets on the page need others,
    name them in the first one: `trace_types=["choropleth"]`.

    `width` and `height` are pixels or CSS lengths. By default the chart fills the width, and is as
    high as the figure says or 450 pixels.
    """
    state = _figure(figure, config, theme)
    layout: Mapping[str, Any] = state.get("layout") or {}
    chart_id = div_id or f"holochart-{uuid.uuid4().hex}"
    if not re.fullmatch(r"[A-Za-z][\w:.-]*", chart_id):
        raise ValueError(
            "div_id must start with a letter and contain only letters, digits, '-', '_', ':' and '.'."
        )
    css_width = _length(layout.get("width") if width is None else width, "100%")
    css_height = _length(layout.get("height") if height is None else height, f"{_DEFAULT_HEIGHT}px")
    # The element has the size, and the chart follows it.
    state["layout"] = {k: v for k, v in layout.items() if k not in ("width", "height")}

    types = figure_traces(state) | set(trace_types)
    data_id = f"{chart_id}-figure"
    style = html.escape(f"width:{css_width};height:{css_height}", quote=True)
    snippet = (
        f'<div id="{chart_id}" style="{style}"></div>\n'
        + _data(data_id, state)
        + _library(include_js, types, GEO_DETAIL in needed_addons(state), chart_id)
        + _module(_DRAW % {"id": json.dumps(chart_id), "data": json.dumps(data_id)})
    )
    if not full_html:
        return snippet
    return (
        '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
        f"<title>{html.escape(title or _title(layout) or 'Holochart')}</title>\n"
        "<style>body { margin: 0; }</style>\n</head>\n<body>\n"
        f"{snippet}</body>\n</html>\n"
    )


def _title(layout: Mapping[str, Any]) -> str | None:
    """The chart title without its markup, for the browser tab."""
    title = layout.get("title")
    text = title.get("text") if isinstance(title, Mapping) else title
    if not isinstance(text, str):
        return None
    return " ".join(html.unescape(re.sub(r"<[^>]*>", " ", text)).split()) or None


def write_html(figure: FigureInput, file: str | os.PathLike[str], **options: Any) -> None:
    """Write `to_html(figure, **options)` to a file, as UTF-8."""
    Path(file).write_text(to_html(figure, **options), encoding="utf-8")
