import asyncio
import base64
import builtins
import datetime
import json
from importlib.metadata import version

import numpy as np
import plotly.graph_objects as go
import pytest
from traitlets import TraitError

from holochart import HolochartWidget
from holochart._encode import figure_state


def test_dict_json_and_plotly_figure_inputs():
    figure = {"data": [{"type": "bar", "x": ["A"], "y": [3]}]}
    for value in (figure, json.dumps(figure), go.Figure(figure)):
        widget = HolochartWidget(value)
        assert widget.figure["data"] == figure["data"]
        bundle = widget._repr_mimebundle_()
        bundle = bundle[0] if isinstance(bundle, tuple) else bundle
        assert "application/vnd.jupyter.widget-view+json" in bundle
        widget.close()
    # The bridge does not mutate the caller's dictionary.
    assert "layout" not in figure


def test_dates_and_missing_values_are_json_safe_and_arrays_binary():
    widget = HolochartWidget(
        {"data": [{"x": [datetime.date(2026, 1, 1)], "y": [float("nan")], "z": np.array([np.nan])}]}
    )
    trace = widget.figure["data"][0]
    assert trace["x"] == ["2026-01-01"] and trace["y"] == [None]
    # NumPy arrays keep their bits (NaN included) as a binary buffer.
    assert trace["z"]["dtype"] == "f8"
    assert np.isnan(np.frombuffer(trace["z"]["bdata"], "<f8")).all()
    widget.close()


def test_plotly_encoded_arrays_and_frames_are_preserved():
    figure = go.Figure(go.Scatter(x=np.array([1, 2], dtype="int32"), y=[3, 4]))
    figure.frames = [go.Frame(data=[go.Scatter(y=[5, 6])], name="next")]
    serialized = figure.to_json()
    widget = HolochartWidget(serialized)
    expected = json.loads(serialized)
    expected_x = expected["data"][0]["x"]
    if int(version("plotly").split(".", 1)[0]) < 6:
        # Plotly 5 serializes NumPy columns as plain JSON arrays.
        assert expected_x == [1, 2]
    else:
        # Plotly 6+ uses base64 on input. The widget should send bytes, not text.
        assert expected_x["dtype"].lstrip("<") == "i4"
        expected_x["dtype"] = "i4"
        expected_x["bdata"] = base64.b64decode(expected_x["bdata"])
    assert widget.figure == expected
    assert widget.figure["frames"][0] == {"data": [{"type": "scatter", "y": [5, 6]}], "name": "next"}
    widget.close()


def test_assignments_normalize_and_notify_and_do_not_share_state():
    widget = HolochartWidget()
    other = HolochartWidget()
    changes = []
    widget.observe(changes.append, names="figure")
    figure = {"data": [{"y": [1]}]}
    widget.figure = figure
    figure["data"][0]["y"].append(2)
    assert widget.figure["data"][0]["y"] == [1]
    assert len(changes) == 1
    assert other.figure == {}
    widget.config = {"displayModeBar": False}
    assert widget.get_state()["config"] == {"displayModeBar": False}
    widget.close()
    other.close()


def test_describe_matches_concurrent_replies_to_their_requests(monkeypatch):
    widget = HolochartWidget()
    requests = []
    monkeypatch.setattr(widget, "send", requests.append)

    async def describe_both():
        first = widget.describe()
        second = widget.describe()
        assert [request["type"] for request in requests] == ["describe", "describe"]
        first_id, second_id = [request["request_id"] for request in requests]
        assert first_id != second_id
        for request_id, label in [(second_id, "second"), (first_id, "first"), (first_id, "duplicate")]:
            widget._handle_event(
                widget,
                {"event": "description", "data": {"request_id": request_id, "value": {"label": label}}},
                [],
            )
        return await asyncio.gather(first, second)

    try:
        assert asyncio.run(describe_both()) == [{"label": "first"}, {"label": "second"}]
        assert widget._description_requests == {}
    finally:
        widget.close()


def test_describe_expires_and_reports_render_errors(monkeypatch):
    widget = HolochartWidget()
    monkeypatch.setattr(widget, "send", lambda _: None)

    def reply_with_error(request):
        widget._handle_event(
            widget,
            {
                "event": "description",
                "data": {"request_id": request["request_id"], "error": "The chart could not draw."},
            },
            [],
        )

    async def describe(timeout=10):
        return await widget.describe(timeout=timeout)

    try:
        with pytest.raises(TimeoutError, match="live notebook"):
            asyncio.run(describe(timeout=0))
        assert widget._description_requests == {}
        monkeypatch.setattr(widget, "send", reply_with_error)
        with pytest.raises(RuntimeError, match="could not draw"):
            asyncio.run(describe())
        assert widget._description_requests == {}
    finally:
        widget.close()


@pytest.mark.parametrize("value", [[], 42, '"not an object"'])
def test_reject_non_figures(value):
    with pytest.raises(TraitError):
        HolochartWidget(value)


@pytest.mark.parametrize("dimensions", [{"width": 0}, {"height": -1}])
def test_dimensions_must_be_positive(dimensions):
    with pytest.raises(TraitError):
        HolochartWidget({}, **dimensions)


def test_plain_dicts_do_not_require_plotly(monkeypatch):
    original = builtins.__import__

    def without_plotly(name, *args, **kwargs):
        if name.startswith("plotly"):
            raise ModuleNotFoundError("No plotly", name="plotly")
        return original(name, *args, **kwargs)

    monkeypatch.setattr(builtins, "__import__", without_plotly)
    assert figure_state({"data": [{"y": [1, float("nan")]}]}) == {
        "data": [{"y": [1, None]}]
    }
