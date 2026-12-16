---
title: Shared chart
description: View or download a Holochart chart shared in a private link.
layout: page
status: complete
head:
  - [meta, { property: 'og:type', content: website }]
  - [meta, { property: 'og:title', content: 'Shared Holochart' }]
  - [
      meta,
      {
        property: 'og:description',
        content: 'Open this private link to see the chart. The figure is not uploaded.',
      },
    ]
  - [meta, { name: 'twitter:card', content: summary }]
  - [meta, { name: 'twitter:title', content: 'Shared Holochart' }]
  - [meta, { name: 'twitter:description', content: 'Open the private link to see the chart.' }]
---

<script setup>
import SharedViewer from '../.vitepress/theme/components/SharedViewer.vue';
</script>

<SharedViewer />
