<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { withBase } from 'vitepress';
import { plotlyFrameDocument } from '../viewer.ts';

declare const __HOLOCHART_VIEWER_ASSET_DIR__: string;

const { figure } = defineProps<{ figure: string }>();
const frame = ref<HTMLIFrameElement>();
const doc = ref('');
const status = ref('Drawing the original figure…');
let port: MessagePort | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;

function stop() {
  clearTimeout(timer);
  port?.close();
  port = undefined;
}

function send() {
  if (!frame.value?.contentWindow) return;
  const channel = new MessageChannel();
  port = channel.port1;
  port.onmessage = ({ data }) => {
    stop();
    status.value =
      data.kind === 'ready' ? '' : `Plotly could not draw the original figure. ${data.message}`;
  };
  frame.value.contentWindow.postMessage({ kind: 'holochart:plotly', figure }, '*', [channel.port2]);
}

onMounted(() => {
  doc.value = plotlyFrameDocument(
    new URL(withBase(__HOLOCHART_VIEWER_ASSET_DIR__), location.origin),
  );
  timer = setTimeout(() => {
    stop();
    doc.value = '';
    status.value = 'The original figure did not finish drawing.';
  }, 30_000);
});
onBeforeUnmount(stop);
</script>

<template>
  <p v-if="status" role="status">{{ status }}</p>
  <iframe
    v-if="doc"
    ref="frame"
    sandbox="allow-scripts"
    referrerpolicy="no-referrer"
    title="Interactive Plotly"
    :srcdoc="doc"
    @load.once="send"
  />
</template>
