/**
 * The default classic script embeds the regular Latin subset. Additional styles and
 * glyphs are loaded from the OTF files shipped next to the script, in `fonts/`.
 *
 * The script's URL is read while the script first runs (`document.currentScript` is only set
 * then). If it can't be found (e.g. the bundle was concatenated into another file), the fonts
 * resolve against the page URL; pages that serve them elsewhere set
 * `configureText({ defaultFontFaces })`.
 */
import type { DefaultFontFile } from './default-font-files.ts';
import { LATIN_REGULAR } from './embedded-latin.ts';
import { SCRIPT_URL } from './script-url.ts';

/** Folder next to the script that holds the font files (see the holochart package's `files`). */
export const SCRIPT_FONTS_FOLDER = 'fonts/';

/** URL of a font file shipped next to the script at `scriptURL` (else next to the page). */
export function scriptFontURL(file: string, scriptURL: string | undefined = SCRIPT_URL): string {
  const base = scriptURL ?? (typeof document === 'undefined' ? undefined : document.baseURI);
  return base ? new URL(SCRIPT_FONTS_FOLDER + file, base).href : SCRIPT_FONTS_FOLDER + file;
}

const face = (kind: string, weight: number, style: 'normal' | 'italic'): DefaultFontFile => ({
  weight,
  style,
  load: () => Promise.resolve(scriptFontURL(`texgyreheros-${kind}.otf`)),
  latin: {
    load: () =>
      Promise.resolve(
        kind === 'regular' ? LATIN_REGULAR : scriptFontURL(`holochart-latin-${kind}.otf`),
      ),
  },
});

/** Same faces as `default-font-files.ts`, as files next to the script. */
export const DEFAULT_FONT_FILES: readonly DefaultFontFile[] = [
  face('regular', 400, 'normal'),
  face('bold', 700, 'normal'),
  face('italic', 400, 'italic'),
  face('bolditalic', 700, 'italic'),
];
