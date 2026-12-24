"""The chart types whose code travels apart from the main bundle, and what a figure needs.

`build_assets.py` also reads this file, for the table and the file names, so it must import
without the rest of the package.
"""

from __future__ import annotations

import re
from collections.abc import Iterable, Mapping
from functools import cache
from pathlib import Path
from typing import Any

# The trace types of each add-on. `frontend/addons.js` gets the same table from the build.
ADDON_TRACES: dict[str, tuple[str, ...]] = {
    "geo": ("scattergeo", "choropleth"),
    "graph": ("graph", "chord", "decisiontree"),
    "graph3d": ("graph3d",),
    "map": (
        "scattermap", "scattermapbox", "choroplethmap", "choroplethmapbox", "densitymap",
        "densitymapbox",
    ),
}
# The detailed basemap of `geo.resolution: 50`, which is larger than the add-on itself.
GEO_DETAIL = "geo50"
ADDONS = (*ADDON_TRACES, GEO_DETAIL)

# Traces drawn in a 3D scene: only the CDN page needs to know, the bundle has the 3D code.
SCENE_TRACES = frozenset(
    {
        "bar3d", "cone", "graph3d", "isosurface", "mesh3d", "scatter3d", "streamtube", "surface",
        "volume",
    }
)

_STATIC = Path(__file__).parent / "static"
_GEO = re.compile(r"geo\d*(\.resolution)?")


def addon_file(name: str) -> str:
    return f"addon-{name}.js"


@cache
def addon_source(name: str) -> str:
    """An add-on's ES module, as text."""
    return (_STATIC / addon_file(name)).read_text(encoding="utf-8")


def trace_types(figure: Mapping[str, Any]) -> set[str]:
    """Every trace type in the figure's data and frames."""
    traces = list(figure.get("data") or [])
    for frame in figure.get("frames") or []:
        if isinstance(frame, Mapping):
            traces.extend(frame.get("data") or [])
    types = (trace.get("type") for trace in traces if isinstance(trace, Mapping))
    return {kind for kind in types if isinstance(kind, str)}


def addons_for_types(types: Iterable[str]) -> set[str]:
    wanted = set(types)
    return {name for name, traces in ADDON_TRACES.items() if not wanted.isdisjoint(traces)}


def _detailed(layout: Any) -> bool:
    """Whether a layout, or a relayout with dotted keys, asks for the 1:50m basemap."""
    if not isinstance(layout, Mapping):
        return False
    for key, value in layout.items():
        match = _GEO.fullmatch(str(key))
        if match is None:
            continue
        resolution = value.get("resolution") if isinstance(value, Mapping) else value
        if resolution in (50, "50"):
            return True
    return False


def needed_addons(figure: Mapping[str, Any]) -> set[str]:
    """The add-ons that draw this figure (already in the widget's state form)."""
    needed = addons_for_types(trace_types(figure))
    layouts = [figure.get("layout")]
    layouts += [f.get("layout") for f in figure.get("frames") or [] if isinstance(f, Mapping)]
    if any(map(_detailed, layouts)):
        needed.add(GEO_DETAIL)
    return needed


def addons_for_update(kind: str, update: Mapping[str, Any]) -> set[str]:
    """The add-ons that a `restyle` to another trace type or a `relayout` brings in."""
    if kind == "restyle":
        types = update.get("type")
        return addons_for_types([types] if isinstance(types, str) else types or [])
    return {GEO_DETAIL} if kind == "relayout" and _detailed(update) else set()


def with_addons(current: Mapping[str, str], needed: Iterable[str]) -> dict[str, str]:
    """`current` with the sources of `needed` added: a view may still draw the earlier ones."""
    missing = sorted(set(needed) - set(current))
    return {**current, **{name: addon_source(name) for name in missing}}
