"""The figure every test app draws: check.mjs finds its three points by these ranges and margins."""

FIGURE = {
    "data": [
        {
            "type": "scatter",
            "mode": "markers",
            "x": [1, 2, 3],
            "y": [1, 3, 2],
            "marker": {"size": 20, "color": "#ff8800"},
        }
    ],
    "layout": {
        "dragmode": "select",
        "margin": {"l": 60, "r": 40, "t": 60, "b": 60},
        "xaxis": {"range": [0, 4]},
        "yaxis": {"range": [0, 4]},
    },
}


def clicked(click_data):
    """`clicked 1` for a click on the second point."""
    return f"clicked {click_data['points'][0]['pointNumber']}" if click_data else "clicked nothing"


def selected(points):
    """`selected [0, 1]` for the indices of trace 0, whose key is an int or a string."""
    indices = {int(curve): list(map(int, values)) for curve, values in (points or {}).items()}
    return f"selected {sorted(indices.get(0, []))}"
