---
title: Brand theme builder
description: Generate a light and dark chart theme from your brand colors.
status: complete
---

<script setup>
import ThemeBuilder from '../../.vitepress/theme/components/ThemeBuilder.vue';
</script>

# Brand theme builder

Start with one to three colors and a background. The builder keeps your background on its
matching light or dark variant and derives the other one. It adjusts categorical colors so they
have at least 3:1 contrast against the plot without discarding your brand colors from the palette.

A TTF, OTF, or WOFF font URL is optional. **Load font here** makes a request to that host for this page only.
The URL appears in JavaScript and CSS exports, not in shared links. A private theme link contains the selected
template but no figure or data.

<ThemeBuilder />

[Compare the built-in themes](/themes/)
