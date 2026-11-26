"""Label connected networks per transport mode so a disconnected snap costs no citywide search."""

import gzip
import hashlib
import json
import struct
from tempfile import TemporaryDirectory
from pathlib import Path

import numpy as np
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components


def label_components(directory, manifest, out):
    spans = {}
    sources = []
    targets = []
    modes = []
    total = 0

    def read(cell):
        raw = gzip.decompress((directory / f"{cell}.gz").read_bytes())
        size, edges, extra = struct.unpack_from("<III", raw)
        rows = np.frombuffer(raw, "<u4", 3 * size, 12).reshape(-1, 3)
        links = np.frombuffer(raw, "<u4", 4 * edges, 12 + 12 * size).reshape(-1, 4)
        return rows, links, raw[-extra:]

    base = np.zeros(manifest["height"] * manifest["width"], dtype=np.int32)
    for cell in sorted(map(int, manifest["cells"])):
        rows, links, _ = read(cell)
        base[cell] = total
        spans[cell] = (total, total + len(rows))
        starts = np.append(rows[:, 2], len(links))
        sources.append(
            np.repeat(
                np.arange(total, total + len(rows), dtype=np.int32), np.diff(starts)
            )
        )
        targets.append(links[:, 0].copy())
        modes.append((links[:, 1] & 7).astype(np.uint8))
        total += len(rows)
    src = np.concatenate(sources)
    dst = np.concatenate(targets)
    mask = np.concatenate(modes)
    dst = (base[dst >> 16] + (dst % 65536)).astype(np.int32)
    components = []
    for mode in (1, 2, 4):
        take = (mask & mode) != 0
        graph = csr_matrix(
            (np.ones(take.sum(), dtype=np.uint8), (src[take], dst[take])),
            shape=(total, total),
        )
        _, labels = connected_components(graph, directed=True, connection="strong")
        counts = np.bincount(labels)
        # Endpoints in different components cannot be assumed mutually reachable.
        # Keep independent island networks and omit isolated one-way stubs from snapping.
        components.append(np.where(counts[labels] >= 8, labels + 1, 0))
    checksum = hashlib.sha256(manifest["sourceSHA256"].encode())
    scratch = TemporaryDirectory(dir=out)
    final = Path(scratch.name) / "chunks"
    final.mkdir()
    sizes = {}
    for cell, (start, end) in spans.items():
        rows, links, extra = read(cell)
        nodes = np.column_stack([rows] + [c[start:end] for c in components]).astype(
            "<u4"
        )
        raw = (
            struct.pack("<III", len(rows), len(links), len(extra))
            + nodes.tobytes()
            + links.tobytes()
            + extra
        )
        packed = gzip.compress(raw, compresslevel=6, mtime=0)
        (final / f"{cell}.bin").write_bytes(packed)
        sizes[cell] = len(packed)
        checksum.update(struct.pack("<I", cell) + hashlib.sha256(packed).digest())
    version = checksum.hexdigest()[:20]
    if not (out / version).exists():
        final.rename(out / version)
    scratch.cleanup()
    manifest.update(version=version, cells=sizes, nodeStride=6)
    temp = out / "index.next.json"
    temp.write_text(json.dumps(manifest, separators=(",", ":")))
    temp.replace(out / "index.json")
    print(
        version,
        len(sizes),
        "chunks",
        total,
        "nodes",
        sum(sizes.values()),
        "compressed bytes",
        max(sizes.values()),
        "largest",
    )
