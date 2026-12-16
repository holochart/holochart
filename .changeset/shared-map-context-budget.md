---
'@mk7s/holochart-render': minor
---

Add experimental WebGL context reservations shared by chart renderers and optional map
integrations, with a seven-context limit. Automatic chart sharing starts earlier when maps
consume slots. Failed initialization and teardown release reservations; overflowing allocations
reject before creating a context. Text generation uses a CPU byte atlas without an extra context.
