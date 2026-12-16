import { getIn, toRGBA, type Template } from '@mk7s/holochart-core';

type RGB = readonly [number, number, number];

/** WCAG 2 relative-luminance contrast between two opaque colors. */
export function contrastRatio(a: string, b: string): number {
  const luminance = (color: string) => {
    const rgb = toRGBA(color);
    if (!rgb || rgb[3] !== 1) throw new Error(`Contrast requires an opaque color: ${color}`);
    const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * linear(rgb[0]) + 0.7152 * linear(rgb[1]) + 0.0722 * linear(rgb[2]);
  };
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Paper and plot contrast. Missing values are left unscored rather than guessed. */
export function themeContrast(template: Template) {
  const score = (colors: unknown[], backgrounds: unknown[]) => {
    const ratios = backgrounds.flatMap((bg) =>
      colors.flatMap((color) => {
        if (typeof color !== 'string' || typeof bg !== 'string') return [];
        try {
          return [contrastRatio(bg, color)];
        } catch {
          return [];
        }
      }),
    );
    return ratios.length ? Math.min(...ratios) : undefined;
  };
  const paper = getIn(template, 'layout.paper_bgcolor');
  const plot = getIn(template, 'layout.plot_bgcolor') ?? paper;
  const font = getIn(template, 'layout.font.color');
  const categorical = getIn(template, 'layout.colorway');
  return {
    text: score([font], [paper, plot]),
    marks: Array.isArray(categorical) ? score(categorical, [plot]) : undefined,
  };
}

function rgb(hex: string): RGB {
  if (!/^#[\da-f]{6}$/i.test(hex)) throw new Error('Use a six-digit hex color, such as #126880.');
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as RGB;
}

function blend(a: string, b: string, t: number): string {
  const start = rgb(a);
  const end = rgb(b);
  return `#${start
    .map((v, i) =>
      Math.round(v + (end[i]! - v) * t)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

function inkOn(background: string): string {
  return contrastRatio('#ffffff', background) >= contrastRatio('#000000', background)
    ? '#ffffff'
    : '#000000';
}

function against(color: string, bg: string, ratio: number) {
  const ink = inkOn(bg);
  if (contrastRatio(color, bg) >= ratio) return color.toLowerCase();
  for (let i = 1; i <= 128; i++) {
    const candidate = blend(color, ink, i / 128);
    if (contrastRatio(candidate, bg) >= ratio) return candidate;
  }
  return ink;
}

/** Okabe–Ito, openly published in Color Universal Design and reproduced by R's grDevices. */
const OKABE_ITO = ['#0072b2', '#d55e00', '#009e73', '#cc79a7', '#e69f00', '#56b4e9', '#f0e442'];
const SYSTEM = 'system-ui, sans-serif';
const MONO = 'ui-monospace, monospace';
const SERIF = 'Georgia, serif';

const stops = (colors: readonly string[]) =>
  colors.map((color, i) => [i / (colors.length - 1), color]);

function styled(
  background: string,
  colors: readonly string[],
  font: string,
  size: number,
  options: {
    print?: boolean;
    scales?: Record<string, unknown>;
  } = {},
): Template {
  const ink = inkOn(background);
  const grid = blend(background, ink, 0.18);
  const axes = { color: ink, gridcolor: grid, zerolinecolor: blend(background, ink, 0.36) };
  return {
    layout: {
      paper_bgcolor: background,
      plot_bgcolor: background,
      font: { family: font, color: ink, size },
      title: { font: { size: size + 4 } },
      colorway: colors.map((color) => against(color, background, 3.1)),
      colorscale: options.scales ?? {
        sequential: 'Cividis',
        sequentialminus: 'Cividis',
        diverging: stops(['#d55e00', '#eaeaea', '#0072b2']),
      },
      xaxis: axes,
      yaxis: axes,
      hoverlabel: { bgcolor: background, bordercolor: ink, font: { family: font, color: ink } },
    },
    ...(options.print && {
      data: {
        scatter: ['solid', 'dash', 'dot', 'dashdot'].map((dash, i) => ({
          type: 'scatter',
          line: { dash, width: 2 },
          marker: { symbol: ['circle', 'square', 'diamond', 'triangle-up'][i] },
        })),
        bar: ['/', '\\', 'x', '.'].map((shape) => ({
          type: 'bar',
          marker: { line: { color: ink, width: 1 }, pattern: { shape } },
        })),
      },
    }),
  };
}

const grayLight = ['#171717', '#555555', '#747474', '#414141', '#6a6a6a'];
const grayDark = ['#ffffff', '#bdbdbd', '#eeeeee', '#9a9a9a', '#dedede'];
const printScales = (colors: readonly string[]) => ({
  sequential: stops(colors),
  sequentialminus: stops(colors),
  diverging: stops(colors),
});

/** The paired report, grayscale, presentation, terminal, and color-vision-friendly looks. */
export const designedThemes = /* @__PURE__ */ (() => ({
  editorial: styled('#fcf9f3', OKABE_ITO, SERIF, 14),
  'editorial-dark': styled('#211e1b', OKABE_ITO, SERIF, 14),
  print: styled('#ffffff', grayLight, SYSTEM, 13, {
    print: true,
    scales: printScales(['#f5f5f5', '#969696', '#171717']),
  }),
  'print-dark': styled('#181818', grayDark, SYSTEM, 13, {
    print: true,
    scales: printScales(['#242424', '#999999', '#ffffff']),
  }),
  slide: styled('#f4f8ff', OKABE_ITO, SYSTEM, 19),
  'slide-dark': styled('#142138', OKABE_ITO, SYSTEM, 19),
  terminal: styled('#f0f7f0', ['#0072b2', '#009e73', '#d55e00', '#cc79a7'], MONO, 13),
  'terminal-dark': styled('#0b120d', ['#009e73', '#56b4e9', '#e69f00', '#cc79a7'], MONO, 13),
  'color-vision': styled('#ffffff', OKABE_ITO, SYSTEM, 14),
  'color-vision-dark': styled('#171c26', OKABE_ITO, SYSTEM, 14),
}))();

export interface BrandThemeOptions {
  readonly colors: readonly string[];
  readonly background?: string;
  readonly font?: string;
}

/** Generate two opaque templates. Brand marks are adjusted to at least 3:1 on chart paper. */
export function buildBrandThemes({
  colors,
  background = '#ffffff',
  font = SYSTEM,
}: BrandThemeOptions) {
  if (colors.length < 1 || colors.length > 3) throw new Error('Choose one to three brand colors.');
  colors.forEach(rgb);
  rgb(background);
  if (!/^[\w ,.-]{1,96}$/.test(font))
    throw new Error('Use a font family name or comma-separated family list.');
  const other =
    inkOn(background) === '#000000'
      ? { light: background, dark: blend(background, '#000000', 0.86) }
      : { light: blend(background, '#ffffff', 0.91), dark: background };
  const accent = colors[1] ?? (colors[0]?.toLowerCase() === '#d55e00' ? '#0072b2' : '#d55e00');
  const purple = '#cc79a7';
  const hues = [
    ...new Set([...colors, accent, purple, ...OKABE_ITO].map((color) => color.toLowerCase())),
  ].slice(0, 7);
  function variant(bg: string) {
    const main = colors[0]!;
    const vivid = against(main, bg, 5);
    const tail = against(accent, bg, 5);
    const center = blend(bg, inkOn(bg), 0.11);
    const sequential = stops([
      center,
      blend(center, vivid, 0.33),
      blend(center, vivid, 0.66),
      vivid,
    ]);
    const diverging = stops([
      tail,
      blend(tail, center, 0.52),
      center,
      blend(vivid, center, 0.52),
      vivid,
    ]);
    return styled(bg, hues, font, 14, {
      scales: { sequential, sequentialminus: sequential, diverging },
    });
  }
  return { light: variant(other.light), dark: variant(other.dark) };
}
