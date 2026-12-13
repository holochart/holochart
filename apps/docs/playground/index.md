---
title: Playground
description: Edit Holochart JSON or import Plotly JSON, preview the figure, and make a private link.
layout: page
status: draft
---

<script setup>
import SharedViewer from '../.vitepress/theme/components/SharedViewer.vue';
</script>

<SharedViewer playground />

For a Plotly figure, select **Plotly JSON**, paste the figure, and choose **Run figure**. Compare
the original Plotly chart with the converted Holochart. The original preview loads inline data
and images. Charts that depend on remote tiles or images may appear incomplete.
The import report lists renamed trace types and any input Holochart drops or adjusts.
Expand **Validation before conversion** to see the validator's diagnostics for the input.

Starting with a data file or spreadsheet cells? [Open data](/open/) suggests charts without
requiring a figure specification.
