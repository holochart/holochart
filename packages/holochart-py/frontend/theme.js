/* exported watchHostTheme, streamlitTraceColors */
/** A host may live above the widget or outside Panel's shadow root. */
function themeAncestors(el) {
  const result = [];
  for (let node = el; node; node = node.parentElement ?? node.getRootNode()?.host) {
    result.push(node);
  }
  return result;
}

function colorMode(value) {
  if (!value || value === 'transparent') return;
  // Computed styles generally return rgb(a); Streamlit may export hex.
  const hex = /^#([\da-f]{6})$/i.exec(value);
  const channels = hex
    ? hex[1].match(/../g).map((v) => parseInt(v, 16))
    : /^rgba?\(([^)]+)\)$/
        .exec(value)?.[1]
        .split(/[,\s/]+/)
        .map(Number);
  if (!channels || channels.length < 3 || channels[3] === 0) return;
  const [r, g, b] = channels.map((v) =>
    v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.179 ? 'dark' : 'light';
}

export function readHostTheme(el, streamlit, panelMode) {
  const view = el.ownerDocument.defaultView;
  const ancestry = themeAncestors(el);
  const style = view.getComputedStyle(el);
  const css = (...keys) => keys.map((key) => style.getPropertyValue(key).trim()).find(Boolean);
  const jp = ancestry
    .map((node) => node.getAttribute('data-jp-theme-light'))
    .find((v) => v === 'true' || v === 'false');
  const vscode = ancestry.find((node) =>
    node.matches('.vscode-light, .vscode-dark, .vscode-high-contrast, .vscode-high-contrast-light'),
  );
  const tokenMode = ancestry
    .map((node) => node.getAttribute('data-bs-theme') ?? node.getAttribute('data-theme'))
    .find((v) => v === 'light' || v === 'dark');
  const streamlitMode = ['light', 'dark'].includes(streamlit?.base) ? streamlit.base : undefined;
  const scheme = style.colorScheme?.trim();
  const panel =
    panelMode || ancestry.some((node) => node.matches('[class*="bk-"], [class*="pn-"]'));
  const colab = css('--colab-primary-surface-color');
  const marimo = ancestry.some((node) => node.matches('marimo-anywidget, .marimo'));
  // A custom property can store raw channels. Use values that resolve to standalone colors.
  const marimoColor = (key) => {
    const value = marimo ? css(key) : undefined;
    return colorMode(value) ? value : undefined;
  };
  const page =
    tokenMode || panel || colab || marimo || ancestry.some((node) => node.matches('.dark, .light'));
  const bootstrap = css('--bs-body-bg');
  const background =
    streamlit?.backgroundColor ||
    (jp !== undefined ? css('--jp-layout-color0') : undefined) ||
    (vscode ? css('--vscode-editor-background') : undefined) ||
    colab ||
    marimoColor('--background') ||
    bootstrap ||
    (panel && css('--neutral-layer-1', '--background-color', '--bokeh-bg-color')) ||
    (page &&
      ancestry
        .map((node) => view.getComputedStyle(node).backgroundColor)
        .find((color) => colorMode(color)));
  const foreground =
    streamlit?.textColor ||
    (jp !== undefined ? css('--jp-ui-font-color1') : undefined) ||
    (vscode ? css('--vscode-editor-foreground', '--vscode-foreground') : undefined) ||
    (colab && css('--colab-primary-text-color')) ||
    marimoColor('--foreground') ||
    css('--bs-body-color') ||
    (page && style.color);
  return {
    mode:
      streamlitMode ??
      (jp !== undefined ? (jp === 'true' ? 'light' : 'dark') : undefined) ??
      (vscode
        ? vscode.matches('.vscode-light, .vscode-high-contrast-light')
          ? 'light'
          : 'dark'
        : undefined) ??
      tokenMode ??
      (ancestry.some((node) => node.matches('.dark')) ? 'dark' : undefined) ??
      (scheme === 'light' || scheme === 'dark' ? scheme : undefined) ??
      (background ? colorMode(background) : undefined) ??
      (panelMode === 'light' || panelMode === 'dark' ? panelMode : undefined) ??
      (view.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'),
    background: background || undefined,
    foreground: foreground || undefined,
    grid:
      streamlit?.borderColor ||
      streamlit?.fadedText10 ||
      (jp !== undefined ? css('--jp-border-color2') : undefined) ||
      (vscode
        ? css('--vscode-editorIndentGuide-background1', '--vscode-editorWidget-border')
        : undefined) ||
      css('--bs-border-color') ||
      undefined,
    font:
      streamlit?.bodyFont ||
      streamlit?.font ||
      (jp !== undefined ? css('--jp-ui-font-family') : undefined) ||
      (vscode ? css('--vscode-font-family') : undefined) ||
      css('--bs-body-font-family') ||
      (page && style.fontFamily) ||
      undefined,
  };
}

/** Ignore chart descendants: changes to the host, not chart drawings, trigger the callback. */
function watchHostTheme(el, callback) {
  const view = el.ownerDocument.defaultView;
  const media = view.matchMedia('(prefers-color-scheme: dark)');
  const observer = new view.MutationObserver(callback);
  for (const node of themeAncestors(el).slice(1)) {
    observer.observe(node, {
      attributes: true,
      attributeFilter: [
        'class',
        'style',
        'data-jp-theme-light',
        'data-jp-theme-name',
        'data-vscode-theme-id',
        'data-theme',
        'data-bs-theme',
      ],
    });
  }
  media.addEventListener('change', callback);
  // A theme's stylesheet can arrive after the chart (Panel links them in each shadow root). Load
  // events don't bubble, so listen on the way down.
  const roots = new Set(themeAncestors(el).map((node) => node.getRootNode()));
  const onLoad = (event) => {
    if (event.target.matches?.('link, style')) callback();
  };
  for (const root of roots) root.addEventListener('load', onLoad, true);
  return () => {
    observer.disconnect();
    media.removeEventListener('change', callback);
    for (const root of roots) root.removeEventListener('load', onLoad, true);
  };
}

// Streamlit's standard chart colors, as used by its light and dark Plotly themes.
const STREAMLIT_CATEGORICAL = [
  '#0068c9',
  '#83c9ff',
  '#ff2b2b',
  '#ffabab',
  '#29b09d',
  '#7defa1',
  '#ff8700',
  '#ffd16a',
  '#6d3fc0',
  '#d5dae5',
];
const STREAMLIT_SEQUENTIAL = [
  '#e4f5ff',
  '#c7ebff',
  '#a6dcff',
  '#83c9ff',
  '#60b4ff',
  '#3d9df3',
  '#1c83e1',
  '#0068c9',
  '#0054a3',
  '#004280',
];
const STREAMLIT_DIVERGING = [
  '#7d353b',
  '#bd4043',
  '#ff4b4b',
  '#ff8c8c',
  '#ffc7c7',
  '#a6dcff',
  '#60b4ff',
  '#1c83e1',
  '#0054a3',
  '#004280',
];
const placeholder = /^#0000(0[1-9]|[1-3]\d|40)$/i;
const colorFields = new Set([
  'color',
  'colors',
  'bgcolor',
  'fillcolor',
  'fill_color',
  'line_color',
  'font_color',
  'bordercolor',
  'gridcolor',
  'tickcolor',
  'outlinecolor',
  'increasing',
  'decreasing',
  'total',
  'colorway',
  'colorscale',
  'sequential',
  'sequentialminus',
  'diverging',
]);

function streamlitColorMap(host, message, configured) {
  const valid = (colors) =>
    Array.isArray(colors) &&
    colors.length > 0 &&
    colors.every((v) => typeof v === 'string' && globalThis.CSS?.supports('color', v));
  const group = (key, defaults) =>
    [message?.[key], configured?.[host.mode]?.[key], configured?.[key], defaults].find(valid) ??
    defaults;
  const dark = host.mode === 'dark';
  const fallbackCategories = dark
    ? STREAMLIT_CATEGORICAL.map((color, index, values) => (index < 8 ? values[index ^ 1] : color))
    : STREAMLIT_CATEGORICAL;
  const categorical = group('chartCategoricalColors', fallbackCategories);
  const sequential = group(
    'chartSequentialColors',
    dark ? [...STREAMLIT_SEQUENTIAL].reverse() : STREAMLIT_SEQUENTIAL,
  );
  const diverging = group('chartDivergingColors', STREAMLIT_DIVERGING);
  const tokens = [
    ...Array.from({ length: 10 }, (_, i) => categorical[i % categorical.length]),
    ...Array.from(
      { length: 10 },
      (_, i) => sequential[Math.round((i * (sequential.length - 1)) / 9)],
    ),
    ...Array.from(
      { length: 10 },
      (_, i) => diverging[Math.round((i * (diverging.length - 1)) / 9)],
    ),
  ];
  tokens.push(
    host.foreground ?? '#31333f',
    message?.greenColor ?? (dark ? '#7defa1' : '#29b09d'),
    message?.redColor ?? (dark ? '#ffabab' : '#ff2b2b'),
    message?.blueColor ?? '#0068c9',
    host.grid ?? '#d5dae5',
    message?.fadedText70 ?? host.foreground ?? '#31333f',
    host.foreground ?? '#31333f',
    host.background ?? '#ffffff',
    message?.fadedText05 ?? host.grid ?? '#e6e8ef',
    message?.bgMix ?? message?.secondaryBackgroundColor ?? host.background ?? '#f0f2f6',
  );
  return { categorical, sequential, diverging, tokens };
}

function substituteStreamlit(value, colors, colorField = false) {
  if (typeof value === 'string') {
    const index = colorField && placeholder.exec(value)?.[1];
    return index ? colors[Number(index) - 1] : value;
  }
  if (Array.isArray(value))
    return value.map((item) => substituteStreamlit(item, colors, colorField));
  if (!value || Object.getPrototypeOf(value) !== Object.prototype) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, child]) => [
      key,
      substituteStreamlit(child, colors, colorField || colorFields.has(key)),
    ]),
  );
}

