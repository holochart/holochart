---
'@mk7s/holochart-core': minor
'@mk7s/holochart-components': minor
'@mk7s/holochart-runtime': patch
'@mk7s/holochart': minor
---

New `layout.timezone`: shows dates in an IANA time zone (`'America/New_York'`) or the viewer's own
(`'local'`), daylight saving included. Ticks, hover labels, dates in templates, range selector buttons
and range breaks follow the zone's clocks. Data, ranges and events stay in UTC, which is still the
default.
