/**
 * ESM delivery of the built-in default font (TeX Gyre Heros, GUST Font License).
 * The regular Latin subset travels with the lazy text runtime. Other styles and the
 * full faces load only when needed. The classic builds substitute their own sources.
 */
import type { TextFontStyle } from '../primitives/text-fonts.ts';

/** Where the bytes of a face come from. */
export interface FontSource {
  /** Resolve the face's URL (a `data:` URL here), loading its chunk on first call. */
  readonly load: () => Promise<string>;
}

/** One face of the built-in default font. */
export interface DefaultFontFile extends FontSource {
  readonly weight: number;
  readonly style: TextFontStyle;
  /** When supplied, the smaller face for text the subset covers (`latin-coverage.ts`). */
  readonly latin?: FontSource;
}

/**
 * The table of font modules is in the text runtime's chunk, which the first text draw requires
 * anyway, together with the regular Latin subset: no separate font request for plain labels, and
 * charts without text pay for neither.
 */
const load = (file: string) => (): Promise<string> =>
  import('../primitives/text-runtime.ts').then((m) => m.FONT_MODULES[file]!());

const face = (kind: string, weight: number, style: TextFontStyle): DefaultFontFile => ({
  weight,
  style,
  load: load(kind),
  latin: { load: load(`latin-${kind}`) },
});

/** The faces: 400/700 × upright/italic. The regular one is first: its subset stands in for others. */
export const DEFAULT_FONT_FILES: readonly DefaultFontFile[] = [
  face('regular', 400, 'normal'),
  face('bold', 700, 'normal'),
  face('italic', 400, 'italic'),
  face('bolditalic', 700, 'italic'),
];
