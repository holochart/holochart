---
title: Beyond Plotly
description: The chart types Holochart draws that plotly.js has no trace for, why Plotly users ask for them, and what they do instead today.
status: complete
---

<script setup>
import BeyondPlotly from '../../.vitepress/theme/components/BeyondPlotly.vue';
</script>

# Beyond Plotly

Holochart reads Plotly figures, and it also has five trace types that plotly.js does not:
`bar3d`, `chord`, `graph`, `graph3d` and `decisiontree`. Each answers a question Plotly users ask
often enough to have a well-known workaround. Each section below says what that workaround is,
links to the chart's guide, and shows a few gallery examples. The
[gallery page](/gallery/beyond-plotly/) shows more.

::: info A figure that uses one of these renders only in Holochart
Their attributes follow Plotly's conventions (`marker`, `hovertemplate`, colorscales, `customdata`),
and the rest of the figure is unchanged, but plotly.js does not know these trace types and cannot
draw them. See [Plotly compatibility](/reference/plotly-compat).
:::

<BeyondPlotly :count="2" context="/charts/beyond-plotly/" />
