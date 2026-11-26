---
title: Running Late NYC implementation plan
summary: Deliver the two train-selection paths, door-to-door comparison and web launch in independently testable slices.
tags: [planner, selection, routing, delivery]
deps: [doc01.01, doc01.04]
---

# Running Late NYC implementation plan

## One comparison for two ways onto the subway

From two addresses and a departure time, find feasible boardings. Preserve several candidates when two trains serve the same origin or yield different useful exits. Show boarding station, direction, time and final arrival for each. Selecting a candidate opens its per-stop comparison. When the rider taps a train on the live map, its exact trip instance is already chosen. Collect or reuse the destination and open the same comparison directly. Refresh that instance by identity. If it disappears, show the last observation and offer reselection.

The common input carries a destination waypoint, a service-day-specific trip key and ordered remaining alightable calls. The first module is `src/planner/train-selection.mjs`. Its map adapter expects upstream predictions for the selected train and the current instant. Its address adapter expects validated reachable boarding options. It preserves each option. A call has a visit sequence, stop ID, absolute arrival time and alighting eligibility. A transfer itinerary will additionally carry its downstream legs and door arrival in its ordered legs. Two options that share a first train can have different continuations.

## Journey states and transitions

| State | What the rider sees and does | Transition and recovery |
|---|---|---|
| Blank view | A 2D subway map with no active journey. Begin an address search or tap the exact train on the live map. | Either action opens setup with its known input. Canceling a new setup returns here. |
| Journey setup | Enter or edit the destination and either the origin address or the selected train. Confirm geocoded places. Address entry can offer multiple reachable train instances. | A feasible journey opens results. Missing, ambiguous or unreachable endpoints stay editable. Preserve the draft during lookup. Canceling an edit restores the previous complete result. |
| Viewing itineraries | The current line and stop labels persist. Feasible alternatives appear in grey, the active one in color. Its leg-change details follow selection. Select a path or drawer row to inspect it. | Editing endpoints returns to setup. Clearing the journey returns to blank. On refresh retain selection and reference independently by ID, reconcile disappearing trips, and keep the last complete result available offline with its age. |

Represent the screen state as blank, setup with a draft and optional prior result, or results with a JourneyPlan and selected itinerary ID. Keep drawer expansion local to the results view. Publish a lookup only when it belongs to the latest draft. A blank-to-setup-to-results browser run from each entry, plus edit/cancel, no-results recovery and clear, is the acceptance check. The browser checks exercise this sequence from both entries.

## Delivery sequence for the Running Late NYC session

| Slice | Work and dependencies | Demonstration required |
|---|---|---|
| 1. Selection contract | Implement the pure selection functions and fixtures. Preserve trip identity, repeated stop visits and multiple train candidates. | A tap after boarding and the corresponding address boarding yield identical remaining calls. Two F trains remain distinguishable. Run node --test. |
| 2. Recorded corridor | Load a recorded Subwhere trips frame, matching directional platform catalog and a small schedule. Adapt epoch times and verify the service-date/trip join. Give each visit a stable sequence from its matched pattern. Treat ambiguous joins as unresolved. | Tap either of two same-line trains and get its own remaining stops. An expired selection offers a refresh or reselection. |
| 3. Address itinerary | Confirm both geocodes, find walk-reachable entrances, then enumerate time-feasible boardings using service calendars, transfer times and downstream connections. Preserve scheduled and live timing basis. | A departure too early to reach is excluded. Two reachable boardings can be compared. A transfer itinerary includes its wait and final walk. |
| 4. Baseline and walking | Build complete subway-to-door itineraries and select one reference ID per comparison. Cache pedestrian paths between entrances, stops and destination. Generate early exits plus feasible stay-aboard and transfer continuations within the search horizon. | Walk from two different exits and show door time and minutes saved relative to the same baseline. Test a river crossing and a missing entrance link. |
| 5. Bus integration | Consume the implemented Subwhere v1 departures API and its published test fixtures. For each exit add platform egress and curb walk, apply a boarding margin, query departures, choose a downstream alighting point and add final walk. | Delay the train across the cutoff. The selected departure changes and the unaffected stop rows remain comparable. Scheduled service works with the live endpoint unavailable. |
| 6. Citi Bike | Join reachable origin and destination docks to Subwhere identity/status. Include unlock, ride, docking and both walks. Provide travel-time fallback for sparse historical pairs. | Reject disabled rentals, empty origin or closed/full return. Keep walking available and show age for viable bike estimates. |
| 7. Car estimate | Route from a legal reachable pickup to a drop-off near the destination. Display pickup and driving ranges separately with the final walk. | An overlapping interval stays visible alongside the baseline. An unreachable pickup yields an explanation. |
| 8. Refresh and rollout | Pin one static release per calculation and retain the last complete result offline. Record input ages, unresolved trip joins and discrepancies between predicted and observed arrivals. Validate recorded disruption and midnight scenarios. Serve the app from its own Worker with a read-through to shared transit data. | Stage one corridor, verify both entries on mobile, test cache rollover, then enable additional areas. Bind runninglate.saxon.zone to the app Worker after staging passes and verify HTTPS plus both entry paths. |

