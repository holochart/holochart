import type { EncodedFigure, JSONValue } from '../../packages/core/src/serialize/serialize.ts';

export const FORMATS = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  pdf: 'application/pdf',
} as const;

export type RenderFormat = keyof typeof FORMATS;
export interface RenderOptions {
  format: RenderFormat;
  width: number;
  height: number;
  scale: number;
}

export const MAX_UPLOAD = 2 * 1024 * 1024;
export const MAX_IMAGE = 8 * 1024 * 1024;
const DIMENSION = 2400;
const MAX_PIXELS = 4_000_000;
export const PREVIEW: RenderOptions = { format: 'png', width: 1200, height: 630, scale: 1 };
export const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

export class RenderError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function renderOptions(raw: Record<string, unknown>, defaults = PREVIEW): RenderOptions {
  const name = raw['format'] ?? defaults.format;
  const format = name === 'jpg' ? 'jpeg' : name;
  if (typeof format !== 'string' || !Object.hasOwn(FORMATS, format))
    throw new RenderError(400, 'Use png, jpeg, webp, svg or pdf.');
  const integer = (
    key: 'width' | 'height' | 'scale',
    min: number,
    max: number,
    fallback: number,
  ) => {
    const value = Object.hasOwn(raw, key) ? raw[key] : fallback;
    if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max)
      throw new RenderError(400, `${key} must be an integer between ${min} and ${max}.`);
    return value;
  };
  const width = integer('width', 160, DIMENSION, defaults.width);
  const height = integer(
    'height',
    120,
    DIMENSION,
    Object.hasOwn(raw, 'width')
      ? Math.max(120, Math.round((width * defaults.height) / defaults.width))
      : defaults.height,
  );
  const scale = integer('scale', 1, 3, defaults.scale);
  if (width * height * scale ** 2 > MAX_PIXELS)
    throw new RenderError(400, 'The scaled image cannot exceed 4 million pixels.');
  return { format: format as RenderFormat, width, height, scale };
}

export function publishedOptions(format: string, search: URLSearchParams): RenderOptions {
  const raw: Record<string, unknown> = { format };
  for (const [key, value] of search) {
    if (
      !['width', 'height', 'scale'].includes(key) ||
      Object.hasOwn(raw, key) ||
      !/^[0-9]{1,4}$/.test(value)
    )
      throw new RenderError(400, 'Use width, height or scale once, with integer values.');
    raw[key] = Number(value);
  }
  return renderOptions(raw);
}

export interface RenderJob {
  figure: EncodedFigure;
  options: RenderOptions;
  attribution?: boolean;
  describe?: boolean;
}
export interface Rendered {
  bytes: Uint8Array;
  description?: string;
}
export type RunRender = (job: RenderJob) => Promise<Rendered>;

/** Put attribution in the chart itself so it works outside HTML, including vector formats. */
export function withAttribution(figure: EncodedFigure): EncodedFigure {
  const layout = isRecord(figure.layout) ? (figure.layout as Record<string, JSONValue>) : {};
  const annotations = Array.isArray(layout['annotations']) ? layout['annotations'] : [];
  return {
    ...figure,
    layout: {
      ...layout,
      annotations: [
        ...annotations,
        {
          text: 'Made with Holochart',
          xref: 'paper',
          yref: 'paper',
          x: 1,
          y: 0,
          xanchor: 'right',
          yanchor: 'bottom',
          showarrow: false,
          bgcolor: '#111827',
          borderpad: 4,
          font: { color: '#ffffff', size: 12 },
        },
      ],
    },
  };
}
