"""Holochart's Python bridge: GPU charts in notebooks and data apps."""

try:
    from ._version import __version__, npm_version
except ImportError:  # a source checkout that build_assets.py has not staged
    __version__ = npm_version = "0+unknown"

# Dash serves the component's scripts from this package (holochart.dash.Holochart). widget.js is
# dynamic: dash.js imports it on first use.
_js_dist = [
    {"relative_package_path": "static/dash.js", "namespace": "holochart"},
    {"relative_package_path": "static/widget.js", "namespace": "holochart", "dynamic": True},
]

__all__ = ["HolochartReport", "HolochartWidget", "__version__", "register_renderer", "report"]


def __getattr__(name):
    # The widget (and anywidget) load on first use, so importing holochart stays cheap; the
    # Plotly hook imports holochart.renderer whenever Plotly is imported.
    if name == "HolochartWidget":
        from .widget import HolochartWidget

        return HolochartWidget
    if name == "HolochartReport":
        from .report import HolochartReport

        return HolochartReport
    raise AttributeError(f"module 'holochart' has no attribute {name!r}")


def register_renderer(*, default=False, **kwargs):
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


def report(fig, **kwargs):
    """Show `fig` with Holochart next to what Holochart does not draw as Plotly does.

    The report lists every attribute the bundled engine rejects or ignores, and links to a
    prefilled GitHub issue (nothing is sent until you open the link and submit it). After it
    renders, `report.issues` holds the same list in Python.
    """
    from .report import HolochartReport

    return HolochartReport(fig, **kwargs)
