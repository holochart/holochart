"""Writes the files `load.test.ts` reads. Needs pyarrow: python generate.py"""

import datetime as dt
from decimal import Decimal
from pathlib import Path

import pyarrow as pa
import pyarrow.feather as feather
import pyarrow.parquet as pq

HERE = Path(__file__).parent
N = 200
start = dt.datetime(2026, 1, 1)
table = pa.table(
    {
        "id": pa.array(range(N), pa.int64()),
        "value": pa.array([None if i == 1 else i / 2 for i in range(N)], pa.float64()),
        "region": pa.array([["north", "south"][i % 2] for i in range(N)]).dictionary_encode(),
        "time": pa.array([start + dt.timedelta(hours=i) for i in range(N)], pa.timestamp("us")),
        "day": pa.array([(start + dt.timedelta(days=i)).date() for i in range(N)], pa.date32()),
        "price": pa.array([Decimal(i) / 4 for i in range(N)], pa.decimal128(10, 2)),
        "ok": pa.array([i % 3 == 0 for i in range(N)]),
    }
)
for codec in ("lz4", "zstd", "uncompressed"):
    feather.write_feather(table, HERE / f"table-{codec}.arrow", compression=codec, chunksize=120)
for codec in ("snappy", "gzip", "zstd", "lz4", "brotli"):
    pq.write_table(table, HERE / f"table-{codec}.parquet", compression=codec, row_group_size=120)
