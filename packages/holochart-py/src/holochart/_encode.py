"""Figures as widget state: JSON, except numeric columns, which travel as binary buffers.

NumPy arrays and compatible Arrow columns become Plotly's typed-array spec
`{"dtype", "bdata", "shape"}` with `bdata` a memoryview. Arrow-backed Polars columns can
use the same path. The widget manager sends memoryviews
as binary buffers and Holochart decodes the spec straight into a typed array, so a 10M-point
column is never written as JSON numbers or base64.
"""

from __future__ import annotations

import binascii
import json
import math
import sys
from collections.abc import Callable, Mapping
from datetime import date
from types import ModuleType
from typing import Any, cast

from ._types import FigureInput, FigureState

BufferRef = Callable[[memoryview], int]

# Holochart's typed-array dtypes (core/serialize/typed-array.ts).
_DTYPES = {"i1", "u1", "i2", "u2", "i4", "u4", "f4", "f8"}
_LITTLE = sys.byteorder == "little"
_ARROW_DTYPES = {
    "int8": "i1", "uint8": "u1", "int16": "i2", "uint16": "u2",
    "int32": "i4", "uint32": "u4", "float": "f4", "double": "f8",
}


def _numpy() -> ModuleType | None:
    return sys.modules.get("numpy")


def _column_array(value: Any) -> Any:
    """A NumPy array for a pandas, Polars or Arrow column, without importing those libraries."""
    np = _numpy()
    if np is None:
        return None
    if isinstance(value, np.ndarray):
        if isinstance(value, np.ma.MaskedArray) and np.ma.is_masked(value):
            # Masked values are gaps. Their data is whatever the array held before masking.
            if value.dtype.kind in "iuf":
                return value.astype("f8").filled(np.nan)
            if value.dtype.kind == "M":
                return value.filled(np.datetime64("NaT", "D"))
            return np.array(value.tolist(), dtype=object)
        return np.asarray(value)
    module = type(value).__module__.split(".")[0]
    if module in ("pandas", "polars", "pyarrow", "narwhals"):
        try:
            if module == "pyarrow":
                return value.to_numpy(zero_copy_only=False)
            # Nullable pandas dtypes (Int64, Float64): missing values as NaN, not an object array.
            numpy_dtype = getattr(value.dtype, "numpy_dtype", None) if module == "pandas" else None
            if numpy_dtype is not None and numpy_dtype.kind in "iuf":
                if value.isna().any():
                    return value.to_numpy(dtype="float64", na_value=np.nan)
                return value.to_numpy(dtype=numpy_dtype)
            return value.to_numpy()
        except Exception:  # noqa: BLE001 - fall back to the JSON path
            return None
    return None


def typed_spec(array: Any, buffer_ref: BufferRef | None = None) -> FigureState | None:
    """The typed-array spec for a numeric NumPy array, or None when it is not numeric.

    `bdata` is a memoryview of little-endian bytes (a copy only when the array is not already
    contiguous little-endian). With `buffer_ref`, the bytes are handed to it and the spec holds
    `{"buffer": index}` instead, for custom messages.
    """
    np = _numpy()
    if np is None:
        return None
    kind = array.dtype.kind
    if kind not in "iuf" or array.ndim not in (1, 2) or array.dtype.itemsize > 8:
        return None
    if kind in "iu" and array.dtype.itemsize == 8:
        # No 64-bit integer typed arrays in the figure model: narrow when every value fits, as
        # plotly.py does, else send float64.
        info = np.iinfo(np.int32 if kind == "i" else np.uint32)
        if array.size and (array.min() < info.min or array.max() > info.max):
            array = array.astype("<f8")
        else:
            array = array.astype("<i4" if kind == "i" else "<u4")
    elif kind == "f" and array.dtype.itemsize == 2:
        array = array.astype("<f4")
    code = f"{array.dtype.kind}{array.dtype.itemsize}"
    if code not in _DTYPES:
        return None
    if array.dtype.byteorder == ">" or (array.dtype.byteorder == "=" and not _LITTLE):
        array = array.astype(array.dtype.newbyteorder("<"))
    array = np.ascontiguousarray(array)
    # A view with a zero in its shape (no rows, or no columns) can't be cast.
    data = memoryview(array).cast("B") if array.size else memoryview(b"")
    spec: dict[str, Any] = {"dtype": code}
    if buffer_ref is None:
        spec["bdata"] = data
    else:
        spec["buffer"] = buffer_ref(data)
    if array.ndim == 2:
        spec["shape"] = f"{array.shape[0]},{array.shape[1]}"
    return spec


def _scalar(value: Any) -> Any:
    if value is None or isinstance(value, (bool, str, int)):
        return value
    if isinstance(value, float):
        return value if math.isfinite(value) else None
    if isinstance(value, date):
        iso = value.isoformat()
        return None if iso == "NaT" else iso
    np = _numpy()
    if np is not None and isinstance(value, np.generic):
        return _scalar(value.item())
    # Dates, Decimals, pandas timestamps and the rest: Plotly's encoder when installed.
    try:
        from plotly.utils import PlotlyJSONEncoder
    except ModuleNotFoundError:
        encoder = json.JSONEncoder
    else:
        encoder = PlotlyJSONEncoder
    return json.loads(json.dumps(value, cls=encoder), parse_constant=lambda _: None)


