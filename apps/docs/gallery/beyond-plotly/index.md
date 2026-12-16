---
title: Beyond Plotly
description: The five chart types Holochart draws that plotly.js has no trace for, with examples of each.
status: complete
layout: page
---

<script setup>
import { withBase } from 'vitepress';
import BeyondPlotly from '../../.vitepress/theme/components/BeyondPlotly.vue';
</script>

<main class="hc-gallery-directory hc-gallery hc-beyond-plotly-page">
<nav class="hc-breadcrumbs" aria-label="Breadcrumb">
<ol>
<li><a :href="withBase('/')">Home</a></li>
<li><a :href="withBase('/gallery/')">Gallery</a></li>
<li><span aria-current="page">Beyond Plotly</span></li>
</ol>
</nav>
<header class="hc-gallery-header">
<p class="hc-gallery-eyebrow">Gallery</p>
<h1 class="hc-gallery-title">Beyond Plotly</h1>
<p class="hc-gallery-lede">
Five chart types that plotly.js has no trace for. They sit in different chart families, so they
are gathered here. Each takes Plotly-style attributes, but a figure that uses one renders only in
Holochart.
</p>
<p class="hc-directory-actions">
<a :href="withBase('/charts/beyond-plotly/')">Read the guide →</a><a :href="withBase('/reference/plotly-compat')">Plotly compatibility →</a>
</p>
</header>
<BeyondPlotly :count="4" />
</main>
