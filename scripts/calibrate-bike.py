"""Build dock-pair e-bike medians from Citi Bike trip files and a dated station index."""

import argparse
import csv
import hashlib
import io
import json
import math
import statistics
from collections import defaultdict
from datetime import datetime
from pathlib import Path
from zipfile import ZipFile


def match(docks, name, lon, lat):
    try:
        point = float(lon), float(lat)
    except (ValueError, TypeError):
        return None
    choices = [
        dock
        for dock in docks.get(name, [])
        if math.hypot(
            (dock["lon"] - point[0]) * 84200, (dock["lat"] - point[1]) * 111100
        )
        <= 65
    ]
    return choices[0]["stationId"] if len(choices) == 1 else None


p = argparse.ArgumentParser()
p.add_argument("archive", type=Path)
p.add_argument("stations", type=Path)
args = p.parse_args()
docks = defaultdict(list)
index = json.loads(args.stations.read_bytes())
for dock in index["stations"]:
    docks[dock["name"]].append(dock)
pairs = defaultdict(list)
with ZipFile(args.archive) as z:
    for path in sorted(z.namelist()):
        if not path.endswith(".csv") or path.startswith("__"):
            continue
        with z.open(path) as raw:
            for row in csv.DictReader(io.TextIOWrapper(raw)):
                if row["rideable_type"] != "electric_bike":
                    continue
                a = match(
                    docks, row["start_station_name"], row["start_lng"], row["start_lat"]
                )
                b = match(
                    docks, row["end_station_name"], row["end_lng"], row["end_lat"]
                )
                if not a or not b or a == b:
                    continue
                duration = (
                    datetime.fromisoformat(row["ended_at"])
                    - datetime.fromisoformat(row["started_at"])
                ).total_seconds()
                if 45 <= duration <= 7200:
                    pairs[a, b].append(round(duration))
active = {key: t for key, t in pairs.items() if len(t) >= 5}
ids = sorted(set(id for key in active for id in key))
lookup = {id: i for i, id in enumerate(ids)}
values = defaultdict(list)
for (a, b), t in sorted(active.items()):
    values[lookup[a]].append([lookup[b], round(statistics.median(t)), len(t)])
data = dict(
    source=args.archive.name,
    stationAsOf=index["asOf"],
    ids=ids,
    pairs=values,
    sourceSHA256=hashlib.sha256(args.archive.read_bytes()).hexdigest(),
)
Path("public/data/bike-times.json").write_text(json.dumps(data, separators=(",", ":")))
print(len(active), "calibrated directed pairs", len(ids), "docks")
