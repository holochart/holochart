/** Unsubdivided faces for the offline all-in-one script, including deterministic export. */
import type { DefaultFontFile } from './default-font-files.ts';

/** The built-in default font's faces: 400/700 × upright/italic. */
export const DEFAULT_FONT_FILES: readonly DefaultFontFile[] = [
  {
    weight: 400,
    style: 'normal',
    load: () => import('./generated/texgyreheros-regular.ts').then((m) => m.default),
  },
  {
    weight: 700,
    style: 'normal',
    load: () => import('./generated/texgyreheros-bold.ts').then((m) => m.default),
  },
  {
    weight: 400,
    style: 'italic',
    load: () => import('./generated/texgyreheros-italic.ts').then((m) => m.default),
  },
  {
    weight: 700,
    style: 'italic',
    load: () => import('./generated/texgyreheros-bolditalic.ts').then((m) => m.default),
  },
];
