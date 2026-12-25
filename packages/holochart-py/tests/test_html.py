import base64
import json
from html.parser import HTMLParser

import numpy as np
import pytest

import holochart
from holochart import _addons
from holochart._addons import (
    ADDON_LAYOUT,
    ADDON_NEEDS,
    ADDON_TRACES,
    addons_for_update,
    needed_addons,
)


class _Scripts(HTMLParser):
    """The attributes and text of every <script> element, as a browser would split the page."""

    def __init__(self):
        super().__init__()
        self.found = []
        self._inside = False

    def handle_starttag(self, tag, attrs):
        if tag == "script":
            self._inside = True
            self.found.append((dict(attrs), ""))

    def handle_endtag(self, tag):
        if tag == "script":
            self._inside = False

    def handle_data(self, data):
        if self._inside:
            attributes, text = self.found[-1]
            self.found[-1] = (attributes, text + data)


def scripts(page):
    parser = _Scripts()
    parser.feed(page)
    parser.close()
    return parser.found


def json_in(page, suffix):
    (text,) = [body for attributes, body in scripts(page) if attributes.get("id", "").endswith(suffix)]
    return json.loads(text)


def figure_in(page):
    return json_in(page, "-figure")


def test_a_standalone_page_carries_the_library_and_only_the_addons_it_needs():
    chart = {"data": [{"type": "choropleth", "locations": ["FRA"], "z": [1]}]}
    page = holochart.to_html(chart)
    assert page.startswith("<!doctype html>") and page.endswith("</html>\n")
    assert "http-equiv" not in page and "<script src" not in page
    assert list(json_in(page, "-addons")) == ["geo"]
    assert any("createWidget" in body for _, body in scripts(page))
    assert figure_in(page)["data"] == chart["data"]


@pytest.mark.parametrize(
    ("kind", "parts"),
    [("bar", [""]), ("surface", ["", "-3d"]), ("graph3d", ["", "-3d"]),
     ("choropleth", ["", "-geo"]), ("scattermap", [""])],
)
def test_a_cdn_page_loads_this_release(monkeypatch, kind, parts):
    monkeypatch.setattr("holochart._html.npm_version", "1.2.3")
    page = holochart.to_html({"data": [{"type": kind}]}, include_js="cdn")
    assert [attributes["src"] for attributes, _ in scripts(page) if "src" in attributes] == [
        f"https://cdn.jsdelivr.net/npm/@mk7s/holochart@1.2.3/dist/holochart{part}.iife.min.js"
        for part in parts
    ]
    assert len(page) < 3000


def test_figure_text_cannot_leave_its_script_element():
    name = "</script><script>alert(1)</script><!-- &amp; é"
    page = holochart.to_html(
        {"data": [{"y": [1], "name": name}], "layout": {"title": {"text": f"<b>{name}</b>"}}},
        include_js=False,
    )
    assert len(scripts(page)) == 2
    assert figure_in(page)["data"][0]["name"] == name
    assert "<!--" not in page and "<script>alert" not in page


def test_arrays_config_theme_and_size():
    y = np.array([1.5, np.nan])
    chart = {"data": [{"y": y}], "layout": {"width": 640, "height": 300}, "config": {"a": 1, "b": 1}}
    page = holochart.to_html(
        chart, include_js=False, config={"b": 2}, theme="dark", div_id="c", height="60vh"
    )
    figure = figure_in(page)
    spec = figure["data"][0]["y"]
    assert spec["dtype"] == "f8" and base64.b64decode(spec["bdata"]) == y.tobytes()
    assert figure["config"] == {"responsive": True, "shareable": True, "a": 1, "b": 2}
    assert figure["layout"] == {"template": "holochart"}
    assert '<div id="c" style="width:640px;height:60vh"></div>' in page
    assert chart["layout"] == {"width": 640, "height": 300}


def test_a_snippet_and_the_browser_tab_title():
    snippet = holochart.to_html({"data": []}, full_html=False, include_js=False)
    assert snippet.startswith("<div id=") and "<html" not in snippet
    chart = {"data": [], "layout": {"title": {"text": "Q1 &amp; Q2<br><b>sales</b>"}}}
    assert "<title>Q1 &amp; Q2 sales</title>" in holochart.to_html(chart, include_js=False)
    assert "<title>x &lt; y</title>" in holochart.to_html(chart, include_js=False, title="x < y")


def test_write_html(tmp_path):
    holochart.write_html({"data": [{"y": [1], "name": "é"}]}, tmp_path / "chart.html", include_js=False)
    assert figure_in((tmp_path / "chart.html").read_text(encoding="utf-8"))["data"][0]["name"] == "é"


def test_invalid_options(monkeypatch):
    with pytest.raises(ValueError, match="include_js"):
        holochart.to_html({}, include_js="directory")
    with pytest.raises(ValueError, match="div_id"):
        holochart.to_html({}, div_id='"><script>')
    monkeypatch.setattr("holochart._html.npm_version", "0+unknown")
    with pytest.raises(RuntimeError, match="build_assets"):
        holochart.to_html({}, include_js="cdn")


