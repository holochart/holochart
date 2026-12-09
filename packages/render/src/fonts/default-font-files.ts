/**
 * ESM delivery of the built-in default font (TeX Gyre Heros, GUST Font License).
 * The regular Latin subset travels with the lazy text runtime. Other styles and the
 * full faces load only when needed. The classic builds substitute their own sources.
 */
import type { TextFontStyle } from '../primitives/text-fonts.ts';
import { DEFAULT_FONT_FILES as FULL_FACES } from './default-font-files.full.ts';
import { coversLatin } from './latin-coverage.ts';

/** One face of the built-in default font. */
interface FontSource {
  /** Resolve the face's URL (a `data:` URL here), loading its chunk on first call. */
  readonly load: () => Promise<string>;
  /** The classic build can share one fetch of a shipped HTTP file across both consumers. */
  readonly shareFetch?: (source: string) => Promise<string | undefined>;
}

export interface DefaultFontFile extends FontSource {
  /** File name in the package's `fonts/` folder. */
  readonly file: string;
  readonly weight: number;
  readonly style: TextFontStyle;
  /** When supplied, use the smaller face for strings in its coverage. */
  readonly latin?: FontSource & {
    /** Embedded regular face. It can also stand in while another style is loading. */
    readonly startup?: boolean;
    readonly covers: (text: string) => boolean;
  };
}

const latinLoaders: Record<string, () => Promise<string>> = {
  // The first text draw already requires this chunk. Do not add a separate font request,
  // nor make applications that never draw text pay for the embedded starter.
  'texgyreheros-regular.otf': () =>
    import('../primitives/text-runtime.ts').then((m) => m.LATIN_REGULAR),
  'texgyreheros-bold.otf': () =>
    import('./latin-generated/holochart-latin-bold.ts').then((m) => m.default),
  'texgyreheros-italic.otf': () =>
    import('./latin-generated/holochart-latin-italic.ts').then((m) => m.default),
  'texgyreheros-bolditalic.otf': () =>
    import('./latin-generated/holochart-latin-bolditalic.ts').then((m) => m.default),
};

export const DEFAULT_FONT_FILES: readonly DefaultFontFile[] = FULL_FACES.map((face) => ({
  ...face,
  latin: {
    covers: coversLatin,
    load: latinLoaders[face.file]!,
    startup: face.file === 'texgyreheros-regular.otf',
  },
}));
