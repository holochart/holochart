import {
  encodeFigure,
  isPlainObject,
  isTypedArraySpec,
  type FigureInput,
} from '@mk7s/holochart-core';
import { shareFigure, type SharePayload, type ShareTemplate } from '@mk7s/holochart-core/share';

/** A viewer override is presentation-only. It never changes the saved payload or its preview. */
export function viewerTemplate(
  payload: SharePayload,
  query: string | null,
  dark: boolean | undefined,
  hasTheme: (name: string) => boolean,
): ShareTemplate | undefined {
  if (query === 'light') return 'plotly_white';
  if (query === 'dark') return 'holochart';
  if (query === 'auto' || (payload.theme?.mode === 'auto' && !(query && hasTheme(query)))) {
    return dark === undefined ? payload.theme?.template : dark ? 'holochart' : 'plotly_white';
  }
  if (query && hasTheme(query)) return query;
  return payload.theme?.template;
}

const PROPERTY = /(?:^|[.[])(?:__proto__|prototype|constructor)(?=$|[.\]])/;
const RASTER = /^data:image\/(?:png|jpe?g|webp|gif);base64,[a-z0-9+/=]+$/i;
const URL_PROPERTIES = new Set(['source', 'image', 'matcap']);
const MAX_DATA = 1_250_000;
const MAX_ARRAY = 300_000;
const MAX_DEPTH = 40;
const THREE_TYPES = new Set([
  'scatter3d',
  'surface',
  'mesh3d',
  'bar3d',
  'cone',
  'streamtube',
  'isosurface',
  'volume',
  'graph3d',
]);

const GEO_TYPES = new Set(['scattergeo', 'choropleth']);

function hasTraces(value: unknown, types: ReadonlySet<string>): boolean {
  return (
    Array.isArray(value) &&
    value.some(
      (trace: unknown) =>
        isPlainObject(trace) && typeof trace['type'] === 'string' && types.has(trace['type']),
    )
  );
}

/** Geographic charts can use the same isolated viewer without sending maps to every chart. */
export function usesSharedGeo(figure: FigureInput): boolean {
  return (
    hasTraces(figure.data, GEO_TYPES) ||
    (Array.isArray(figure.frames) &&
      figure.frames.some(
        (frame: unknown) => isPlainObject(frame) && hasTraces(frame['data'], GEO_TYPES),
      ))
  );
}

export function usesShared3D(figure: FigureInput): boolean {
  function layout3d(value: unknown): boolean {
    if (!isPlainObject(value)) return false;
    const tilted = value['view3d'];
    const template = value['template'];
    return (
      tilted === true ||
      (isPlainObject(tilted) && tilted['enabled'] !== false) ||
      (isPlainObject(template) && layout3d(template['layout']))
    );
  }
  return (
    hasTraces(figure.data, THREE_TYPES) ||
    layout3d(figure.layout) ||
    (Array.isArray(figure.frames) &&
      figure.frames.some(
        (frame: unknown) =>
          isPlainObject(frame) &&
          (hasTraces(frame['data'], THREE_TYPES) || layout3d(frame['layout'])),
      ))
  );
}

