# Which subway stop gets you there first?

Keep the subway itinerary visible. At each stop on that itinerary, ask one question: **if I get off here, when can I reach the same front door?** Running Late NYC owns that comparison. Subwhere can show the very bus that makes an exit attractive if both apps read the same trip, stop sequence and observation time.

Suppose the destination is 202 E 23rd St, the address in Running Late NYC’s research. These invented clock times show four cells of the comparison. Each stop gets all feasible modes. The full subway itinerary and its final walk supply the reference arrival of 9:01.

| Leave train | Finish by | What happens after the train arrives | At the door |
|---|---|---|---|
| A at 8:40 | Walk | Exit 2 min, walk 20 min | 9:02 |
| B at 8:44 | Citi Bike | Exit 2, walk 2, unlock 1, ride 7, dock and walk 2 min | 8:58 |
| C at 8:48 | Bus | Reach curb 8:52, board 8:54, alight 8:59, walk 2 min | 9:01 |
| C at 8:48 | Car estimate | Reach pickup 8:51, wait 3–7, drive 5–8, walk 1 min | 9:00–9:07 |

A bus leaving C at 8:51 is already out of reach. Two bikes at B are an observation made before the rider surfaces. The car interval overlaps the baseline. Those facts belong beside the arrival times.

## How does the rider select a train?

The address search returns a candidate for each reachable boarding. A tap on the live subway map identifies the rider’s exact train instance. Both paths carry the destination into the same per-stop comparison. Two F trains can yield different bus connections, even when they serve the same platforms.

```mermaid
flowchart TB
 addresses[Start and destination] --> search[Find reachable boardings]
 mapTap[Exact train and destination] --> current[Read remaining calls]
 search -->|one per boarding| selection[Selected train and destination]
 current --> selection
 selection --> compare[Compare exits at each remaining stop]
```

```portable-canvas
title: How do both entries reach the same comparison?
kinds: {addresses: source, mapTap: source, search: producer, current: producer, selection: output, compare: consumer}
legend:
  entries: [{kind: source}, {kind: producer}, {kind: output}, {kind: consumer}]
```

Keep the trip instance, boarding or current position and ordered stop visits together. A route letter identifies a service. The instance identifies the particular train and its arrival times. When a rider opens one address-search candidate, the exit table uses that candidate’s subway baseline.

## Follow the objects through one exit decision

The next two data-flow canvases show a target implementation. The selected-train record already comes out of the tested selector. The itinerary context, baseline and exit-result records describe proposed interfaces. Click a field such as remainingCalls or legs to inspect one member.

### From a selected train to a door-time baseline

The rider picks the 08:40 F. Another F with the same route letter has a different trip key. Address search also records which itinerary the rider picked, because two itineraries can board the same train and transfer at different places. The map entry starts the comparison at the rider’s current visit.

```mermaid
flowchart TB
 selected[SelectedTrain] --> calculate[Compute baseline]
 itinerary[Chosen itinerary] --> calculate
 paths[Access paths] --> calculate
 calculate --> baseline[Baseline]
```

```portable-canvas
{
  "title": "What anchors all exit comparisons?",
  "kinds": {
    "selected": "output",
    "itinerary": "source",
    "paths": "source",
    "calculate": "producer",
    "baseline": "output"
  },
  "legend": {
    "entries": [
      {
        "kind": "output"
      },
      {
        "kind": "source"
      },
      {
        "kind": "producer"
      }
    ]
  }
}
```

