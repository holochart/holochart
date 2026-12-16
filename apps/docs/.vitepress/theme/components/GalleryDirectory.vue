<script setup lang="ts">
import '../gallery.css';
import '../gallery-directory.css';
import { withBase } from 'vitepress';
import { onMounted, ref } from 'vue';
import { chartFamilies } from '../../../../../examples/_lib/families.ts';
import { data } from '../data/gallery.data.ts';
import { curatedExamples, familyRoute } from '../gallery-state.ts';
import GalleryCard from './GalleryCard.vue';
import cookbookRecipes from '../../../cookbook/catalog.json';

const ready = ref(false);
onMounted(() => {
  ready.value = true;
});
const collections = [
  {
    kind: 'recipe',
    label: 'Recipes',
    description: 'Task-oriented patterns: bands, rankings, comparisons and updates.',
    link: '/cookbook/',
  },
  { kind: 'theme', label: 'Themes & styling', description: 'Colors, materials and chart looks.' },
  {
    kind: 'interaction',
    label: 'Interaction & animation',
    description: 'Controls, selections, transitions and live updates.',
  },
  {
    kind: 'layout',
    label: 'Layout & axes',
    description: 'Subplots, scene arrangements, legends and annotations.',
  },
  {
    kind: 'accessibility',
    label: 'Accessibility',
    description: 'Readable output, keyboard access and alternate descriptions.',
  },
];
const demos = data.examples.filter((e) => e.contentKind === 'demo');
const selectedDemos = [...new Map(demos.map((e) => [e.id.split('/')[1], e])).values()].slice(0, 4);
function count(id: string): number {
  return data.examples.filter((e) => e.primaryFamily === id || e.secondaryFamilies.includes(id))
    .length;
}
// Keep no-JavaScript markup opaque: browsers parse noscript children as raw text when scripting is enabled.
const noScriptHelp =
  '<p class="hc-state">JavaScript is disabled. You can browse chart families and open example details or download source files. Enable JavaScript to filter results and run live previews.</p>';
</script>

<template>
  <main class="hc-gallery-directory hc-gallery" :data-ready="ready" :data-gallery-ready="ready">
    <noscript v-html="noScriptHelp" />
    <nav class="hc-breadcrumbs" aria-label="Breadcrumb">
      <ol>
        <li><a :href="withBase('/')">Home</a></li>
        <li><span aria-current="page">Gallery</span></li>
      </ol>
    </nav>
    <header class="hc-gallery-header">
      <p class="hc-gallery-eyebrow">Gallery</p>
      <h1 class="hc-gallery-title">Find a chart by what it shows</h1>
      <p class="hc-gallery-lede">
        Explore eleven chart families, from a first bar chart to spatial fields. Each family has a
        short starter set and its full collection.
      </p>
      <p class="hc-directory-actions">
        <a :href="withBase('/gallery/all/')">Search all {{ data.examples.length }} examples →</a
        ><a :href="withBase('/gallery/beyond-plotly/')">Beyond Plotly →</a
        ><a :href="withBase('/python/')">Python & Jupyter starts →</a>
      </p>
    </header>
    <nav class="hc-family-jump" aria-label="Jump to a chart family">
      <a v-for="family in chartFamilies" :key="family.id" :href="`#family-${family.id}`">{{
        family.label
      }}</a>
    </nav>
    <div class="hc-family-directory-grid">
      <section
        v-for="family in chartFamilies"
        :id="`family-${family.id}`"
        :key="family.id"
        class="hc-family-preview"
      >
        <header class="hc-section-heading">
          <div>
            <h2>
              <a :href="withBase(familyRoute(family.id))">{{ family.label }}</a>
            </h2>
            <p>{{ family.description }}</p>
          </div>
          <a :href="withBase(familyRoute(family.id))">See all {{ count(family.id) }} →</a>
        </header>
        <div class="hc-family-preview-grid">
          <GalleryCard
            v-for="entry in curatedExamples(data.examples, family.id, 4)"
            :key="entry.id"
            :entry="entry"
            :context="familyRoute(family.id)"
          />
        </div>
        <p class="hc-family-subtypes">
          <a
            v-for="type in family.chartTypes"
            :key="type.id"
            :href="withBase(`${familyRoute(family.id)}?subtype=${type.id}`)"
            >{{ type.label }}</a
          >
        </p>
      </section>
    </div>
    <section class="hc-family-preview">
      <header class="hc-section-heading">
        <div>
          <h2>Recipes and feature collections</h2>
          <p>Browse a charting task or technique independently of chart families.</p>
        </div>
      </header>
      <div class="hc-card-grid">
        <a
          v-for="collection in collections"
          :key="collection.kind"
          :href="withBase(collection.link ?? `/gallery/all/?kind=${collection.kind}`)"
          class="hc-card"
          ><h3>{{ collection.label }}</h3>
          <p>{{ collection.description }}</p>
          <span v-if="collection.kind === 'recipe'">{{ cookbookRecipes.length }} recipes →</span>
          <span v-else
            >{{ data.examples.filter((e) => e.contentKind === collection.kind).length }} examples
            →</span
          >
        </a>
      </div>
    </section>
    <section class="hc-family-preview">
      <header class="hc-section-heading">
        <div>
          <h2>Complete demos</h2>
          <p>Applications and reports combine several chart types and interactions.</p>
        </div>
        <a :href="withBase('/gallery/all/?kind=demo')">See all {{ demos.length }} →</a>
      </header>
      <div class="hc-family-preview-grid hc-demo-preview-grid">
        <GalleryCard
          v-for="entry in selectedDemos"
          :key="entry.id"
          :entry="entry"
          context="/gallery/all/?kind=demo"
        />
      </div>
      <p><a :href="withBase('/demos/')">Read the application walkthroughs →</a></p>
    </section>
  </main>
</template>