def _plotly_spec(value: Mapping[str, Any], buffer_ref: BufferRef | None) -> FigureState | None:
    """plotly.py 6+ base64-encodes arrays in `to_dict()`: send their bytes instead of the text."""
    dtype = value["dtype"].lstrip("<|")
    if dtype not in _DTYPES:
        return None
    try:
        data = memoryview(binascii.a2b_base64(value["bdata"]))
    except (binascii.Error, ValueError):
        return None
    spec: dict[str, Any] = {"dtype": dtype}
    if buffer_ref is None:
        spec["bdata"] = data
    else:
        spec["buffer"] = buffer_ref(data)
    if "shape" in value:
        shape = value["shape"]
        spec["shape"] = shape if isinstance(shape, str) else ",".join(str(n) for n in shape)
    return spec


def _arrow_spec(value: Any, pa: ModuleType, buffer_ref: BufferRef | None) -> FigureState | None:
    """A view into an Arrow values buffer, respecting sliced arrays' element offsets."""
    dtype = _ARROW_DTYPES.get(str(value.type))
    if dtype is None or value.null_count or not _LITTLE:
        return None
    if isinstance(value, pa.ChunkedArray):
        value = value.chunk(0) if value.num_chunks == 1 else value.combine_chunks()
    values = value.buffers()[1]
    size = int(dtype[1])
    start = value.offset * size
    data = memoryview(values).cast("B")[start : start + len(value) * size] if values else memoryview(b"")
    if buffer_ref is None:
        return {"dtype": dtype, "bdata": data}
    return {"dtype": dtype, "buffer": buffer_ref(data)}


def encode(value: Any, buffer_ref: BufferRef | None = None) -> Any:
    """`value` as widget state: plain JSON, with numeric columns as binary typed-array specs."""
    if isinstance(value, Mapping):
        if isinstance(value.get("dtype"), str) and isinstance(value.get("bdata"), str):
            spec = _plotly_spec(value, buffer_ref)
            if spec is not None:
                return spec
        if buffer_ref is not None and isinstance(value.get("bdata"), (memoryview, bytes, bytearray)):
            # An already-encoded spec (from figure_state): move its bytes into the buffers.
            spec = {str(key): item for key, item in value.items() if key != "bdata"}
            spec["buffer"] = buffer_ref(memoryview(value["bdata"]))
            return spec
        return {str(key): encode(item, buffer_ref) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [encode(item, buffer_ref) for item in value]
    if isinstance(value, (memoryview, bytes, bytearray)):
        return value
    module = type(value).__module__.split(".")[0]
    if module == "polars" and hasattr(value, "to_arrow"):
        try:
            value = value.to_arrow()
        except ImportError:
            pass  # PyArrow is optional. Polars Series can still use the NumPy path.
    pa = sys.modules.get("pyarrow")
    if pa is not None and isinstance(value, (pa.Table, pa.RecordBatch)):
        return {name: encode(value.column(i), buffer_ref) for i, name in enumerate(value.schema.names)}
    if pa is not None and isinstance(value, (pa.Array, pa.ChunkedArray)):
        spec = _arrow_spec(value, pa, buffer_ref)
        if spec is not None:
            return spec
        # Keep the existing numeric narrowing path for 64-bit integers and float16. For nullable
        # or logical types, use Arrow scalars so validity, strings and dictionaries are respected.
        if value.null_count or not (
            pa.types.is_integer(value.type) or pa.types.is_floating(value.type)
        ):
            return encode(value.to_pylist(), buffer_ref)
    array = _column_array(value)
    if array is not None:
        spec = typed_spec(array, buffer_ref)
        if spec is not None:
            return spec
        np = _numpy()
        if array.ndim == 0:
            return _scalar(array[()])
        if np is not None and array.dtype.kind == "M":
            return [None if str(v) == "NaT" else str(v) for v in np.datetime_as_string(array)]
        return [encode(item, buffer_ref) for item in array.tolist()]
    if pa is not None and isinstance(value, (pa.Array, pa.ChunkedArray)):
        return encode(value.to_pylist(), buffer_ref)
    if hasattr(value, "to_plotly_json"):
        return encode(value.to_plotly_json(), buffer_ref)
    return _scalar(value)


def figure_state(value: FigureInput) -> FigureState:
    """A dict, JSON string or Plotly Figure as the widget's `figure` state."""
    if isinstance(value, str):
        value = json.loads(value)
    elif hasattr(value, "to_plotly_json"):
        value = value.to_plotly_json()
    if not isinstance(value, Mapping):
        raise TypeError("Expected a figure dictionary, JSON object, or Plotly Figure.")
    return cast(FigureState, encode(value))


def message(content: FigureState) -> tuple[FigureState, list[memoryview]]:
    """A custom message and its buffers: typed-array specs refer to buffers by index."""
    buffers: list[memoryview] = []

    def ref(data: memoryview) -> int:
        buffers.append(data)
        return len(buffers) - 1

    return cast(FigureState, encode(content, ref)), buffers