Each feasible comparison row renders one Itinerary from the JourneyPlan, including timed legs, transit trip instances, visit sequences, timing basis and freshness. The screen derives the difference from the referenced itinerary. Unavailable modes carry reasons. Initial bus scope is one direct ride after exiting the train. Citywide coverage depends on the navigation graph and all six schedule archives.

## Parallel ownership

This session owns the app, navigation assets, rail itinerary search, comparison and domain rollout. The second session owns the producer, bus contract and shared timetable query in nyc-subwhere. Use the producer’s packages/contract/src/bus.ts and corridor fixture as the integration contract. Use a same-origin proxy in the app Worker for shared reads. The Bus Time credential belongs to the producer.

### Bus consumer integration

The shared implementation is in /home/saxon/code/github/saxonthune/nyc-subwhere-bus-producer, inspected at 547b68e. Use packages/bus/README.md, packages/contract/src/bus.ts and packages/contract/fixtures/bus-corridor-v1.json. Configure the producer origin per environment. Its documented local preview ports are examples.

Resolve /api/bus/network for the query instant and load its curb index. For each reachable boarding curb, request /api/bus/departures with stopId, after and the pinned networkVersion. Page with nextCursor and an unchanged time window. Restart on an expired page (409). Interpret boarding.time and downstream time in epoch milliseconds, require canAlight, and retain scheduled/predicted basis and observedAt. Add egress and the final walk in Running Late NYC. The producer already reconciles live and scheduled service. At 08:52 on the fixture date, catch the 08:54 trip, reach the downstream curb at 08:59, then walk to the door. Moving boarding readiness past 08:54 must move the option to 09:04. Verify a schedule-only read and a live or recorded prediction through the same adapter.

## Execution brief

Resume from the first milestone whose demonstration has no recorded pass. Use this document as the work queue. The rider’s first usable outcome is a local browser comparison from either entry path. The release outcome is the same activity with real inputs, citywide coverage, all four finish modes, freshness information and a verified public host.

### Starting evidence, November 26, 2026

At upstream revision d5a1548 the project held research. In the carried-forward working files, `node --test` passes three tests in `src/planner/train-selection.test.mjs`. They exercise the selector with prepared calls, multiple boardings, past calls and a bad visit reference. That initial slice exercised the selector in isolation. The map and drawer now run with a sample plan. Timetable path search, the GTFS join and routing-derived arrival times remain open. Subwhere’s production source at 9ba43db has the train and bike readers. Its subway frame contains directional stop IDs and clock times. It omits the schedule service date and visit sequence our selector needs. The original producer brief is in doc01.03. The implemented consumer boundary is documented below.

### Original recorded-corridor acceptance sequence

1. **Resolve a real train instance.** Start with Subwhere’s `packages/worker/src/poll.ts`, `reshape.ts` and `packages/contract/src/index.ts`. Retain a small dated frame, matching schedule excerpt, source identifiers and capture time. For one corridor, align route, direction, service day and ordered stops. Use an explicit map-to-schedule join result with matched, ambiguous and missing outcomes. Check that a repeated platform maps to its actual visit and a second train on the same line stays distinct. If the frame cannot disambiguate the trip, document the counterexample and request the smallest upstream identity addition. Continue schedule-only address work on the same dates.
2. **Make one trip visible end to end.** Give that corridor a destination waypoint and verified entrance-to-door walking paths. Render two train markers from the replay and allow the rider to select one. Run the existing selector, compute the selected train’s walk baseline, and show two exit rows with absolute door times and signed differences. Record a reproducible browser run and the hand calculation. Use replay timestamps for the clock. Explicitly mark the replay in the interface.
3. **Reach that view from an address.** Use confirmed origin and destination waypoints for the same corridor. Enumerate reachable boardings, show both F instances when viable, and open the chosen itinerary’s comparison. Then connect live geocoding and timetable search behind those entry points. A second itinerary sharing a first train must retain its own planned transfers and arrival. Verify the first two entry paths converge on identical results given the same trip, remaining visits and continuation.

