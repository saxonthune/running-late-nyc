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

## What does the results screen need?

The rider has picked a specific F train and a front door. Show **Options** to the rider. Inside the planner, each feasible option is an **Itinerary**. Give each itinerary an ID and an ordered list of timed **Legs**. One itinerary can serve as the reference for “minutes earlier.” Keeping that choice in the plan lets the same screen compare staying aboard, changing trains and leaving for a bike.

This object diagram is a proposed app contract. Follow the ownership links from the screen down. The reference arrow points into the very same collection that supplies all the rows.

```mermaid
flowchart TB
 screen[Options screen] -->|reads| plan[JourneyPlan]
 plan -->|one per feasible option| itinerary[Itinerary]
 plan -.->|reference ID selects one| itinerary
 plan -->|reasons for empty cells| unavailable[UnavailableOption]
 itinerary -->|in travel order| leg[Leg]
 leg -->|from and to| place[Place]
 leg -->|on rail and bus legs| ride[TransitRide]
```

```portable-canvas
title: Which objects let the rider compare every option?
kinds: {screen: consumer, plan: aggregate, itinerary: aggregate, unavailable: detail, leg: detail, place: detail, ride: detail}
legend:
  entries: [{kind: consumer}, {kind: aggregate}, {kind: detail}]
```

```portable-nodes
screen: {component: card, title: Options screen, body: "Group by where the rider leaves the current train. Show arrival range, transfers, walking and time relative to the reference."}
plan: {component: card, title: JourneyPlan, body: "Holds the common destination, calculation time, feasible itineraries, optional reference ID and explanations."}
itinerary: {component: card, title: Itinerary, body: "One complete alternative. Staying aboard can be the reference and can also be the fastest."}
leg: {component: card, title: Leg, body: "One timed ride or walk with a mode and endpoints. Several intermediate train stops can belong to one leg."}
place: {component: card, title: Place, body: "Named platform, curb, dock, onboard location or address with coordinates."}
ride: {component: card, title: TransitRide, body: "Identifies the dated train or bus trip and the boarding and alighting visits."}
unavailable: {component: card, title: UnavailableOption, body: "Associates a reason with a particular visit and mode. Example — no open return dock."}
```

### Read one plan as the rider would

All times below are illustrative. The rider is already on F1 at 08:40. Each row shares that decision time and destination.

| ID | Ordered legs | At the door | Relative to R |
|---|---|---|---|
| R | Ride F1 through B to D, walk six minutes | 09:01 | Reference |
| T | Ride F1 to B at 08:46, walk two minutes to the other platform, board Q2 at 08:50, arrive E at 08:54, walk four minutes | 08:58 | 3 min earlier |
| W | Ride F1 to B at 08:46, walk fifteen minutes | 09:01 | Same arrival |
| C | Ride F1 to C, walk to pickup, wait for a car, drive, walk to the door | 09:00–09:07 | 1 min earlier to 6 min later |

T and W visit the same platform at the same time. Their next legs distinguish them. T includes a two-minute wait between reaching the connecting platform and boarding Q2. Staying on F1 through B incurs zero transfers and zero new boarding wait. If Q2 leaves before the rider can reach it, find the next catchable trip or explain the unavailable connection. The rail-plus-bus and rail-plus-bike itineraries use the same representation. Bike handling and car pickup allowances must appear in the timing breakdown exactly once.


