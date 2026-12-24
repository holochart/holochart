/**
 * Loads one face of the built-in default font: its bytes for troika and a CSS `FontFace` for the
 * metrics oracle. Part of the lazy text chunk (`text-runtime.ts`), so the first script holds only
 * the choice of a face (`text-fonts.ts`).
 *
 * The shipped faces are handed over as bytes: no `data:` or `blob:` URL is requested, so a Content
 * Security Policy needs no exception for them, and one download serves both consumers.
 */
import { loadTextEngine } from './text-engine.ts';
import { embeddedFonts, type BuiltinFace } from './text-state.ts';

let loads = 0;
let errorReported = false;

/**
 * Make `face` drawable and measurable, or mark it failed and log the first error. `isCurrent` turns
 * false when the app replaces the faces meanwhile.
 */
export async function loadFontFace(
  face: BuiltinFace,
  isCurrent: () => boolean,
  changed: () => void,
): Promise<void> {
  try {
    await load(face, isCurrent, changed);
  } catch (error) {
    face.failed = true;
    if (errorReported) return;
    errorReported = true;
    console.error('[holochart] could not load the built-in default font:', error);
  }
}

async function load(
  face: BuiltinFace,
  isCurrent: () => boolean,
  changed: () => void,
): Promise<void> {
  const source = await face.load();
  if (!isCurrent()) return; // replaced while its chunk loaded
  const embedded = embeddedFontBytes(source);
  const bytes = embedded ?? (face.progressive ? await fetchFontBytes(source) : undefined);
  // A short name instead of a `data:` URL, which would be copied and hashed for every label. A new
  // one per load: the engine caches glyphs by name, and an app can replace the faces.
  const url = embedded ? `holochart:font-${++loads}` : source;
  if (embedded) embeddedFonts.set(url, embedded);
  await Promise.all([
    bytes && loadTextEngine().then((engine) => engine.addFont(url, bytes.buffer)),
    isCurrent() && loadCSSFace(face, bytes?.buffer ?? source, isCurrent),
  ]);
  if (!isCurrent()) return;
  face.url = url;
  changed();
}

/**
 * Register the face for the metrics oracle and wait for it to load. Where font faces are
 * unavailable, blocked or invalid only metrics accuracy suffers: the requested family list is
 * measured instead.
 */
async function loadCSSFace(
  face: BuiltinFace,
  source: string | ArrayBuffer,
  isCurrent: () => boolean,
): Promise<void> {
  if (typeof FontFace === 'undefined' || typeof document === 'undefined' || !document.fonts) return;
  try {
    const cssFace = new FontFace(
      face.family,
      typeof source === 'string' ? `url(${JSON.stringify(source)})` : source,
      { weight: String(face.weight), style: face.style },
    );
    const register = (): void => {
      face.cssFace = cssFace;
      document.fonts.add(cssFace);
    };
    // A pending face in `document.fonts` holds `document.fonts.ready`, and chart readiness with it.
    // The app's own faces should; a shipped face that fills in after the first frame must not.
    if (!face.progressive) register();
    await cssFace.load();
    if (face.progressive && isCurrent()) register();
  } catch {
    // See above.
  }
}

/** The bytes of a base64 `data:` URL. */
function embeddedFontBytes(url: string): Uint8Array<ArrayBuffer> | undefined {
  const comma = url.indexOf(',');
  if (!url.startsWith('data:') || !url.slice(5, comma).endsWith(';base64')) return;
  try {
    return Uint8Array.from(atob(url.slice(comma + 1)), (char) => char.charCodeAt(0));
  } catch {
    return;
  }
}

/** The bytes of a font file next to the classic script. */
async function fetchFontBytes(url: string): Promise<Uint8Array<ArrayBuffer> | undefined> {
  try {
    const response = await fetch(url);
    if (response.ok) return new Uint8Array(await response.arrayBuffer());
  } catch {
    // For example a host without CORS or a page opened from disk: each consumer tries the URL.
  }
  return;
}
