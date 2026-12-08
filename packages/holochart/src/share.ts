/** Opt-in sharing helpers. Import this entry without installing any built-in traces. */
export {
  createShareLink,
  createSharePayload,
  decodeShareFragment,
  decodeSharePayload,
  DEFAULT_SHARE_LINK_LIMIT,
  encodeShareFragment,
  shareFigure,
} from '@mk7s/holochart-core/share';
export type {
  ShareFragment,
  ShareLink,
  SharePayload,
  SharePayloadOptions,
  ShareTemplate,
  ShareTheme,
  ShareView,
} from '@mk7s/holochart-core/share';
export { chartToSharePayload, fromSharePayload } from '@mk7s/holochart-runtime/share';
export type { ChartToShareOptions } from '@mk7s/holochart-runtime/share';
