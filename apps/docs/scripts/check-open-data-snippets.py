"""Execute the generated Open Data Python snippets and inspect their displayed figures."""

import argparse
import base64
import json
from pathlib import Path

import nbformat
import numpy as np
from nbclient import NotebookClient

VIEW_MIME = "application/vnd.jupyter.widget-view+json"
STATE_MIME = "application/vnd.jupyter.widget-state+json"


def trace_value(widget, field):
    value = widget["state"]["figure"]["data"][0][field]
    if isinstance(value, dict) and "dtype" in value:
        path = ["figure", "data", 0, field, "bdata"]
        buffer = next(buffer for buffer in widget["buffers"] if buffer["path"] == path)
        return np.frombuffer(base64.b64decode(buffer["data"]), dtype="<" + value["dtype"]).tolist()
    return value


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cases", type=Path)
    parser.add_argument("--kernel", required=True)
    args = parser.parse_args()

    cases = json.loads(args.cases.read_text(encoding="utf-8"))
    notebook = nbformat.v4.new_notebook(
        cells=[nbformat.v4.new_code_cell(case["python"]) for case in cases]
    )
    NotebookClient(notebook, kernel_name=args.kernel, timeout=90).execute()
    widgets = notebook.metadata["widgets"][STATE_MIME]["state"]

    for case, cell in zip(cases, notebook.cells, strict=True):
        name = case["name"]
        views = [
            output["data"][VIEW_MIME]["model_id"]
            for output in cell.outputs
            if VIEW_MIME in output.get("data", {})
        ]
        assert len(views) == 1, f"{name}: expected one displayed widget, got {len(views)}"
        widget = widgets[views[0]]
        for field, expected in case["trace"].items():
            actual = trace_value(widget, field)
            assert actual == expected, f"{name} {field}: expected {expected!r}, got {actual!r}"
        if case.get("density"):
            assert trace_value(widget, "marker")["aggregate"] == "density", name
        print(f"{name}: displayed the expected widget trace", flush=True)


if __name__ == "__main__":
    main()