```portable-schema
{
  "title": "JourneyPlan",
  "description": "One calculation for the selected train and destination. Expand itineraries to inspect legs and endpoints.",
  "fields": [
    {
      "name": "calculatedAtMs",
      "type": "number",
      "kind": "number"
    },
    {
      "name": "destination",
      "type": "Place",
      "kind": "object",
      "schema": {
        "component": "schema-card",
        "title": "Place",
        "description": "A location the rider can identify. The same address or platform can occur in several legs.",
        "fields": [
          {
            "name": "id",
            "type": "string",
            "kind": "identifier"
          },
          {
            "name": "name",
            "type": "string",
            "kind": "text"
          },
          {
            "name": "kind",
            "type": "\"address\" | \"platform\" | \"curb\" | \"dock\" | \"onboard\"",
            "kind": "choice"
          },
          {
            "name": "latitude",
            "type": "number",
            "kind": "number"
          },
          {
            "name": "longitude",
            "type": "number",
            "kind": "number"
          }
        ]
      }
    },
    {
      "name": "itineraries",
      "type": "Itinerary[]",
      "kind": "collection",
      "schema": {
        "component": "schema-card",
        "title": "Itinerary",
        "description": "One feasible way from the common start to the same door. The last leg supplies the displayed arrival.",
        "fields": [
          {
            "name": "id",
            "type": "string",
            "kind": "identifier"
          },
          {
            "name": "legs",
            "type": "Leg[]",
            "kind": "collection",
            "schema": {
              "component": "schema-card",
              "title": "Leg",
              "description": "One continuous ride or walk. A timed gap before boarding represents waiting.",
              "fields": [
                {
                  "name": "mode",
                  "type": "\"subway\" | \"bus\" | \"walk\" | \"bikeshare\" | \"car\"",
                  "kind": "choice"
                },
                {
                  "name": "from",
                  "type": "Place",
                  "kind": "object",
                  "schema": {
                    "component": "schema-card",
                    "title": "Place",
                    "description": "A location the rider can identify. The same address or platform can occur in several legs.",
                    "fields": [
                      {
                        "name": "id",
                        "type": "string",
                        "kind": "identifier"
                      },
                      {
                        "name": "name",
                        "type": "string",
                        "kind": "text"
                      },
                      {
                        "name": "kind",
                        "type": "\"address\" | \"platform\" | \"curb\" | \"dock\" | \"onboard\"",
                        "kind": "choice"
                      },
                      {
                        "name": "latitude",
                        "type": "number",
                        "kind": "number"
                      },
                      {
                        "name": "longitude",
                        "type": "number",
                        "kind": "number"
                      }
                    ]
                  }
                },
                {
                  "name": "to",
                  "type": "Place",
                  "kind": "object",
                  "schema": {
                    "component": "schema-card",
                    "title": "Place",
                    "description": "A location the rider can identify. The same address or platform can occur in several legs.",
                    "fields": [
                      {
                        "name": "id",
                        "type": "string",
                        "kind": "identifier"
                      },
                      {
                        "name": "name",
                        "type": "string",
                        "kind": "text"
                      },
                      {
                        "name": "kind",
                        "type": "\"address\" | \"platform\" | \"curb\" | \"dock\" | \"onboard\"",
                        "kind": "choice"
                      },
                      {
                        "name": "latitude",
                        "type": "number",
                        "kind": "number"
                      },
                      {
                        "name": "longitude",
                        "type": "number",
                        "kind": "number"
                      }
                    ]
                  }
                },
                {
                  "name": "departure",
                  "type": "TimeWindow",
                  "kind": "object",
                  "schema": {
                    "component": "schema-card",
                    "title": "TimeWindow",
                    "description": "Earliest and latest epoch milliseconds. Use equal bounds for a point estimate.",
                    "fields": [
                      {
                        "name": "earliestMs",
                        "type": "number",
                        "kind": "number"
                      },
                      {
                        "name": "latestMs",
                        "type": "number",
                        "kind": "number"
                      }
                    ]
                  }
                },
                {
                  "name": "arrival",
                  "type": "TimeWindow",
                  "kind": "object",
                  "schema": {
                    "component": "schema-card",
                    "title": "TimeWindow",
                    "description": "Earliest and latest epoch milliseconds. Use equal bounds for a point estimate.",
                    "fields": [
                      {
                        "name": "earliestMs",
                        "type": "number",
                        "kind": "number"
                      },
                      {
                        "name": "latestMs",
                        "type": "number",
                        "kind": "number"
                      }
                    ]
                  }
                },
                {
                  "name": "transit",
                  "type": "TransitRide",
                  "kind": "object",
                  "schema": {
                    "component": "schema-card",
                    "title": "TransitRide",
                    "description": "A dated vehicle trip and its relevant visits. An onboard start already occupies the vehicle.",
                    "fields": [
                      {
                        "name": "tripKey",
                        "type": "string",
                        "kind": "identifier"
                      },
                      {
                        "name": "serviceDate",
                        "type": "string",
                        "kind": "text"
                      },
                      {
                        "name": "routeLabel",
                        "type": "string",
                        "kind": "text"
                      },
                      {
                        "name": "boarding",
                        "type": "\"alreadyOnboard\" | \"board\" | \"staySeated\"",
                        "kind": "choice"
                      },
                      {
                        "name": "boardSequence",
                        "type": "number",
                        "kind": "number",
                        "optional": true
                      },
                      {
                        "name": "alightSequence",
                        "type": "number",
                        "kind": "number"
                      }
                    ]
                  },
                  "optional": true
                },
                {
                  "name": "timingBasis",
                  "type": "\"scheduled\" | \"predicted\" | \"modeled\"",
                  "kind": "choice"
                },
                {
                  "name": "observedAtMs",
                  "type": "number",
                  "kind": "number",
                  "optional": true
                }
              ]
            }
          }
        ]
      }
    },
    {
      "name": "referenceItineraryId",
      "type": "string",
      "kind": "reference",
      "optional": true
    },
    {
      "name": "unavailable",
      "type": "UnavailableOption[]",
      "kind": "collection",
      "schema": {
        "component": "schema-card",
        "title": "UnavailableOption",
        "description": "Explains a missing cell under a stop. Excluded from itinerary rankings.",
        "fields": [
          {
            "name": "tripKey",
            "type": "string",
            "kind": "identifier"
          },
          {
            "name": "visitSequence",
            "type": "number",
            "kind": "number"
          },
          {
            "name": "mode",
            "type": "string",
            "kind": "text"
          },
          {
            "name": "reason",
            "type": "string",
            "kind": "text"
          }
        ]
      }
    }
  ]
}
```