```portable-nodes
{
  "selected": {
    "component": "schema-card",
    "title": "SelectedTrain",
    "description": "Current selector output. Type names describe plain JavaScript records.",
    "fields": [
      {
        "name": "destination",
        "type": "Waypoint",
        "kind": "object",
        "schema": {
          "component": "schema-card",
          "title": "Waypoint",
          "description": "Coordinates for a confirmed destination.",
          "fields": [
            {
              "name": "lat",
              "type": "number",
              "kind": "number"
            },
            {
              "name": "lon",
              "type": "number",
              "kind": "number"
            }
          ]
        }
      },
      {
        "name": "tripKey",
        "type": "string",
        "kind": "identifier"
      },
      {
        "name": "remainingCalls",
        "type": "StopVisit[]",
        "kind": "collection",
        "schema": {
          "component": "schema-card",
          "title": "StopVisit",
          "description": "One alightable or pass-through call. Sequence distinguishes repeat visits.",
          "fields": [
            {
              "name": "sequence",
              "type": "number",
              "kind": "number"
            },
            {
              "name": "stopId",
              "type": "string",
              "kind": "identifier"
            },
            {
              "name": "arrival",
              "type": "number",
              "kind": "number"
            },
            {
              "name": "canAlight",
              "type": "boolean",
              "kind": "choice"
            }
          ]
        }
      }
    ]
  },
  "baseline": {
    "component": "schema-card",
    "title": "Baseline",
    "description": "Proposed. Ride the selected itinerary to its planned exit and walk to the same door.",
    "fields": [
      {
        "name": "itineraryId",
        "type": "string",
        "kind": "identifier"
      },
      {
        "name": "legId",
        "type": "string",
        "kind": "identifier"
      },
      {
        "name": "plannedExitSequence",
        "type": "number",
        "kind": "number"
      },
      {
        "name": "doorArrivalMs",
        "type": "number",
        "kind": "number"
      }
    ]
  },
  "itinerary": {
    "component": "card",
    "title": "Chosen itinerary",
    "body": "Service day, leg identity, transfer waits and planned alighting visit for each leg."
  },
  "paths": {
    "component": "card",
    "title": "Access paths",
    "body": "Verified platform-to-street and final walking durations to the confirmed door."
  },
  "calculate": {
    "component": "card",
    "title": "Compute baseline",
    "body": "Sum the remaining train and transfer legs, exit and final walk. Bound each leg’s exit candidates by its planned alighting visit."
  }
}
```

A cold or ambiguous live join has consequences upstream. The rail adapter reads the directional stops and times from Subwhere, then matches the schedule’s service day, direction and ordered visits. A clock time and route letter alone cannot identify a train. Preserve the rider’s exact map selection as unresolved when the join fails. Scheduled address candidates can still proceed with their timing basis visible.

### From a stop visit to one comparable row

At C, carry the 08:48 train arrival into every finish mode. The navigation graph puts the rider at the bus curb at 08:52. With the illustrated boarding margin of zero, the 08:54 service qualifies. The legs end at the door at 09:01. Against a 09:01 baseline the difference is zero. When train arrival slips to 08:51, curb arrival becomes 08:55 and that departure falls out of the search.

```mermaid
flowchart TB
 call[Train call and egress] --> evaluate[Evaluate a finish mode]
 evidence[Mode inputs] --> evaluate
 evaluate --> row[ExitOption]
 row --> compare[Compare at the door]
 baseline[Baseline] --> compare
```

```portable-canvas
{
  "title": "Which data changes the result at stop C?",
  "kinds": {
    "call": "source",
    "evidence": "source",
    "evaluate": "producer",
    "row": "output",
    "baseline": "output",
    "compare": "consumer"
  },
  "legend": {
    "entries": [
      {
        "kind": "source"
      },
      {
        "kind": "producer"
      },
      {
        "kind": "output"
      },
      {
        "kind": "consumer"
      }
    ]
  }
}
```

```portable-nodes
{
  "call": {
    "component": "card",
    "title": "Train call and egress",
    "body": "Trip key, visit sequence, predicted or scheduled arrival, and walk to a reachable street waypoint."
  },
  "evidence": {
    "component": "card",
    "title": "Mode inputs",
    "body": "Walk paths, bus departures with downstream calls, available dock pairs and ride times, or pickup and drive ranges."
  },
  "evaluate": {
    "component": "card",
    "title": "Evaluate a finish mode",
    "body": "Build the ordered legs. Emit an unavailable result with a rider-readable reason when the path fails."
  },
  "row": {
    "component": "schema-card",
    "title": "ExitOption",
    "description": "Proposed feasible row. An unavailable row carries the same identity and a reason in place of times and legs.",
    "fields": [
      {
        "name": "itineraryId",
        "type": "string",
        "kind": "identifier"
      },
      {
        "name": "legId",
        "type": "string",
        "kind": "identifier"
      },
      {
        "name": "sequence",
        "type": "number",
        "kind": "number"
      },
      {
        "name": "mode",
        "type": "\"walk\" | \"bike\" | \"bus\" | \"car\"",
        "kind": "choice"
      },
      {
        "name": "legs",
        "type": "Leg[]",
        "kind": "collection",
        "schema": {
          "component": "schema-card",
          "title": "Leg",
          "description": "Proposed. Absolute start and end bounds for a piece of the trip.",
          "fields": [
            {
              "name": "activity",
              "type": "string",
              "kind": "text"
            },
            {
              "name": "from",
              "type": "string",
              "kind": "text"
            },
            {
              "name": "to",
              "type": "string",
              "kind": "text"
            },
            {
              "name": "startMinMs",
              "type": "number",
              "kind": "number"
            },
            {
              "name": "startMaxMs",
              "type": "number",
              "kind": "number"
            },
            {
              "name": "endMinMs",
              "type": "number",
              "kind": "number"
            },
            {
              "name": "endMaxMs",
              "type": "number",
              "kind": "number"
            }
          ]
        }
      },
      {
        "name": "doorEarliestMs",
        "type": "number",
        "kind": "number"
      },
      {
        "name": "doorLatestMs",
        "type": "number",
        "kind": "number"
      }
    ]
  },
  "baseline": {
    "component": "card",
    "title": "Baseline",
    "body": "Stay-aboard door arrival for this itinerary and the same destination."
  },
  "compare": {
    "component": "card",
    "title": "Rider comparison",
    "body": "Subtract baseline arrival from each door-time bound. Negative values mean earlier. Keep unavailable rows visible."
  }
}
```

