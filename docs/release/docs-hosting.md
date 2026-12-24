# Docs hosting

The docs site (`apps/docs`, VitePress, `base: '/holochart/'`) is served at
**https://mk7s.dev/holochart/**. A Pages Function in the **mk7s** project forwards that path
to the separate **holochart-docs** Cloudflare Pages project.

## How it's published (current)

Build the chart packages first, then use the docs deploy script from this checkout:

```bash
pnpm build:packages
pnpm docs:publish --branch preview  # build and deploy the full docs to a preview branch
pnpm docs:publish                  # build and deploy the full docs to production
```

[`scripts/publish-docs-mk7s.mjs`](../../scripts/publish-docs-mk7s.mjs):

1. Builds `@mk7s/holochart-docs`, including the generated schema and API pages. `--skip-build`
   reuses the existing full build. Staging stops before upload if the build is missing the
   shared viewer, playground, or a required viewer script, including the on-demand slide writer.
2. Stages that build under `holochart/` in a temporary folder, with `_headers` and `_redirects`
   at the upload root.
3. Deploys that folder to **holochart-docs**. It does not modify or redeploy the **mk7s** project.
   Authenticate with Wrangler before running the deploy.

Add `--stage-only /path/to/new-directory` to inspect the Pages upload locally without deploying
it. Combine with `--branch preview` to include the preview's `noindex` response header.
If the site exceeds the [Pages Free file limit](https://developers.cloudflare.com/pages/platform/limits/#files)
the upload keeps the full VitePress page chunks and maps the lean hydration URLs to them with
one Pages rewrite. That keeps the HTML pages, Markdown and client-side navigation available.

For a viewer rollout without publishing, use the full docs artifact and follow the
[static sharing checks](../../deploy/sharing/README.md#public-staging-handoff).
The two Parquet paths can also be tested on either the served Pages stage or the HTTPS preview.
The check opens a local fixture and runs the docs example, verifying that both load the compressed
engine and signed Parquet extension from the docs origin.

```bash
DOCS_RENDER_BASE_URL=http://127.0.0.1:5341/holochart/ \
  pnpm --filter @mk7s/holochart-docs check:render open-data.spec.ts -g 'opens sample.parquet|Parquet docs example'
```

## Pages proxy and CI deployment

```
browser ── https://mk7s.dev/holochart/guide/ ──► proxy on mk7s.dev (Worker route or Pages Function)
                                                   │ same path
                                                   ▼
                          https://holochart-docs.pages.dev/holochart/guide/   (Pages project)
```

### What CI deploys

[`.github/workflows/docs.yml`](../../.github/workflows/docs.yml) deploys production on pushes to
`main` and manual runs on `main`, using the `docs` environment. Pull requests to `main` from a
branch in this repository use `docs-preview` and a separate `pr-<number>` Pages branch.

The deploy job is **skipped** until the repository variable `DOCS_DEPLOY_ENABLED` is `true`
(maintainer setup, step 5). Set anything else to pause deploys; the daily check below then reports
the site as soon as it falls behind. Delete the variable to stop both.

1. Fails before building if `CLOUDFLARE_API_TOKEN` or `CLOUDFLARE_ACCOUNT_ID` is missing.
2. Builds the packages and `pnpm --filter @mk7s/holochart-docs build`.
3. Stages `apps/docs/.vitepress/dist` as `holochart/` inside the deploy folder, so
   `holochart-docs.pages.dev/holochart/…` has exactly the final URLs. It also writes a `_redirects`
   file (`/` → `/holochart/`) and a `_headers` rule that marks the `*.pages.dev` mirror `noindex`
   (the proxy strips that header on mk7s.dev).
4. Deploys with `cloudflare/wrangler-action` to the Pages project `holochart-docs` (override with
   `CLOUDFLARE_PAGES_PROJECT`). PR previews carry `noindex` and the deployment job links to them.

After a production deploy, the workflow checks the live site
([`live-check.ts`](../../apps/docs/scripts/live-check.ts)): the commit in `version.json`, the home
page and its script, a chart page, `llms.txt`, a figure schema, a gallery thumbnail, the shared
viewer and a missing page. [`docs-live.yml`](../../.github/workflows/docs-live.yml) repeats it once
a day and allows the site to be three hours behind `main`. A failed deploy or check opens the issue
"Docs site nightly failures", or adds a comment to it. To run the check by hand:

```sh
pnpm --filter @mk7s/holochart-docs check:live
```

The CI `docs build` job (ci.yml) still builds the site on every PR. Forks and Dependabot PRs do
not run the credentialed preview deploy.

The proxy is **not** deployed by CI; it changes the mk7s.dev zone, so a maintainer deploys it once.

## Proxy code

[`deploy/cloudflare/`](../../deploy/cloudflare/):

| File                              | Purpose                                                                                                                                                 |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `proxy.js`                        | Shared logic: forwards `/holochart/*`, redirects `/holochart` → `/holochart/`, keeps redirects on mk7s.dev, strips `X-Robots-Tag`, 404s everything else |
| `worker.js` + `wrangler.toml`     | Option A: a Worker on the route `mk7s.dev/holochart*`                                                                                                   |
| `functions/holochart/[[path]].js` | Option B: a Pages Function inside the mk7s.dev Pages project                                                                                            |

Both read an optional `DOCS_ORIGIN` variable (default `https://holochart-docs.pages.dev`), which
also lets you point mk7s.dev at a preview deployment.

- **Option A (Worker route)** keeps the mk7s.dev project untouched and can be deployed from this
  repo. Worker routes on a proxied zone run in front of the Pages custom domain; verify with the
  checks below after deploying.
- **Option B (Pages Function)** keeps everything inside the mk7s.dev project (no zone-level
  route), but lives in that project's repository and deploys with it. Functions count against the
  Pages Functions request quota; static mk7s.dev pages are unaffected.

Use one, not both.

## Maintainer setup

1. **Cloudflare account id:** dashboard → Workers & Pages → the account id in the right sidebar
   (or `npx wrangler whoami`).
2. **Pages project:** create a Direct Upload project named `holochart-docs` with production branch
   `main`: dashboard → Workers & Pages → Create → Pages → Upload assets (upload any placeholder),
   or `npx wrangler pages project create holochart-docs --production-branch=main`.
3. **API token for CI:** My Profile → API Tokens → Create custom token with
   **Account → Cloudflare Pages → Edit** on this account only. Nothing else (no zone permissions).
4. **GitHub environments** (Settings → Environments): restrict `docs` to `main` and allow
   `refs/pull/*/merge` for `docs-preview`. In each environment set `CLOUDFLARE_API_TOKEN` (step 3)
   and `CLOUDFLARE_ACCOUNT_ID` (step 1). If using a different project, set
   `CLOUDFLARE_PAGES_PROJECT`. Neither environment should supply Worker-route credentials.
5. **Switch the deploy on:** Settings → Secrets and variables → Actions → Variables, set
   `DOCS_DEPLOY_ENABLED` = `true`. Verify production from a `main` deploy and preview from a
   same-repository PR.
6. **Proxy, option A (Worker):** with an account that can edit Workers and Workers Routes on the
   mk7s.dev zone (a separate, local token or `wrangler login`; not the CI token):
   ```sh
   cd deploy/cloudflare
   npx wrangler deploy        # creates holochart-docs-proxy and the mk7s.dev/holochart* route
   ```
   The `mk7s.dev` DNS record must be proxied (orange cloud), which it is for a Pages custom domain.
7. **Proxy, option B (Pages Function):** in the mk7s.dev project, copy
   `deploy/cloudflare/functions/holochart/[[path]].js` to `functions/holochart/[[path]].js` and
   copy `deploy/cloudflare/proxy.js` and `deploy/cloudflare/sharing.js` to the project root (next
   to `functions/`), then deploy mk7s.dev as usual. Make sure mk7s.dev has no `holochart/` static
   folder or `_redirects` rule that would shadow the function.
8. **Verify:**
   ```sh
   curl -sI https://mk7s.dev/holochart | grep -i location          # → https://mk7s.dev/holochart/
   curl -sI https://mk7s.dev/holochart/ | grep -iE '^(HTTP|x-robots)'  # 200, no X-Robots-Tag
   curl -sI https://holochart-docs.pages.dev/holochart/ | grep -i x-robots  # noindex
   ```
   Then click through a few pages and check that content-addressed assets load from
   `/holochart/assets/…` with `Cache-Control: public, max-age=31536000, immutable`.
   For a Pages-only sharing preview, use `deploy/sharing/check-static.mjs --preview` to
   check the viewer's versioned scripts and their CORS headers. Revalidating HTML and
   the viewer's version pointer should not get immutable caching.

## Notes

- The docs site should set its canonical host to mk7s.dev (for example VitePress
  `sitemap.hostname: 'https://mk7s.dev/holochart/'`), so search engines index mk7s.dev only.
- Rollback: Cloudflare dashboard → the `holochart-docs` project → Deployments → pick a previous
  deployment → Rollback. The proxy needs no change.
- `wrangler-action` installs wrangler with npm at deploy time (outside the pnpm workspace, so
  pnpm's `minimumReleaseAge` does not apply to it). Pin `wranglerVersion` in docs.yml if you want
  a fixed version.
