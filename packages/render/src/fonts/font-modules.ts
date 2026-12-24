/**
 * The font modules of the ESM build by face: the full faces and their Latin subsets, each a lazy
 * chunk exporting a `data:` URL, except the regular subset, which is here. Loaded with the text
 * runtime (`primitives/text-runtime.ts`).
 */
import { LATIN_REGULAR } from './embedded-latin.ts';

const url = (module: { default: string }): string => module.default;

export const FONT_MODULES: Readonly<Record<string, () => Promise<string>>> = {
  regular: () => import('./generated/texgyreheros-regular.ts').then(url),
  bold: () => import('./generated/texgyreheros-bold.ts').then(url),
  italic: () => import('./generated/texgyreheros-italic.ts').then(url),
  bolditalic: () => import('./generated/texgyreheros-bolditalic.ts').then(url),
  'latin-regular': () => Promise.resolve(LATIN_REGULAR),
  'latin-bold': () => import('./latin-generated/holochart-latin-bold.ts').then(url),
  'latin-italic': () => import('./latin-generated/holochart-latin-italic.ts').then(url),
  'latin-bolditalic': () => import('./latin-generated/holochart-latin-bolditalic.ts').then(url),
};