def test_the_addons_a_figure_or_an_update_needs():
    for name, types in ADDON_TRACES.items():
        for kind in types:
            expected = {name, *ADDON_NEEDS.get(name, ())}
            assert needed_addons({"data": [{"type": kind}]}) == expected
    basic = [{"y": [1]}, {"type": "bar"}, {"type": "pie"}, {"type": "table"}]
    assert needed_addons({"data": basic, "layout": {"barmode": "stack"}, "frames": None}) == set()
    assert needed_addons({"frames": [{"data": [{"type": "chord"}]}]}) == {"graph"}
    detailed = {"data": [{"type": "scattergeo"}], "layout": {"geo2": {"resolution": 50}}}
    assert needed_addons(detailed) == {"geo", "geo50"}
    assert addons_for_update("restyle", {"type": ["bar", "graph3d"]}) == {
        "3d",
        "graph3d",
    }
    assert addons_for_update("restyle", {"y": [[1]]}) == set()
    assert addons_for_update("relayout", {"geo.resolution": 50}) == {"geo50"}
    assert addons_for_update("relayout", {"geo": {"resolution": 110}}) == set()
    assert addons_for_update("extend", {"y": [[1]]}) == set()


def test_the_addons_for_layout_attributes_and_depth():
    for name, keys in ADDON_LAYOUT.items():
        for key in keys:
            expected = {name, *ADDON_NEEDS.get(name, ())}
            assert needed_addons({"layout": {key: {}}}) == expected
            assert addons_for_update("relayout", {f"{key}.x": 1}) == expected
    assert needed_addons({"layout": {"scene2": {}}}) == {"3d"}
    assert needed_addons({"frames": [{"layout": {"polar": {}}}]}) == {"stats", "sci"}
    assert needed_addons({"layout": {"ternary2": {}}}) == {"stats", "sci"}
    assert needed_addons({"layout": {"scene": None}}) == set()
    assert needed_addons({"data": [{"type": "bar", "depth": "60%"}]}) == {"3d"}
    assert needed_addons({"data": [{"type": "bar", "depth": 0}]}) == set()
    assert addons_for_update("restyle", {"tilt": 40}) == {"3d"}

    globe = {"projection": {"type": "globe3d"}}
    assert needed_addons({"layout": {"geo": globe}}) == {"3d"}
    assert addons_for_update("relayout", {"geo.projection.type": "globe3d"}) == {"3d"}
    assert addons_for_update("relayout", {"geo.projection": {"type": "mercator"}}) == set()

    # Plotly's templates style every subplot and chart type.
    template = {"layout": {"scene": {}, "polar": {}}, "data": {"heatmap": [{}], "bar": None}}
    assert needed_addons({"layout": {"template": template}}) == set()
    template["data"]["bar"] = [{"depth": 20}]
    assert needed_addons({"layout": {"template": template}}) == {"3d"}
    assert needed_addons({"layout": {"template": {"layout": {"view3d": {}}}}}) == {"3d"}


def test_an_offline_page_leaves_out_the_template_of_absent_addons():
    template = {"data": {"heatmap": [{}], "bar": [{}]}, "layout": {"polar": {}, "font": {}}}
    figure = {"data": [{"type": "bar", "y": [1]}], "layout": {"template": template}}
    page = holochart.to_html(figure)
    used = {"data": {"bar": [{}]}, "layout": {"font": {}}}
    assert figure_in(page)["layout"]["template"] == used
    page = holochart.to_html(figure, trace_types=["heatmap"])
    assert figure_in(page)["layout"]["template"] == template
    page = holochart.to_html(figure, include_js=False)
    assert figure_in(page)["layout"]["template"] == template
    assert figure["layout"]["template"] is template


def test_a_report_checks_the_template_against_every_standard_chart_type(monkeypatch):
    monkeypatch.setattr(_addons, "addon_source", lambda name: name)
    # Twice: the function must not be replaced by the module of the same name.
    for _ in range(2):
        report = holochart.report({"data": [{"type": "bar"}]})
        assert set(report._addons) == set(ADDON_LAYOUT)
        report.close()


def test_the_widget_syncs_an_addon_before_the_figure_and_update_that_need_it(monkeypatch):
    monkeypatch.setattr(_addons, "addon_source", lambda name: f"code of {name}")
    widget = holochart.HolochartWidget({"data": [{"type": "choropleth"}]})
    assert widget.get_state()["_addons"] == {"geo": "code of geo"}
    order = []
    widget.observe(lambda change: order.append(change["name"]), ["figure", "_addons"])
    monkeypatch.setattr(widget, "send", lambda content, buffers=None: order.append(content["type"]))
    widget.figure = {"data": [{"type": "chord"}]}
    widget.figure = {"data": [{"type": "bar"}]}
    widget.restyle({"type": "scattermap"})
    assert order == ["_addons", "figure", "figure", "_addons", "restyle"]
    # A view may still show an earlier chart, so nothing is taken away.
    assert list(widget._addons) == ["geo", "graph", "map"]
    widget.close()

    plain = holochart.HolochartWidget({"data": [{"type": "bar"}]})
    assert plain._addons == {}
    plain.close()
