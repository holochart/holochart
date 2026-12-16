import type { ImageFormat } from '@mk7s/holochart';

export const MIME = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  pdf: 'application/pdf',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
} satisfies Record<ImageFormat, string>;

export function isFormat(value: string): value is ImageFormat {
  return Object.hasOwn(MIME, value);
}

export function decodeExport(url: string, format: ImageFormat): Buffer {
  const prefix = `data:${MIME[format]};base64,`;
  if (!url.startsWith(prefix) || url.length === prefix.length) {
    throw new Error(`Chromium did not return a ${format} export`);
  }
  return Buffer.from(url.slice(prefix.length), 'base64');
}
