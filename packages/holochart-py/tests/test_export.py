import base64
import json
import os
import struct
import subprocess
from io import BytesIO
from zipfile import ZipFile

import numpy as np
import pytest

import holochart
from holochart import _export

WIDGET_VIEW = "application/vnd.jupyter.widget-view+json"
PNG = b"\x89PNG\r\n\x1a\nexample"


def mime(widget, **kwargs):
    bundle = widget._repr_mimebundle_(**kwargs)
    return bundle[0] if isinstance(bundle, tuple) else bundle


def test_export_passes_binary_arrays_and_options_over_stdin(monkeypatch):
    monkeypatch.setenv("HOLOCHART_EXPORT_CLI", "/example dir/cli.js")

    def run(command, *, input, capture_output, timeout, check):
        assert command == [
            "node", "/example dir/cli.js", "export", "-", "--format", "png",
            "--width", "500", "--height", "300", "--scale", "1.5",
        ]
        assert capture_output and check and timeout > 0
        figure = json.loads(input)
        assert figure["config"] == {"scrollZoom": True, "displayModeBar": False}
        trace = figure["data"][0]
        assert trace["x"]["dtype"] == "i4"
        assert base64.b64decode(trace["x"]["bdata"]) == struct.pack("<ii", 1, 2)
        assert trace["y"] == [3, None]
        return subprocess.CompletedProcess(command, 0, stdout=PNG)

    monkeypatch.setattr(_export.subprocess, "run", run)
    assert holochart.to_image(
        {
            "data": [{"x": np.array([1, 2], dtype=">i4"), "y": [3, float("nan")]}],
            "config": {"scrollZoom": True, "displayModeBar": True},
        },
        width=500, height=300, scale=1.5, config={"displayModeBar": False},
    ) == PNG


def test_write_image_uses_extension_or_explicit_format(monkeypatch, tmp_path):
    monkeypatch.setattr(_export, "to_image", lambda figure, *, format: format.encode())
    path = tmp_path / "chart.svg"
    holochart.write_image({}, path)
    assert path.read_bytes() == b"svg"
    holochart.write_image({}, path, format="png")
    assert path.read_bytes() == b"png"


def test_to_pptx_passes_all_figures_and_optional_links_in_order(monkeypatch):
    monkeypatch.setenv("HOLOCHART_EXPORT_CLI", "/example dir/cli.js")
    charts = [{"data": [{"y": [1, 2]}]}, {"data": [{"y": [4, 7]}]}]
    link = "https://mk7s.dev/holochart/v/#sample"

    def run(command, **kwargs):
        assert json.loads(kwargs["input"]) == {"slides": charts, "shareUrls": [link, None]}
        assert command == [
            "node", "/example dir/cli.js", "export", "-", "--format", "pptx",
            "--preset", "slide-4:3", "--projection", "standard",
        ]
        return subprocess.CompletedProcess(command, 0, stdout=b"PK\x03\x04deck")

    monkeypatch.setattr(_export.subprocess, "run", run)
    assert holochart.to_pptx(charts, preset="slide-4:3", share_urls=[link, None]) == b"PK\x03\x04deck"
    with pytest.raises(ValueError, match="every slide"):
        holochart.to_pptx(charts, share_urls=[link])


@pytest.mark.skipif(not os.environ.get("HOLOCHART_EXPORT_CLI"), reason="requires the built export CLI and Chromium")
def test_to_pptx_generates_two_real_picture_slides():
    figures = [
        {"data": [{"type": "bar", "y": [2, 5]}], "layout": {"title": "Revenue"}},
        {"data": [{"type": "scatter", "y": [7, 9]}], "layout": {"title": "Growth"}},
    ]
    with ZipFile(BytesIO(holochart.to_pptx(figures))) as deck:
        assert b"Revenue" in deck.read("ppt/slides/slide1.xml")
        assert b"Growth" in deck.read("ppt/slides/slide2.xml")
        assert b"<asvg:svgBlip" in deck.read("ppt/slides/slide2.xml")
        assert deck.read("ppt/media/chart2.png").startswith(b"\x89PNG")


@pytest.mark.parametrize("options", [{"format": "tiff"}, {"width": 0}, {"scale": float("inf")}])
def test_invalid_export_options(options):
    with pytest.raises(ValueError):
        holochart.to_image({}, **options)


def test_missing_cli_reports_installation_and_does_not_write(monkeypatch, tmp_path):
    monkeypatch.setenv("HOLOCHART_EXPORT_CLI", str(tmp_path / "missing-holochart"))
    output = tmp_path / "chart.png"
    with pytest.raises(RuntimeError, match=r"Install @mk7s/holochart-export"):
        holochart.write_image({}, output)
    assert not output.exists()


