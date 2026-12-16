"""Arrow-backed figures share the producer's numeric buffers when the dtype permits it."""

import struct

import pytest

from holochart._encode import figure_state, message

pa = pytest.importorskip("pyarrow")


def test_sliced_arrow_dataset_reuses_its_buffer():
    source = pa.array([0, 10, 20, 30], type=pa.int32()).slice(1, 2)
    figure = {
        "datasets": {"samples": pa.table({"value": source})},
        "data": [{"type": "scatter", "dataset": "samples", "y": "@value"}],
    }
    state = figure_state(figure)
    spec = state["datasets"]["samples"]["value"]
    assert spec["dtype"] == "i4"
    assert spec["bdata"].obj.address == source.buffers()[1].address
    assert struct.unpack("<ii", spec["bdata"]) == (10, 20)
    assert state["data"][0]["y"] == "@value"
    content, buffers = message(state)
    assert content["datasets"]["samples"]["value"] == {"dtype": "i4", "buffer": 0}
    assert buffers[0].obj.address == source.buffers()[1].address


def test_arrow_nulls_and_dictionary_labels_survive_and_chunks_stay_binary():
    table = pa.table({
        "value": pa.chunked_array([[2.5], [3.5]], type=pa.float32()),
        "label": pa.array([None, "east"]).dictionary_encode(),
    })
    columns = figure_state({"datasets": {"samples": table}})["datasets"]["samples"]
    assert columns["label"] == [None, "east"]
    assert struct.unpack("<ff", columns["value"]["bdata"]) == (2.5, 3.5)


def test_polars_frame_is_a_named_dataset_and_keeps_its_arrow_buffer():
    pl = pytest.importorskip("polars")
    samples = pl.DataFrame({"value": pl.Series([1.5, 2.5], dtype=pl.Float64)})
    values = samples["value"].to_arrow().buffers()[1]
    column = figure_state({"datasets": {"samples": samples}})["datasets"]["samples"]["value"]
    assert column["bdata"].obj.address == values.address
    assert struct.unpack("<dd", column["bdata"]) == (1.5, 2.5)