/** Check encoded inputs before a viewer or playground import decodes them. */
export function checkSharedFigureLimits(payload: SharePayload): void {
  const data = payload.figure?.data;
  if (!Array.isArray(data)) throw new Error('This shared link contains a theme but no chart.');
  if (data.length > 96) throw new Error('This chart has too many traces for the viewer.');
  let entries = 0;
  function check(value: unknown, key: string, depth: number): void {
    if (++entries > MAX_DATA || depth > MAX_DEPTH)
      throw new Error('This chart exceeds the viewer’s data limits.');
    if (Array.isArray(value)) {
      if (value.length > MAX_ARRAY) throw new Error('This chart has too many values in one array.');
      for (const item of value) check(item, key, depth + 1);
    } else if (isPlainObject(value)) {
      if (isTypedArraySpec(value) && typeof value.bdata === 'string') {
        // Bound bytes before the base64 allocation, allowing for 64-bit elements.
        const values = Math.ceil((value.bdata.length * 3) / 4);
        if (values > MAX_ARRAY * 8) throw new Error('This chart has too much binary data.');
        entries += Math.ceil(values / 4);
        if (entries > MAX_DATA) throw new Error('This chart exceeds the viewer’s data limits.');
        const shape =
          typeof value.shape === 'string'
            ? value.shape.split(',').map(Number)
            : typeof value.shape === 'number'
              ? [value.shape]
              : value.shape;
        if (
          shape &&
          (shape.some((n) => n > MAX_ARRAY) ||
            shape.slice(0, -1).reduce((a, b) => a * b, 1) > MAX_ARRAY)
        )
          throw new Error('This chart has too many values in one dimension.');
        return;
      }
      for (const [name, child] of Object.entries(value)) {
        if (PROPERTY.test(name)) throw new Error('This chart contains an unsupported property.');
        check(child, name, depth + 1);
      }
    } else if (typeof value === 'string') {
      if (URL_PROPERTIES.has(key) && value && (!RASTER.test(value) || value.length > 700_000))
        throw new Error('Use embedded PNG, JPEG, GIF or WebP images in private chart links.');
      if (value.length > (URL_PROPERTIES.has(key) ? 700_000 : 16_384))
        throw new Error('This chart exceeds the viewer’s text limits.');
    }
  }
  check({ figure: payload.figure, theme: payload.theme, view: payload.view }, '', 0);
}

/** Bounds and export-safe inputs for the private-link viewer, in addition to iframe isolation. */
export function prepareSharedFigure(payload: SharePayload): FigureInput {
  checkSharedFigureLimits(payload);
  const figure = shareFigure(payload)!;
  return {
    ...figure,
    // The iframe chooses its dimensions and behavior, not the author of a URL.
    layout: { ...figure.layout, width: undefined, height: undefined, autosize: true },
    config: {
      responsive: true,
      scrollZoom: true,
      displayModeBar: 'hover',
      pixelRatio: 1,
      untrusted: true,
      allowedOrigins: [],
    },
  };
}

/** A standalone snippet can use the built-in traces and the geographic companion. */
export function supportsSharedElement(
  figure: SharePayload['figure'],
  hasBuiltin: (type: string) => boolean,
): boolean {
  function supported(trace: unknown): boolean {
    if (!isPlainObject(trace)) return false;
    const type = trace['type'] ?? 'scatter';
    return typeof type === 'string' && (GEO_TYPES.has(type) || hasBuiltin(type));
  }
  return (
    Array.isArray(figure?.data) &&
    figure.data.every(supported) &&
    (!Array.isArray(figure.frames) ||
      figure.frames.every(
        (frame) =>
          isPlainObject(frame) && (!Array.isArray(frame['data']) || frame['data'].every(supported)),
      ))
  );
}

/** A static embed uses the same figure and classic trace add-ons as the shared viewer. */
export function sharedElementCode(payload: SharePayload, version: string): string {
  const figure = prepareSharedFigure(payload);
  const json = JSON.stringify(encodeFigure(figure))
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
  const base = `https://cdn.jsdelivr.net/npm/@mk7s/holochart@${encodeURIComponent(version)}/dist/`;
  const scripts = [
    'holochart.iife.min.js',
    ...(usesShared3D(figure) ? ['holochart-3d.iife.min.js'] : []),
    ...(usesSharedGeo(figure) ? ['holochart-geo.iife.min.js'] : []),
    'holochart-element.iife.min.js',
  ];
  return [
    `<holo-chart style="display:block;width:100%;height:450px" figure="${json}"></holo-chart>`,
    ...scripts.map(
      (file) => `<script defer src="${base}${file}" crossorigin="anonymous"></script>`,
    ),
  ].join('\n');
}

