---
title: Research
summary: Use case, data sources, and static-computation approach for CitiBail (subway + Citi Bike bail-out routing)
tags: [research, data-sources, mta, citibike, gbfs]
deps: []
---

# Research

This document records the original CitiBail research. The current Running Late NYC delivery plan and both train-selection paths are in doc01.02.

## Use case

The rider is on a train headed for a destination address. Example: northbound F train, destination 202 E 23rd St, New York, NY 10010. The app:

- locates the train the rider is on;
- for each remaining stop before the destination's nearest station, estimates the time to exit, get an ebike at a nearby dock, ride to the dock nearest the address, and walk the rest;
- surfaces when a stop's docks have no ebikes, or the destination dock has no open parking;
- compares each of these options against the base case: stay on the train to the nearest station and walk.

The UI takes the rider's train and destination address as input and displays this set of routes. CitiBail does not lift subwhere's graphical display; it lifts the MTA data pipeline (or the idea of it), adds a separate Citi Bike pipeline, and presents results as a route comparison.

## Data sources

### MTA GTFS-Realtime (live train state)

- Base endpoint: `https://api-endpoint.mta.info/Dataservice/mtagtfsfeeds/nyct%2F` — eight feeds cover all subway routes (`gtfs`, `gtfs-ace`, `gtfs-bdfm`, `gtfs-g`, `gtfs-jz`, `gtfs-nqrw`, `gtfs-l`, `gtfs-si`). No API key.
- subwhere polls all eight every 30 s and reduces them to per-trip state: `{tripId, routeId, direction, lastKnownStop, upcoming[{stopId, arrival, departure}]}`. The `upcoming` array is the predicted arrival time at every remaining stop — the core input for the per-stop comparison. Service changes are implicit in these trip timetables.
- Reusable from subwhere (`nyc-subwhere` repo), all free of rendering coupling:
  - `packages/worker/src/poll.ts` — feed fetch over all eight feeds, `Promise.allSettled`, null on total failure;
  - `packages/worker/src/reshape.ts` — FeedMessage → trip state, with cross-poll memory that turns observed stop passes into hard position facts;
  - `packages/worker/src/gtfs-proto.js` + `proto/*.proto` — generated protobuf decoder (NYCT extensions included);
  - the Durable Object alarm loop + KV snapshot + kick-on-request worker pattern in `packages/worker/src/index.ts`;
  - the live-frame half of `packages/contract/src/index.ts`.

### MTA static GTFS (stations, timetable)

- `http://web.mta.info/developers/data/nyct/subway/google_transit.zip` — stops, routes, trips, shapes, stop_times.
- subwhere's `packages/geometry/src/gtfs-normalize.ts` → `build-stations.ts` produces the parent-station list with platform stop_ids and coordinates, independent of the drawing pipeline. The drawing pipeline itself (segments, ribbons, track-graph) stays behind.
- MTA Subway Stations dataset (per-direction labels): `https://data.ny.gov/api/views/39hk-dx4f/rows.csv?accessType=DOWNLOAD`.

### Citi Bike GBFS (live dock state)

- Auto-discovery: https://gbfs.citibikenyc.com/gbfs/gbfs.json → GBFS 1.1 feeds at `https://gbfs.lyft.com/gbfs/1.1/bkn/en/…`; a 2.3 variant with `vehicle_types` exists at `https://gbfs.lyft.com/gbfs/2.3/bkn/gbfs.json`. No API key.
- `station_information.json` — ~2,200 docks: station_id, name, lat/lon, capacity. Static half of the bike bake.
- `station_status.json` — live half, per station: `num_ebikes_available`, `num_docks_available`, `is_renting`, `is_returning` (a station can have open docks with `is_returning: 0`, so both must be checked). Verified live 2026-08-20 with `num_ebikes_available` populated.
- `ebikes_at_stations.json` (Lyft extension, per-bike battery) returned an empty stations array when fetched 2026-08-20.
- GBFS reference: https://gbfs.org/documentation/reference/
- License (Lyft data policy): free; no reselling the raw data, no implying Citi Bike/Lyft endorsement.
- GBFS `station_id` is an opaque Lyft numeric string; the historical trip data uses short ids (e.g. `6822.09`) and names, so joining the two datasets goes through name/coordinates. Docks move seasonally.

### Citi Bike historical trips (ride-time calibration)

- Monthly CSVs on the public S3 bucket `s3.amazonaws.com/tripdata`. Modern schema: `ride_id`, `rideable_type` (`electric_bike` / `classic_bike`), `started_at`, `ended_at`, start/end station name + id + lat/lon, `member_casual`. Filtering to `electric_bike` gives observed dock-to-dock ebike durations, including real traffic lights, bridges, and rider behavior.
- Overview: https://catalog.data.gov/dataset/citi-bike-system-data · extraction write-up: https://kurtraschke.com/2026/07/citibike-extractor

### Destination geocoding

- NYC GeoSearch — free, keyless Pelias geocoder over the city's authoritative Property Address Directory, with `/search` and `/autocomplete`: https://geosearch.planninglabs.nyc/docs/ · https://github.com/NYCPlanning/labs-geosearch-api
- Survey of NYC geocoding tools: https://medium.com/nyc-planning-digital/geowhat-a-quick-overview-of-nyc-geocoding-tools-b15655fd9207

## Static computation

Per candidate stop *s*:

```
total(s) = train arrival at s          (live, from trip state)
         + platform-to-street exit
         + walk to origin dock
         + unlock
         + ride(dock A → dock B)
         + dock
         + walk dock → address
```

compared against `arrival at nearest station + walk to address`.

Baked once in CI, refreshed monthly (docks move):

1. **Station → nearby docks walk table** — for each of ~500 subway stations, the k nearest docks (5–10) with walk minutes.
2. **Dock → dock ebike time matrix** — ~2,200² ≈ 4.8M pairs, quantized to half-minutes in a Uint8 array (~5 MB; smaller with a distance cap). Built from median historical `electric_bike` durations where a pair has enough observations, with a fallback for sparse pairs (OSRM/Valhalla bicycle profile over an NYC OSM extract, or a distance model fit to the dense pairs — roughly distance × detour factor ÷ 12 mph plus fixed overhead). The dense pairs validate the fallback.
3. **Constants** — unlock ≈ 45–60 s, docking ≈ 30 s, station exit ≈ 1–2 min.

Runtime is lookups plus arithmetic: geocode the address, estimate the short walk legs touching it (dock → address, base-case station → address) with L1 distance × detour factor ÷ walk speed — the street grid keeps the error to a fraction of a minute on legs that short — and read everything else from the baked tables. No routing server.

Serving: one Cloudflare worker with two KV snapshots — `trips` (the subwhere poller) and `bikes` (GBFS station_status trimmed to `{id, ebikes, docks, renting, returning}`, well under 100 KB, polled every 30–60 s). The whole per-stop comparison table computes from one small fetch, so it can be built at the first station with signal and refreshed opportunistically — connectivity between stations is intermittent.

Availability is a snapshot, not a forecast: an ebike count now does not guarantee one when the rider surfaces. Counts are surfaced with a risk cue (e.g. flag ≤2 ebikes or ≤2 open docks) rather than predicted.
