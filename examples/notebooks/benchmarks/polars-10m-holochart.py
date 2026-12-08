# %% [markdown]
# # 10 million rows from Polars, drawn by Holochart
# The same notebook as `polars-10m-plotly.ipynb`, except the chart is drawn by Holochart. Both
# build one scatter of 10M points from a Polars DataFrame and time two things: Python (making
# the data and the figure) and the browser (from the display call to the first drawn frame).
# Run all cells, wait for the chart, then run the last cell again if it says the chart is not
# drawn yet. Needs `holochart-py`, `polars`, `pyarrow` and `numpy`.

# %% Settings
N = 10_000_000
SEED = 7

# %% Make the data in Polars
import time

import numpy as np
import polars as pl

started = time.perf_counter()
rng = np.random.default_rng(SEED)
angle = rng.uniform(0, 2 * np.pi, N)
radius = np.sqrt(rng.uniform(0, 1, N)) * (1 + 0.25 * np.sin(5 * angle))
df = pl.DataFrame({"x": radius * np.cos(angle), "y": radius * np.sin(angle), "group": rng.integers(0, 4, N)})
data_seconds = time.perf_counter() - started
print(f"{df.height:,} rows in {data_seconds:.2f} s")

# %% Columns through Arrow
# Polars hands its columns to Arrow without copying; Holochart sends them to the browser as binary
# buffers (never JSON numbers), and the browser decodes them straight into typed arrays.
started = time.perf_counter()
table = df.to_arrow()
figure = {
    "data": [
        {
            "type": "scatter",
            "mode": "markers",
            "x": table["x"],
            "y": table["y"],
            "marker": {"size": 1, "color": table["group"], "colorscale": "Viridis", "opacity": 0.5},
        }
    ],
    "layout": {"title": {"text": f"{N:,} points from Polars"}, "height": 600},
}
figure_seconds = time.perf_counter() - started

# %% Draw it
from holochart import HolochartWidget

shown_at = time.time()
chart = HolochartWidget(figure)
display(chart)
send_seconds = time.time() - shown_at

# %% Timing
import json
import platform

import holochart

drawn = chart.render_info.get("drawn_at")
result = {
    "library": "holochart",
    "version": holochart.__version__,
    "points": N,
    "python": platform.python_version(),
    "data_s": round(data_seconds, 3),
    "figure_s": round(figure_seconds, 3),
    "send_s": round(send_seconds, 3),
    "first_draw_s": None if drawn is None else round(drawn / 1000 - shown_at, 3),
    "browser_decode_and_draw_ms": chart.render_info.get("ms"),
}
if drawn is None:
    print("The chart is not drawn yet: run this cell again once it shows.")
print("RESULT " + json.dumps(result))
