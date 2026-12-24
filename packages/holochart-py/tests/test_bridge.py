"""Binary columns, events back to Python, in-place updates, the report and the Plotly hook."""

import subprocess
import sys
import urllib.parse

import numpy as np
import plotly.graph_objects as go
import pytest

import holochart
from holochart import HolochartWidget
from holochart._encode import encode, figure_state, message, typed_spec


def as_array(spec):
    dtype = "<" + spec["dtype"]
    array = np.frombuffer(spec["bdata"], dtype=dtype)
    if "shape" in spec:
        array = array.reshape(tuple(int(n) for n in spec["shape"].split(",")))
    return array


@pytest.mark.parametrize(
    ("array", "dtype"),
    [
        (np.arange(5, dtype="f8"), "f8"),
        (np.arange(5, dtype="f4"), "f4"),
        (np.arange(5, dtype="u1"), "u1"),
        (np.arange(5, dtype="i2"), "i2"),
        (np.arange(5, dtype="i8"), "i4"),  # narrowed, as plotly.py does
        (np.array([0, 2**40], dtype="i8"), "f8"),  # too large for int32
        (np.arange(5, dtype=">f8"), "f8"),  # big-endian is swapped
        (np.arange(5, dtype="f2"), "f4"),
    ],
)
def test_numeric_arrays_are_binary_little_endian(array, dtype):
    spec = typed_spec(array)
    assert spec["dtype"] == dtype
    assert isinstance(spec["bdata"], memoryview)
    np.testing.assert_array_equal(as_array(spec), array.astype(float))


def test_two_dimensional_and_strided_arrays():
    matrix = np.arange(12.0).reshape(3, 4)
    spec = typed_spec(matrix[:, ::2])
    assert spec["shape"] == "3,2"
    np.testing.assert_array_equal(as_array(spec), matrix[:, ::2])


def test_empty_matrices_and_zero_dimensional_arrays():
    spec = typed_spec(np.zeros((0, 3)))
    assert spec["shape"] == "0,3" and bytes(spec["bdata"]) == b""
    assert encode({"a": np.array(3.5), "b": np.array(7), "c": np.array(np.nan)}) == {
        "a": 3.5,
        "b": 7,
        "c": None,
    }


def test_masked_values_are_gaps():
    numbers = np.ma.array([1.0, 2.0, 3.0], mask=[0, 1, 0])
    np.testing.assert_array_equal(as_array(typed_spec_of(numbers)), [1, np.nan, 3])
    integers = np.ma.array([1, 2, 3], mask=[0, 0, 1])
    np.testing.assert_array_equal(as_array(typed_spec_of(integers)), [1, 2, np.nan])
    assert encode(np.ma.array(["a", "b"], mask=[1, 0])) == [None, "b"]
    days = np.array(["2026-01-01", "2026-01-02"], dtype="datetime64[D]")
    assert encode(np.ma.array(days, mask=[0, 1])) == ["2026-01-01", None]


def typed_spec_of(array):
    return encode({"v": array})["v"]


def test_dataframe_columns_are_binary():
    pd = pytest.importorskip("pandas")
    pl = pytest.importorskip("polars")
    pa = pytest.importorskip("pyarrow")
    columns = {
        "pandas": pd.Series([1.0, 2.0, 3.0]),
        "nullable": pd.Series([1, None, 3], dtype="Int64"),
        "polars": pl.Series([1, 2, 3]),
        "arrow": pa.chunked_array([[1.5, 2.5], [3.5]]),
    }
    state = encode({key: value for key, value in columns.items()})
    for key in columns:
        assert isinstance(state[key]["bdata"], memoryview), key
    assert np.isnan(as_array(state["nullable"])[1])
    np.testing.assert_array_equal(as_array(state["arrow"]), [1.5, 2.5, 3.5])


def test_non_numeric_columns_stay_json():
    dates = np.array(["2026-01-01", "NaT"], dtype="datetime64[D]")
    state = encode({"t": dates, "s": np.array(["a", "b"]), "b": np.array([True, False])})
    assert state == {"t": ["2026-01-01", None], "s": ["a", "b"], "b": [True, False]}


def test_plotly_figures_send_numpy_as_binary():
    x = np.linspace(0, 1, 100_000)
    state = figure_state(go.Figure(go.Scattergl(x=x, y=x**2)))
    assert state["data"][0]["x"]["dtype"] == "f8"
    np.testing.assert_array_equal(as_array(state["data"][0]["y"]), x**2)


