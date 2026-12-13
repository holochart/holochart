<script setup lang="ts">
import sdk from '@stackblitz/sdk';
import { stackBlitzExample } from '../stackblitz-example.ts';

const props = defineProps<{ title: string; source: string; dependencies: readonly string[] }>();
const emit = defineEmits<{ status: [message: string] }>();

function open(): void {
  emit('status', '');
  try {
    const project = stackBlitzExample(props.title, props.source, props.dependencies);
    sdk.openProject(project, { newWindow: true, openFile: 'src/main.js' });
  } catch (cause) {
    emit('status', cause instanceof Error ? cause.message : String(cause));
  }
}
</script>

<template>
  <button type="button" :disabled="!source" @click="open">Open in StackBlitz</button>
</template>
