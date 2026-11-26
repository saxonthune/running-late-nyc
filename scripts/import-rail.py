"""Build a pinned NYC subway timetable from MTA GTFS and open entrance data."""

import argparse
import csv
import hashlib
import io
import json
from collections import defaultdict
from pathlib import Path
from zipfile import ZipFile


def service_seconds(value):
    h, m, s = map(int, value.split(":"))
    return 3600 * h + 60 * m + s


def encode(archive, entrances):
    def rows(table):
        with archive.open(table + ".txt") as stream:
            yield from csv.DictReader(io.TextIOWrapper(stream, encoding="utf-8-sig"))

    stops = {
        r["stop_id"]: {
            "name": r["stop_name"],
            "point": [float(r["stop_lon"]), float(r["stop_lat"])],
            "parent": r["parent_station"] or r["stop_id"],
        }
        for r in rows("stops")
    }
    access = defaultdict(list)
    for r in entrances:
        access[r["gtfs_stop_id"]].append(
            {
                "point": [
                    float(r["entrance_longitude"]),
                    float(r["entrance_latitude"]),
                ],
                "entry": r["entry_allowed"] == "YES",
                "exit": r["exit_allowed"] == "YES",
            }
        )
    visits = defaultdict(list)
    for r in rows("stop_times"):
        visits[r["trip_id"]].append(
            (
                int(r["stop_sequence"]),
                r["stop_id"],
                service_seconds(r["arrival_time"]),
                service_seconds(r["departure_time"]),
                r.get("pickup_type", "0") in ("", "0"),
                r.get("drop_off_type", "0") in ("", "0"),
            )
        )
    patterns, offsets, trips = {}, {}, []
    for r in rows("trips"):
        calls = sorted(visits[r["trip_id"]])
        start = calls[0][2]
        pattern = tuple((s, n, b, e) for n, s, _, _, b, e in calls)
        times = tuple((a - start, d - start) for _, _, a, d, _, _ in calls)
        trips.append(
            [
                r["trip_id"],
                r["route_id"],
                r["service_id"],
                r["trip_headsign"],
                start,
                patterns.setdefault(pattern, len(patterns)),
                offsets.setdefault(times, len(offsets)),
                r["shape_id"],
            ]
        )
    calendars = {
        r["service_id"]: [
            r["start_date"],
            r["end_date"],
            [
                int(r[d])
                for d in (
                    "sunday",
                    "monday",
                    "tuesday",
                    "wednesday",
                    "thursday",
                    "friday",
                    "saturday",
                )
            ],
        ]
        for r in rows("calendar")
    }
    exceptions = defaultdict(dict)
    for r in rows("calendar_dates"):
        exceptions[r["date"]][r["service_id"]] = r["exception_type"] == "1"
    transfers = defaultdict(list)
    in_seat = defaultdict(list)
    for r in rows("transfers"):
        if r["transfer_type"] == "4":
            in_seat[r["from_trip_id"]].append(
                dict(
                    toTripId=r["to_trip_id"],
                    fromStop=r["from_stop_id"],
                    toStop=r["to_stop_id"],
                )
            )
        if r["transfer_type"] in ("0", "1", "2", ""):
            transfers[r["from_stop_id"]].append(
                [r["to_stop_id"], int(r["min_transfer_time"] or 0)]
            )
    shapes = defaultdict(list)
    for r in rows("shapes"):
        shapes[r["shape_id"]].append(
            (
                int(r["shape_pt_sequence"]),
                [
                    round(float(r["shape_pt_lon"]), 5),
                    round(float(r["shape_pt_lat"]), 5),
                ],
            )
        )
    return dict(
        shapes={k: [p for _, p in sorted(line)] for k, line in shapes.items()},
        stops=stops,
        entrances=access,
        patterns=list(patterns),
        offsets=list(offsets),
        trips=trips,
        calendars=calendars,
        exceptions=exceptions,
        transfers=transfers,
        **({"inSeat": in_seat} if in_seat else {}),
        routes={
            r["route_id"]: "#" + (r["route_color"] or "56525a") for r in rows("routes")
        },
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("entrances", type=Path)
    parser.add_argument("--out", type=Path, default=Path("public/data"))
    args = parser.parse_args()
    manifest = {
        name: hashlib.sha256(path.read_bytes()).hexdigest()
        for name, path in [
            ("scheduleSHA256", args.archive),
            ("entrancesSHA256", args.entrances),
        ]
    }
    with ZipFile(args.archive) as archive:
        rail = encode(archive, json.loads(args.entrances.read_bytes()))
    payload = json.dumps(rail, separators=(",", ":")).encode()
    version = hashlib.sha256(payload).hexdigest()[:20]
    args.out.mkdir(parents=True, exist_ok=True)
    asset = f"rail-{version}.json"
    (args.out / asset).write_bytes(payload)
    (args.out / "rail.json").write_text(
        json.dumps(dict(version=version, asset=asset, **manifest)) + "\n"
    )
    print(
        version,
        len(rail["trips"]),
        "trips",
        len(rail["patterns"]),
        "patterns",
        len(payload),
        "bytes",
    )
