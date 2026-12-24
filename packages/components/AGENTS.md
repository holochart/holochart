# @mk7s/holochart-components

Figure furniture: axes, title, legend, colorbar, annotations, shapes, images, selections, hover
labels, modebar, range selector and slider, sliders and update menus. Each lives in its own
folder and registers through the runtime's component contract.

General rules: [root AGENTS.md](../../AGENTS.md).

## Tests

- Unit: `pnpm test packages/components`.
- Visual: `pnpm test:visual -g '<component>'` (for example `axes`, `legends`, `shapes`).
- Interaction (menus, sliders, dragging shapes, the modebar): `pnpm test:interaction`.

## Rules

- DOM-drawn parts (hover labels, menus, sliders) are exempt from the visual test's per-window
  limit because OS fonts differ; check them in the interaction suite instead.
- `@mk7s/holochart/core` loads components on demand. A new component goes in
  `packages/holochart/src/on-demand/` too, with the layout attributes that need it.
- Layout attributes are defined in core's schema: change it there and regenerate.

## Public API

Everything `src/index.ts` exports is public and stable unless its TSDoc says `@experimental`
or `@internal` ([root AGENTS.md § Public API](../../AGENTS.md#public-api)). A new stable or
experimental export is also listed by name in `packages/holochart/src/exports-core.ts`. After any
export change run `pnpm api:report` and read the diff of `api-reports/holochart-components.api.md`.
