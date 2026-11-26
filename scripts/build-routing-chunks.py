"""Compile OSM shared node identities, directed modal access and turns into spatial chunks."""

import argparse
import gzip
import hashlib
import json
import math
import struct
from collections import defaultdict
from pathlib import Path

import osmium
from tempfile import TemporaryDirectory
from routing_components import label_components

WALK, BIKE, CAR = 1, 2, 4
WEST, SOUTH, SCALE, WIDTH, HEIGHT = -74.30, 40.44, 50, 34, 27
ROADS = {
    "motorway": 75,
    "trunk": 55,
    "primary": 28,
    "secondary": 25,
    "tertiary": 23,
    "residential": 18,
    "unclassified": 18,
    "living_street": 10,
    "service": 12,
    "road": 15,
}
PATHS = {
    "footway",
    "cycleway",
    "path",
    "steps",
    "pedestrian",
    "bridleway",
    "track",
    "corridor",
}
ALLOWED = {"yes", "permissive", "designated", "official"}
MODES = [
    (WALK, ("access", "foot")),
    (BIKE, ("access", "vehicle", "bicycle")),
    (CAR, ("access", "vehicle", "motor_vehicle", "motorcar")),
]


def permissions(tags, default):
    mask = default
    for mode, keys in MODES:
        for key in keys:
            if key in tags:
                if tags[key] in ALLOWED:
                    mask |= mode
                else:
                    mask &= ~mode
            if key + ":conditional" in tags:
                mask &= ~mode
    return mask


def access(tags):
    kind = tags.get("highway", "").removesuffix("_link")
    if kind not in ROADS and kind not in PATHS:
        return 0, 0, 0
    mask = CAR if kind in ("motorway", "trunk") else WALK | BIKE | CAR
    if kind in PATHS:
        mask = BIKE if kind == "cycleway" else WALK
    if kind == "track":
        mask = WALK | BIKE
    if tags.get("service") in {
        "driveway",
        "parking_aisle",
        "drive-through",
        "emergency_access",
    }:
        mask = 0
    mask = permissions(tags, mask)
    if (
        tags.get("area") == "yes"
        or tags.get("construction")
        or tags.get("access:conditional")
    ):
        return 0, 0, 0
    if tags.get("motorroad") == "yes":
        mask &= CAR
    forward, backward = mask, mask
    one = tags.get(
        "oneway",
        "yes"
        if kind == "motorway" or tags.get("junction") in {"roundabout", "circular"}
        else "no",
    )
    for mode, keys in MODES:
        direction = one if mode != WALK else "no"
        for key in keys:
            direction = tags.get("oneway:" + key, direction)
            if tags.get(key + ":forward") not in (None, *ALLOWED):
                forward &= ~mode
            if tags.get(key + ":backward") not in (None, *ALLOWED):
                backward &= ~mode
        if (
            mode == BIKE
            and tags.get("cycleway", "").startswith("opposite")
            and "oneway:bicycle" not in tags
        ):
            direction = "no"
        if direction in {"yes", "1", "true"}:
            backward &= ~mode
        elif direction == "-1":
            forward &= ~mode
        elif direction not in {"no", "0", "false"}:
            forward &= ~mode
            backward &= ~mode
        if "oneway:conditional" in tags and mode != WALK:
            forward &= ~mode
            backward &= ~mode
    return forward, backward, ROADS.get(kind, 10)


