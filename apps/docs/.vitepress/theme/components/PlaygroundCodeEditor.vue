<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { createPlaygroundEditor } from '../playground-editor.ts';

const draft = defineModel<string>({ required: true });
const host = ref<HTMLElement>();
const fallback = ref<HTMLTextAreaElement>();
const ready = ref(false);
const unavailable = ref(false);
let instance: ReturnType<typeof createPlaygroundEditor> | undefined;

onMounted(async () => {
  try {
    const { createPlaygroundEditor } = await import('../playground-editor.ts');
    if (!host.value) return;
    const active = fallback.value;
    const moveFocus = active && document.activeElement === active;
    instance = createPlaygroundEditor(host.value, draft.value);
    instance.model.onDidChangeContent(() => {
      if (instance) draft.value = instance.model.getValue();
    });
    if (moveFocus) {
      instance.view.setPosition(instance.model.getPositionAt(active.selectionStart));
    }
    ready.value = true;
    await nextTick();
    if (moveFocus) instance?.view.focus();
  } catch {
    unavailable.value = true;
  }
});
watch(draft, (source) => {
  if (instance && instance.model.getValue() !== source) instance.model.setValue(source);
});
onBeforeUnmount(() => {
  instance?.view.dispose();
  instance?.model.dispose();
  instance = undefined;
});
</script>

<template>
  <label v-if="!ready" for="shared-figure-javascript">Figure JavaScript</label>
  <textarea
    v-if="!ready"
    id="shared-figure-javascript"
    ref="fallback"
    v-model="draft"
    spellcheck="false"
  />
  <div v-show="ready" ref="host" class="playground-code-editor" />
  <p v-if="unavailable" role="status">
    Code completion is unavailable. You can still run the script.
  </p>
</template>

<style scoped>
.playground-code-editor {
  min-height: 24rem;
  width: 100%;
  border: 1px solid var(--vp-c-divider);
  border-radius: 6px;
  overflow: hidden;
}
</style>