| Handoff | Producer supplies | Running Late NYC produces |
|---|---|---|
| Bus session → planner | Versioned service date and trip identity, boarding sequence and time, eligible downstream calls, scheduled or predicted basis and observation time | Curb walk, wait, bus ride, final walk, door arrival |
| Bike poller → planner | Dock IDs and locations, rent/return flags, e-bike and open-dock counts at observation time | Reachable dock pair, ride estimate and both walks, or an unavailable reason |
| Street graph → planner | Mode-specific connectivity, travel times and reachable curb or entrance waypoints | Walk-only finish or car interval that includes walking, pickup wait and driving |
| Planner → results view | One calculation with a selected itinerary, static release IDs, input timestamps, baseline and results | A row per visit and mode with arrival bounds, signed difference and freshness |

A refresh belongs to one selection and one calculation. Replace its baseline and rows together. If only the bus prediction goes stale, compute that leg with a compatible schedule and label it. If the rider has already selected another train, discard the older calculation when it finishes.

## What the two repositories give us today

Running Late NYC’s product research starts aboard a particular train and compares an early e-bike exit at each remaining stop with riding to the nearest station and walking. It proposes nearby-dock walk tables, historical e-bike times with a fallback for sparse pairs, and small cached frames for intermittent connectivity. The first planner module now converts a tapped trip or reachable boarding options into the common selection. The checkout also contains the original research and delivery plan. Origin-to-destination subway planning and the per-stop comparison still need implementations.

Subwhere already implements two live pollers in one Cloudflare Worker and a separate geometry build. Follow each column from source to consumer. The first two run on alarms. The third runs when building map assets.

```portable-model
version: 1
recipe: architecture
vocabulary:
  source: {label: Source data}
  producer: {label: Processing step}
  output: {label: Produced data}
  consumer: {label: Application}
presentation: {source: data, producer: action, output: artifact, consumer: code}
```

```mermaid
flowchart TB
 rail[Eight subway feeds] --> trains[FeedPoller]
 docks[Citi Bike GBFS] --> bikes[BikePoller]
 geo[GTFS and NYC geography] --> build[Geometry build]
 trains --> rt[Train frame]
 bikes --> gb[Dock frames]
 build --> draw[Map assets]
 rt --> map[Subwhere]
 gb --> map
 draw --> map
```

```portable-canvas
title: How does Subwhere assemble its live map?
kinds: {rail: source, docks: source, geo: source, trains: producer, bikes: producer, build: producer, rt: output, gb: output, draw: output, map: consumer}
legend:
  entries: [{kind: source}, {kind: producer}, {kind: output}, {kind: consumer}]
```

```portable-nodes
trains:
  component: card
  title: FeedPoller
  body: Decode protobuf, merge trip updates with vehicle observations, retain cross-poll trip memory.
  footer: {text: Inspect poll.ts, href: 'zed://file/home/saxon/code/github/saxonthune/nyc-subwhere/packages/worker/src/poll.ts'}
bikes:
  component: card
  title: BikePoller
  body: Refresh dock counts every 30 seconds and station identities daily.
  footer: {text: Inspect both alarms, href: 'zed://file/home/saxon/code/github/saxonthune/nyc-subwhere/packages/worker/src/index.ts'}
draw:
  component: card
  title: Map assets
  body: Station points, track geometry and indexes, borough polygons and simplified street lines.
  footer: {text: Inspect street bake, href: 'zed://file/home/saxon/code/github/saxonthune/nyc-subwhere/packages/geometry/src/build-streets.ts'}
```

