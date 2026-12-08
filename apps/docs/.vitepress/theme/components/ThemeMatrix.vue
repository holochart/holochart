<script setup lang="ts">
import { themeContrast } from '@mk7s/holochart-themes';
import type { Template } from '@mk7s/holochart-core';
import { themeSamples } from '../theme-samples.ts';
import ThemeSample from './ThemeSample.vue';

defineProps<{ variants: { name: string; template: Template }[] }>();

const displayRatio = (ratio?: number) =>
  ratio === undefined ? 'Not specified' : `${ratio.toFixed(2)}:1`;
</script>

<template>
  <section class="theme-variants" aria-label="Themes side by side">
    <section v-for="(variant, index) in variants" :key="index" :aria-label="variant.name">
      <h2>{{ variant.name }}</h2>
      <p class="contrast-summary">
        Text {{ displayRatio(themeContrast(variant.template).text) }} · Weakest data color
        {{ displayRatio(themeContrast(variant.template).marks) }}
      </p>
      <figure v-for="sample in themeSamples" :key="sample.label">
        <figcaption>{{ sample.label }}</figcaption>
        <ThemeSample :data="sample.data" :template="variant.template" :label="sample.label" />
      </figure>
    </section>
  </section>
</template>

<style scoped>
.theme-variants {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
}
.theme-variants h2 {
  margin-top: 1em;
}
.contrast-summary {
  font-size: 0.85rem;
}
figure {
  margin: 1rem 0;
  min-width: 0;
}
figcaption {
  font-size: 0.88rem;
  font-weight: 600;
}
@media (max-width: 620px) {
  .theme-variants {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