function isStreamlitTemplate(template) {
  return template?.layout?.colorway?.[0]?.toLowerCase?.() === '#000001';
}

export function widgetTemplate(hc, input, preference, host, streamlit, configured) {
  const streamlitTemplate = Boolean(streamlit && isStreamlitTemplate(input));
  if (preference !== 'auto' && preference !== 'default') {
    return {
      template:
        preference === 'dark' ? 'holochart' : preference === 'light' ? 'plotly_white' : preference,
      colors: streamlitTemplate ? streamlitColorMap(host, streamlit, configured).tokens : undefined,
    };
  }
  if (preference === 'default' && input !== undefined && input !== 'auto' && !streamlitTemplate) {
    return { template: input };
  }
  const registry = hc.registry.core;
  const base = registry.getTemplate(host.mode === 'dark' ? 'holochart' : 'plotly_white');
  const original = input === undefined ? null : hc.resolveTemplate(input, registry).template;
  const font = {
    ...(host.foreground && { color: host.foreground }),
    ...(host.font && { family: host.font }),
    ...(streamlit && { size: 12 }),
  };
  const axes = {
    ...(host.foreground && { color: host.foreground }),
    ...(host.grid && { gridcolor: host.grid, zerolinecolor: host.grid }),
    tickfont: font,
    title: { font },
  };
  const follow = {
    ...(host.background && { paper_bgcolor: host.background, plot_bgcolor: host.background }),
    font,
    title: { font },
    legend: { font },
    hoverlabel: { ...(host.background && { bgcolor: host.background }), font },
    // Keep the mode's palette and surfaces, but opt-in figures retain their data styling.
    ...(!streamlitTemplate && original?.layout?.colorway && { colorway: original.layout.colorway }),
    ...(!streamlitTemplate &&
      original?.layout?.colorscale && { colorscale: original.layout.colorscale }),
    xaxis: axes,
    yaxis: axes,
  };
  if (!streamlit || (!streamlitTemplate && input !== undefined && input !== 'auto')) {
    return { template: hc.composeTemplates(base, { layout: follow }) };
  }
  const palette = streamlitColorMap(host, streamlit, configured);
  const resolved = streamlitTemplate ? substituteStreamlit(input, palette.tokens) : {};
  const stops = (colors) =>
    colors.length === 1
      ? [
          [0, colors[0]],
          [1, colors[0]],
        ]
      : colors.map((color, i) => [i / (colors.length - 1), color]);
  return {
    template: hc.composeTemplates(base, resolved, {
      layout: {
        ...follow,
        colorway: palette.categorical,
        colorscale: {
          sequential: stops(palette.sequential),
          sequentialminus: stops(palette.sequential),
          diverging: stops(palette.diverging),
        },
      },
    }),
    colors: streamlitTemplate ? palette.tokens : undefined,
  };
}

/** Track scalar trace overrides (e.g. Plotly Express' marker.color) without walking data arrays. */
function streamlitTraceColors(data, colors) {
  const traceStyles = ['marker.color', 'marker.line.color', 'line.color', 'fillcolor'];
  const slots = [];
  const traces = data?.map((trace, index) => {
    let result = trace;
    for (const path of traceStyles) {
      const keys = path.split('.');
      const token = keys.reduce((value, key) => value?.[key], trace);
      const slot = typeof token === 'string' && placeholder.exec(token)?.[1];
      if (!slot) continue;
      const value = colors[Number(slot) - 1];
      if (path === 'fillcolor') result = { ...result, fillcolor: value };
      else if (path === 'marker.line.color')
        result = {
          ...result,
          marker: { ...result.marker, line: { ...result.marker.line, color: value } },
        };
      else result = { ...result, [keys[0]]: { ...result[keys[0]], color: value } };
      slots.push({ index, path, slot: Number(slot) - 1, value });
    }
    return result;
  });
  return { traces, slots };
}
