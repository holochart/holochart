---
title: Sharing activity
description: Daily totals for Holochart sharing, without cookies or visitor identifiers.
status: complete
---

<script setup>
import SharingStats from '../.vitepress/theme/components/SharingStats.vue';
</script>

# Sharing activity

This page shows the daily totals of a [sharing service](/guides/sharing#publish-through-your-service).
Holochart doesn't run a public one, so on mk7s.dev there are no totals to show. On a docs site with
the sharing server behind it, the chart below fills in.

These are UTC request counts, not unique people. Bots can count, and a request made before
an embed finishes drawing counts as a load. Copying a private link sends nothing unless
you opt into the count. The opt-in request contains no link, figure, cookie or visitor ID.

<SharingStats />
