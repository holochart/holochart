"""Check an installed holochart-py from outside the repository (CI and the release job).

    python smoke_installed.py [expected-version]

Run it from a directory other than the repository, so the installed wheel is imported.
"""

import subprocess
import sys
from pathlib import Path

expected = sys.argv[1] if len(sys.argv) > 1 else None

# 1. Plotly users who never import holochart: the renderer is registered when plotly.io loads,
#    without loading anywidget until a chart is shown.
subprocess.run(
    [
        sys.executable,
        "-c",
        "import sys, plotly.io as pio, plotly.graph_objects as go\n"
        "assert 'anywidget' not in sys.modules, 'the hook loaded anywidget early'\n"
        "pio.renderers.default = 'holochart'\n"
        "bundle = go.Figure(go.Bar(y=[1, 2]))._repr_mimebundle_()\n"
        "assert 'application/vnd.jupyter.widget-view+json' in bundle, bundle.keys()\n",
    ],
    check=True,
)

import numpy as np  # noqa: E402
import plotly.graph_objects as go  # noqa: E402

import holochart  # noqa: E402

assert "site-packages" in Path(holochart.__file__).resolve().parts, (
    f"imported {holochart.__file__}, not the installed wheel"
)
assert (Path(holochart.__file__).parent / "py.typed").is_file(), "wheel is missing py.typed"
if expected:
    assert holochart.__version__ == expected, (holochart.__version__, expected)

# 2. The widget: the bundle and fonts are inlined, NumPy columns are binary.
widget = holochart.HolochartWidget(go.Figure(go.Scattergl(x=np.arange(1000.0), y=np.ones(1000))))
state = widget.get_state()
assert "createWidget" in state["_esm"] and "data:font/otf;base64," in state["_esm"]
assert isinstance(widget.figure["data"][0]["x"]["bdata"], memoryview)
widget.close()

# 3. The report and the app components' files.
report = holochart.report(go.Figure(go.Bar(y=[1])))
assert report.issue_url().startswith("https://github.com/holochart/holochart/issues/new?")
report.close()
static = Path(holochart.__file__).parent / "static"
addons = ("stats", "sci", "carpet", "hier", "finance", "3d", "geo", "map")
for name in ("widget.js", "index.html", "dash.js", *(f"addon-{addon}.js" for addon in addons)):
    assert (static / name).is_file(), name
print(f"holochart-py {holochart.__version__} (npm {holochart.npm_version}) OK")