A request wakes the corresponding singleton Durable Object and reads a prepared KV value. The subway poller refreshes roughly every 30 seconds. GET /api/trips exposes a train’s last known stop and upcoming directional stops with times in epoch milliseconds. GET /api/bike-stations supplies dock locations. GET /api/bikes supplies counts and renting/returning flags. A cold read can yield an empty frame, and a total upstream outage can leave an older frame in KV. Running Late NYC should show the frame age and distinguish warming, stale and unavailable data.

## Give the bus one producer and two consumers

The following data-flow view is a proposed bus subsystem. Host its first producer alongside Subwhere’s existing pollers. Publish a versioned static bundle and a timestamped live frame. Both apps can read them through their own origin using a thin proxy or a shared read-only API. Keep normalization, ID resolution and contract fixtures in the producer repository.

```mermaid
flowchart TB
 gtfs[Six bus GTFS archives] --> bake[Schedule build]
 time[MTA Bus Time] --> poll[Bus poller]
 bake --> catalog[Bus network]
 catalog --> poll
 poll --> frame[Bus frame]
 catalog --> bail[Running Late NYC]
 frame --> bail
 catalog --> sub[Subwhere]
 frame --> sub
```

```portable-canvas
title: Which bus facts do the planner and map share?
kinds: {gtfs: source, time: source, bake: producer, poll: producer, catalog: output, frame: output, bail: consumer, sub: consumer}
legend:
  entries: [{kind: source}, {kind: producer}, {kind: output}, {kind: consumer}]
```

```portable-nodes
bake:
  component: card
  title: Schedule build
  body: Resolve feed IDs and index stops, ordered trips, service dates, departures and shapes.
poll:
  component: card
  title: Bus poller
  body: Fetch Bus Time with a server-side key. Join trip updates and positions to the active network.
bail:
  component: card
  title: Running Late NYC
  body: Find a catchable departure and a later alighting stop with a walk to the door.
sub:
  component: card
  title: Subwhere
  body: Draw route shapes and observed bus positions. Show upcoming arrivals at a selected stop.
```

