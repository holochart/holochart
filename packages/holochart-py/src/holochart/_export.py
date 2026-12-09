"""Static images through the locally installed Holochart export CLI."""

from __future__ import annotations

import base64
import json
import math
import os
import shutil
import subprocess
import sys
from collections.abc import Iterable, Sequence
from pathlib import Path
from typing import Any

from ._encode import figure_state
from ._types import FigureInput, FigureState, Options

_FORMATS = {"png", "jpeg", "webp", "svg", "pdf", "pptx"}
_PNG_HEADER = b"\x89PNG\r\n\x1a\n"
_ZIP_HEADER = b"PK\x03\x04"
_SETUP = (
    "Install @mk7s/holochart-export and its Playwright Chromium, and put the `holochart` "
    "executable on the kernel's PATH or set HOLOCHART_EXPORT_CLI to its path."
)


def _export_cli() -> str:
    return os.environ.get("HOLOCHART_EXPORT_CLI") or "holochart"


def _export_cli_available() -> bool:
    if sys.platform in {"emscripten", "wasi"}:
        return False
    cli = _export_cli()
    if cli.lower().endswith((".js", ".mjs", ".cjs")):
        return Path(cli).is_file() and shutil.which("node") is not None
    return shutil.which(cli) is not None


def _encode_buffer(value: object) -> str:
    if isinstance(value, (bytes, bytearray, memoryview)):
        return base64.b64encode(value).decode("ascii")
    raise TypeError(f"Cannot serialize {type(value).__name__} as figure JSON")


def to_image(
    figure: FigureInput,
    *,
    format: str = "png",
    width: float | None = None,
    height: float | None = None,
    scale: float | None = None,
    config: Options | None = None,
) -> bytes:
    """Render a dict, JSON figure or Plotly Figure to bytes with the headless exporter.

    Supported formats: PNG, JPEG, WebP, SVG, PDF and single-slide PPTX. Dimensions are in CSS pixels.
    Requires the export CLI and Chromium locally, not a running notebook or widget manager.
    """
    fmt = format.lower()
    fmt = "jpeg" if fmt == "jpg" else fmt
    if fmt not in _FORMATS:
        raise ValueError(f"Unknown image format {format!r}. Choose {', '.join(sorted(_FORMATS))}.")

    state = figure_state(figure)
    state.setdefault("data", [])
    if config is not None:
        state["config"] = {**(state.get("config") or {}), **figure_state(config)}
    return _run_export(state, fmt, width=width, height=height, scale=scale)


def to_pptx(
    figures: Iterable[FigureInput],
    *,
    share_urls: Iterable[str | None] | None = None,
    preset: str = "slide-16:9",
    projection: str = "standard",
    scale: float | None = None,
) -> bytes:
    """Render a sequence of figures as one PowerPoint deck, with one picture slide per figure.

    Optional ``share_urls`` enter speaker notes in slide order. Published short URLs also link
    the picture. A ``None`` entry has no link.
    Use ``Path('charts.pptx').write_bytes(to_pptx(figures))`` to save it.
    """
    if isinstance(figures, (str, bytes, dict)):
        raise TypeError("Pass a sequence of figures to to_pptx, or use to_image for a single figure.")
    slides = [figure_state(figure) for figure in figures]
    if not slides:
        raise ValueError("A PowerPoint deck needs at least one chart.")
    for slide in slides:
        slide.setdefault("data", [])
    flags = ["--preset", preset, "--projection", projection]
    payload: FigureState | list[FigureState] = slides
    if share_urls is not None:
        if isinstance(share_urls, (str, bytes)):
            raise TypeError("Pass share_urls as a sequence of URLs or None entries.")
        urls = list(share_urls)
        if len(urls) != len(slides) or any(url is not None and not isinstance(url, str) for url in urls):
            raise ValueError("share_urls must provide a URL or None for every slide.")
        payload = {"slides": slides, "shareUrls": urls}
    return _run_export(payload, "pptx", scale=scale, flags=flags)


def _run_export(
    state: FigureState | list[FigureState],
    fmt: str,
    *,
    width: float | None = None,
    height: float | None = None,
    scale: float | None = None,
    flags: Sequence[str] = (),
) -> bytes:
    if sys.platform in {"emscripten", "wasi"}:
        raise RuntimeError(
            "Static export needs a native kernel. Render the PNG before opening this notebook "
            "in JupyterLite."
        )

    cli = _export_cli()
    # Accept the CLI entry point directly on systems without an executable npm shim.
    command = ["node", cli] if cli.lower().endswith((".js", ".mjs", ".cjs")) else [cli]
    command += ["export", "-", "--format", fmt]
    for flag, value in (("width", width), ("height", height), ("scale", scale)):
        if value is not None:
            if isinstance(value, bool) or not math.isfinite(value) or value <= 0 or (
                flag != "scale" and value < 1
            ):
                raise ValueError(f"{flag} must be a finite positive number (at least 1 for dimensions).")
            command.extend((f"--{flag}", str(value)))

    command.extend(flags)
    payload = json.dumps(state, default=_encode_buffer, allow_nan=False).encode("utf-8")
    try:
        result = subprocess.run(command, input=payload, capture_output=True, timeout=120, check=True)
    except OSError as error:
        raise RuntimeError(f"Could not start the Holochart export CLI. {_SETUP}") from error
    except subprocess.TimeoutExpired as error:
        raise RuntimeError("The Holochart export CLI did not finish within 120 seconds.") from error
    except subprocess.CalledProcessError as error:
        detail = (error.stderr or b"").decode("utf-8", errors="replace").strip()
        raise RuntimeError(f"Holochart image export failed (exit {error.returncode}). {detail}") from error
    signature = {"png": _PNG_HEADER, "pptx": _ZIP_HEADER}.get(fmt)
    if not result.stdout or (signature and not result.stdout.startswith(signature)):
        raise RuntimeError(f"The Holochart export CLI did not return a {fmt.upper()} export.")
    return result.stdout


def write_image(
    figure: FigureInput, file: str | os.PathLike[str], *, format: str | None = None, **options: Any
) -> None:
    """Render to a filesystem path. Infer the format from the extension, or use PNG."""
    path = Path(file)
    fmt = format if format is not None else path.suffix[1:] or "png"
    path.write_bytes(to_image(figure, format=fmt, **options))
