# Running Late NYC

Enter two NYC addresses or tap the train you are riding. Compare complete journeys to the same door, including staying on the subway, transferring, walking from an earlier exit, catching a bus, riding Citi Bike or taking an estimated car ride. The map and drawer share one selection. The reference arrival stays visible as you inspect other options.

[Open Running Late NYC](https://runninglate.saxon.zone)

## Run and verify

Use Node 24.22.3 or later and npm.

```sh
npm ci
npm run dev
```

Open the printed URL for live planning. Add `?replay` to use the Thanksgiving F-train recording. Tap either train and confirm 202 East 23 Street. For address entry, start at 300 Jay Street in Brooklyn. Add `?sample=1` to inspect the original four-option design study.

```sh
npm test
npx playwright install chromium
npm run test:ui
npm run build
npx wrangler deploy --env staging
node scripts/check-release.mjs https://running-late-nyc-staging.stsv23.workers.dev
```

The browser checks support an installed Chromium through CHROMIUM_PATH. The release check uses current trains and geocoding, exercises both entries, selects another option and reloads offline. Run it again after deploying the verified build with `npx wrangler deploy`. Set VIEWPORT_WIDTH to exercise another width.

## Where the calculation runs

Solid 2 owns the draft, journey and selected itinerary. A browser Web Worker joins the live frame to the service calendar, finds boardings and transfers, and assembles the ordered legs. Leaflet renders the flat map using local street and rail geometry. The Cloudflare Worker serves static assets and proxies read-only data requests. The shared bus producer owns schedules, live reconciliation and credentials.

Street routing loads versioned geographic chunks on demand. A node keeps the same identity on both sides of a chunk boundary. Each edge carries direction, permitted modes, length and a nominal speed. The search applies turn restrictions and snaps both endpoints to a compatible connected street network. The signed passenger-curb index supplies candidate pickups and drop-offs. Restricted, disconnected and out-of-range endpoints can yield an unavailable finish. Street data and signage are snapshots. Car pickup and driving ranges are estimates.

The address search includes a routed entrance walk and boarding allowance. It considers up to two subsequent subway changes within three hours. A published in-seat continuation can retain the rider across a change in trip ID. The stop comparison evaluates direct buses from nearby curbs, eligible bike dock pairs, signed car curbs and walks. It bounds candidates by distance and time. The drawer exposes missing finishes and timing basis. A missing unique live-to-schedule match offers reselection or address entry.

## Data releases

The app pins its rail, street, pickup and bike-time inputs from `public/data/releases.json`. A bus calculation separately pins the producer’s network version and observation across departure pages. The last complete comparison and its calculation time remain available during signal loss. The release evidence and search assumptions are recorded in the implementation plan.

| Input | Build or consumer | Upstream |
|---|---|---|
| Subway timetable, directional calls, transfers, shapes and station entrances | scripts/import-rail.py | [MTA supplemented subway GTFS](https://rrgtfsfeeds.s3.amazonaws.com/gtfs_supplemented.zip), [MTA subway entrances and exits](https://data.ny.gov/Transportation/MTA-Subway-Entrances-and-Exits-2024/i9wp-a4ja) |
| Live train position and Citi Bike status and identity | /api/trips, /api/bikes and /api/bike-stations through the app Worker | [Subwhere](https://subwhere.saxon.zone) |
| Subway cancellations, skipped calls and replacement periods | worker/rail-availability.mjs decodes the dated MTA updates | [MTA subway realtime reference](https://www.mta.info/document/134521) |
| Boarding curbs, dated bus departures and route geometry | src/transit/bus.mjs consumes the producer’s v1 API | [Shared bus manifest](https://subwhere.saxon.zone/api/bus/network) |
| Directed navigation chunks and map streets | scripts/build-routing-chunks.py and scripts/build-map.py | [BBBike New York OSM extract](https://download.bbbike.org/osm/bbbike/NewYork/NewYork.osm.pbf), [NYC borough boundaries](https://data.cityofnewyork.us/City-Government/Borough-Boundaries/gthc-hcne) |
| Signed passenger curbs | scripts/import-pickups.py accepts unconditional FHV pickup and no-parking sign codes | [NYC DOT parking regulation locations](https://data.cityofnewyork.us/Transportation/Parking-Regulation-Locations-and-Signs/nfid-uabd), [DOT loading regulations](https://www.nyc.gov/html/dot/html/motorist/loading-zones.shtml) |
| Historical e-bike durations | scripts/calibrate-bike.py matches dock names and coordinates, then takes directed pair medians with at least five observations | [Citi Bike October 2026 trip archive](https://s3.amazonaws.com/tripdata/202610-citibike-tripdata.zip) |
| Address confirmation | /api/places queries the NYC address directory | [NYC GeoSearch](https://geosearch.planninglabs.nyc/docs/) |

For an input refresh, run the corresponding importer from the project root. The checked-in data runs without Python. The import tools use Python 3.10+, osmium, shapely, numpy, scipy and pyproj.

```sh
python scripts/import-rail.py gtfs_supplemented.zip entrances.json
python scripts/build-routing-chunks.py NewYork.osm.pbf
python scripts/build-map.py NewYork.osm.pbf borough-boundaries.geojson
python scripts/import-pickups.py current-parking-signs.json
python scripts/calibrate-bike.py 202610-citibike-tripdata.zip bike-stations.json
python scripts/publish-inputs.py
```

Download all entrance records and current sign records with pagination. The sign importer uses georeferenced records in State Plane New York Long Island US survey feet. Supply the producer’s bike-stations JSON with the trip archive. Publish the manifest after the referenced assets and keep the preceding version through rollout.

For the shared bus contract check, run the producer’s tsx executable. The script uses its production router and dated fixture. The optional argument locates another producer checkout.

```sh
../nyc-subwhere-bus-producer/packages/bus/node_modules/.bin/tsx scripts/check-bus-corridor.mjs
```

Street geometry and routing chunks © OpenStreetMap contributors, available under the Open Database License. [OpenStreetMap copyright and license](https://www.openstreetmap.org/copyright)

[Implementation plan](.rhidoc/01-product/02-implementation-plan.md)

[Rider requirements](.rhidoc/01-product/04-rider-features.md)

[Interactive architecture walkthrough](.luminous/artifacts/transit-routing/design.html)
