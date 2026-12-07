---
title: Millions of points from pandas or Polars
description: How the Python bridge sends large columns, and a timed 10M-row Polars notebook next to the same notebook with plotly.py.
status: complete
---

# Millions of points from pandas or Polars

The bridge sends numeric columns as binary buffers: a NumPy array, a pandas or Polars Series or an
Arrow array reaches the browser as its raw bytes and is decoded straight into a typed array. There
is no JSON number and no base64 on the way, so a 10M-point column is 80 MB of float64, sent once.

<InstallStatus ecosystem="python" />

```python
import polars as pl
from holochart import HolochartWidget

table = df.to_arrow()  # Polars hands its columns to Arrow without copying
chart = HolochartWidget(
    {"data": [{"type": "scatter", "mode": "markers", "x": table["x"], "y": table["y"],
               "marker": {"size": 1}}]}
)
chart
```

Plotly Figures work the same way: `HolochartWidget(fig)` and the `"holochart"` renderer send the
figure's NumPy arrays as buffers. What converts, and what stays JSON, is listed in the
[API reference](/python/api#holochartwidget).

## A 10M-row notebook, timed against plotly.py

Two notebooks build the same 10M-point scatter from a Polars DataFrame. One draws it with
Holochart, the other with plotly.py's WebGL `Scattergl`. Each records the Python time (making the
data and the figure, and the display call) and the time from the display call to the first drawn
frame in the browser.

- [`polars-10m-holochart.ipynb`](https://github.com/holochart/holochart/blob/main/examples/notebooks/benchmarks/polars-10m-holochart.ipynb)
- [`polars-10m-plotly.ipynb`](https://github.com/holochart/holochart/blob/main/examples/notebooks/benchmarks/polars-10m-plotly.ipynb)

Open them in JupyterLab and run all cells; once the chart shows, run the last cell again to read
the draw time. plotly.py sends the figure as one output message larger than Jupyter's default
IOPub data limit, so start Jupyter with `--ServerApp.iopub_data_rate_limit=1e12` for both.

To run both in a real JupyterLab with Chrome's GPU and collect the numbers:

```sh
node examples/notebooks/benchmarks/run.mjs --python /path/to/venv/bin/python --out polars-10m.json
```

The environment needs `holochart-py`, `plotly`, `polars`, `pyarrow`, `numpy` and `jupyterlab`.
`--points 1000000` runs a smaller size; `BENCH_CHANNEL` and `BENCH_ANGLE` pick the browser and GPU
backend as for [`pnpm bench:compare`](/guides/performance). Results are measured on your machine;
this page does not quote them until they come from an idle machine.
