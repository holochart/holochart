"""Write the benchmark notebooks (.ipynb, no outputs) from their percent-cell .py sources.

    python3 examples/notebooks/benchmarks/build.py [--check]

They are not learning notebooks (no manifest entry; CI does not execute 10M-row notebooks).
`run.mjs` executes both in a real JupyterLab and prints their timings.
"""

import argparse
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from generate import cells  # noqa: E402

NOTEBOOKS = ["polars-10m-holochart", "polars-10m-plotly"]


def notebook(name: str) -> str:
    source = (HERE / f"{name}.py").read_text()
    data = {
        "nbformat": 4,
        "nbformat_minor": 4,
        "metadata": {
            "kernelspec": {"display_name": "Python (Holochart)", "language": "python", "name": "holochart"},
            "language_info": {"name": "python"},
            "holochart": {"canonical_source": f"examples/notebooks/benchmarks/{name}.py"},
        },
        "cells": cells(source),
    }
    return json.dumps(data, indent=2, ensure_ascii=False) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    check = parser.parse_args().check
    stale = []
    for name in NOTEBOOKS:
        path = HERE / f"{name}.ipynb"
        text = notebook(name)
        if check:
            if not path.exists() or path.read_text() != text:
                stale.append(str(path))
        else:
            path.write_text(text)
    if stale:
        raise SystemExit("Stale benchmark notebooks:\n" + "\n".join(stale))
    print(f"{'Verified' if check else 'Wrote'} {len(NOTEBOOKS)} benchmark notebooks.")


if __name__ == "__main__":
    main()
