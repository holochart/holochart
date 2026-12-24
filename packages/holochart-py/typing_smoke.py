"""Type-check against the installed wheel, not the source tree. Do not execute this file."""

from typing import assert_type

from holochart import HolochartReport, HolochartWidget, report, share, to_html, to_image, to_pptx


def chart_types() -> None:
    figure = {"data": [{"type": "scatter", "y": [1, 2]}]}
    chart = HolochartWidget(figure)
    assert_type(chart, HolochartWidget)
    assert_type(report(figure), HolochartReport)
    assert_type(to_image(figure), bytes)
    assert_type(to_pptx([figure]), bytes)
    assert_type(share(figure, publish=True).delete_token, str | None)
    assert_type(chart.share(publish=True).delete_token, str | None)
    to_image(42)  # type: ignore[arg-type]  # The installed annotation must reject non-figures.
    assert_type(to_html(figure, include_js="cdn"), str)
