// @ts-check
/**
 * Option A: a Worker on the route `mk7s.dev/holochart*` (wrangler.toml) that proxies the docs to
 * the `holochart-docs` Pages project. Deploy with `npx wrangler deploy` from this directory; see
 * docs/release/docs-hosting.md.
 */
import { serveHolochart } from './sharing.js';

export default {
  /**
   * @param {Request} request
   * @param {import('./sharing.js').SharingEnv} env
   * @param {{waitUntil: (task: Promise<unknown>) => void}} ctx
   */
  fetch(request, env, ctx) {
    return serveHolochart(request, env, fetch, {
      cache: /** @type {CacheStorage & {default?: Cache}} */ (caches).default,
      waitUntil: (task) => ctx.waitUntil(task),
    });
  },
};
