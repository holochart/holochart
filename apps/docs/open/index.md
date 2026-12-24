---
title: Open data
description: Turn a local CSV, spreadsheet range, JSON, Arrow or Parquet file into a chart and a shareable link in your browser.
layout: page
navbar: false
footer: false
status: complete
---

<script setup>
import { defineAsyncComponent } from 'vue';
const OpenData = defineAsyncComponent(() => import('../.vitepress/theme/open-data/OpenData.vue'));
</script>

<ClientOnly>
  <OpenData />
</ClientOnly>