These steps cut across slices 2–4 above. The first release-quality result requires valid walking paths and matching static data. A deterministic fixture can unlock the browser path earlier. Record which path each demonstration exercised.

### Objects and ownership

| Step and owner | Reads | Produces and preserves |
|---|---|---|
| Resolve entry, app | Confirmed address pair and time, or a tap carrying a live trip reference plus destination | Zero or more address itinerary candidates, or one tapped instance. Retain the rider’s destination and chosen candidate across compatible refreshes. |
| Join rail observations, app adapter | Subway frame, GTFS trips/stop times/calendar, directional stops, release ID and service clock | Ordered calls for a trip instance with visit sequence, stop ID, arrival, alighting eligibility and timing basis. Reject ambiguous matches. |
| Select train, existing module | Trip calls and a boarding sequence or current instant | SelectedTrain has destination, tripKey and remainingCalls. The itinerary owner keeps the downstream legs and planned exit sequence. |
| Build itineraries, app planner | SelectedTrain or reachable boardings, transfer rules, access paths and destination | JourneyPlan contains complete Itinerary records with ordered legs. Set referenceItineraryId to a feasible member when a reference is available. Permit staying aboard beyond a suggested transfer. |
| Compute each exit, app planner | Eligible visit and platform egress, navigation paths, timetable query or bike observations or car model | One feasible or unavailable result per visit and mode. Record waiting, traversal, final walk, source age and arrival bounds. Share the subway prefix across modes. |
| Present comparison, app UI | One JourneyPlan for the common rider state, including unavailable-mode explanations | Preserve the baseline and reasons for unavailable cells. When the rider switches itinerary, replace its rows together. |
| Refresh, app | Latest compatible static releases, observations, selected itinerary and destination | Recompute a complete calculation before publishing it. Discard a late result for a superseded selection. Keep the last complete result with its timestamp offline. |

Use absolute epoch milliseconds for event times and explicit milliseconds for duration fields. Use America/New_York to resolve the GTFS service day. A trip key identifies an instance on that day. Within one trip, stop sequence identifies a visit even when the stop repeats. Key each feasible row by itinerary ID. Group onboard exits by trip and alighting visit. A single group can include multiple onward train or bus options. Carry static versions per source and observation times per live input. A bus schedule release and a street extract have independent version histories.

### Observable milestones after the first walking result

| Milestone and prerequisite | Integration boundary and recovery | Evidence to retain |
|---|---|---|
| Address search across the network, after the corridor works | Import active subway service calendars, exceptions, transfers and entrance access. Route to the earliest feasible boarding and keep alternate candidates. Extend the baseline across connecting legs. | A transfer with a minimum walk, an express train that skips a stop, two candidates sharing their first leg, a missed last connection and an after-midnight trip. |
| Navigation beyond the corridor, after the waypoint contract works | Build or adopt a routable street graph with walk, bike and car access. Snap endpoints per mode. Record source version and use bounded local candidate searches. | Routes cross a river at a real crossing, respect one-way driving and handle disconnected endpoints. Compare computed paths with map inspection in multiple boroughs. |
| Bus finish, after the comparison row works | Read the other session’s dated fixture and versioned departures through one app adapter. Query once per distinct curb/time window where reusable. Use scheduled calls when live observations expire. | At C the train arrives at 08:48. Four minutes to the curb yields 08:52. Catch 08:54, alight 08:59, walk two minutes, arrive 09:01. Delay past the cutoff and select the next departure. Check basis and stale/canceled service separately. |
| Bike finish, after access routing works | Use Subwhere’s two bike endpoints. Search reachable origin/return pairs, filter permissions and counts, then add unlock, ride, docking and egress times. | A full destination dock switches to a viable alternative. No eligible pair leaves an unavailable bike row. Record snapshot age and a calibrated versus fallback ride case. |
| Car finish, after motor-vehicle routing works | Route a legal pickup and drop-off. Keep pickup and driving ranges independently configurable and explain their basis. | Initially overlapping baseline and car times appear as a range. A disconnected pickup leaves other modes intact. |
| Refresh and launch, after both entry paths and four modes pass | Cache coherent results, handle service-day/release rollover, cap expensive candidate searches using measured timings, and stage the Worker before production binding. | Replay delayed/out-of-order responses and signal loss. Measure time to first comparison and refresh on a mobile viewport for corridor and full-network data. Verify HTTPS and the two entry paths on runninglate.saxon.zone at rollout. |

