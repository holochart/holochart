# Holochart share payload v1

Use a single transport for links, embeds, CLI output and future slide/preview services. The
plain form is JSON. The compact form puts the same payload into a URL fragment without a server.

```json
{
  "v": 1,
  "holochart": "0.1.0-alpha.0",
  "figure": { "data": [{ "type": "bar", "y": [3, 7, 4] }] },
  "theme": { "mode": "fixed", "template": "plotly_white" }
}
```

`v` identifies the payload contract. `holochart` records the authoring engine version, not the
reader's version. Future readers must retain their v1 decoder. A payload can omit `figure` only
when sharing a theme. A theme's `template` is a name or inline JSON template. `auto` may carry a
template as the author's fallback. A consumer that implements automatic themes can resolve the host
scheme before rendering.

The figure uses the same JSON encoding as `chartToJSON`. Its input layout already carries
committed axis ranges, box/lasso selections, settled 3D camera and 2.5D tilt. A globe orbit
updates `geo.projection.rotation`, and polar zoom updates `polar.radialaxis.range`. Legend
visibility is committed to trace data. Only the current animation frame indicator needs a separate field
(`view.frame`). Restoring it updates playback controls without replaying edits into the saved
figure. A snapshot does not promise to save an unfinished pointer gesture, hover, or a camera
in the middle of an automatic rotation.

## Fragment wire format

1. In the JSON figure, replace each known typed-array spec's base64 `bdata` with `null`. Record
   its object's path relative to `figure` and its byte length as a `buffers` entry of the form
   `{"path":["data",0,"y"],"size":24}`. In a path, integers index arrays and strings name object
   properties. Data bytes follow in the same order as the descriptors.
2. Encode the JSON header `{"payload": <payload>, "buffers": [...]}` as UTF-8. Prefix the header
   with its byte length as an unsigned 32-bit big-endian integer. Append the ordered binary buffers
   after the JSON. The bytes themselves are unchanged from the figure's typed-array encoding.
3. Deflate the whole envelope with a zlib wrapper (`CompressionStream('deflate')` or Python
   `zlib.compress`), encode as unpadded base64url and prefix with `hc1.`. The `#` is URL syntax and
   is not included in the fragment byte count.

Lengths and descriptor paths are bounded and validated before restoring binary arrays. The
transport caps are 1 MiB of fragment text and 16 MiB of inflated envelope. They are decoder
limits, **not** promises that a URL of that length survives pasting into a browser or app. The
codec reports the actual fragment length so a sharing UI can apply its own smaller limit.

```ts
const warnings = [];
const payload = chartToSharePayload(chart, {
  holochart: authoringVersion,
  onWarning: (warning) => warnings.push(warning),
});
const { fragment, bytes } = await encodeShareFragment(payload);
const restored = fromSharePayload(element, await decodeShareFragment(fragment));
await restored.ready;
```

The codec performs no network requests. Limits on encoded input do not validate a figure for
hosted or untrusted display. Use the renderer's public-input restrictions before passing a
payload from somebody else to a renderer. Authors should see warnings for functions evaluated
to per-point values or dropped by the normal figure serializer.

Import the helpers from `@mk7s/holochart/share`. This entry is separate from the default chart
bundle and the chart-only script-tag global.

## Construct a viewer link

`createShareLink(payload, viewerUrl, limit?)` places the encoded chart after `#`. Use the
deployment's viewer URL so a site hosted under a base path keeps that path. The result is either
`{ kind: 'link', url, bytes, limit }` or `{ kind: 'too-large', bytes?, limit }`. Only copy a
`link` result. The default **64 KiB** is a provisional browser budget, not a messaging-app limit.
The 10,000-point test chart with integer-rounded y values is about 36 kB, while a full-precision
Float32 sine wave of the same length is about 83 kB and must take the oversized path.