Compute walking time from walking legs, vehicle changes from boardings, and arrival from the last leg. Use the first alighting visit to group exits on the selected train. The timing basis and observation time explain what the rider can trust. Expand the mode-specific detail when routing needs to show dock availability, pickup assumptions or walking instructions. The planner can store one shared train prefix internally and still deliver self-contained itineraries to the view.

### Which names come from transit planning?

OpenTripPlanner represents a rider’s full alternative as an **itinerary** with ordered **legs**. Its leg can carry the trip, endpoints and intermediate stop calls. GTFS uses **route** for the service, **trip** for an individual scheduled run, and **stop times** for the ordered visits. Two F trains can therefore have the same route and distinct trip instances. Bind live observations to the service day as well as trip identity. [OpenTripPlanner itinerary](https://docs.opentripplanner.org/api/dev-2.x/graphql-gtfs/types/Itinerary), [leg](https://docs.opentripplanner.org/api/dev-2.x/graphql-gtfs/types/Leg) and [GTFS Schedule reference](https://gtfs.org/documentation/schedule/reference/)

Directions APIs use other conventions. Google calls the entire alternative a route and partitions legs at requested stopovers. Its waypoints constrain where to go. A UI built from waypoint IDs alone would lose whether the rider stays seated, walks between platforms, or waits for another train. Adopt the transit-planner vocabulary here. JourneyPlan, TransitRide, UnavailableOption and the reference ID are local design choices. [Google Routes response model](https://developers.google.com/maps/documentation/routes/understand-route-response)

### How much flexibility should we build now?

| Representation | What it buys | What costs more |
|---|---|---|
| Special stay-aboard record plus exit rows | Quick to calculate a single train’s walking comparison | A transfer can be both the original plan and an alternative. Two result types then need the same leg rendering, refresh handling and ETA rules. |
| Complete itineraries and an optional reference ID | A single renderer and comparison rule cover onboard decisions, different first trains and transfers. Absolute arrivals remain meaningful without a reference. | Shared prefixes can repeat in the response. Preserve identity across refreshes and bound the number of alternatives returned. |
| Branching graph exposed to the UI | Compact shared prefixes and useful internal timetable-search state | The UI must reconstruct valid full paths, resolve connection timing and choose distinct alternatives. Keep that complexity in the search implementation until measurements justify sharing it. |

**Recommendation.** Use complete itineraries at the UI boundary now. For the onboard case, default to the feasible stay-on-this-train-and-walk itinerary. For address entry, include the initial walk and boarding wait from the same departure time in every candidate. When the rider chooses a subway plan, that complete itinerary becomes the reference, including any transfers. Before selection, show absolute arrivals and leave the reference unset. A selected train constrains the first ride. A selected itinerary identifies a whole plan. Changing the comparison reference changes the deltas without rerouting.

When a reference expires, retain a timestamped prior view while recalculating, then clear its ID if the new set lacks that itinerary. Keep the remaining arrivals visible and label any new reference explicitly. Once rail alternatives include transfers, search all feasible downstream decisions in the chosen horizon, including riding through a previously suggested transfer station. Compare paths from the same rider state, destination and snapshot. Deduplicate equal leg sequences while preserving different trips that serve the same stops. Prove the model first with R, T and W, then delay Q2 and switch the reference. Neither operation requires a new schema.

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

## What the two repositories give us today

Running Late NYC’s product research starts aboard a particular train and compares an early e-bike exit at each remaining stop with riding to the nearest station and walking. It proposes nearby-dock walk tables, historical e-bike times with a fallback for sparse pairs, and small cached frames for intermittent connectivity. The first planner module now converts a tapped trip or reachable boarding options into the common selection. The checkout also contains the original research and delivery plan. Origin-to-destination subway planning and the per-stop comparison still need implementations.

Subwhere already implements two live pollers in one Cloudflare Worker and a separate geometry build. Follow each column from source to consumer. The first two run on alarms. The third runs when building map assets.

```portable-model
version: 1
recipe: architecture
vocabulary:
  aggregate: {label: Plan or alternative}
  detail: {label: Journey detail}
  source: {label: Source data}
  producer: {label: Processing step}
  output: {label: Produced data}
  consumer: {label: Application}
presentation: {aggregate: artifact, detail: data, source: data, producer: action, output: artifact, consumer: code}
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

## Generate alternatives from the same rider state

1. Given both confirmed addresses and a departure time, find walk-accessible origin and destination platforms. Run a timetable search over ordered subway trips and permitted transfers. Include entrance, wait, transfer and egress time when choosing the earliest door arrival. Express the chosen itinerary as ordered boarding and alighting events, including any changes of train.
2. Overlay matched live predictions where available. Match direction, service date and stopping pattern as well as trip identity. Subwhere’s render frame covers upcoming stops within its prediction horizon. Use the timetable for the rest and label the source. Respect express patterns, skipped stops and changed transfers.
3. At each alightable stop on each selected train leg, carry forward the **same arrival instant** from the shared prefix. Add exit time once. Evaluate walking directly, riding a feasible dock pair, taking a direct bus with downstream egress, and taking a car from a reachable pickup. Search bus departures at or after curb arrival plus boarding margin. Permit GTFS service-day times beyond 24:00 in America/New_York.
4. For every feasible stop and mode return legs, arrival or range, timing basis and observation age. Keep unavailable cells with a reason such as “no return dock” or “last bus has left.” Derive comparison deltas in the view whenever a reference itinerary is present. When a refresh changes the train itinerary, recompute the baseline and all branches against the same data versions.

## First implementation slice

Start with a recorded subway trip, two addresses and a single bus corridor. Build the scheduled baseline and walking exits, then publish that corridor’s bus schedule. With one fixture, have Subwhere select a bus stop and Running Late NYC catch a specific trip from it. Both should report the same departure and service date. Move train arrival past the boarding cutoff and verify that Running Late NYC picks the next departure while Subwhere still shows the original bus. This tests the ownership boundary before adding citywide ingestion.

Next replay live bus updates, including a cancellation, a stale feed and a schedule rollover. Then plug the existing bike frames and the car interval into the same per-stop result. Verify a transfer itinerary, a trip after midnight, a bridge crossing, a closed return dock and a cached query with signal lost. The first bus slice assumes one bus ride after leaving the subway. Bus-to-bus transfers can extend the same timetable search later.

## Where the sessions meet

The bus session works in nyc-subwhere. Put the static build and shared departures query in packages/bus, wire the BusPoller into packages/worker, and export the bus schema from packages/contract. The Running Late NYC session owns trip selection, street access, the subway baseline and per-stop ranking. Both can start from the same dated bus fixture before production endpoints exist. The expected public host for the planner is runninglate.saxon.zone.

[Delivery plan](../../../.rhidoc/01-product/02-implementation-plan.md) and [standalone bus session brief](../../../.rhidoc/01-product/03-bus-handoff.md)
