<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { withBase } from 'vitepress';
import { buildBrandThemes } from '@mk7s/holochart-themes';
import { createShareLink, createSharePayload } from '@mk7s/holochart-core/share';
import packageInfo from '@mk7s/holochart/package.json';
import ThemeMatrix from './ThemeMatrix.vue';

const colors = ref(['#0072b2', '#d55e00', '#009e73']);
const count = ref(2);
const background = ref('#ffffff');
const font = ref('system-ui, sans-serif');
const url = ref('');
const scheme = ref<'light' | 'dark'>('light');
const format = ref<'js' | 'py' | 'css'>('js');
const shared = ref('');
const status = ref('');
let generation = 0;
let loaded: FontFace | undefined;
let releaseFont: (() => void) | undefined;
const fontVersion = ref(0);

const input = computed(() => {
  try {
    return {
      themes: buildBrandThemes({
        colors: colors.value.slice(0, count.value),
        background: background.value,
        font: font.value,
      }),
    };
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'Invalid theme input.' };
  }
});

const variants = computed(() =>
  input.value.themes
    ? (['light', 'dark'] as const).map((mode) => ({
        name: mode,
        template: input.value.themes![mode],
      }))
    : [],
);
const active = computed(() => input.value.themes?.[scheme.value]);

function fontUrl() {
  const value = url.value.trim();
  if (!value) return;
  const parsed = new URL(value);
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password)
    throw new Error('Enter an HTTPS font file URL without credentials.');
  if (!/^[\w .-]{1,96}$/.test(font.value))
    throw new Error('Enter a single font family name for a font file.');
  return parsed.href.replace(/"/g, '%22');
}

const output = computed(() => {
  const theme = active.value;
  if (!theme) return '';
  const json = JSON.stringify(theme, null, 2);
  if (format.value === 'js') {
    let fontCode = '';
    try {
      const file = fontUrl();
      if (file)
        fontCode = `fonts.register(${JSON.stringify(font.value)}, { regular: ${JSON.stringify(file)} });\n`;
    } catch {
      // Templates are still available when a URL is invalid.
    }
    return `import { themes, register${fontCode ? ', fonts' : ''} } from '@mk7s/holochart';

${fontCode}register(themes.defineTheme('brand-${scheme.value}', ${json}));`;
  }
  if (format.value === 'py')
    return `template = ${json}

# In Plotly: fig.update_layout(template=template)`;
  const layout = theme.layout!;
  const face = (() => {
    try {
      const file = fontUrl();
      return file ? `@font-face { font-family: "${font.value}"; src: url("${file}"); }\n` : '';
    } catch {
      return '';
    }
  })();
  const fontSpec = layout['font'] as { color: string; family: string; size: number };
  const swatches = layout['colorway'] as string[];
  const scale = layout['colorscale'] as {
    sequential: [number, string][];
    diverging: [number, string][];
  };
  const gradient = (stops: [number, string][]) =>
    `linear-gradient(90deg, ${stops.map(([at, color]) => `${color} ${Math.round(at * 100)}%`).join(', ')})`;
  return `${face}:root {
  --chart-background: ${layout['paper_bgcolor']};
  --chart-text: ${fontSpec.color};
  --chart-font: ${face ? '"' + fontSpec.family + '"' : fontSpec.family};
  --chart-text-size: ${fontSpec.size}px;
${swatches.map((color, i) => `  --chart-series-${i + 1}: ${color};`).join('\n')}
  --chart-sequential: ${gradient(scale.sequential)};
  --chart-diverging: ${gradient(scale.diverging)};
}`;
});

watch([active, url, scheme], () => {
  generation++;
  status.value = '';
  shared.value = '';
});
function removeFont() {
  if (!loaded) return;
  document.fonts.delete(loaded);
  loaded = undefined;
  releaseFont?.();
  releaseFont = undefined;
  fontVersion.value++;
}
watch([font, url], removeFont);
onBeforeUnmount(() => {
  generation++;
  removeFont();
});

