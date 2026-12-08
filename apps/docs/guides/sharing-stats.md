---
title: Sharing activity
description: Daily totals for Holochart sharing, without cookies or visitor identifiers.
status: draft
---

<script setup>
import SharingStats from '../.vitepress/theme/components/SharingStats.vue';
</script>

# Sharing activity

These are UTC request counts, not unique people. Bots can count, and a request made before
an embed finishes drawing counts as a load. Copying a private link sends nothing unless
you opt into the count. The opt-in request contains no link, figure, cookie or visitor ID.

<SharingStats />
