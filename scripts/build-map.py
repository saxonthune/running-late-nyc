"""Prepare a flat basemap from NYC boroughs, OSM ways and the pinned rail release."""

import json, math, sys
from collections import defaultdict
from pathlib import Path

import osmium
from shapely.geometry import shape, mapping, LineString

out = Path("public/data")
manifest = json.loads((out / "rail.json").read_bytes())
rail = json.loads((out / manifest["asset"]).read_bytes())
land = [
    mapping(shape(f["geometry"]).simplify(0.00012, preserve_topology=True))
    for f in json.loads(Path(sys.argv[2]).read_bytes())["features"]
]
routes = {}
for _, route, _, _, _, _, _, sid in rail["trips"]:
    routes.setdefault(route, {})[sid] = rail["shapes"].get(sid, [])
network = []
for route, lines in routes.items():
    line = max(lines.values(), key=len)
    if len(line) > 1:
        network.append(
            {
                "route": route,
                "color": rail["routes"][route],
                "points": list(LineString(line).simplify(0.00015).coords),
            }
        )
(out / "map.json").write_text(
    json.dumps({"land": land, "network": network}, separators=(",", ":"))
)


class Streets(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.cells = defaultdict(list)

    def way(self, w):
        kind = w.tags.get("highway", "")
        if kind not in {
            "primary",
            "secondary",
            "tertiary",
            "residential",
            "pedestrian",
            "trunk",
            "motorway",
            "living_street",
        }:
            return
        pts = [
            (round(n.lon, 5), round(n.lat, 5)) for n in w.nodes if n.location.valid()
        ]
        if len(pts) < 2:
            return
        x, y = pts[len(pts) // 2]
        if not (-74.27 <= x <= -73.69 and 40.49 <= y <= 40.93):
            return
        pts = list(LineString(pts).simplify(0.00006).coords)
        self.cells[f"{math.floor(x * 25)}_{math.floor(y * 25)}"].append(pts)


streets = Streets()
streets.apply_file(sys.argv[1], locations=True, idx="flex_mem")
directory = out / "map-streets"
directory.mkdir(exist_ok=True)
for cell, lines in streets.cells.items():
    (directory / (cell + ".json")).write_text(json.dumps(lines, separators=(",", ":")))
print(len(streets.cells), "street cells")
