# @mk7s/holochart-render

The three.js layer: the renderer and its backend interface, viewports, GPU primitives (markers,
lines, meshes, text), picking, geometry helpers, colorscale textures, capability checks and the
built-in fonts. Subpath entries: `./geometry`, `./line-append`, `./line-geometry`, `./line-splice`,
`./marker-gradient`, `./picking`, `./fonts/*`.

General rules: [root AGENTS.md](../../AGENTS.md). Background:
[ARCHITECTURE.md § Rendering pipeline](../../ARCHITECTURE.md#rendering-pipeline).

## Tests

- Unit: `pnpm test packages/render`; 90% coverage threshold.
- Visual: `pnpm test:visual -g _dev/` covers the primitive-level examples in `examples/_dev/`;
  a primitive change usually moves many baselines, see
  [CONTRIBUTING.md § Visual regression tests](../../CONTRIBUTING.md#visual-regression-tests) on
  exact diffs.
- `tests/architecture/renderer-boundary.test.ts`: concrete renderer types (`WebGLRenderer`)
  appear only inside an interface with an explicit backend tag.

## Rules

- Primitives are instanced or batched; nothing here creates one object per data point.
- `src/fonts/generated/` is written by `node scripts/fonts/generate-default-fonts.ts`.
- The small Latin faces (`fonts/holochart-latin-*.otf`, `src/fonts/latin-generated/` and
  `latin-extra.generated.ts`) are written by `python3 scripts/fonts/generate-latin-subsets.py`, which
  pins its `fonttools` version.
- The text engine asks for a face by name (`holochart:font-1`) and gets its bytes from `addFont`, which
  the troika patch in `patches/` adds. Don't hand it a `blob:` or `data:` URL: policies block those.
- Every GPU resource has a dispose path; the leak test in `tests/interaction/leak.spec.ts`
  checks it.

## Public API

Everything `src/index.ts` exports is public and stable unless its TSDoc says `@experimental`
or `@internal` ([root AGENTS.md § Public API](../../AGENTS.md#public-api)). A new stable or
experimental export is also listed by name in `packages/holochart/src/exports-core.ts`. After any
export change run `pnpm api:report` and read the diff of `api-reports/holochart-render*.api.md`.
