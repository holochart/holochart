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
import { coversLatin } from './latin-coverage.ts';

/** Folder next to the script that holds the font files (see the holochart package's `files`). */
export const SCRIPT_FONTS_FOLDER = 'fonts/';

/** URL of the running script, if it can be determined. Exported for tests. */
export function findScriptURL(doc: Document | undefined): string | undefined {
  if (!doc) return undefined;
  const current = doc.currentScript as { src?: unknown } | null;
  if (current && typeof current.src === 'string' && current.src !== '') return current.src;
  // Not evaluated as the first run of a classic script: look for the Holochart script tag.
  const scripts = doc.getElementsByTagName('script');
  for (let i = scripts.length - 1; i >= 0; i--) {
    const src = scripts[i]?.src ?? '';
    if (/\/holochart[^/]*\.js([?#]|$)/.test(src)) return src;
  }
  return undefined;
}

/** Captured at evaluation time, while `document.currentScript` is still this script. */
export const SCRIPT_URL = findScriptURL(typeof document === 'undefined' ? undefined : document);

/** URL of a font file shipped next to the script at `scriptURL` (else next to the page). */
export function scriptFontURL(file: string, scriptURL: string | undefined = SCRIPT_URL): string {
  const base = scriptURL ?? (typeof document === 'undefined' ? undefined : document.baseURI);
  return base ? new URL(SCRIPT_FONTS_FOLDER + file, base).href : SCRIPT_FONTS_FOLDER + file;
}

let blobReadable: Promise<boolean> | undefined;

function canReadBlobFont(): Promise<boolean> {
  if (
    typeof fetch !== 'function' ||
    typeof Blob === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  )
    return Promise.resolve(false);
  return (blobReadable ??= (async () => {
    let probe: string | undefined;
    try {
      probe = URL.createObjectURL(new Blob());
      return (await fetch(probe)).ok;
    } catch {
      return false;
    } finally {
      if (probe) URL.revokeObjectURL(probe);
    }
  })());
}

/** Text workers at blob: URLs inherit the page's CSP. Retain the previous direct-URL path
 * when a policy allows the hosted font but not local blob URLs in `connect-src`.
 */
export async function sharedFontURL(source: string): Promise<string | undefined> {
  if (!/^https?:/i.test(source)) return;
  try {
    if (!(await canReadBlobFont())) return;
    const response = await fetch(source);
    if (response.ok) {
      const bytes = await response.blob();
      if (bytes.size) return URL.createObjectURL(bytes);
    }
  } catch {
    // For example, a host without CORS, or a restricted browser API. Let existing loaders try.
  }
}

const face = (kind: string, weight: number, style: 'normal' | 'italic'): DefaultFontFile => ({
  file: `texgyreheros-${kind}.otf`,
  weight,
  style,
  load: () => Promise.resolve(scriptFontURL(`texgyreheros-${kind}.otf`)),
  shareFetch: sharedFontURL,
  latin: {
    startup: kind === 'regular',
    covers: coversLatin,
    load: async () => {
      // The regular bytes normally come from the script. Under a policy that blocks
      // local blob URLs, keep the network URL path available to the text engine.
      if (kind === 'regular' && (await canReadBlobFont())) return LATIN_REGULAR;
      return scriptFontURL(`holochart-latin-${kind}.otf`);
    },
    shareFetch: sharedFontURL,
  },
});

/** Same faces as `default-font-files.ts`, as files next to the script. */
export const DEFAULT_FONT_FILES: readonly DefaultFontFile[] = [
  face('regular', 400, 'normal'),
  face('bold', 700, 'normal'),
  face('italic', 400, 'italic'),
  face('bolditalic', 700, 'italic'),
];