async function loadFont() {
  const attempt = ++generation;
  try {
    const file = fontUrl();
    if (!file) throw new Error('Enter a font file URL first.');
    const response = await fetch(file, { credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!response.ok) throw new Error('Could not fetch that font file.');
    const data = await response.arrayBuffer();
    const signature = new DataView(data).getUint32(0);
    if (![0x00010000, 0x4f54544f, 0x774f4646].includes(signature))
      throw new Error('Use a TTF, OTF, or WOFF font file. Charts do not support WOFF2.');
    const family = font.value;
    const face = new FontFace(family, data);
    const [{ fonts }] = await Promise.all([import('@mk7s/holochart'), face.load()]);
    if (attempt !== generation) return;
    removeFont();
    const blob = URL.createObjectURL(new Blob([data]));
    const unregister = fonts.register(family, { regular: blob }, { cssFontFace: false });
    releaseFont = () => {
      unregister();
      URL.revokeObjectURL(blob);
    };
    document.fonts.add(face);
    loaded = face;
    fontVersion.value++;
    status.value = 'Font loaded for this page. Shared links do not load it.';
  } catch (error) {
    if (attempt === generation)
      status.value = error instanceof Error ? error.message : 'Could not load the font.';
  }
}
async function share() {
  if (!active.value) return;
  const attempt = ++generation;
  const payload = createSharePayload(undefined, {
    holochart: packageInfo.version,
    theme: { mode: 'fixed', template: active.value },
  });
  try {
    const link = await createShareLink(payload, new URL(withBase('/v/'), location.origin));
    if (attempt !== generation) return;
    shared.value = link.kind === 'link' ? link.url : '';
    status.value = shared.value
      ? 'Private theme link ready.'
      : 'This theme is too large for a link.';
  } catch {
    if (attempt === generation) status.value = 'Could not generate the theme link.';
  }
}
async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    status.value = 'Copied.';
  } catch {
    status.value = 'Could not copy automatically. Select the text to copy it.';
  }
}
</script>

<template>
  <div class="brand-form">
    <label
      >Brand colors
      <select v-model.number="count">
        <option :value="1">1</option>
        <option :value="2">2</option>
        <option :value="3">3</option>
      </select></label
    >
    <label v-for="i in count" :key="i"
      >Color {{ i }} <input v-model="colors[i - 1]" type="color"
    /></label>
    <label>Background <input v-model="background" type="color" /></label>
    <label>Font family <input v-model="font" type="text" maxlength="96" /></label>
    <label
      >Web font URL <input v-model="url" type="url" placeholder="https://…/brand.woff"
    /></label>
    <button type="button" :disabled="!url || !active" @click="loadFont">Load font here</button>
  </div>
  <p v-if="input.error" role="status">{{ input.error }}</p>
  <template v-else>
    <div class="brand-form">
      <label
        >Export variant
        <select v-model="scheme">
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select></label
      >
      <label
        >Format
        <select v-model="format">
          <option value="js">JavaScript</option>
          <option value="py">Python</option>
          <option value="css">CSS</option>
        </select></label
      >
      <button type="button" @click="copy(output)">Copy code</button>
      <button type="button" @click="share">Create private theme link</button>
    </div>
    <textarea readonly :value="output" rows="8" aria-label="Theme code"></textarea>
    <div v-if="shared" class="brand-form">
      <a :href="shared">Open shared theme</a>
      <button type="button" @click="copy(shared)">Copy theme link</button>
    </div>
    <ThemeMatrix :key="fontVersion" :variants="variants" />
  </template>
  <p v-if="status" class="brand-status" role="status">{{ status }}</p>
</template>

<style scoped>
.brand-form {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.8rem;
  margin: 1rem 0;
}
.brand-form :is(input, select, button),
textarea {
  color: var(--vp-c-text-1);
  border: 1px solid var(--vp-c-divider);
  border-radius: 4px;
  background: var(--vp-c-bg-soft);
  padding: 0.35rem 0.55rem;
}
.brand-form input[type='color'] {
  width: 2.6rem;
  height: 1.9rem;
  padding: 0.1rem;
  vertical-align: middle;
}
textarea {
  display: block;
  width: 100%;
  font-family: var(--vp-font-family-mono);
  font-size: 0.85rem;
}
.brand-status {
  position: sticky;
  bottom: 1rem;
  width: fit-content;
  background: var(--vp-c-bg-soft);
  padding: 0.35rem 0.55rem;
}
</style>
