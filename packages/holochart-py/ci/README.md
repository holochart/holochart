# Locked Python CI environments

These snapshots cover the Python 3.10, 3.12 and 3.14 bridge jobs, the notebook,
JupyterLite and app framework checks, and the PyPI build and wheel smoke test. The bridge lanes still test
Plotly 5, 6 and 7 with anywidget 0.9, 0.10 and 0.11 respectively. Runtime dependency ranges
for users are still declared in `pyproject.toml`.

Refresh the snapshots after changing the dependency inputs. Run this command from the
repository root with Python 3.11 or newer and `uv` installed.

```sh
python packages/holochart-py/ci/refresh-locks.py
```

Dependabot updates the other packages in these locks but ignores the ones pinned here
(the lanes' Plotly and anywidget, the verified notebook versions, the JupyterLite pins;
`.github/dependabot.yml`): change those in `refresh-locks.py` or
`examples/notebooks/requirements-verified.txt` and rerun the script.

Review the version and hash changes before committing. CI verifies the locks with
`pip --require-hashes` and only accepts wheels. It builds without isolation after installing
the locked Hatchling backend. Builds made outside CI still use the isolated backend by
default. `install-wheel.py` installs only the wheel built in the current job, without
fetching the package or its dependencies from an index.

Each bridge lane measures statement and branch coverage on the installed wheel. The
coverage floor is in `packages/holochart-py/pyproject.toml`, and the job summary shows
the measured coverage for that Python version. Optional application integrations are
included in the measurement even when their dependencies are absent from a bridge lane.

## App frameworks

`apps/` has one small app each for Streamlit, Dash, marimo and Panel, with the versions in
`apps.txt`. `apps/check.mjs` starts them, clicks a point, selects two, reads what Python printed, and
checks that the chart has the page's background: a Streamlit theme, Bootstrap variables that switch
to dark in Dash, and the dark themes of marimo and Panel. To run it on this checkout:

```sh
python -m venv /tmp/apps && /tmp/apps/bin/pip install -r packages/holochart-py/ci/apps.txt
python packages/holochart-py/build_assets.py
HOLOCHART_APPS_PYTHON=/tmp/apps/bin/python PYTHONPATH=$PWD/packages/holochart-py/src \
  node packages/holochart-py/ci/apps/check.mjs
```
