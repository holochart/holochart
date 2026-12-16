---
title: Playground
description: Edit Holochart figures in JSON or JavaScript, import Plotly JSON, and share the preview.
layout: page
status: complete
---

<script setup>
import SharedViewer from '../.vitepress/theme/components/SharedViewer.vue';
</script>

<SharedViewer playground />

Choose **Sample data** and select **Load sample** to open a figure in the JSON editor and preview.
The flower measurements, closing prices, and distributions use generated data you can edit and
share.

On a [gallery example](/gallery/), choose **Open in playground** to edit the live figure here.
Use **Open in StackBlitz** next to the complete JavaScript source to open that example as a Vite
project on StackBlitz.

Choose **JavaScript** to compute a figure from inline data. Use `export default` to return a figure
with a `data` array, then select **Run figure**. The script runs in an isolated worker with network
access disabled. A private link opens the resulting figure in the JSON editor.
Wrap your figure in `defineFigure(...)` for suggestions and type diagnostics. Press
<kbd>Ctrl</kbd>+<kbd>Space</kbd> to request suggestions while editing.

For a Plotly figure, select **Plotly JSON**, paste the figure, and choose **Run figure**. Compare
the original Plotly chart with the converted Holochart. The original preview loads inline data
and images. Charts that depend on remote tiles or images may appear incomplete.
The import report lists renamed trace types and any input Holochart drops or adjusts.
Expand **Validation before conversion** to see the validator's diagnostics for the input.

Starting with a data file or spreadsheet cells? [Open data](/open/) suggests charts without
requiring a figure specification.
