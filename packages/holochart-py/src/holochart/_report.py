"""`holochart.report(fig)`: what Holochart does not draw as Plotly does, from the notebook."""

from __future__ import annotations

import json
import platform
from collections.abc import Mapping
from typing import Any
from urllib.parse import urlencode

import traitlets

from . import __version__, npm_version
from ._addons import ADDON_LAYOUT
from ._types import FigureInput
from .widget import HolochartWidget

ISSUES_URL = "https://github.com/holochart/holochart/issues/new"
# GitHub refuses very long URLs; the figure is cut to fit, and the report says so.
_MAX_FIGURE_CHARS = 5000


def _outline(value: Any, depth: int = 0) -> Any:
    """The figure's structure for an issue: data arrays become a note of their length."""
    if isinstance(value, Mapping):
        if "dtype" in value and ("bdata" in value or "buffer" in value):
            return f"<{value['dtype']} array>"
        if depth == 1 and "template" in value:
            value = {k: v for k, v in value.items() if k != "template"}
        return {str(k): _outline(v, depth + 1) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        if len(value) > 8:
            return f"<array of {len(value)}>"
        return [_outline(v, depth + 1) for v in value]
    if isinstance(value, (memoryview, bytes, bytearray)):
        return f"<{len(value)} bytes>"
    return value


def _plotly_versions() -> str:
    try:
        import plotly
        from plotly.offline import get_plotlyjs_version
    except ModuleNotFoundError:
        return "plotly.py not installed"
    return f"plotly.py {plotly.__version__} (plotly.js {get_plotlyjs_version()})"


class HolochartReport(HolochartWidget):
    """The chart drawn by Holochart, with the engine's own list of what it does not support.

    `issues` fills in once the report has rendered in the browser (the bundled engine checks the
    figure, so the list matches exactly what is drawn). `issue_url()` opens a prefilled
    "Plotly difference" issue: the figure's structure with data arrays replaced by their length,
    the versions, and the issues. Nothing leaves the notebook unless you open it and submit.
    """

    _view = traitlets.Unicode("report").tag(sync=True)
    issues: traitlets.List[dict[str, str]] = traitlets.List(read_only=True).tag(sync=True)
    ignored_template_attributes = traitlets.Int(0, read_only=True).tag(sync=True)
    _report = traitlets.Dict().tag(sync=True)

    def __init__(self, figure: FigureInput | None = None, **kwargs: Any) -> None:
        super().__init__(figure, **kwargs)
        self._report = {
            "issue_url": ISSUES_URL,
            "fields": self._fields(),
        }

    def _require_addons(self, needed: set[str]) -> None:
        # The engine checks the figure's template too, which styles every standard chart type.
        super()._require_addons(needed | set(ADDON_LAYOUT))

    def _figure_outline(self) -> tuple[str, bool]:
        text = json.dumps(_outline(self.figure), indent=2)
        if len(text) <= _MAX_FIGURE_CHARS:
            return text, False
        return text[:_MAX_FIGURE_CHARS] + "\n…", True

    def _fields(self) -> dict[str, str]:
        figure, cut = self._figure_outline()
        return {
            "template": "plotly_difference.yml",
            "title": "Plotly difference: ",
            "figure": figure,
            "plotly-version": _plotly_versions(),
            "holochart-version": f"@mk7s/holochart@{npm_version} (holochart-py {__version__}, "
            f"Python {platform.python_version()})",
            "plotly-behavior": "",
            "holochart-behavior": "Reported by holochart.report()."
            + (" The figure above was cut to fit in a link." if cut else ""),
        }

    def markdown(self) -> str:
        """The report as Markdown, to paste into an issue or a message."""
        lines = [f"Holochart {npm_version} · {_plotly_versions()}", ""]
        if self.issues:
            lines.append(f"{len(self.issues)} attributes Holochart does not draw as Plotly does:")
            lines += [f"- `{i['path']}` {i['message']}" for i in self.issues]
        else:
            lines.append("No unsupported attributes found (or the report has not rendered yet).")
        figure, _ = self._figure_outline()
        lines += ["", "```json", figure, "```"]
        return "\n".join(lines)

    def issue_url(self) -> str:
        """A link that opens a prefilled GitHub issue (opening it sends nothing)."""
        fields = dict(self._report.get("fields", {}))
        if self.issues:
            listed = "\n".join(f"- `{i['path']}` {i['message']}" for i in self.issues[:40])
            fields["holochart-behavior"] = f"{listed}\n\n{fields.get('holochart-behavior', '')}"
        return f"{ISSUES_URL}?{urlencode(fields)}"