def test_messages_refer_to_buffers_by_index():
    content, buffers = message({"update": {"y": [np.arange(3.0), np.arange(2, dtype="i4")]}})
    specs = content["update"]["y"]
    assert [s["buffer"] for s in specs] == [0, 1]
    assert "bdata" not in specs[0]
    assert bytes(buffers[1]) == np.arange(2, dtype="<i4").tobytes()


def test_messages_move_encoded_figure_bytes_into_buffers():
    # st_holochart sends figure_state(fig) as a message: no memoryview may stay in the JSON.
    fig = go.Figure(go.Scatter(x=np.arange(4.0), y=np.arange(4, dtype="i4")))
    content, buffers = message({"figure": figure_state(fig)})
    trace = content["figure"]["data"][0]
    assert trace["x"] == {"dtype": "f8", "buffer": 0}
    assert trace["y"]["buffer"] == 1 and "bdata" not in trace["y"]
    assert bytes(buffers[0]) == np.arange(4.0).tobytes()
    import json

    json.dumps(content)


def test_selected_points_accept_json_encoded_indices():
    # marimo JSON-encodes widget state: an Int32Array arrives as {"0": i0, "1": i1}.
    from holochart.widget import _indices

    np.testing.assert_array_equal(_indices({"1": 7, "0": 3, "10": 9}), [3, 7, 9])
    np.testing.assert_array_equal(_indices([4, 5]), [4, 5])
    assert _indices({}).dtype == np.dtype("<i4")


def test_streamlit_passes_template_and_separate_branch_palettes(monkeypatch):
    st = pytest.importorskip("streamlit")
    from holochart import streamlit as bridge

    colors = ["#2255aa", "#dd8822"]
    light = ["#dddddd", "#111111"]
    config = {"theme.chartCategoricalColors": colors, "theme.light.chartSequentialColors": light}
    monkeypatch.setattr(st, "get_option", lambda key: config.get(key))
    monkeypatch.setattr(bridge, "_declare", lambda: lambda **kwargs: kwargs)
    figure = {"layout": {"template": {"layout": {"colorway": ["#000001", "#000002"]}}}}
    args = bridge.st_holochart(figure, theme="auto")
    assert args["figure"] == figure
    assert args["theme"] == "auto"
    assert args["theme_palettes"]["chartCategoricalColors"] == colors
    assert args["theme_palettes"]["light"]["chartSequentialColors"] == light


def test_python_theme_precedence():
    try:
        holochart.set_theme("auto")
        widget = HolochartWidget({"data": []})
        override = HolochartWidget({"data": []}, theme="plotly_dark")
        assert widget.theme == "auto"
        assert override.theme == "plotly_dark"
        widget.close()
        override.close()
    finally:
        holochart.set_theme("default")


def test_dash_and_panel_theme_precedence():
    pytest.importorskip("dash")
    pytest.importorskip("panel")
    from holochart.dash import Holochart
    from holochart.panel import HolochartPane

    try:
        holochart.set_theme("auto")
        assert Holochart().theme == "auto"
        assert Holochart(theme="dark").theme == "dark"
        assert HolochartPane().theme == "auto"
        assert HolochartPane(theme="light").theme == "light"
    finally:
        holochart.set_theme("default")


def test_panel_normalizes_figures_assigned_later():
    pytest.importorskip("panel")
    from holochart.panel import HolochartPane

    figure = go.Figure(go.Scatter(y=np.arange(3.0)))
    pane = HolochartPane(figure)
    expected = pane.figure
    assert isinstance(expected["data"][0]["y"]["bdata"], bytes)
    for value in (figure, figure.to_json(), expected):
        pane.figure = {}
        pane.figure = value
        assert pane.figure == expected
    # Arrays in a later trace, too.
    pane.figure = {"data": [{"y": [1]}, {"y": np.arange(3.0)}]}
    assert pane.figure["data"][1]["y"] == {"dtype": "f8", "bdata": np.arange(3.0).tobytes()}
    # The view's model syncs the figure like any other dict.
    model = pane.get_root()
    assert model.data.figure["data"][1]["y"]["dtype"] == "f8"

    pane.param.update(selected_data={"points": []}, _selected_indices={"0": [1]})
    pane.figure = figure
    assert pane.selected_data is None and pane.selected_points == {}