def test_widget_snapshot_and_live_output_share_a_bundle(monkeypatch):
    calls = []

    def snapshot(figure, **options):
        calls.append((figure, options))
        return PNG

    monkeypatch.setattr(_export, "to_image", snapshot)
    fig = {"data": [{"y": [1, 2]}], "layout": {"height": 300}}
    ordinary = holochart.HolochartWidget(fig, static=False)
    chart = holochart.HolochartWidget(fig, width=500, static=True)
    try:
        assert "image/png" not in mime(ordinary)
        assert "image/png" not in mime(chart, exclude={"image/png", "text/html"})
        assert "image/png" not in mime(chart, include={WIDGET_VIEW})
        assert calls == []
        bundle = mime(chart)
        assert bundle[WIDGET_VIEW]["model_id"] == chart.model_id
        assert base64.b64decode(bundle["image/png"]) == PNG
        assert "text/html" not in bundle
        assert calls == [(fig, {"width": 500, "height": 300, "config": None})]
        assert f'data:image/png;base64,{bundle["image/png"]}' in mime(chart, include=["text/html"])["text/html"]
    finally:
        chart.close()
        ordinary.close()


def test_automatic_poster_skips_unavailable_or_broken_exporter(monkeypatch):
    calls = []

    def unavailable(*_, **__):
        calls.append(1)
        raise RuntimeError("Chromium is missing")

    widget = holochart.HolochartWidget({"data": [{"y": [1]}]})
    monkeypatch.setattr(_export, "to_image", unavailable)
    try:
        monkeypatch.setattr(_export, "_export_cli_available", lambda: False)
        assert WIDGET_VIEW in mime(widget)
        assert calls == []
        monkeypatch.setattr(_export, "_export_cli_available", lambda: True)
        bundle = mime(widget)
        assert WIDGET_VIEW in bundle and "image/png" not in bundle and "text/html" not in bundle
        assert calls == [1]
    finally:
        widget.close()


def test_automatic_html_poster_uses_and_escapes_the_rendered_accessible_name(monkeypatch):
    prefix = b"\x89PNG\r\n\x1a\n\0\0\0\x0dIHDR"
    header = prefix + struct.pack(">II", 420, 300) + bytes(9)
    packet = (
        b"XML:com.adobe.xmp\0\0\0\0\0"
        b'<Iptc4xmpCore:AltTextAccessibility><rdf:Alt><rdf:li xml:lang="x-default">'
        b'Costs &amp; revenue &lt; "target"</rdf:li></rdf:Alt></Iptc4xmpCore:AltTextAccessibility>'
    )
    snapshot = header + struct.pack(">I", len(packet)) + b"iTXt" + packet
    monkeypatch.setattr(_export, "_export_cli_available", lambda: True)
    monkeypatch.setattr(_export, "to_image", lambda *_args, **_options: snapshot)
    widget = holochart.HolochartWidget()
    try:
        html = mime(widget, include=["text/html"])
        assert "image/png" not in html
        assert 'width="420" height="300"' in html["text/html"]
        assert 'alt="Costs &amp; revenue &lt; &quot;target&quot;"' in html["text/html"]
    finally:
        widget.close()


@pytest.mark.skipif(not os.environ.get("HOLOCHART_EXPORT_CLI"), reason="requires the built export CLI and Chromium")
def test_saved_notebook_contains_rendered_png_and_nbconvert_uses_it(tmp_path):
    from bs4 import BeautifulSoup
    from nbclient import NotebookClient
    from nbconvert import HTMLExporter
    from nbformat import read, v4, write
    from traitlets.config import Config

    notebook = v4.new_notebook(cells=[
        v4.new_code_cell(
            "from holochart import HolochartWidget\n"
            "HolochartWidget({'data': [{'type': 'bar', 'y': [3, 5, 4]}]}, "
            "width=420, height=300)"
        ),
        v4.new_code_cell(
            "import plotly.graph_objects as go\n"
            "from holochart import register_renderer\n"
            "register_renderer(default=True, width=420, height=300)\n"
            "go.Figure(go.Bar(y=[3, 5, 4])).show()"
        ),
    ])
    NotebookClient(notebook, kernel_name="python3", timeout=150).execute()
    file = tmp_path / "chart.ipynb"
    write(notebook, file)
    saved = read(file, as_version=4)
    images = []
    for cell in saved.cells:
        (output,) = cell.outputs
        assert WIDGET_VIEW in output.data
        png = output.data["image/png"]
        image = base64.b64decode(png, validate=True)
        assert image.startswith(_export._PNG_HEADER)
        assert struct.unpack(">II", image[16:24]) == (420, 300)
        assert len(image) > 1000
        assert "text/html" not in output.data
        images.append(png)
    assert saved.cells[0].outputs[0].metadata["image/png"] == {
        "width": 420, "height": 300, "alt": "Bar chart.",
    }

    # With a saved widget state nbconvert can prefer live widgets by default. Set the
    # static priority explicitly for sharing the HTML without a widget manager.
    config = Config({"NbConvertBase": {"display_data_priority": ["image/png", "text/plain"]}})
    html, _ = HTMLExporter(config=config).from_notebook_node(saved)
    assert all(f"data:image/png;base64,{png}" in html for png in images)
    saved.metadata.pop("widgets")
    for sanitize in (False, True):
        html, _ = HTMLExporter(sanitize_html=sanitize).from_notebook_node(saved)
        posters = BeautifulSoup(html, "html.parser").select(".jp-RenderedImage img")
        assert [poster["src"] for poster in posters] == [f"data:image/png;base64,{png}" for png in images]
    html, _ = HTMLExporter(template_name="classic", sanitize_html=True).from_notebook_node(saved)
    posters = BeautifulSoup(html, "html.parser").select(".output_png img")
    assert posters[0]["alt"] == "Bar chart."
