# Sharing preview baseline, Dec 7, 2026

These are local inputs for V4-R5, not a production cost estimate. The test used a Ryzen 9 7950X,
Node 26.14.0, and headless Chromium with software WebGL. Each image is a 1200 × 630 PNG.
There were three cold launches and six warm renders per figure, all serial.

| Figure                 | Cold median | Warm median | PNG bytes |
| ---------------------- | ----------: | ----------: | --------: |
| 12-bar chart           |      742 ms |      605 ms |    24,701 |
| 10,000-point line      |      977 ms |      895 ms |   287,826 |
| 1,000-point 3D scatter |      885 ms |      659 ms |   105,097 |

A cold sample includes starting Chromium. It does not represent billed CPU or a production
service's queue, concurrency, network transfer, or failures. Even with this sample, the largest
PNG is more than eleven times the smallest, so a one-size storage/egress estimate would be
misleading.

In the separate [two-origin stage](../../deploy/sharing/README.md), a three-bar publication
took 1.05 s and 1.69 s across two runs, including the accessible summary. Its JSON record was
30,656 bytes including the base64 form of its 22,687-byte PNG. Six embeds loaded in 3.23–4.63 s
measured from iframe navigation until the live chart replaced the fallback. That measurement
includes loading the viewer and is not equivalent to a renderer-only first-draw target.

On Dec 8 the signed loopback stage fetched assets from the full HTTPS Pages preview. The same
three-bar figure took 2.27 s to publish, and the iframe first drew in 603–915 ms at 280, 480 and
800 px. Cold response bodies observed by the browser totaled 3,800,935–3,801,818 bytes per
embed. This includes the viewer and renderer assets served through the local adapter. Its
transfer behavior differs from a public CDN, so use it as a cold-load comparison, not a billed
egress estimate.

The hosted [static viewer preview](https://v4-l-sharing-stage.holochart-docs.pages.dev/holochart/v/)
does not publish charts, run Chromium, or store user figures. Before opening uploads publicly,
choose a durable render/storage host, measure billed execution and bandwidth there, and test
expiry and deletion with the live edge cache settings.

```sh
node packages/export/scripts/measure-sharing.mjs --warm 6 --cold 3
```
