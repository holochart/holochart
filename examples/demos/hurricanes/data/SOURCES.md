# Data sources

## storms.json

Source: the National Hurricane Center's best-track database for the Atlantic (HURDAT2), a US
government work in the public domain, as packaged in the `storms` table of the R package
[dplyr](https://dplyr.tidyverse.org/reference/storms.html) 1.2.1 (MIT license), downloaded on
2026-12-28. The table has the seasons 1975 to 2024. `convert.py` turns it into this file.

`status` lists the kinds of system. Each entry of `storms` is a
line of text, `name|season|hours|latitudes|longitudes|winds|pressures|statuses`, with spaces between
the numbers of a list:

- `hours`: hours since 1970 in UTC, `latitudes` and `longitudes`: tenths of a degree, `pressures`:
  millibars. The first number is the value, the others are the change from the one before.
- `winds`: highest one-minute sustained wind, knots.
- `statuses`: indexes into `status`.

What to know about the numbers:

- **A storm here** reached 34 knots while tropical or subtropical. Winds after a storm has turned into
  a winter-type (extratropical) one count neither toward its peak nor toward the season's energy.
- **Accumulated cyclone energy** is the sum of the squared wind at 00, 06, 12 and 18 UTC, in units of
  10,000 square knots.
- **Differences from official counts.** The table leaves out a few storms that never got a name, so a
  season can have one fewer than the National Hurricane Center counts. 2005 has 27 here and 28 there.
- **Times** are cut to the hour. Where a landfall repeats the hour of the reading before it,
  `convert.py` keeps the first one.
- **Zeta** (2005) lasted into January 2006 and belongs to the 2005 season.
- **Older storms** were measured less well. Satellites and aircraft cover the whole period, but short
  storms far from land are found more often today than in the 1970s, which adds to the counts.

Hurricane Milton's landfall, 8:30 in the evening of October 9, 2024, Florida time, near Siesta Key,
is the time of the National Hurricane Center's
[landfall bulletin](https://www.nhc.noaa.gov/archive/2024/al14/al142024.update.10100030.shtml)
(00:30 UTC on October 10). It is not in the table.

## coast.json

Coastlines around the North Atlantic from [Natural Earth](https://www.naturalearthdata.com/) 1:50m
(public domain), through the `world-atlas` 2.0.2 package's `land-50m.json`. `convert.py` keeps the
part between 105° W and 5° E, rounds it to a tenth of a degree and drops points closer than 0.4° to
the one before. Each line is `longitude latitude longitude latitude …`.
