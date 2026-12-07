# %% [markdown]
# # 10 million rows from Polars, drawn by plotly.py
# The same notebook as `polars-10m-holochart.ipynb`, except the chart is drawn by plotly.py
# (`go.Scattergl`, its WebGL trace, through its "notebook" renderer). Both build one scatter of 10M points from a Polars DataFrame
# and time two things: Python (making the data and the figure) and the browser (from the display
# call to the first drawn frame). Run all cells, wait for the chart, then run the last cell again
# if it says the chart is not drawn yet. Needs `plotly`, `polars`, `numpy` and `anywidget` (for
# the small timer below). Jupyter may refuse this much output: start it with
# `--ServerApp.iopub_data_rate_limit=1e10` if it reports "IOPub data rate exceeded".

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

# %% The figure
import plotly.graph_objects as go

started = time.perf_counter()
fig = go.Figure(
    go.Scattergl(
        x=df["x"].to_numpy(),
        y=df["y"].to_numpy(),
        mode="markers",
        marker={"size": 1, "color": df["group"].to_numpy(), "colorscale": "Viridis", "opacity": 0.5},
    )
)
fig.update_layout(title=f"{N:,} points from Polars", height=600)
figure_seconds = time.perf_counter() - started

# %% A timer for the browser side
# plotly.py's output reports nothing back to Python. Its "notebook" renderer runs `post_script`
# right after `Plotly.newPlot` resolves (the chart is drawn), so that stamps the time on the page,
# and this small widget reads the stamp and sends it to Python, whenever its own view loads.
import anywidget
import traitlets


class DrawTimer(anywidget.AnyWidget):
    _esm = """
    export default {
      render({ model, el }) {
        el.textContent = 'Waiting for the Plotly chart…';
        const timer = setInterval(() => {
          const drawnAt = window[model.get('key')];
          if (drawnAt === undefined) return;
          clearInterval(timer);
          model.set('drawn_at', drawnAt);
          model.save_changes();
          el.textContent = 'Plotly chart drawn.';
        }, 20);
        return () => clearInterval(timer);
      },
    };
    """
    key = traitlets.Unicode().tag(sync=True)
    drawn_at = traitlets.Float(None, allow_none=True).tag(sync=True)


# %% Draw it
shown_at = time.time()
key = f"holochartBench{int(shown_at * 1000)}"
fig.show(renderer="notebook", post_script=f"window['{key}'] = Date.now();")
send_seconds = time.time() - shown_at
timer = DrawTimer(key=key)
display(timer)

# %% Timing
import json
import platform

import plotly

drawn = timer.drawn_at
result = {
    "library": "plotly.py",
    "version": plotly.__version__,
    "points": N,
    "python": platform.python_version(),
    "data_s": round(data_seconds, 3),
    "figure_s": round(figure_seconds, 3),
    "send_s": round(send_seconds, 3),
    "first_draw_s": None if drawn is None else round(drawn / 1000 - shown_at, 3),
}
if drawn is None:
    print("The chart is not drawn yet: run this cell again once it shows.")
print("RESULT " + json.dumps(result))
