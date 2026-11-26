"""Publish one small manifest only after every referenced planner input exists."""

import hashlib
import json
import sys
from pathlib import Path
from tempfile import NamedTemporaryFile

root = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("public/data")


def document(path):
    return json.loads((root / path).read_bytes())


def write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=path.parent, delete=False) as f:
        f.write(data)
    Path(f.name).replace(path)


def artifact(name):
    source = root / (name + ".json")
    # A rebuild may publish just one dataset and reuse the other retained pin.
    if not source.exists():
        return document("releases.json")[name]
    payload = source.read_bytes()
    version = hashlib.sha256(payload).hexdigest()[:20]
    filename = f"{name}-{version}.json"
    write(root / filename, payload)
    return {"version": version, "asset": filename}


rail = document("rail.json")
if not (root / rail["asset"]).exists():
    raise ValueError("Pinned rail asset missing")
routing = document("routing/index.json")
for cell, size in routing["cells"].items():
    if (root / "routing" / routing["version"] / (cell + ".bin")).stat().st_size != size:
        raise ValueError(f"Routing chunk {cell} differs from its manifest")
street_asset = "routing/" + routing["version"] + "/index.json"
write(root / street_asset, (root / "routing/index.json").read_bytes())
release = {
    "rail": rail,
    "streets": {"asset": street_asset, "version": routing["version"]},
    "bike-times": artifact("bike-times"),
    "pickups": artifact("pickups"),
}
write(
    root / "releases.json", (json.dumps(release, separators=(",", ":")) + "\n").encode()
)
print(json.dumps(release, indent=2))
