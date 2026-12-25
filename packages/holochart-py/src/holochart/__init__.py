"""Holochart's Python bridge: GPU charts in notebooks and data apps."""

from __future__ import annotations

from typing import TYPE_CHECKING, Any, Literal, overload

from ._addons import ADDONS, addon_file
from ._theme import set_theme as set_theme
from ._types import FigureInput

if TYPE_CHECKING:
    from ._export import to_image as to_image
    from ._export import to_pptx as to_pptx
    from ._export import write_image as write_image
    from ._html import to_html as to_html
    from ._html import write_html as write_html
    from ._report import HolochartReport as HolochartReport
    from ._share import PublishedLink
    from .renderer import HolochartRenderer
    from .widget import HolochartWidget as HolochartWidget

try:
    from ._version import __version__, npm_version
except ImportError:  # a source checkout that build_assets.py has not staged
    __version__ = npm_version = "0+unknown"

# Dash serves the component's scripts from this package (holochart.dash.Holochart). widget.js is
# dynamic: dash.js imports it on first use, and it imports the add-ons a figure needs.
_js_dist = [
    {"relative_package_path": "static/dash.js", "namespace": "holochart"},
    *(
        {"relative_package_path": f"static/{file}", "namespace": "holochart", "dynamic": True}
        for file in ("widget.js", *map(addon_file, ADDONS))
    ),
]

__all__ = [
    "HolochartReport", "HolochartWidget", "__version__", "npm_version", "register_renderer", "report",
    "set_theme", "share", "to_html", "to_image", "to_pptx", "write_html", "write_image",
]


def __getattr__(name: str) -> Any:
    # The widget (and anywidget) load on first use, so importing holochart stays cheap; the
    # Plotly hook imports holochart.renderer whenever Plotly is imported.
    if name == "HolochartWidget":
        from .widget import HolochartWidget

        return HolochartWidget
    if name == "HolochartReport":
        from ._report import HolochartReport

        return HolochartReport
    if name in {"to_image", "to_pptx", "write_image"}:
        from . import _export

        return getattr(_export, name)
    if name in {"to_html", "write_html"}:
        from . import _html

        return getattr(_html, name)
    raise AttributeError(f"module 'holochart' has no attribute {name!r}")


def register_renderer(*, default: bool = False, **kwargs: Any) -> HolochartRenderer:
    """Register Plotly's 'holochart' renderer; optionally select it for fig.show()."""
    try:
        from .renderer import register_renderer as register
    except ModuleNotFoundError as error:
        if error.name == "plotly":
            raise ImportError(
                'Install the Plotly bridge with `pip install "holochart-py[plotly]"`.'
            ) from error
        raise
    return register(default=default, **kwargs)


@overload
def share(fig: FigureInput, *, publish: Literal[True], **kwargs: Any) -> PublishedLink: ...


@overload
def share(fig: FigureInput, *, publish: bool = False, **kwargs: Any) -> str: ...


def share(fig: FigureInput, **kwargs: Any) -> str:
    """Return a private viewer link. Pass publish=True to request a public link."""
    from ._share import share as make_link

    return make_link(fig, **kwargs)


def report(fig: FigureInput, **kwargs: Any) -> HolochartReport:
    """Show `fig` with Holochart next to what Holochart does not draw as Plotly does.

    The report lists every attribute the bundled engine rejects or ignores, and links to a
    prefilled GitHub issue (nothing is sent until you open the link and submit it). After it
    renders, `report.issues` holds the same list in Python.
    """
    from ._report import HolochartReport

    return HolochartReport(fig, **kwargs)
