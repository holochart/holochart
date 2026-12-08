# @mk7s/holochart-traces-map

Optional Web Mercator tile maps for Holochart. Use `import '@mk7s/holochart/map'` with the
full Holochart package, or `register(...tracesMap)` with the runtime and this package.
Install the optional `maplibre-gl@^6.11.2` peer for rendering, serve its stylesheet and worker,
and set the worker's URL with MapLibre's `setWorkerUrl`.

The default `white-bg` style does not request map tiles. Pass your provider's MapLibre style
via `layout.map.style`. Untrusted figures cannot choose a tile provider. MapLibre draws the
basemap and Holochart draws the data, both synchronized to the same camera.

See the [tile-map guide](https://mk7s.dev/holochart/guides/tile-maps) for examples, supported
options and limitations.
