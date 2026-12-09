import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { PublishedChart } from './store.ts';

// Inline only this deployment-owned source, with a CSP hash of the exact HTML script text.
const boot = readFileSync(new URL('./embed-client.js', import.meta.url), 'utf8').replace(
  /\r\n?/g,
  '\n',
);
if (/<\/script/i.test(boot))
  throw new Error('The embed script must not contain a closing script tag.');
const bootHash = createHash('sha256').update(boot).digest('base64');

export const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (ch) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[ch]!,
  );

export function describePublished(chart: Pick<PublishedChart, 'payload' | 'description'>) {
  const layout = chart.payload.figure?.layout;
  const raw =
    layout && typeof layout === 'object' && !Array.isArray(layout) ? layout['title'] : undefined;
  const title =
    typeof raw === 'string'
      ? raw
      : raw && typeof raw === 'object' && !Array.isArray(raw)
        ? raw['text']
        : undefined;
  return {
    title:
      typeof title === 'string' && title.trim()
        ? title.replace(/\s+/g, ' ').trim().slice(0, 150)
        : 'Shared Holochart',
    description: chart.description || 'An interactive chart shared with Holochart.',
  };
}

export function embedHeight(raw: string | null): number {
  return raw && /^\d{1,4}$/.test(raw) ? Math.min(1200, Math.max(240, Number(raw))) : 450;
}

function previewSize(chart: PublishedChart) {
  if (!chart.preview) return undefined;
  const header = Buffer.from(chart.preview.slice(0, 32), 'base64');
  if (header.length < 24 || header.toString('ascii', 12, 16) !== 'IHDR') return undefined;
  return { width: header.readUInt32BE(16), height: header.readUInt32BE(20) };
}

export function oembed(
  base: string,
  publicOrigin: string,
  embedOrigin: string,
  id: string,
  chart: PublishedChart,
  query: URLSearchParams,
) {
  const limit = (name: string, size: number) => {
    const value = query.get(name);
    return value && /^\d{1,9}$/.test(value) && Number(value) > 0
      ? Math.min(size, Number(value))
      : size;
  };
  const width = limit('maxwidth', 800);
  const height = limit('maxheight', 450);
  const title = describePublished(chart).title;
  const src = new URL(`${base}e/${id}?height=${height}`, embedOrigin).href;
  const thumbnail = previewSize(chart);
  return {
    version: '1.0',
    type: 'rich',
    title,
    provider_name: 'Holochart',
    provider_url: new URL(base, publicOrigin).href,
    width,
    height,
    html: `<iframe src="${escapeHtml(src)}" title="${escapeHtml(title)}" width="${width}" height="${height}" loading="lazy" referrerpolicy="no-referrer" style="border:0;max-width:100%"></iframe>`,
    ...(thumbnail && {
      thumbnail_url: new URL(`${base}c/${id}/preview.png`, publicOrigin).href,
      thumbnail_width: thumbnail.width,
      thumbnail_height: thumbnail.height,
    }),
  };
}

/** A static image and accessible text exist even when this page's scripts never execute. */
export function embedDocument(
  base: string,
  publicOrigin: string,
  id: string,
  chart: PublishedChart,
  query: URLSearchParams,
  options: {
    route: 'c' | 'e';
    embedOrigin: string;
    reportUrl?: string;
    trackAttribution?: boolean;
  },
): string {
  const { title, description } = describePublished(chart);
  const height = embedHeight(query.get('height'));
  const theme = query.get('theme');
  const params = new URLSearchParams({ published: id, embed: '1' });
  if (theme && /^[a-z0-9_-]{1,48}$/i.test(theme)) params.set('theme', theme);
  const viewer = `${base}v/?${params}`;
  const playground = options.trackAttribution
    ? `${base}go/playground/${id}`
    : new URL(`${base}playground/?published=${id}`, publicOrigin).href;
  const open = new URL(`${base}v/?published=${id}`, publicOrigin).href;
  const embed = new URL(`${base}e/${id}`, options.embedOrigin);
  const canonical = options.route === 'e' ? embed : new URL(`${base}c/${id}`, publicOrigin);
  const discovery = new URL(`${base}oembed`, publicOrigin);
  discovery.searchParams.set('url', canonical.href);
  const image = chart.preview ? new URL(`${canonical.href}/preview.png`).href : '';
  const dimensions = image ? previewSize(chart) : undefined;
  const meta = (kind: 'name' | 'property', name: string, content: string) =>
    `<meta ${kind}="${name}" content="${escapeHtml(content)}">`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)}</title>
${meta('property', 'og:type', 'website')}${meta('property', 'og:title', title)}${meta('property', 'og:description', description)}${meta('property', 'og:url', canonical.href)}
${meta('name', 'twitter:card', image ? 'summary_large_image' : 'summary')}${meta('name', 'twitter:title', title)}${meta('name', 'twitter:description', description)}
${image ? meta('property', 'og:image', image) + meta('property', 'og:image:alt', description) + meta('name', 'twitter:image', image) + meta('name', 'twitter:image:alt', description) : ''}
${dimensions ? meta('property', 'og:image:width', String(dimensions.width)) + meta('property', 'og:image:height', String(dimensions.height)) : ''}
<link rel="alternate" type="application/json+oembed" href="${escapeHtml(discovery.href)}" title="${escapeHtml(title)}">
<link rel="iframely" type="text/html" href="${escapeHtml(embed.href)}" media="height: ${embedHeight(null)}">
<style>html,body{margin:0;background:#0a0a0f;color:#f2f4f8;font:14px system-ui,sans-serif}main{height:${height}px;display:grid;grid-template-rows:minmax(0,1fr) auto}section{position:relative;display:grid;place-items:center;overflow:hidden}img{height:100%;width:100%;object-fit:contain}iframe{position:absolute;inset:0;width:100%;height:100%;border:0;visibility:hidden}main[data-live] iframe{visibility:visible}main[data-live] #preview{display:none}footer{padding:5px 12px;text-align:right}a{color:#c4d8ff}p{padding:8px}</style>
</head><body><main id="embed" data-viewer="${escapeHtml(viewer)}" data-height="${height}">
<section aria-label="${escapeHtml(title)}" id="chart">
${chart.preview ? `<img id="preview" data-holochart-poster src="${base}${options.route}/${id}/preview.png" alt="${escapeHtml(description)}"${dimensions ? ` width="${dimensions.width}" height="${dimensions.height}"` : ''}>` : `<p id="preview">${escapeHtml(description)}</p>`}
</section><footer>${options.route === 'c' ? `<a href="${escapeHtml(open)}">Open full chart viewer</a> · ` : ''}<a href="${escapeHtml(playground)}" target="_blank" rel="noopener noreferrer">Holochart · Open in playground</a>${options.reportUrl ? ` · <a href="${escapeHtml(options.reportUrl)}" target="_blank" rel="noopener noreferrer">Report this chart</a>` : ''}</footer>
</main><script>${boot}</script></body></html>`;
}

export const EMBED_HEADERS = {
  'content-type': 'text/html; charset=utf-8',
  'content-security-policy': `default-src 'none'; script-src 'sha256-${bootHash}'; style-src 'unsafe-inline'; img-src 'self'; frame-src 'self'; base-uri 'none'; form-action 'none'`,
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  'referrer-policy': 'no-referrer',
};
