<script setup lang="ts">
import { ref } from 'vue';
import type { SlideLook } from '../slide-clipboard.ts';

defineProps<{ disabled?: boolean }>();
const look = defineModel<SlideLook>({ required: true });
const dialog = ref<HTMLDialogElement>();
const preset = ref<SlideLook['preset'] | ''>('');
const projection = ref<SlideLook['projection']>('standard');

function open() {
  preset.value = look.value.preset ?? '';
  projection.value = look.value.projection ?? 'standard';
  dialog.value?.showModal();
}

function apply() {
  look.value = preset.value ? { preset: preset.value, projection: projection.value } : {};
  dialog.value?.close();
}
</script>

<template>
  <button type="button" :disabled="disabled" @click="open">Export options</button>
  <dialog ref="dialog" aria-label="Export options" class="export-options">
    <h2>Export options</h2>
    <p>The slide presets pair the light slide theme with presentation lighting.</p>
    <label>
      Export preset
      <select v-model="preset">
        <option value="">Current chart</option>
        <option value="slide-16:9">Slides 16:9 (1920 × 1080)</option>
        <option value="slide-4:3">Slides 4:3 (1440 × 1080)</option>
      </select>
    </label>
    <label>
      Projection text
      <select v-model="projection" :disabled="!preset">
        <option value="standard">Standard (24 px)</option>
        <option value="large">Large (32 px)</option>
      </select>
    </label>
    <p>
      Current chart keeps the size and look for PNG and SVG downloads. PowerPoint defaults to a 16:9
      slide. The live chart won't change.
    </p>
    <form method="dialog">
      <button type="submit">Cancel</button>
      <button type="button" @click="apply">Use export settings</button>
    </form>
  </dialog>
</template>

<style scoped>
.export-options {
  margin: auto;
  max-width: min(90vw, 32rem);
  padding: 1.5rem;
  border: 1px solid var(--vp-c-divider);
  border-radius: 0.5rem;
  color: var(--vp-c-text-1);
  background: var(--vp-c-bg);
}
.export-options label {
  display: block;
  margin-block: 0.75rem;
}
.export-options select {
  margin-inline-start: 0.5rem;
  padding: 0.25rem;
  border: 1px solid var(--vp-c-divider);
}
.export-options form {
  display: flex;
  gap: 0.5rem;
}
</style>
