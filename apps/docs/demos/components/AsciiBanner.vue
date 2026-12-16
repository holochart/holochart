<script setup lang="ts">
/**
 * The terminal-style header of the showcase pages (`pageClass: hc-demo hc-ascii`): `text` in block
 * letters with a shadow (a 5×5 bitmap font, so it renders the same in SSR and needs no font), a
 * prompt line per entry of `lines`, and links between the three showcases. The art is
 * `aria-hidden`; the page's own `<h1>` carries the title.
 */
import { computed } from 'vue';
import { withBase } from 'vitepress';

const props = defineProps<{
  /** Block-letter text: A–Z, 0–9, space and `/ - > < = .`. */
  text: string;
  /** Shown as the prompt's path, e.g. `showcase/01-taxi-trips`. */
  path: string;
  lines?: string[];
  /** This page's slug, highlighted in the showcase links. */
  current?: string;
}>();

const FONT: Record<string, string[]> = {
  A: ['.###.', '#...#', '#####', '#...#', '#...#'],
  B: ['####.', '#...#', '####.', '#...#', '####.'],
  C: ['.####', '#....', '#....', '#....', '.####'],
  D: ['####.', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '####.', '#....', '#####'],
  F: ['#####', '#....', '####.', '#....', '#....'],
  G: ['.####', '#....', '#..##', '#...#', '.####'],
  H: ['#...#', '#...#', '#####', '#...#', '#...#'],
  I: ['###', '.#.', '.#.', '.#.', '###'],
  J: ['..###', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '###..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '####.', '#....', '#....'],
  Q: ['.###.', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '####.', '#..#.', '#...#'],
  S: ['.####', '#....', '.###.', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  Y: ['#...#', '.#.#.', '..#..', '..#..', '..#..'],
  Z: ['#####', '...#.', '..#..', '.#...', '#####'],
  '0': ['.###.', '#..##', '#.#.#', '##..#', '.###.'],
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['####.', '....#', '.###.', '#....', '#####'],
  '3': ['####.', '....#', '.###.', '....#', '####.'],
  '4': ['#...#', '#...#', '#####', '....#', '....#'],
  '5': ['#####', '#....', '####.', '....#', '####.'],
  '6': ['.###.', '#....', '####.', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '..#..'],
  '8': ['.###.', '#...#', '.###.', '#...#', '.###.'],
  '9': ['.###.', '#...#', '.####', '....#', '.###.'],
  ' ': ['...', '...', '...', '...', '...'],
  '/': ['....#', '...#.', '..#..', '.#...', '#....'],
  '-': ['.....', '.....', '#####', '.....', '.....'],
  '>': ['#....', '.#...', '..#..', '.#...', '#....'],
  '<': ['....#', '...#.', '..#..', '...#.', '....#'],
  '=': ['.....', '#####', '.....', '#####', '.....'],
  '.': ['.', '.', '.', '.', '#'],
};

/** `text` in block letters, with a one-cell shadow down and to the right. */
const art = computed(() => {
  const glyphs = [...props.text.toUpperCase()].map((c) => FONT[c] ?? FONT[' ']!);
  const width = glyphs.reduce((w, g) => w + g[0]!.length + 1, 0) + 1;
  const grid = Array.from({ length: 6 }, () => new Array<string>(width).fill(' '));
  let x = 0;
  for (const g of glyphs) {
    g.forEach((row, r) => {
      [...row].forEach((cell, c) => {
        if (cell !== '#') return;
        if (grid[r + 1]![x + c + 1] === ' ') grid[r + 1]![x + c + 1] = '░';
        grid[r]![x + c] = '█';
      });
    });
    x += g[0]!.length + 1;
  }
  return grid.map((row) => row.join('').trimEnd()).join('\n');
});

const SHOWCASES = [
  { slug: 'taxi-trips', label: '01 taxi-trips' },
  { slug: 'bar-race-3d', label: '02 bar-race-3d' },
  { slug: 'market-wall', label: '03 market-wall' },
];
</script>

<template>
  <header class="hc-term">
    <div class="hc-term-bar" aria-hidden="true">
      <span class="hc-term-dot" /><span class="hc-term-dot" /><span class="hc-term-dot" />
      <span class="hc-term-title">holochart@showcase:~/{{ path }}</span>
    </div>
    <pre class="hc-term-art" aria-hidden="true">{{ art }}</pre>
    <div class="hc-term-lines">
      <p v-for="line in lines ?? []" :key="line"><span aria-hidden="true">&gt; </span>{{ line }}</p>
      <p class="hc-term-cursor" aria-hidden="true">
        <span>&gt; </span><span class="hc-term-caret">█</span>
      </p>
    </div>
    <nav class="hc-term-nav" aria-label="Showcases">
      <a
        v-for="s in SHOWCASES"
        :key="s.slug"
        :href="withBase('/demos/' + s.slug)"
        :aria-current="s.slug === current ? 'page' : undefined"
        >[{{ s.label }}]</a
      >
      <a :href="withBase('/demos/#showcases')">[..]</a>
    </nav>
  </header>
</template>