### Working independently

For each change, enter the current task worktree and inspect the current commit, tests and producer contract. Take the first runnable outcome above. Keep a small dated entry below with the commit, scenario or command, observed result, fixture versus real source, and next uncovered boundary. Run existing selection tests alongside the affected integration case. Exercise the adapter against the producer fixture and then against its Worker through the same app read path. Continue walk, bike and car work during that interval. Record unresolved data gaps where they affect a result. Changes to either rider entry path, the four supported modes or the bus ownership boundary need a product decision.

| Evidence date | Scope exercised | Result | Next boundary |
|---|---|---|---|
| 2026-11-26 | Local selection module, node --test, synthetic trip visits | 3 passed. Two entry adapters agree for the same remaining visits. | Real frame-to-schedule join and first browser walking comparison. |
| 2026-11-26 | Sample UI, production build, npm run test:ui | Four Chromium checks passed across phone and desktop viewports, including direct path selection, drawer pull, selection sync and car range. | Replace sample inputs with verified corridor calls and computed exit paths. |
| 2026-11-26 | Local producer Worker on port 8797, v1 network afc9bd40dac60c643046, curb 404160, after 1795713300000 | A pinned departures query returned one scheduled M42 boarding at 1795713953000 with six downstream calls. | Connect this read through the Running Late NYC adapter. |
| 2026-11-26 | Sample corridor map, npm test and npm run test:ui | Three planner checks and six browser cases passed. The corridor line and four stop labels persist across itinerary selections. | Apply the display policy to resolved train geometry and real stop visits. |

## Comparison contract for the first browser slice

Use version 4 of the walkthrough as the design reference. JourneyPlan, Itinerary and Leg are proposed consumer objects. SelectedTrain remains an implemented input. The plan owns the optional reference ID and the screen derives deltas. Keep selection, recommendation and reference as distinct roles. Use a semantic itinerary identity based on the dated trips, boarding/alighting visits and non-transit choices. Exclude changing ETAs from that identity. An unavailable finish carries a reason and cannot be selected as the reference.

Add a deterministic comparison fixture with a stay-aboard itinerary, a transfer itinerary and an early walk. Give each the same start instant and destination. Assert that changing the reference only changes displayed differences, a missed transfer recomputes or removes the affected itinerary, and loss of the reference leaves absolute arrivals. Repeat from an address with two first trains and the access legs included. Compare address and onboard results only after aligning their rider state and decision time. A changing trip ID at a documented in-seat continuation must preserve the rider’s stay-seated instruction.

## Map and drawer implementation

The design sample at ?sample=1 starts with an onboard rider and a confirmed destination. Its sample JourneyPlan contains timed subway-and-walk, bike, bus and car alternatives. The task changes the order of delivery by exercising the comparison UI with a fixture before hooking it to real train selection. Nested rider features and pending requirements live in doc01.04.

| Domain or surface | State and responsibility | Next integration check |
|---|---|---|
| Journey plan | The plan owns its destination, complete itineraries and comparison reference. The replay supplies clock times, illustrative paths and map-label anchors. The summary function derives arrivals and signed differences. | Adapt a recorded trip to the itinerary contract, then replace the single-morning clocks with dated instants. Exercise missed connections and rollover. |
| Journey screen | Owns the selected itinerary ID. Passes the same ID and selection action to both surfaces. | On live refresh preserve a still-feasible selection by identity. If it disappears, refresh the rows and notify the rider. |
| Itinerary map | Reads leg geometry. Draws the active path above alternatives and provides independent selectable time labels where paths coincide. | Replace sample linework with routed geometry and exercise closely spaced routes, zoom and pan in the recorded corridor. |
| Options drawer | Owns its expansion gesture and list presentation. The keyboard and pointer toggle use the same open state. | Run a mobile interaction test from selection on the map through a drawer selection, including a range-valued car estimate. |

