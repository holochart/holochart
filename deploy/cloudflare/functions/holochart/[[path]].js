// @ts-check
/**
 * Option B: a Pages Function for the mk7s.dev Pages project. Copy this file to
 * `functions/holochart/[[path]].js`, `proxy.js` and `sharing.js` to the project (next to `functions/`)
 * in the mk7s.dev project; it then answers `/holochart` and `/holochart/*`. See
 * docs/release/docs-hosting.md.
 */
import { serveHolochart } from '../../sharing.js';

/** @param {{ request: Request, env: import('../../sharing.js').SharingEnv, waitUntil: (task: Promise<unknown>) => void }} context */
export function onRequest(context) {
  return serveHolochart(context.request, context.env, fetch, {
    cache: /** @type {CacheStorage & {default?: Cache}} */ (caches).default,
    waitUntil: (task) => context.waitUntil(task),
  });
}
