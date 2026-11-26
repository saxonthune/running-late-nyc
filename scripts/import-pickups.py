"""Import unconditional passenger pickup curbs from NYC DOT sign locations."""

import json
import sys
from pathlib import Path
from pyproj import Transformer

transform = Transformer.from_crs(2263, 4326, always_xy=True)
codes = {
    "PS-623E",
    "PS-623EA",
    "PS-681E",
    "PS-681EA",
    "PS-187EA",
    "PS-395E",
    "PS-395EA",
    "PS-2G",
    "PS-2GA",
}
curbs = {}
for sign in json.loads(Path(sys.argv[1]).read_bytes()):
    if (
        sign["sign_code"] not in codes
        or not sign.get("sign_x_coord")
        or not sign.get("sign_y_coord")
    ):
        continue
    lon, lat = transform.transform(
        float(sign["sign_x_coord"]), float(sign["sign_y_coord"])
    )
    if -74.27 < lon < -73.69 and 40.49 < lat < 40.93:
        point = [round(lon, 6), round(lat, 6)]
        curbs[tuple(point)] = {
            "point": point,
            "name": sign["on_street"].strip().title(),
            "code": sign["sign_code"],
            "order": sign["order_number"],
        }
Path("public/data/pickups.json").write_text(
    json.dumps(list(curbs.values()), separators=(",", ":"))
)
print(len(curbs), "signed curbs")