The page uses Solid 2.0.4, the matching web renderer and the Solid Vite plugin. Docierge entry solid-2 at c32486f describes the v2 migration and renderer. The installed versions are pinned in the lockfile. Map drawing, drawer gestures, sample inputs and comparison arithmetic have separate source files. Feature identifiers live with the product requirements and the browser checks for their behavior.

The recorded corridor and live app now use the dated schedule join, routed entrance paths and map selection. The evidence below identifies the tested revisions.


## Finish and release checks

1. Exercise both entry paths with real NYC inputs and verify exact trip identity, reachable boardings, downstream stop order and transfer feasibility. Show a useful recovery for ambiguous matches, stale feeds and missing access paths.
2. Compare stay-aboard, transfer and walk, bike, bus and estimated car alternatives at one destination. Validate calculated times against a dated fixture, then check real feed identity, timing basis and data freshness. Show unavailable reasons and the car range.
3. Verify state transitions, persistent rail context, selectable grey alternatives and selected-leg detail on phone and desktop. The prototype display switches live in src/ui/map-policy.mjs. Selected-mode coloring is an optional experiment.
4. Build citywide versioned navigation inputs, exercise trips across borough boundaries and retain coherent comparisons across service-day and release changes. Record performance with the stated network size and viewport.
5. Build and stage the application Worker, exercise the public entry paths and shared-data proxy, then verify HTTPS at runninglate.saxon.zone under authorized deployment access. Record the revision, commands, scenario results and any remaining external deployment dependency.

The reusable autonomous implementation prompt is in GOAL.md at the project root.

## Implementation evidence

**2026-11-26, live capture and deterministic rail replay, 3663065.** Subwhere's local Worker on port 8797 returned 285 assigned trains at epoch 1795717593372. The recorded F instances 076650 and 077850 matched different runs in Thanksgiving service L0S3. The importer read the MTA supplemented archive and the NYC entrance catalog and produced release f88f538eb67c61eda834 with 80,228 trip records. Run `npm test` to replay the two joins, repeated visits and route mismatch. All five tests passed. Public subwhere.saxon.zone served /api/trips and returned 404 on /api/bus/network during this check.

**2026-11-26, static routing decision.** The native Valhalla comparison built a 70 MiB NYC tile. The browser trial supported 64 MiB per tile. The rider app now downloads versioned spatial chunks and runs directed street search in a browser Web Worker. A linked node keeps its identity across chunk boundaries. The importer retains mode access, one-way travel, node barriers and turn restrictions. Conditional restrictions and complex via-way maneuvers use conservative exclusions. The app Worker serves assets and proxies public transit and geocoding reads. The bus producer owns its deployment at subwhere.saxon.zone.

**2026-11-26, local static comparison.** The recorded F comparison to 202 East 23 Street produced 69 itineraries across walking, transfers and car estimates. The browser replay excludes bike and bus observations. The full replay loaded 86 street chunks (8,559,759 compressed bytes). Jay Street at York Street to Pike Street at Monroe Street used six chunks (862,314 bytes) across walk, bike and car searches, yielding 3,053, 3,358 and 3,565 metres respectively. The native development comparison previously returned all four modes through the live producer, including the M23-SBS. The static phone and desktop workflow suite passed ten cases before adding the address continuation search.

**2026-11-26, shared bus fixture.** Run the producer worktree's packages/bus/node_modules/.bin/tsx with scripts/check-bus-corridor.mjs. The production producer router and app adapter used one departure per page. The 08:52 curb arrival boarded the 08:54 trip, alighted at 08:59 and reached the door at 09:01. Moving readiness one millisecond past 08:54 boarded 09:04 and reached the door at 09:11.


**2026-11-26, shared producer deployed.** subwhere.saxon.zone began serving bus v1 network b71aedf3304752b77422 during verification. The Running Late NYC staging Worker proxied this release and its curb assets. The 390 px browser run at staging version f85b0164-99cd-4534-a34f-d64b9e337472 selected F run 078950, computed 60 options, selected another row, canceled an edit and restored that selection after an offline reload. It found 112 address candidates from 300 Jay Street to 202 East 23 Street. Selecting an A train yielded 67 options and a reference continuing on the 4 and 6. Both comparisons included all four finishes. The onboard bus used a prediction, the address result included scheduled service, and the bike results included both historical medians and routed fallbacks.

