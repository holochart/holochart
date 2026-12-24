<script setup lang="ts">
/** Says when the facts of a page with a `reviewed:` date were last checked. */
import { computed } from 'vue';
import { useData } from 'vitepress';
import { reviewedDate } from '../../reviewed.ts';

const { frontmatter } = useData();
const day = computed(() => reviewedDate(frontmatter.value['reviewed']));
const label = computed(
  () =>
    day.value &&
    new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' }).format(
      new Date(`${day.value}T00:00:00Z`),
    ),
);
</script>

<template>
  <p v-if="day" class="hc-reviewed">
    Versions and measurements last checked <time :datetime="day">{{ label }}</time>
  </p>
</template>

<style scoped>
.hc-reviewed {
  margin: 0 0 12px;
  color: var(--vp-c-text-2);
  font-size: 13px;
  line-height: 20px;
}
</style>