function viewerAssetBase(assets: URL): string {
  if (
    (assets.protocol !== 'http:' && assets.protocol !== 'https:') ||
    assets.username ||
    assets.password ||
    assets.hash ||
    assets.search ||
    !/^\/(?:[\w.-]+\/)*viewer-assets\/(?:v\/[a-f0-9]{64}\/)?$/.test(assets.pathname)
  )
    throw new Error('Invalid viewer assets path.');
  return assets.href;
}

/** Static frame shell. No chart data is interpolated into it or put into its asset URLs. */
export function sharedFrameDocument(assets: URL, use3D = false, useGeo = false): string {
  const base = viewerAssetBase(assets);
  const policy = [
    "default-src 'none'",
    `script-src ${base}`,
    `connect-src ${base} data: blob:`,
    `font-src ${base} data: blob:`,
    'img-src data: blob:',
    'worker-src blob:',
    "style-src 'unsafe-inline'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="referrer" content="no-referrer"><title>Shared Holochart</title>
<style>html,body,#plot{width:100%;height:100%;margin:0;overflow:hidden}body{background:#0a0a0f}</style>
<script defer src="${base}holochart.iife.min.js" crossorigin="anonymous"></script>
${use3D ? `<script defer src="${base}holochart-3d.iife.min.js" crossorigin="anonymous"></script>` : ''}
${useGeo ? `<script defer src="${base}holochart-geo.iife.min.js" crossorigin="anonymous"></script>` : ''}
<script defer src="${base}frame.js" crossorigin="anonymous"></script>
</head><body><main id="plot" aria-label="Interactive chart"></main></body></html>`;
}

/** The reference frame can load its two scripts and draw inline images. */
export function plotlyFrameDocument(assets: URL): string {
  const base = viewerAssetBase(assets);
  const policy = [
    "default-src 'none'",
    `script-src ${base}plotly-strict.min.js ${base}plotly-frame.js`,
    'img-src data: blob:',
    'worker-src blob:',
    "style-src 'unsafe-inline'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="referrer" content="no-referrer"><title>Original Plotly figure</title>
<style>html,body,#plot{width:100%;height:100%;margin:0}</style>
<script defer src="${base}plotly-strict.min.js" crossorigin="anonymous"></script>
<script defer src="${base}plotly-frame.js" crossorigin="anonymous"></script>
</head><body><main id="plot" aria-label="Original Plotly figure"></main></body></html>`;
}

/** An embed can inherit a same-origin iframe's CSS or take a cross-origin parent hint. */
export function watchEmbedColorScheme(view: Window, onChange: () => void) {
  const media = view.matchMedia('(prefers-color-scheme: dark)');
  const frames: Element[] = [];
  for (
    let frame = view.frameElement;
    frame;
    frame = frame.ownerDocument.defaultView?.frameElement ?? null
  )
    frames.push(frame);
  let parentHint: 'light' | 'dark' | undefined;
  const observer = new MutationObserver(onChange);
  for (const frame of frames)
    for (let element: Element | null = frame; element; element = element.parentElement)
      observer.observe(element, {
        attributes: true,
        attributeFilter: ['class', 'style', 'data-theme', 'data-bs-theme'],
      });
  const onMessage = (event: MessageEvent) => {
    if (
      view.parent === view ||
      event.source !== view.parent ||
      event.data?.type !== 'holochart:color-scheme'
    )
      return;
    const scheme = event.data.scheme;
    if (scheme === 'dark' || scheme === 'light') {
      parentHint = scheme;
      onChange();
    }
  };
  media.addEventListener('change', onChange);
  view.addEventListener('message', onMessage);
  return {
    dark(): boolean {
      if (parentHint) return parentHint === 'dark';
      for (const frame of frames) {
        const scheme = frame.ownerDocument.defaultView?.getComputedStyle(frame).colorScheme;
        if (scheme === 'dark' || scheme === 'light') return scheme === 'dark';
      }
      return media.matches;
    },
    dispose() {
      observer.disconnect();
      media.removeEventListener('change', onChange);
      view.removeEventListener('message', onMessage);
    },
  };
}