**Build inputs.** MTA publishes five borough archives plus MTA Bus Company. Their coverage crosses borough boundaries. Ingest all six for citywide coverage. Store original feed and agency IDs alongside canonical keys. Resolve shared stops explicitly and retain trip-specific stopping patterns, direction, stop sequence, pickup/drop-off rules, service calendars and exceptions. For subway planning, use the supplemented subway GTFS for near-term trips. It includes many planned changes over the next seven days. [MTA schedule downloads and coverage](https://www.mta.info/developers)

**Live inputs.** TripUpdates supply predicted stop times, VehiclePositions supply observed bus locations, and Alerts carry disruptions. Preserve each feed timestamp and handle skipped stops and canceled trips explicitly. A missing position can still leave a usable departure prediction. Check real samples against the schedule build before enabling live joins, especially around a quarterly change. [MTA Bus Time feed specification and authentication](https://bustime-classic.mta.info/wiki/Developers/GTFSRt)

| Proposed read contract | What both apps can rely on |
|---|---|
| GET /api/bus/network manifest | schemaVersion, networkVersion, effective service dates and immutable URLs for stops, shapes, trip patterns and timetables. Retain the prior release during rollover. |
| GET /api/bus/live | networkVersion, source timestamps, trip instance (canonical trip key and service date), optional vehicle position and observation time, stop sequence and optional predicted arrival/departure, service status. Use epoch milliseconds for instants. |
| Shared timetable lookup | Given a boarding stop, earliest board time and service date, enumerate eligible trips in order. Overlay compatible predictions. Return downstream stops and whether each time is scheduled or predicted. Both clients can use the same lookup. |

If the frame and local network versions differ, load the referenced release or use compatible scheduled data with an explicit label. Retain the last good frame on upstream failure and age predictions out. Exclude an explicitly canceled trip even when its timetable entry survives. A partial update cannot erase an entire borough’s service.

## What can we build before the Bus Time key arrives?

A complete scheduled bus connection. From the public GTFS archives, find the stop location, which trips call there on the requested service day, when each is scheduled to depart, which stops it serves next, and when it is scheduled to reach them. Subwhere can draw stops and route shapes. Label those times as scheduled. Bus Time adds observed positions and predicted times, which can change which connection the rider can catch.

The MTA key request form asks for your name and email. Optional project details can say “Running Late NYC / Subwhere”, “https://runninglate.saxon.zone” and “Web”. The form says delivery by email within half an hour. Configure BUSTIME_API_KEY as a secret on the Subwhere producer Worker. [Request an MTA Bus Time key](https://register.developer.obanyc.com/)

## Give the planner navigable places

| Input | Preparation and publication | Consumer |
|---|---|---|
| Start and destination text | Resolve each through NYC GeoSearch. Let the rider confirm the address and snap the coordinate to a reachable pedestrian segment. | Running Late NYC uses both endpoints for this query. [NYC GeoSearch](https://geosearch.planninglabs.nyc/) |
| Station platforms, street entrances, bus stops and bike docks | Bake waypoint IDs, coordinates, type, parent station and access links. Combine GTFS platform/stop identity, a checked entrance inventory and GBFS dock locations. Record provenance and flag approximate exits where an entrance or internal path is unknown. | Both apps can locate stops. Running Late NYC uses platform-to-street costs and reachable boarding or pickup points. |
| NYC street network | Build routable edges from an OSM extract retaining connectivity, crossings, one-way rules, bicycle and pedestrian access and motor-vehicle turn restrictions. Snap curb pickups to legal connected road edges. Precompute short access paths and cache tiles by network version. | Running Late NYC routes walk, ride and drive legs. Subwhere’s existing streets.json simplifies roads and drops footways for display. |
| Citi Bike trips and GBFS | Join historical electric trips to docks by validated identity or coordinates. Bake typical ride durations, fill sparse pairs with bicycle routing, and intersect candidates with fresh rental and return status. | Running Late NYC chooses feasible dock pairs. Subwhere can keep using its existing station/status frames. [Citi Bike system data](https://citibikenyc.com/system-data) |
| Car travel-time assumptions | Estimate road travel by time band and add a separately visible pickup-wait range, walk to pickup and final walk. Start with declared assumptions and calibrate against observed trips. | Running Late NYC displays a rideshare time proxy. Pricing, dispatch and live driver availability are outside the estimate. |

Refresh street topology on extract changes, entrances and docks on inventory changes, timetables on schedule releases, and live observations independently. Publish versioned assets behind a manifest so a client can cache them before losing signal underground.

## Compute one baseline, then branch at every reachable stop

1. Given both confirmed addresses and a departure time, find walk-accessible origin and destination platforms. Run a timetable search over ordered subway trips and permitted transfers. Include entrance, wait, transfer and egress time when choosing the earliest door arrival. Express the chosen itinerary as ordered boarding and alighting events, including any changes of train.
2. Overlay matched live predictions where available. Match direction, service date and stopping pattern as well as trip identity. Subwhere’s render frame covers upcoming stops within its prediction horizon. Use the timetable for the rest and label the source. Respect express patterns, skipped stops and changed transfers.
3. At each alightable stop on each selected train leg, carry forward the **same arrival instant** from the shared prefix. Add exit time once. Evaluate walking directly, riding a feasible dock pair, taking a direct bus with downstream egress, and taking a car from a reachable pickup. Search bus departures at or after curb arrival plus boarding margin. Permit GTFS service-day times beyond 24:00 in America/New_York.
4. For every feasible stop and mode return legs, arrival or range, difference from baseline, timing basis and observation age. Keep unavailable cells with a reason such as “no return dock” or “last bus has left.” Rank by arrival and keep the subway baseline visible. When a refresh changes the train itinerary, recompute the baseline and all branches against the same data versions.

## First implementation slice

Start with a recorded subway trip, two addresses and a single bus corridor. Build the scheduled baseline and walking exits, then publish that corridor’s bus schedule. With one fixture, have Subwhere select a bus stop and Running Late NYC catch a specific trip from it. Both should report the same departure and service date. Move train arrival past the boarding cutoff and verify that Running Late NYC picks the next departure while Subwhere still shows the original bus. This tests the ownership boundary before adding citywide ingestion.

Next replay live bus updates, including a cancellation, a stale feed and a schedule rollover. Then plug the existing bike frames and the car interval into the same per-stop result. Verify a transfer itinerary, a trip after midnight, a bridge crossing, a closed return dock and a cached query with signal lost. The first bus slice assumes one bus ride after leaving the subway. Bus-to-bus transfers can extend the same timetable search later.

## Where the sessions meet

The bus session works in nyc-subwhere. Put the static build and shared departures query in packages/bus, wire the BusPoller into packages/worker, and export the bus schema from packages/contract. The Running Late NYC session owns trip selection, street access, the subway baseline and per-stop ranking. Both can start from the same dated bus fixture before production endpoints exist. The expected public host for the planner is runninglate.saxon.zone.

[Delivery plan](../../../.rhidoc/01-product/02-implementation-plan.md) and [standalone bus session brief](../../../.rhidoc/01-product/03-bus-handoff.md)