**Release inputs and limits.** The published routing graph covers 2,059,707 nodes in 672 geographic chunks. The largest compressed chunk is 278,485 bytes. The initial build and independent rebuild produced identical compressed chunk content. Smoke routes succeeded in the Bronx, Queens, Staten Island, Tottenville and Far Rockaway in addition to the Brooklyn–Manhattan bridge test. The app checks up to 32 reachable entrance candidates within 1 km and direct bus service from four nearby curbs per exit. It checks up to two origin bike docks and three return docks, and two signed car curbs at either end. Live feeds can include unscheduled or diverted runs that have no unique static join. Their markers offer setup recovery. The median dataset contains 189,439 directed pairs from October 2026. Car estimates allow 3–8 minutes for pickup and up to 40% additional driving time. The UI shows the data basis and observation time for timed legs.

## Release verification

| Evidence | Revision or release | Scenario and observed result |
|---|---|---|
| Deterministic rail, navigation and disruption tests | 9042a19, npm test | Thirteen tests passed. The dated F runs joined independently. Tests exercised a repeated platform, a missed transfer with its stay-aboard option preserved, GTFS service-day rollover, DST, a documented in-seat continuation, canceled service, stale bike observations, a real bridge and one-way driving. |
| Bus cutoff replay | 2827b43, scripts/check-bus-corridor.mjs with the producer's tsx | Both direct adapter queries and complete plans passed through the producer Worker router. Delaying the train by 120,001 milliseconds changed the bus door arrival from 09:01 to 09:11. |
| Browser replay | npm run test:ui with installed Chromium | Phone and desktop exercised both entries, a direct press on an inactive map path, drawer selection, edit/cancel, clear, a stale train frame and address correction. Twelve cases passed. |
| Live data on staging | d687c4ff-56cf-4b69-91ec-77836f7d09bd, scripts/check-release.mjs | The F train produced 74 options at both widths. Concurrent curb lookups reduced the observed onboard calculation from roughly 27 seconds to 13 seconds. The address comparison produced 99 options from the selected train and planned transfers. |
| Custom domain release | 9042a19, Worker a35d0acb-667b-4d02-b74d-d9878a13b403 | HTTPS returned 200 and the certificate verified. The production proxy reproduced the pinned M42 boarding at epoch 1795713953000 with six downstream visits. The Worker deployment listed its assets and public producer origin. |
| Live rider checks on the custom domain | scripts/check-release.mjs at 390 × 844 and 1440 × 900 | Both viewports selected exact F run 080250 and received 71 options. Both found 116 address candidates, then compared 89 itineraries for F run 082650 with a reference transferring to the 6. Each result included walk, bus, bike and car, with ordered nondecreasing leg times. The map result retained selection through edit/cancel and an offline browser reload. |

The production onboard checks took 20.5 and 20.6 seconds and loaded 77 navigation chunks totaling 7,519,224 compressed bytes. Address results took 12.7 and 12.1 seconds after choosing a boarding. Those timings reflect the tested feed, network and Chromium viewports. Each route query uses a local graph release. The train and bus feeds can change the set of feasible itineraries between runs.


### Current deployed revision

Application revision 1ee81c9 distinguishes the age of a saved calculation from the requested departure time. The local suite passed 13 planner and data tests plus 12 browser cases. The stage Worker version was c21019ae-70c8-4184-87d5-5027ced94d2d. Production Worker version 756fef09-3c45-488d-9dda-3d8993ad5e5a served HTTPS at runninglate.saxon.zone with successful certificate verification. Both production browser runs used the public origin and the public Subwhere bus producer.

| Production viewport | Entry | Options | Calculation time | Street chunks read |
|---|---|---:|---:|---:|
| 390 × 844 | train | 67 | 8.3 s | 77 (7,519,224 bytes) |
| 390 × 844 | addresses | 90 | 11.4 s | 61 (6,289,821 bytes) |
| 1440 × 900 | train | 67 | 7.0 s | 77 (7,519,224 bytes) |
| 1440 × 900 | addresses | 90 | 10.1 s | 61 (6,289,821 bytes) |

The checks validated every returned leg's time order, preserved the selected itinerary through an edit and an offline reload, and found multiple reachable boardings after clearing the journey. Reproduce them with scripts/check-release.mjs and VIEWPORT_WIDTH set to 390 or 1440. Sample counts and arrival times vary with service.