class Network(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.nodes = {}
        self.cells = defaultdict(list)
        self.edges = defaultdict(list)
        self.barriers = {}
        self.turns = []
        self.closed = defaultdict(int)

    def node(self, n):
        if not (
            n.tags.get("barrier")
            or n.tags.get("access")
            or n.tags.get("vehicle")
            or n.tags.get("motor_vehicle")
            or n.tags.get("bicycle")
            or n.tags.get("foot")
        ):
            return
        tags = dict(n.tags)
        default = 7
        if "barrier" in tags:
            default = (
                3
                if tags["barrier"]
                in {"bollard", "cycle_barrier", "kerb", "block", "lift_gate", "gate"}
                else 1
            )
            if tags["barrier"] in {"wall", "fence", "retaining_wall"}:
                default = 0
            if tags["barrier"] in {"cattle_grid", "entrance"}:
                default = 7
        self.barriers[n.id] = permissions(tags, default)

    def vertex(self, n):
        if n.ref in self.nodes:
            return self.nodes[n.ref]
        if not n.location.valid():
            return None
        x, y = n.lon, n.lat
        col, row = math.floor((x - WEST) * SCALE), math.floor((y - SOUTH) * SCALE)
        if not (0 <= col < WIDTH and 0 <= row < HEIGHT):
            return None
        cell = row * WIDTH + col
        entries = self.cells[cell]
        if len(entries) >= 65536:
            raise ValueError("Chunk node index overflow")
        node = cell * 65536 + len(entries)
        entries.append((round(x * 1e6), round(y * 1e6)))
        self.nodes[n.ref] = node
        return node

    def way(self, w):
        if "highway" not in w.tags:
            return
        f, b, speed = access(dict(w.tags))
        if not (f or b):
            return
        prev = None
        for n in w.nodes:
            key = self.vertex(n)
            if prev is not None and key is not None and prev != key:
                allowed = prev_mask & self.barriers.get(n.ref, 7)
                length = max(
                    1,
                    round(math.hypot((n.lon - px) * 84200, (n.lat - py) * 111100) * 10),
                )
                if f & allowed:
                    self.edges[prev].append((key, f & allowed, speed, length, w.id))
                if b & allowed:
                    self.edges[key].append((prev, b & allowed, speed, length, w.id))
            prev = key
            prev_mask = self.barriers.get(n.ref, 7)
            if key is not None:
                px, py = n.lon, n.lat

    def relation(self, r):
        if not r.tags.get("type", "").startswith("restriction"):
            return
        tags = dict(r.tags)
        exceptions = tags.get("except", "").split(";")
        fr = [m.ref for m in r.members if m.role == "from" and m.type == "w"]
        to = [m.ref for m in r.members if m.role == "to" and m.type == "w"]
        via = [m for m in r.members if m.role == "via"]
        for mode, names in [
            (BIKE, ["bicycle"]),
            (CAR, ["motor_vehicle", "motorcar"]),
            (WALK, ["foot"]),
        ]:
            if any(n in exceptions for n in names):
                continue
            restriction = (
                tags.get("restriction", tags.get("restriction:conditional", ""))
                if mode != WALK
                else ""
            )
            for name in names:
                restriction = tags.get(
                    "restriction:" + name,
                    tags.get("restriction:" + name + ":conditional", restriction),
                )
            if not restriction:
                continue
            if len(via) == 1 and via[0].type == "n":
                node = self.nodes.get(via[0].ref)
                if node is None:
                    continue
                for a in fr:
                    for z in to:
                        self.turns.append(
                            (
                                node,
                                a,
                                z,
                                mode,
                                restriction.startswith("only_"),
                                "u_turn" in restriction,
                            )
                        )
            else:
                # Unsupported multi-way/time-qualified maneuvers are excluded conservatively.
                for m in via:
                    if m.type == "w":
                        self.closed[m.ref] |= mode


def build(pbf, out):
    network = Network()
    network.apply_file(str(pbf), locations=True, idx="flex_mem")
    turns = defaultdict(list)
    restricted = set()
    for node, a, z, *rule in network.turns:
        turns[node // 65536].append([node, a, z, *rule])
        restricted.update([a, z])
    # Hash the importer as well as the PBF, so incompatible profiles cannot share caches.
    version = hashlib.sha256(
        hashlib.sha256(pbf.read_bytes()).digest() + Path(__file__).read_bytes()
    ).hexdigest()[:20]
    out.mkdir(parents=True, exist_ok=True)
    scratch = TemporaryDirectory()
    directory = Path(scratch.name)
    counts = {}
    for cell, coords in network.cells.items():
        nodes = bytearray()
        edges = bytearray()
        for i, (x, y) in enumerate(coords):
            node = cell * 65536 + i
            nodes.extend(struct.pack("<iiI", x, y, len(edges) // 16))
            for target, mask, speed, length, way in network.edges[node]:
                mask &= ~network.closed[way] if way in network.closed else 7
                if mask:
                    edges.extend(
                        struct.pack(
                            "<IIII",
                            target,
                            mask | (speed << 3),
                            length,
                            way if way in restricted else 0,
                        )
                    )
        extra = json.dumps(turns[cell], separators=(",", ":")).encode()
        raw = (
            struct.pack("<III", len(coords), len(edges) // 16, len(extra))
            + nodes
            + edges
            + extra
        )
        packed = gzip.compress(raw, compresslevel=6, mtime=0)
        (directory / f"{cell}.gz").write_bytes(packed)
        counts[cell] = len(packed)
    manifest = dict(
        version=version,
        west=WEST,
        south=SOUTH,
        scale=SCALE,
        width=WIDTH,
        height=HEIGHT,
        cells=counts,
        nodes=len(network.nodes),
        edges=sum(len(e) for e in network.edges.values()),
        source="© OpenStreetMap contributors, ODbL 1.0",
        sourceSHA256=hashlib.sha256(pbf.read_bytes()).hexdigest(),
    )
    label_components(directory, manifest, out)
    scratch.cleanup()



if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("pbf", type=Path)
    p.add_argument("--out", type=Path, default=Path("public/data/routing"))
    args = p.parse_args()
    build(args.pbf, args.out)