def test_widget_state_carries_buffers():
    widget = HolochartWidget({"data": [{"y": np.arange(10.0)}]})
    from ipywidgets.widgets.widget import _remove_buffers

    state, buffer_paths, buffers = _remove_buffers(widget.get_state())
    assert ["figure", "data", 0, "y", "bdata"] in buffer_paths
    assert sum(len(b) for b in buffers) >= 80
    widget.close()


def browser_event(widget, event, data, **state):
    """What the widget manager does when the view sets traits and sends an event."""
    if state:
        widget.set_state(state)
    widget._handle_custom_msg({"event": event, "data": data}, [])


def test_events_reach_traits_and_callbacks():
    widget = HolochartWidget({"data": [{"y": [1, 2, 3]}]})
    clicks, selections, layouts = [], [], []
    widget.on_click(clicks.append)
    widget.on_selection(selections.append)
    widget.on_relayout(layouts.append)
    click = {"points": [{"curveNumber": 0, "pointNumber": 1, "x": 1, "y": 2}]}
    browser_event(widget, "click", click, click_data=click)
    browser_event(widget, "click", click)  # a second click on the same point still calls back
    assert widget.click_data == click and clicks == [click, click]

    indices = np.array([0, 2], dtype="<i4")
    selection = {"points": [], "point_count": 2, "range": {"x": [0, 2], "y": [0, 4]}}
    browser_event(
        widget,
        "selection",
        selection,
        selected_data=selection,
        _selected_indices={"0": memoryview(indices.tobytes())},
    )
    assert selections == [selection]
    np.testing.assert_array_equal(widget.selected_points[0], [0, 2])

    browser_event(widget, "relayout", {"xaxis.range[0]": 0.5}, axis_ranges={"xaxis": [0.5, 2]})
    assert widget.axis_ranges == {"xaxis": [0.5, 2]}
    assert layouts == [{"xaxis.range[0]": 0.5}]

    widget.on_click(clicks.append, remove=True)
    browser_event(widget, "click", click)
    assert len(clicks) == 2
    # Replacing the figure clears the selection.
    widget.figure = {"data": [{"y": [4]}]}
    assert widget.selected_data is None and widget.selected_points == {}
    widget.close()


def test_event_traits_are_read_only_from_python():
    widget = HolochartWidget()
    with pytest.raises(Exception, match="read-only"):
        widget.click_data = {}
    widget.close()


def test_on_hover_turns_on_hover_events():
    widget = HolochartWidget()
    assert widget.hover_events is False
    widget.on_hover(lambda _: None)
    assert widget.hover_events is True
    widget.close()


def test_updates_are_sent_with_binary_buffers(monkeypatch):
    widget = HolochartWidget({"data": [{"y": [1]}]})
    sent = []
    monkeypatch.setattr(widget, "send", lambda content, buffers=None: sent.append((content, buffers)))
    widget.extend_traces({"y": [np.arange(4.0)]}, [0], max_points=100)
    widget.restyle({"marker.color": "red"}, 0)
    widget.relayout({"xaxis.range": [0, 1]})
    widget.prepend_traces({"y": [[0]]}, [0])
    kinds = [content["type"] for content, _ in sent]
    assert kinds == ["extend", "restyle", "relayout", "prepend"]
    extend, buffers = sent[0]
    assert extend["update"]["y"][0] == {"dtype": "f8", "buffer": 0}
    assert extend["traces"] == [0] and extend["maxPoints"] == 100
    assert bytes(buffers[0]) == np.arange(4.0).tobytes()
    widget.close()


def _record(widget, monkeypatch):
    sent = []
    monkeypatch.setattr(widget, "send", lambda content, buffers=None: sent.append((content, buffers)))
    return sent


def test_updates_are_kept_until_the_view_listens(monkeypatch):
    widget = HolochartWidget({"data": [{"y": [1]}]})
    sent = _record(widget, monkeypatch)
    y = np.arange(4.0)
    expected = y.tobytes()
    widget.extend_traces({"y": [y]}, [0])
    widget.restyle({"marker.color": "red"}, 0)
    y[:] = 0  # Changing the array later does not change what was sent.

    # A script that starts now reads them from the synced state, buffers included.
    state = widget.get_state()["_updates"]
    assert state["after"] == 0
    assert [(update["seq"], update["type"]) for update in state["list"]] == [(1, "extend"), (2, "restyle")]
    assert state["list"][0]["buffers"] == [expected]

    # One that saw only the first gets the second again, and nothing is numbered or kept after.
    sent.clear()
    widget._handle_event(widget, {"event": "listening", "data": {"seen": 1}}, [])
    assert [(content["type"], content.get("seq")) for content, _ in sent] == [("restyle", 2), ("resume", None)]
    assert widget._updates == {}
    sent.clear()
    widget.relayout({"title.text": "live"})
    assert sent == [({"type": "relayout", "update": {"title.text": "live"}}, [])]
    assert widget._updates == {}
    widget.close()


