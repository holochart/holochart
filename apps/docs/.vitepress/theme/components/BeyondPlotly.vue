<script setup lang="ts">
import '../gallery.css';
import '../gallery-directory.css';
import { withBase } from 'vitepress';
import { subtypeById } from '../../../../../examples/_lib/families.ts';
import { beyondPlotly } from '../beyond-plotly.ts';
import { data } from '../data/gallery.data.ts';
import { emptyFilters, filterExamples } from '../gallery-state.ts';
import GalleryCard from './GalleryCard.vue';

/** `count`: example cards per type (the gallery page shows more than the docs page). */
const props = withDefaults(defineProps<{ count?: number; context?: string }>(), {
  count: 3,
  context: '/gallery/beyond-plotly/',
});

const types = beyondPlotly.map((type) => {
  const subtype = subtypeById(type.id);
  const examples = filterExamples(data.examples, { ...emptyFilters(), subtype: type.id });
  return {
    ...type,
    label: subtype?.label ?? type.id,
    docs: subtype?.docs ?? '/charts/',
    total: examples.length,
    cards: examples.filter((e) => e.contentKind === 'chart').slice(0, props.count),
  };
});
</script>

<template>
  <div class="hc-gallery hc-beyond-plotly" :class="{ 'hc-beyond-plotly--compact': count <= 2 }">
    <nav class="hc-family-jump" aria-label="Jump to a chart type">
      <a v-for="type in types" :key="type.id" :href="`#beyond-${type.id}`">{{ type.label }}</a>
    </nav>
    <section
      v-for="type in types"
      :id="`beyond-${type.id}`"
      :key="type.id"
      class="hc-family-preview hc-beyond-type"
      :data-trace="type.id"
    >
      <header class="hc-section-heading">
        <div>
          <h2>
            <a :href="withBase(type.docs)">{{ type.label }}</a>
            <code class="hc-beyond-trace">type: '{{ type.id }}'</code>
          </h2>
          <p>{{ type.why }}</p>
          <p class="hc-beyond-workaround">
            <strong>In Plotly today:</strong> <span v-html="code(type.workaround)" />
          </p>
        </div>
        <a :href="withBase(`/gallery/all/?subtype=${type.id}`)">See all {{ type.total }} →</a>
      </header>
      <div class="hc-family-preview-grid">
        <GalleryCard
          v-for="entry in type.cards"
          :key="entry.id"
          :entry="entry"
          :context="context"
        />
      </div>
      <p class="hc-family-subtypes">
        <a :href="withBase(type.docs)">{{ type.label }} guide</a>
        <a :href="withBase(`/gallery/all/?subtype=${type.id}`)">All {{ type.label }} examples</a>
      </p>
    </section>
  </div>
</template>

<script lang="ts">
/** Inline code in the workaround sentences, from our own constant strings (no user input). */
function code(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
}
</script>

<style scoped>
.hc-beyond-plotly {
  margin-top: 1.5rem;
}
.hc-beyond-plotly h2 {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.6rem;
  border-top: 0;
  margin: 0;
  padding: 0;
}
.hc-beyond-trace {
  font-size: 0.8rem;
  font-weight: 500;
}
.hc-beyond-plotly--compact .hc-family-preview-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
@media (max-width: 420px) {
  .hc-beyond-plotly--compact .hc-family-preview-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
.hc-beyond-plotly :deep(.hc-gallery-card-link) {
  text-decoration: none;
}
.hc-beyond-workaround {
  color: var(--vp-c-text-2);
  font-size: 0.9rem;
}
</style>
