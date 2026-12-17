# Locked Python CI environments

These snapshots cover the Python 3.10, 3.12 and 3.14 bridge jobs, the notebook and
JupyterLite checks, and the PyPI build and wheel smoke test. The bridge lanes still test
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
