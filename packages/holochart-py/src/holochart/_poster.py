"""Accessible markup for the PNG already in a notebook display bundle."""

from base64 import b64encode
from collections.abc import Mapping
from html import escape, unescape
from re import search
from struct import unpack

from ._types import FigureState, MimeData

_XMP = b"iTXtXML:com.adobe.xmp\0\0\0\0\0"
_PNG_IHDR = b"\x89PNG\r\n\x1a\n\0\0\0\x0dIHDR"
_FALLBACK = "Static preview of the Holochart figure"


def _alt(png: bytes, figure: FigureState, config: FigureState) -> str:
    # The Holochart exporter inserts the uncompressed IPTC accessibility packet just after
    # the IHDR, so extracting the description doesn't require another render or image decode.
    if png.startswith(_PNG_IHDR) and png.startswith(_XMP, 37):
        length = int.from_bytes(png[33:37], "big")
        packet = png[37 + len(_XMP):37 + 4 + min(length, 64 * 1024)]
        match = search(
            rb'<Iptc4xmpCore:AltTextAccessibility><rdf:Alt><rdf:li xml:lang="x-default">'
            rb"([^<]+)</rdf:li>",
            packet,
        )
        if match:
            return unescape(match[1].decode("utf-8", errors="replace"))

    layout = figure.get("layout")
    figure_config = figure.get("config")
    title = layout.get("title") if isinstance(layout, Mapping) else None
    meta = layout.get("meta") if isinstance(layout, Mapping) else None
    for text in (
        config.get("ariaLabel"),
        figure_config.get("ariaLabel") if isinstance(figure_config, Mapping) else None,
        meta.get("description") if isinstance(meta, Mapping) else None,
        title.get("text") if isinstance(title, Mapping) else title,
    ):
        if isinstance(text, str) and text.strip():
            return text.strip()[:250]
    return _FALLBACK


def poster_bundle(
    png: bytes,
    figure: FigureState,
    config: FigureState,
    *,
    image: bool,
) -> tuple[MimeData, MimeData]:
    data = b64encode(png).decode("ascii")
    alt = _alt(png, figure, config)
    metadata: MimeData = {"alt": alt}
    if len(png) >= 24 and png.startswith(_PNG_IHDR):
        width, height = unpack(">II", png[16:24])
        if width > 0 and height > 0:
            metadata.update(width=width, height=height)
    if image:
        return {"image/png": data}, {"image/png": metadata}
    size = f' width="{metadata["width"]}" height="{metadata["height"]}"' if "width" in metadata else ""
    return {
        "text/html": (
            f'<img data-holochart-poster src="data:image/png;base64,{data}"{size} '
            f'alt="{escape(alt)}" style="max-width:100%;height:auto">'
        )
    }, {}
