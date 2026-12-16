"""Portable v1 share links. Importing or building a private link uses no network."""

import base64
import json
import re
import struct
import zlib
from typing import Any, TypeVar
from urllib.parse import SplitResult, urlsplit, urlunsplit

from . import npm_version
from ._encode import _DTYPES, figure_state
from ._export import _encode_buffer
from ._types import FigureInput, FigureState

DEFAULT_VIEWER = "https://mk7s.dev/holochart/v/"
DEFAULT_PUBLISH = "https://mk7s.dev/holochart/api/shares"
_MAX_BODY = 16 * 1024 * 1024
_MAX_URL = 64 * 1024
_Link = TypeVar("_Link", bound="PublishedLink")


class PublishedLink(str):
    """A public URL whose `delete_token` property is not printed with the link."""

    delete_token: str | None

    def __new__(cls: type[_Link], url: str, delete_token: str | None) -> _Link:  # noqa: PYI019 - Python 3.10
        value = super().__new__(cls, url)
        value.delete_token = delete_token
        return value


def _encode_fragment(payload: FigureState) -> str:
    descriptors: list[FigureState] = []
    buffers: list[bytes] = []
    length = 0

    def visit(value: Any, path: list[str | int]) -> Any:
        nonlocal length
        if len(path) > 96:
            raise ValueError("The figure is too deeply nested to share.")
        if isinstance(value, list):
            return [visit(item, [*path, i]) for i, item in enumerate(value)]
        if isinstance(value, dict):
            data = value.get("bdata")
            if isinstance(value.get("dtype"), str) and value["dtype"] in _DTYPES and isinstance(
                data, (str, bytes, bytearray, memoryview)
            ):
                raw = base64.b64decode(data, validate=True) if isinstance(data, str) else bytes(data)
                length += len(raw)
                if length > _MAX_BODY:
                    raise ValueError("This chart is too large for a private link.")
                descriptors.append({"path": path, "size": len(raw)})
                buffers.append(raw)
                return {**value, "bdata": None}
            return {key: visit(item, [*path, key]) for key, item in value.items()}
        return value

    figure = visit(payload["figure"], [])
    header = json.dumps(
        {"payload": {**payload, "figure": figure}, "buffers": descriptors},
        ensure_ascii=True,
        allow_nan=False,
        separators=(",", ":"),
    ).encode("ascii")
    if 4 + len(header) + length > _MAX_BODY:
        raise ValueError("This chart is too large for a private link.")
    body = b"".join((struct.pack(">I", len(header)), header, *buffers))
    return "hc1." + base64.urlsafe_b64encode(zlib.compress(body)).decode("ascii").rstrip("=")


def _web_url(value: str) -> SplitResult:
    url = urlsplit(value)
    if url.scheme not in {"https", "http"} or not url.hostname or url.username or url.password:
        raise ValueError("Expected an HTTP(S) URL without credentials.")
    return url


def share(
    fig: FigureInput,
    *,
    viewer: str = DEFAULT_VIEWER,
    publish: bool = False,
    endpoint: str = DEFAULT_PUBLISH,
) -> str:
    """Return a private viewer link. With publish=True, ask before uploading to endpoint."""
    figure = figure_state(fig)
    figure.setdefault("data", [])
    if not isinstance(figure["data"], list):
        raise ValueError("Expected a figure with a data array.")  # noqa: TRY004 - invalid figure value
    payload = {"v": 1, "holochart": npm_version, "figure": figure}
    if not publish:
        url = _web_url(viewer)
        link = urlunsplit(url._replace(fragment=_encode_fragment(payload)))
        if len(link.encode("utf-8")) > _MAX_URL:
            raise ValueError("This chart is too large for a private link. Publish it or export an image.")
        return link

    from urllib.error import HTTPError
    from urllib.request import HTTPRedirectHandler, Request, build_opener

    url = _web_url(endpoint)
    if url.fragment or (url.scheme != "https" and url.hostname not in {"127.0.0.1", "::1", "localhost"}):
        raise ValueError("Publishing requires an HTTPS endpoint or a local test server.")
    if not url.path.endswith("/api/shares"):
        raise ValueError("Publishing needs the sharing service's /api/shares endpoint.")
    if input(f"Upload the figure and its data to {url.netloc}? Anyone with the link can view it. [y/N] ").strip().lower() not in {"y", "yes"}:
        raise RuntimeError("Publication cancelled. Nothing was uploaded.")

    class NoRedirects(HTTPRedirectHandler):
        def redirect_request(self, *args: Any, **kwargs: Any) -> None:
            return None

    data = json.dumps(
        {"confirmPublic": True, "payload": payload}, default=_encode_buffer, allow_nan=False
    ).encode("utf-8")
    request = Request(endpoint, data=data, headers={"Content-Type": "application/json"})
    try:
        with build_opener(NoRedirects()).open(request, timeout=30) as response:
            result = json.loads(response.read(64 * 1024))
    except HTTPError as error:
        raise RuntimeError(f"Publishing failed with HTTP {error.code}.") from error
    identifier = result.get("id")
    path = result.get("url")
    if not isinstance(identifier, str) or not re.fullmatch(r"[a-zA-Z0-9_-]{43}", identifier):
        raise RuntimeError("The publishing service did not return a chart ID.")
    expected = f"{url.path.removesuffix('/api/shares')}/c/{identifier}"
    if path != expected:
        raise RuntimeError("The publishing service returned an unexpected URL.")
    return PublishedLink(urlunsplit(url._replace(path=expected, query="", fragment="")), result.get("deleteToken"))
