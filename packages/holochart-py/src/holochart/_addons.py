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

# The trace types of each add-on. `frontend/addons.js` gets the same tables from the build.
ADDON_TRACES: dict[str, tuple[str, ...]] = {
    "stats": (
        "histogram", "histogram2d", "histogram2dcontour", "box", "violin", "splom", "parcoords",
        "parcats",
    ),
    "sci": (
        "heatmap", "image", "contour", "scatterpolar", "scatterpolargl", "barpolar",
        "scatterternary",
    ),
    "carpet": ("carpet", "scattercarpet"),
    "contourcarpet": ("contourcarpet",),
    "smith": ("scattersmith",),
    "hier": ("sunburst", "treemap", "icicle", "sankey"),
    "finance": ("ohlc", "candlestick", "waterfall", "funnel", "funnelarea", "indicator"),
    "3d": (
        "bar3d", "cone", "isosurface", "mesh3d", "scatter3d", "streamtube", "surface", "volume",
    ),
    "geo": ("scattergeo", "choropleth"),
    "graph": ("graph", "chord", "decisiontree"),
    "graph3d": ("graph3d",),
    "map": (
        "scattermap", "scattermapbox", "choroplethmap", "choroplethmapbox", "densitymap",
        "densitymapbox",
    ),
}
# Layout attributes that an add-on brings, by name without a subplot's number (`scene2`): without
# its code, the library reports them as unknown.
ADDON_LAYOUT: dict[str, tuple[str, ...]] = {
    "stats": ("boxgap", "boxgroupgap", "boxmode", "violingap", "violingroupgap", "violinmode"),
    "sci": ("polar", "ternary"),
    "smith": ("smith",),
    "hier": (
        "extendiciclecolors", "extendsunburstcolors", "extendtreemapcolors", "iciclecolorway",
        "sunburstcolorway", "treemapcolorway",
    ),
    "finance": (
        "extendfunnelareacolors", "funnelareacolorway", "funnelgap", "funnelgroupgap",
        "funnelmode", "waterfallgap", "waterfallgroupgap", "waterfallmode",
    ),
    "3d": ("scene", "view3d", "effects"),
}
# Attributes that draw a 2D trace with 3D code.
DEPTH_ATTRIBUTES = ("depth", "tilt")
# The add-ons whose code another one uses, installed before it.
ADDON_NEEDS: dict[str, tuple[str, ...]] = {
    "sci": ("stats",),
    "contourcarpet": ("stats",),
    "graph3d": ("3d",),
}
# The detailed basemap of `geo.resolution: 50`, which is larger than the add-on itself.
GEO_DETAIL = "geo50"
ADDONS = (*ADDON_TRACES, GEO_DETAIL)

_STATIC = Path(__file__).parent / "static"
_GEO = re.compile(r"geo\d*(\.resolution)?")
_GEO_PROJECTION = re.compile(r"geo\d*(\.projection(\.type)?)?")
_LAYOUT_ADDON = {key: name for name, keys in ADDON_LAYOUT.items() for key in keys}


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


def _with_needs(names: Iterable[str]) -> set[str]:
    return {need for name in names for need in (name, *ADDON_NEEDS.get(name, ()))}


def addons_for_types(types: Iterable[str]) -> set[str]:
    wanted = set(types)
    return _with_needs(
        name for name, traces in ADDON_TRACES.items() if not wanted.isdisjoint(traces)
    )


def _has_depth(trace: Any) -> bool:
    return isinstance(trace, Mapping) and any(trace.get(key) for key in DEPTH_ATTRIBUTES)


def _globe(layout: Mapping[str, Any]) -> bool:
    """Whether a layout, or a relayout with dotted keys, asks for the 3D globe."""
    for key, value in layout.items():
        if _GEO_PROJECTION.fullmatch(str(key)) is None:
            continue
        for part in ("projection", "type"):
            if isinstance(value, Mapping):
                value = value.get(part, value.get("type"))
        if value == "globe3d":
            return True
    return False


def _layout_addons(layout: Any) -> set[str]:
    """The add-ons for the attributes of a layout, or of a relayout with dotted keys."""
    if not isinstance(layout, Mapping):
        return set()
    names = set()
    for key, value in layout.items():
        name = re.split(r"[.\[]", str(key), maxsplit=1)[0].rstrip("0123456789")
        # `view3d` ends in a letter, so only a subplot's number goes.
        if value is not None and name in _LAYOUT_ADDON:
            names.add(_LAYOUT_ADDON[name])
    if _globe(layout):
        names.add("3d")
    # A template styles subplots the figure may not have (Plotly's own does): only what it draws
    # in depth counts.
    template = layout.get("template")
    if isinstance(template, Mapping):
        inner, data = template.get("layout"), template.get("data")
        if isinstance(inner, Mapping) and not {"view3d", "effects"}.isdisjoint(inner):
            names.add("3d")
        if isinstance(data, Mapping) and any(
            _has_depth(trace) for traces in data.values() for trace in traces or []
        ):
            names.add("3d")
    return _with_needs(names)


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
    parts = [figure, *(f for f in figure.get("frames") or [] if isinstance(f, Mapping))]
    for part in parts:
        layout = part.get("layout")
        needed |= _layout_addons(layout)
        if _detailed(layout):
            needed.add(GEO_DETAIL)
        if any(map(_has_depth, part.get("data") or [])):
            needed.add("3d")
    return needed


def used_template(template: Any, addons: Iterable[str]) -> Any:
    """A template without what add-ons other than these draw, as `installedTemplate` does it."""
    if not isinstance(template, Mapping):
        return template
    absent = set(ADDON_TRACES) - set(addons)
    out = dict(template)
    for part, table in (("data", ADDON_TRACES), ("layout", ADDON_LAYOUT)):
        if isinstance(template.get(part), Mapping):
            unused = {key for name in absent for key in table.get(name, ())}
            out[part] = {k: v for k, v in template[part].items() if k not in unused}
    return out


def addons_for_update(kind: str, update: Mapping[str, Any]) -> set[str]:
    """The add-ons that a `restyle` or a `relayout` brings in."""
    if kind == "restyle":
        types = update.get("type")
        needed = addons_for_types([types] if isinstance(types, str) else types or [])
        return needed | {"3d"} if _has_depth(update) else needed
    if kind != "relayout":
        return set()
    return _layout_addons(update) | ({GEO_DETAIL} if _detailed(update) else set())


def with_addons(current: Mapping[str, str], needed: Iterable[str]) -> dict[str, str]:
    """`current` with the sources of `needed` added: a view may still draw the earlier ones."""
    missing = sorted(set(needed) - set(current))
    return {**current, **{name: addon_source(name) for name in missing}}
