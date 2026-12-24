<script setup lang="ts">
/**
 * Marks a page (`since` in frontmatter) or a section (`<Since version="…" />` under its heading)
 * whose feature the published version lacks. `inline` marks one attribute or row in running text.
 * Shows nothing once that version is published.
 */
import { computed } from 'vue';
import { publishedVersion, sinceLabel } from '../../release-state.ts';

const props = defineProps<{ version: string; inline?: boolean }>();
const published = publishedVersion();
const label = computed(() => sinceLabel(props.version));
</script>

<template>
  <small v-if="label && inline" class="hc-since-inline"
    >(ships in {{ version }}<template v-if="published">, not in {{ published }}</template
    >)</small
  >
  <p v-else-if="label" class="hc-since">
    {{ label }}
  </p>
</template>

<style>
.hc-since {
  margin: 8px 0 16px;
  color: var(--vp-c-warning-1);
  font-size: 14px;
  line-height: 22px;
}
.hc-since-inline {
  color: var(--vp-c-warning-1);
  font-size: 0.875em;
}
</style>
