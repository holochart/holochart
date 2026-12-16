# Plotly mock corpus

The runner draws the initial frame for every Plotly.js 4.1.1 image mock in Chromium with SwiftShader.
It registers the Holochart full bundle and both optional map packages, then feeds each figure to
`newPlot`. Validation records the original path, code, and message for every issue reported by
Holochart's schema, including unsupported traces and unknown attributes. External browser requests
are blocked so figures with remote dependencies run under the same conditions in CI.

```sh
pnpm exec playwright install chromium
pnpm test:plotly-corpus
pnpm test:plotly-corpus --check
pnpm test:plotly-corpus --visual
pnpm test:plotly-corpus --mock 0 --mock polar_scatter --compare
```

Open `test-results/plotly-corpus/index.html` after a comparison to see the two engines side by
side. Comparison mode fetches the integrity-pinned `plotly.js-dist-min` browser build. The full
run writes per-mock diagnostics to `results.json` and the rates and top 20 dropped attributes to
`summary.md`. Use `--out PATH` to put those files in a separate directory.

`--visual` compares the chart rectangles from both engines with pixelmatch. A pass requires
at most 2% differing pixels, using a per-pixel color threshold of 0.1 and ignoring detected
antialiasing. Both engines receive the original figure in separate browser pages, so differences
in their defaults count toward the score and render errors are attributed to the correct engine.
External requests are blocked. A mixed figure contributes its whole-chart
score once to each trace type it uses. Each pass rate includes unscored cases in the denominator.
The raw report records the per-mock scores and errors. Holochart releases attach both reports.

`--check` requires the same mock IDs as `baseline.json` and fails if any mock's result gets worse.
The classifications in descending order are a first frame without schema diagnostics, a first
frame with diagnostics, a first frame with an unsupported trace, and a rejected first draw or an
uncaught browser error during that draw. Visual comparison covers the first frame. Animation and
interactions have separate suites. Declared attributes with
incomplete drawing support can pass schema validation. Use `--update-baseline` to record an
intentional baseline update after reviewing the full results.

## Vendored fixtures

`vendor/plotly-4.1.1.json.gz` contains all 1,308 files from `test/image/mocks` at the Plotly.js
[v4.1.1 commit](https://github.com/plotly/plotly.js/tree/0aabc3c5cc4f1d91fd6dd3846c5353de1beb0885/test/image/mocks).
The gzip contains an object keyed by filename stem. Each value holds the upstream JSON file as
UTF-8 text, including its original formatting. The Plotly.js MIT license is included in
`vendor/LICENSE.plotly`.

To reproduce the vendor archive, run these commands from the repository root.

```sh
scratch=$(mktemp -d)
plotly_commit=0aabc3c5cc4f1d91fd6dd3846c5353de1beb0885
curl -fLsS "https://codeload.github.com/plotly/plotly.js/tar.gz/$plotly_commit" -o "$scratch/upstream.tar.gz"
tar -xzf "$scratch/upstream.tar.gz" -C "$scratch" --strip-components=1 \
  --wildcards '*/test/image/mocks/*.json' '*/LICENSE'
cp "$scratch/LICENSE" tools/mock-runner/vendor/LICENSE.plotly
python3 - "$scratch/test/image/mocks" <<'PY'
import gzip, json, pathlib, sys

mocks = pathlib.Path(sys.argv[1])
fixtures = {path.stem: path.read_bytes().decode('utf-8') for path in sorted(mocks.glob('*.json'))}
assert len(fixtures) == 1308
with open('tools/mock-runner/vendor/plotly-4.1.1.json.gz', 'wb') as archive:
    with gzip.GzipFile(fileobj=archive, filename='', mode='wb', mtime=0) as out:
        out.write(json.dumps(fixtures, separators=(',', ':'), ensure_ascii=False).encode('utf-8'))
PY
```
