# @mk7s/holochart-locales

One module per locale: UI strings, month and day names, number separators and date formats.
`src/locales/` is derived from plotly.js's locales (MIT, see `THIRD_PARTY_NOTICES.md`);
`src/holochart/` holds Holochart's own strings that Plotly's dictionaries lack. The
`./scripts/*` entry ships each locale as a script for the IIFE build.

General rules: [root AGENTS.md](../../AGENTS.md).

## Tests

- Unit: `pnpm test packages/locales` and `tests/a11y/summary-locales.test.ts`.

## Rules

- Holochart's own strings (`src/holochart/`) exist only for the locales listed there; add a
  locale's file there to translate them.
- Keep the plotly.js attribution in each derived file.

## Public API

Everything `src/index.ts` exports is public and stable unless its TSDoc says `@experimental`
or `@internal` ([root AGENTS.md § Public API](../../AGENTS.md#public-api)). A new stable or
experimental export is also listed by name in `packages/holochart/src/exports.ts` (or
`exports-3d.ts`). After any export change run `pnpm api:report` and read the diff of
`api-reports/holochart-locales.api.md`.
