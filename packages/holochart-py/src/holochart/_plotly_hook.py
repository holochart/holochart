"""Make `pio.renderers.default = "holochart"` work without importing holochart.

`holochart-py.pth` imports this module at interpreter start. It only adds an import hook: when
`plotly.io` is imported, Plotly's "holochart" renderer is registered. It never selects the
renderer, never imports Plotly or anywidget itself, and costs nothing until Plotly is imported.
Set HOLOCHART_NO_PLOTLY_HOOK=1 to turn it off.
"""

from __future__ import annotations

import os
import sys
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from collections.abc import Sequence
    from importlib.machinery import ModuleSpec
    from types import ModuleType

_TARGET = "plotly.io"


def _register(_module: ModuleType) -> None:
    try:
        from holochart.renderer import register_renderer

        register_renderer()
    except Exception:  # noqa: BLE001, S110 - never break `import plotly` for a renderer
        pass


class _PlotlyRendererFinder:
    """A meta-path finder that wraps the loader of `plotly.io`, then steps aside."""

    def find_spec(
        self, name: str, path: Sequence[str] | None, target: ModuleType | None = None
    ) -> ModuleSpec | None:
        if name != _TARGET:
            return None
        for finder in sys.meta_path:
            if finder is self or not hasattr(finder, "find_spec"):
                continue
            spec = finder.find_spec(name, path, target)
            if spec is not None:
                break
        else:
            return None
        loader = spec.loader
        if loader is None:
            return spec
        exec_module = getattr(loader, "exec_module", None)
        if exec_module is None:
            return spec

        def exec_and_register(module: ModuleType) -> None:
            try:
                exec_module(module)
            finally:
                # Restore the class method; the hook has done its job.
                try:
                    delattr(loader, "exec_module")
                except AttributeError:
                    pass
                uninstall()
            _register(module)

        setattr(loader, "exec_module", exec_and_register)  # noqa: B010 - wrap this loader instance
        return spec


_finder = _PlotlyRendererFinder()


def uninstall() -> None:
    if _finder in sys.meta_path:
        sys.meta_path.remove(_finder)


def install() -> None:
    if os.environ.get("HOLOCHART_NO_PLOTLY_HOOK"):
        return
    if _TARGET in sys.modules:
        _register(sys.modules[_TARGET])
    elif _finder not in sys.meta_path:
        sys.meta_path.insert(0, _finder)


install()
