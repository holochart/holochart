"""Builds storms.json and coast.json (see SOURCES.md).

    Rscript -e 'write.csv(dplyr::storms, "storms.csv", row.names = FALSE)'
    python3 convert.py storms.csv path/to/world-atlas/land-50m.json
"""

import csv
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).parent
STATUS = [
    "tropical depression",
    "tropical storm",
    "hurricane",
    "subtropical depression",
    "subtropical storm",
    "extratropical",
    "other low",
    "disturbance",
    "tropical wave",
]


def storms(path):
    tracks = {}
    for row in csv.DictReader(open(path, newline="")):
        year, month = int(float(row["year"])), int(float(row["month"]))
        when = datetime(year, month, int(row["day"]), int(float(row["hour"])), tzinfo=timezone.utc)
        hour = int(when.timestamp()) // 3600
        season = year
        # A storm that lives past New Year belongs to the season it formed in.
        before = tracks.get((year - 1, row["name"]))
        if month == 1 and before and hour - before[-1][0] <= 24:
            season = year - 1
        track = tracks.setdefault((season, row["name"]), [])
        # Minutes are not in the table, so a landfall can repeat the hour of the fix before it.
        if track and track[-1][0] == hour:
            continue
        track.append(
            (
                hour,
                round(float(row["lat"]) * 10),
                round(float(row["long"]) * 10),
                int(row["wind"]),
                int(row["pressure"]),
                STATUS.index(row["status"]),
            )
        )

    out = []
    for (season, name), track in sorted(tracks.items(), key=lambda kv: kv[1][0][0]):
        columns = [list(column) for column in zip(*track)]
        # Time, latitude, longitude and pressure change little between fixes: store the steps.
        for i in (0, 1, 2, 4):
            column = columns[i]
            columns[i] = [column[0]] + [b - a for a, b in zip(column, column[1:])]
        texts = [" ".join(map(str, column)) for column in columns]
        out.append("|".join([name, str(season), *texts]))
    return {"status": STATUS, "storms": out}


def coast(path, west=-105, east=5, south=3, north=62):
    """Coastlines inside the box, each as "lon lat lon lat …" in degrees."""
    topology = json.load(open(path))
    (sx, sy), (tx, ty) = topology["transform"]["scale"], topology["transform"]["translate"]
    lines = []
    for arc in topology["arcs"]:
        x = y = 0
        line = []
        for dx, dy in arc:
            x, y = x + dx, y + dy
            lon, lat = round(x * sx + tx, 1), round(y * sy + ty, 1)
            if west <= lon <= east and south <= lat <= north:
                # At this scale steps under 0.4 degrees don't show; keep the ends of the arc.
                if not line or abs(lon - line[-2]) + abs(lat - line[-1]) >= 0.4:
                    line += [lon, lat]
            elif line:
                lines.append(line)
                line = []
        # Thinning can drop the last point of an island: close its outline again.
        if len(line) > 4 and abs(line[0] - line[-2]) + abs(line[1] - line[-1]) < 0.8:
            line += line[:2]
        lines.append(line)
    return [" ".join(f"{v:g}" for v in line) for line in lines if len(line) > 4]


def write(name, value):
    (HERE / name).write_text(json.dumps(value, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    write("storms.json", storms(sys.argv[1]))
    write("coast.json", coast(sys.argv[2]))
