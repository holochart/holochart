import panel as pn
from figure import FIGURE, clicked, selected
from holochart.panel import HolochartPane

pn.extension(theme="dark")
chart = HolochartPane(FIGURE, height=400, sizing_mode="stretch_width")
pn.Column(
    chart,
    pn.pane.Str(pn.bind(clicked, chart.param.click_data)),
    pn.pane.Str(pn.bind(lambda _: selected(chart.selected_points), chart.param._selected_indices)),
).servable()