def test_a_new_figure_drops_the_updates_kept_for_the_old_one(monkeypatch):
    widget = HolochartWidget({"data": [{"y": [1]}]})
    sent = _record(widget, monkeypatch)
    widget.restyle({"marker.color": "red"})
    widget.figure = {"data": [{"y": [2]}]}
    assert widget._updates == {}
    widget.restyle({"marker.color": "blue"})
    assert widget._updates["after"] == 1
    sent.clear()
    widget._handle_event(widget, {"event": "listening", "data": {"seen": 0}}, [])
    assert [content.get("seq") for content, _ in sent] == [2, None]
    widget.close()


def test_a_long_stream_is_not_resent_with_every_update(monkeypatch):
    widget = HolochartWidget({"data": [{"y": [1]}]})
    sent = _record(widget, monkeypatch)
    synced = []
    widget.observe(
        lambda change: synced.append(sum(len(b) for u in change["new"].get("list", []) for b in u["buffers"])),
        "_updates",
    )
    chunk = np.zeros(1_000)
    for _ in range(2_000):  # 16 MB
        widget.extend_traces({"y": [chunk]}, [0])
    assert len(synced) < 20
    assert sum(synced) < 2 * 8_388_608
    # The trait stops there, and the view asks for the rest.
    sent.clear()
    widget._handle_event(widget, {"event": "listening", "data": {"seen": 500}}, [])
    assert [content.get("seq") for content, _ in sent] == [*range(501, 2_001), None]
    widget.close()


def test_report_links_a_prefilled_issue_without_data_arrays():
    figure = go.Figure(go.Scatter(x=np.arange(1000), y=np.arange(1000), mode="markers"))
    figure.update_layout(title="Example")
    report = holochart.report(figure)
    assert report._view == "report"
    report.set_state({"issues": [{"path": "data[0].foo", "message": "is not a known attribute"}]})
    url = report.issue_url()
    query = urllib.parse.parse_qs(urllib.parse.urlsplit(url).query)
    assert query["template"] == ["plotly_difference.yml"]
    assert '"x": "<i' in query["figure"][0]  # the 1,000 values are left out
    assert "Example" in query["figure"][0]
    assert "template" not in query["figure"][0]  # plotly.py's default template is left out
    assert "data[0].foo" in query["holochart-behavior"][0]
    assert "`data[0].foo`" in report.markdown()
    assert len(url) < 8000
    report.close()


def test_plotly_hook_registers_without_importing_holochart():
    # A fresh interpreter, as for a user who never imports holochart. The hook module is what
    # holochart-py.pth runs at startup.
    code = (
        "import sys, holochart._plotly_hook\n"
        "assert 'plotly' not in sys.modules and 'anywidget' not in sys.modules\n"
        "import plotly.io as pio\n"
        "assert 'anywidget' not in sys.modules\n"
        "pio.renderers.default = 'holochart'\n"
        "import plotly.graph_objects as go\n"
        "assert 'application/vnd.jupyter.widget-view+json' in go.Figure()._repr_mimebundle_()\n"
    )
    subprocess.run([sys.executable, "-c", code], check=True, env=_pythonpath())


def test_plotly_hook_can_be_turned_off():
    code = (
        "import holochart._plotly_hook, plotly.io as pio\n"
        "assert 'holochart' not in pio.renderers\n"
    )
    subprocess.run(
        [sys.executable, "-c", code], check=True, env={**_pythonpath(), "HOLOCHART_NO_PLOTLY_HOOK": "1"}
    )


def _pythonpath():
    import os

    return {**os.environ, "PYTHONPATH": os.pathsep.join(p for p in sys.path if p)}


def test_version_follows_the_npm_release():
    from build_assets import pep440_version

    assert pep440_version("0.1.0") == "0.1.0"
    assert pep440_version("0.1.0-alpha.3") == "0.1.0a3"
    assert pep440_version("1.2.0-beta.0") == "1.2.0b0"
    assert pep440_version("2.0.0-rc.11") == "2.0.0rc11"
    with pytest.raises(ValueError):
        pep440_version("1.0.0-next.1")
