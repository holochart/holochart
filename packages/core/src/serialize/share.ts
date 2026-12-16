/** Share payload v1 (V4-L1). A portable figure plus the view metadata not present in it. */
import type { FigureInput } from '../defaults/types.ts';
import { isPlainObject } from '../util/objects.ts';
import { decodeFigure, encodeFigure } from './serialize.ts';
import type { EncodedFigure, EncodeFigureOptions, JSONValue } from './serialize.ts';
import { isTypedArraySpec } from './typed-array.ts';
import { checkShape, fail, walk } from './share-structure.ts';

export type ShareTemplate = string | { readonly [key: string]: JSONValue };

/** An explicit theme choice. The figure's own template wins when no choice is stored. */
export type ShareTheme =
  | { readonly mode: 'fixed'; readonly template: ShareTemplate }
  | { readonly mode: 'auto'; readonly template?: ShareTemplate };

export interface ShareView {
  /** Name of the active frame. Its visible edits are already in the figure snapshot. */
  readonly frame?: string;
}

/** A theme can be shared on its own. Otherwise `figure` is present and holds the settled view. */
export interface SharePayload {
  readonly v: 1;
  readonly holochart: string;
  readonly figure?: EncodedFigure;
  readonly view?: ShareView;
  readonly theme?: ShareTheme;
}

export interface SharePayloadOptions extends EncodeFigureOptions {
  readonly holochart: string;
  readonly view?: ShareView;
  readonly theme?: ShareTheme;
}

export interface ShareFragment {
  /** URL fragment content, without `#`. ASCII, so bytes equal characters. */
  readonly fragment: string;
  readonly bytes: number;
}

export type ShareLink =
  | { readonly kind: 'link'; readonly url: string; readonly bytes: number; readonly limit: number }
  | { readonly kind: 'too-large'; readonly bytes?: number; readonly limit: number };

/** Provisional browser URL budget. Sharing clients may need a smaller limit. */
export const DEFAULT_SHARE_LINK_LIMIT = 64 * 1024;

/** Serialize a raw figure with the same style-function behavior and warnings as figure JSON. */
export function createSharePayload(
  figure: FigureInput | EncodedFigure | undefined,
  options: SharePayloadOptions,
): SharePayload {
  return decodeSharePayload({
    v: 1,
    holochart: options.holochart,
    ...(figure && { figure: { data: [], ...encodeFigure(figure as FigureInput, options) } }),
    ...(options.view && { view: options.view }),
    ...(options.theme && { theme: options.theme }),
  });
}

/** Read the versioned JSON envelope. New readers must continue to accept the v1 shape. */
export function decodeSharePayload(json: unknown): SharePayload {
  const value: unknown = typeof json === 'string' ? JSON.parse(json) : json;
  if (!isPlainObject(value)) fail('expected a payload object');
  if (value['v'] !== 1) fail('unsupported payload version');
  const { holochart, figure, view, theme } = value;
  if (typeof holochart !== 'string' || holochart.length === 0 || holochart.length > 128)
    fail('expected a Holochart version');
  if (figure === undefined && theme === undefined) fail('expected a figure or theme');
  if (figure !== undefined && (!isPlainObject(figure) || !Array.isArray(figure['data'])))
    fail('expected a figure with a data array');
  if (
    view !== undefined &&
    (figure === undefined ||
      !isPlainObject(view) ||
      (view['frame'] !== undefined && typeof view['frame'] !== 'string'))
  )
    fail('invalid view');
  if (theme !== undefined) {
    if (!isPlainObject(theme)) fail('invalid theme');
    const { mode, template } = theme;
    if (mode !== 'auto' && mode !== 'fixed') fail('invalid theme mode');
    if (
      (mode === 'fixed' || template !== undefined) &&
      typeof template !== 'string' &&
      !isPlainObject(template)
    )
      fail('invalid theme template');
  }
  return {
    v: 1,
    holochart,
    ...(figure !== undefined && { figure: figure as EncodedFigure }),
    ...(view !== undefined && { view: view as ShareView }),
    ...(theme !== undefined && { theme: theme as ShareTheme }),
  };
}

/** The figure for a viewer or exporter. An auto theme's template is the saved fallback. */
export function shareFigure(payload: SharePayload): FigureInput | undefined {
  if (!payload.figure) return undefined;
  const figure = decodeFigure(
    walk(
      {
        ...payload.figure,
        ...(payload.theme?.template !== undefined && {
          layout: {
            ...(isPlainObject(payload.figure.layout) && payload.figure.layout),
            template: payload.theme.template,
          },
        }),
      },
      [],
      (record) => {
        if (isTypedArraySpec(record)) checkShape(record.shape);
        return undefined;
      },
    ),
  );
  return figure;
}

/** Deflate the envelope and report the final fragment's byte length before sharing. */
export async function encodeShareFragment(payload: SharePayload): Promise<ShareFragment> {
  return (await import('./share-wire.ts')).encodeShareFragment(payload);
}

/** Attach the snapshot to a viewer URL's fragment only. Never returns a link over `limit`. */
export async function createShareLink(
  payload: SharePayload,
  viewer: string | URL,
  limit = DEFAULT_SHARE_LINK_LIMIT,
): Promise<ShareLink> {
  return (await import('./share-wire.ts')).createShareLink(payload, viewer, limit);
}

/** Inflate a fragment locally without requests for figure data. Accepts a leading `#`. */
export async function decodeShareFragment(fragment: string): Promise<SharePayload> {
  return (await import('./share-wire.ts')).decodeShareFragment(fragment);
}
