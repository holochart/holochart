---
title: Hosted rendering
description: Run the render service in a container and turn figures into PNG, JPEG, WebP, SVG or PDF over HTTP, with its settings, limits and errors.
status: complete
since: 0.1.0-alpha.1
---

# Hosted rendering

The render service turns a figure into an image over HTTP. Send it JSON from any language and it
answers with a PNG, JPEG, WebP, SVG or PDF, drawn by Holochart in headless Chromium. Use it when
the caller can't run Node, such as a report job or a chat bot. In Node, call
[`@mk7s/holochart-export`](/guides/ssr#export-files-from-node-js) directly instead.

There is no public service to call: you run your own copy. The same server also stores
[published charts](/guides/sharing), and every answer it sends links to this page.

## Run it

The container image is not in a registry yet, so build it once from a clone of the repository:

```sh
git clone https://github.com/holochart/holochart.git
cd holochart
docker build -f deploy/render/Dockerfile -t holochart-render .
```

The build takes a few minutes and downloads about 1 GB. The image itself takes a little over 1 GB on disk.

Then start it:

```sh
docker run --init -p 127.0.0.1:5193:5193 -v holochart-charts:/data holochart-render
```

The service listens on port 5193 of your machine only. It has no TLS and, without a
[key](#settings), no password. Keep it on a private network.

## Render a figure

`POST /render` takes a figure and draws it. Nothing is stored.

```sh
curl http://localhost:5193/render \
  -H 'content-type: application/json' \
  -d '{
    "figure": {
      "data": [{ "type": "bar", "x": ["A", "B", "C"], "y": [6, 2, 4] }],
      "layout": { "title": { "text": "Sales" } }
    },
    "format": "png", "width": 800, "height": 450, "scale": 2
  }' \
  -o chart.png
```

| Field    | Default | Values                                                                             |
| -------- | ------- | ---------------------------------------------------------------------------------- |
| `figure` |         | Required. An object with `data`, and optionally `layout`                           |
| `format` | `png`   | `png`, `jpeg` (or `jpg`), `webp`, `svg`, `pdf`                                     |
| `width`  | 1200    | 160 to 2400                                                                        |
| `height` | 630     | 120 to 2400. With only `width` set, the height keeps the default 1200 × 630 shape  |
| `scale`  | 1       | 1, 2 or 3 image pixels for each chart pixel                                        |
| `theme`  |         | The name of a [built-in theme](/themes/), which replaces the figure's own template |

Any other field is refused. The size of the image comes from `width` and `height` here, not from
the figure's layout, and the figure's `config` is ignored.

## Render a published chart

`POST /holochart/api/shares` stores a chart, and
`GET /holochart/render/<id>.<format>` draws it, with `width`, `height` and `scale` as query
parameters. Use this when something else fetches the image by URL. Anyone who can reach the
service and has the link can see the chart.

```sh
curl http://localhost:5193/holochart/api/shares \
  -H 'content-type: application/json' \
  -d '{
    "confirmPublic": true,
    "expiresInSeconds": 86400,
    "payload": {
      "v": 1,
      "holochart": "0.1.0-alpha.2",
      "figure": { "data": [{ "type": "bar", "y": [1, 2, 3] }] }
    }
  }'
```

The answer has the chart's `id` and a `deleteToken`, which is shown only this once:

```sh
curl "http://localhost:5193/holochart/render/$ID.webp?width=600&height=300" -o chart.webp
curl -X DELETE -H "authorization: Bearer $DELETE_TOKEN" \
  "http://localhost:5193/holochart/api/shares/$ID"
```

These images carry a small "Made with Holochart" label. `expiresInSeconds` can be one minute to
one year; without it the chart stays until you delete it. A deleted or expired chart answers 410
from then on, and the identical figure can't be published again.

The container serves images and stored figures, not the interactive viewer. The viewer page needs
the docs site beside it.

## Settings

Pass these with `docker run -e NAME=value`:

| Variable                    | Default           | What it does                                                                                                                                         |
| --------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `HOLOCHART_RENDER_KEY`      | none              | `POST /render` then needs `Authorization: Bearer <key>`. The key is 32 random bytes in base64url. It does not protect publishing or published charts |
| `HOLOCHART_RENDER_WORKERS`  | 1                 | 1 or 2 renders at the same time. Each worker runs its own Chromium                                                                                   |
| `HOLOCHART_RENDER_REVISION` | new at each start | Part of the `ETag` of published images. Set it to your image's version to keep the tags the same across restarts                                     |
| `HOLOCHART_STORAGE_MB`      | no limit          | How many megabytes the published charts may take in `/data`. Publishing past it answers 507. Expired charts are removed first to make room           |

To make a key:

```sh
node -p 'crypto.randomBytes(32).toString("base64url")'
```

Published charts are kept in `/data`, so give it a volume, and run one container per volume.

Arguments after the image name replace the default ones. Repeat `--listen 0.0.0.0 --self-hosted`
when you add your own, for example to count
publications and preview downloads per day:

```sh
docker run --init -p 127.0.0.1:5193:5193 -v holochart-charts:/data holochart-render \
  --listen 0.0.0.0 --self-hosted --stats-dir /data/counts
```

## Limits

The limits are fixed; they keep one request from using up the machine.

| What                                            | Limit                                     |
| ----------------------------------------------- | ----------------------------------------- |
| Request body                                    | 2 MiB                                     |
| Image size                                      | 4 million pixels after `scale`, and 8 MiB |
| Traces in a figure                              | 96                                        |
| Values in one array, and in the whole figure    | 300,000 and 1,250,000                     |
| Time for one render                             | 15 seconds                                |
| `POST /render`                                  | 6 a minute per client                     |
| Published images, except the default PNG size   | 30 a minute per client                    |
| Publishing                                      | 12 a minute per client                    |
| Renders in total, including one per publication | 600 an hour                               |

A client is an IP address, or a /64 network for IPv6. Behind a reverse proxy or Docker's own
network, many callers can look like one client and share its limit. The stored charts have no
total limit until you set [`HOLOCHART_STORAGE_MB`](#settings).

Figures are treated as untrusted:

- Links, and images loaded from a URL, are refused. Embed images as `data:` URLs (PNG, JPEG, WebP
  or GIF).
- The chart types are those of the [full bundle](/getting-started/installation). Maps and network
  graphs are not included.
- The browser makes no outside requests, so text outside the built-in fonts' characters can be
  missing.

## Errors

An error is JSON with one `error` message.

| Status | Meaning                                                                                                                               |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| 400    | A field, size or format is not allowed                                                                                                |
| 403    | The key is missing or wrong                                                                                                           |
| 404    | No chart has this ID                                                                                                                  |
| 410    | The chart was deleted or has expired                                                                                                  |
| 413    | The request is over 2 MiB                                                                                                             |
| 415    | The request is not `application/json`                                                                                                 |
| 422    | The figure is not valid, or could not be drawn within the limits. For an invalid figure, the message names the attribute              |
| 429    | A rate limit or the hourly total was reached. Wait for the seconds in `Retry-After`                                                   |
| 503    | Every worker is busy, or one restarted. Requests don't queue, so try again                                                            |
| 504    | The render took more than 15 seconds                                                                                                  |
| 507    | No room for another chart: the storage limit was reached, or the disk is full. Stored charts still work, and deleting some makes room |
