# /// script
# [tool.marimo.display]
# theme = "dark"
# ///
import marimo

app = marimo.App()


@app.cell
def _():
    import marimo as mo
    from figure import FIGURE, clicked, selected
    from holochart import HolochartWidget

    return FIGURE, HolochartWidget, clicked, mo, selected


@app.cell
def _(FIGURE, HolochartWidget, mo):
    chart = mo.ui.anywidget(HolochartWidget(FIGURE, height=400))
    chart
    return (chart,)


@app.cell
def _(chart, clicked, mo, selected):
    mo.vstack(
        [
            mo.plain_text(clicked(chart.value["click_data"])),
            mo.plain_text(selected(chart.widget.selected_points)),
        ]
    )
    return


if __name__ == "__main__":
    app.run()
