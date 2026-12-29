import sys

from dash import Dash, Input, Output, html
from figure import FIGURE, clicked, selected
from holochart.dash import Holochart

# assets/bootstrap-colors.css sets the page's Bootstrap color variables, light and dark.
app = Dash()
app.layout = html.Div(
    [
        Holochart(id="chart", figure=FIGURE, height=400),
        html.Div(id="clicked"),
        html.Div(id="selected"),
    ]
)


@app.callback(Output("clicked", "children"), Input("chart", "clickData"))
def show_click(click):
    return clicked(click)


@app.callback(Output("selected", "children"), Input("chart", "selectedPoints"))
def show_selection(points):
    return selected(points)


if __name__ == "__main__":
    app.run(port=int(sys.argv[1]))
