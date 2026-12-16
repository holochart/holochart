<script setup lang="ts">
import { computed, ref } from 'vue';
import { THEMES, THEME_NAMES, type ThemeName } from '@mk7s/holochart-themes';
import ThemeMatrix from './ThemeMatrix.vue';

const light = ref<ThemeName>('editorial');
const dark = ref<ThemeName>('editorial-dark');
const pairs = [
  ['Editorial', 'editorial', 'editorial-dark'],
  ['Print', 'print', 'print-dark'],
  ['Slide', 'slide', 'slide-dark'],
  ['Terminal', 'terminal', 'terminal-dark'],
  ['Color vision', 'color-vision', 'color-vision-dark'],
  ['High contrast', 'high-contrast', 'high-contrast-dark'],
  ['Plotly', 'plotly_white', 'plotly_dark'],
] as const;
const variants = computed(() =>
  [light.value, dark.value].map((name) => ({ name, template: THEMES[name] })),
);
</script>

<template>
  <div class="theme-controls" aria-label="Compare a theme pair">
    <button
      v-for="[label, l, d] in pairs"
      :key="label"
      type="button"
      :aria-pressed="light === l && dark === d"
      @click="
        light = l;
        dark = d;
      "
    >
      {{ label }}
    </button>
  </div>
  <div class="theme-controls">
    <label
      >Left theme
      <select v-model="light">
        <option v-for="name in THEME_NAMES" :key="name" :value="name">{{ name }}</option>
      </select></label
    >
    <label
      >Right theme
      <select v-model="dark">
        <option v-for="name in THEME_NAMES" :key="name" :value="name">{{ name }}</option>
      </select></label
    >
  </div>
  <ThemeMatrix :variants="variants" />
</template>

<style scoped>
.theme-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 0.75rem;
  margin: 0.8rem 0;
}
.theme-controls :is(button, select) {
  color: var(--vp-c-text-1);
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  border-radius: 4px;
  padding: 0.3rem 0.55rem;
}
.theme-controls button[aria-pressed='true'] {
  border-color: var(--vp-c-brand-1);
}
</style>
