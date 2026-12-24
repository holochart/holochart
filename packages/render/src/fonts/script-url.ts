/**
 * Where the running classic script was loaded from. Its companion scripts, fonts and data are
 * resolved next to it. A module of its own, so a companion that needs the URL does not bundle the
 * embedded font.
 */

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
