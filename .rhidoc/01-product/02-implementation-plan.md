---
title: Running Late NYC implementation plan
summary: Deliver the two train-selection paths, door-to-door comparison and web launch in independently testable slices.
tags: [planner, selection, routing, delivery]
deps: [doc01.01]
---

# Running Late NYC implementation plan

## One comparison for two ways onto the subway

From two addresses and a departure time, find feasible boardings. Preserve several candidates when two trains serve the same origin or yield different useful exits. Show boarding station, direction, time and final arrival for each. Selecting a candidate opens its per-stop comparison. When the rider taps a train on the live map, its exact trip instance is already chosen. Collect or reuse the destination and open the same comparison directly. Refresh that instance by identity. If it disappears, show the last observation and offer reselection.

The common input carries a destination waypoint, a service-day-specific trip key and ordered remaining alightable calls. The first module is `src/planner/train-selection.mjs`. Its map adapter expects upstream predictions for the selected train and the current instant. Its address adapter expects validated reachable boarding options. It preserves each option. A call has a visit sequence, stop ID, absolute arrival time and alighting eligibility. A transfer itinerary will additionally carry its downstream legs and baseline door arrival in the owning itinerary context. Two options that share a first train can have different continuations.

## Delivery sequence for the Running Late NYC session

| Slice | Work and dependencies | Demonstration required |
|---|---|---|
| 1. Selection contract | Implement the pure selection functions and fixtures. Preserve trip identity, repeated stop visits and multiple train candidates. | A tap after boarding and the corresponding address boarding yield identical remaining calls. Two F trains remain distinguishable. Run node --test. |
| 2. Recorded corridor | Load a recorded Subwhere trips frame, matching directional platform catalog and a small schedule. Adapt epoch times and verify the service-date/trip join. Give each visit a stable sequence from its matched pattern. Treat ambiguous joins as unresolved. | Tap either of two same-line trains and get its own remaining stops. An expired selection offers a refresh or reselection. |
| 3. Address itinerary | Confirm both geocodes, find walk-reachable entrances, then enumerate time-feasible boardings using service calendars, transfer times and downstream connections. Preserve scheduled and live timing basis. | A departure too early to reach is excluded. Two reachable boardings can be compared. A transfer itinerary includes its wait and final walk. |
| 4. Baseline and walking | Build one subway-to-door baseline per itinerary. Cache pedestrian paths between entrances, stops and destination. Expand exits only at alightable calls up through the planned exit. | Walk from two different exits and show door time and minutes saved relative to the same baseline. Test a river crossing and a missing entrance link. |
| 5. Bus integration | Integrate the contract in doc01.03 using the fixture while the producer is in development. For each exit add platform egress and curb walk, apply a boarding margin, query departures, choose a downstream alighting point and add final walk. | Delay the train across the cutoff. The selected departure changes and the unaffected stop rows remain comparable. Scheduled service works with the live endpoint unavailable. |
| 6. Citi Bike | Join reachable origin and destination docks to Subwhere identity/status. Include unlock, ride, docking and both walks. Provide travel-time fallback for sparse historical pairs. | Reject disabled rentals, empty origin or closed/full return. Keep walking available and show age for viable bike estimates. |
| 7. Car estimate | Route from a legal reachable pickup to a drop-off near the destination. Display pickup and driving ranges separately with the final walk. | An overlapping interval stays visible alongside the baseline. An unreachable pickup yields an explanation. |
| 8. Refresh and rollout | Pin one static release per calculation and retain the last complete result offline. Record input ages, unresolved trip joins and discrepancies between predicted and observed arrivals. Validate recorded disruption and midnight scenarios. Serve the app from its own Worker with a read-through to shared transit data. | Stage one corridor, verify both entries on mobile, test cache rollover, then enable additional areas. Bind runninglate.saxon.zone to the app Worker after staging passes and verify HTTPS plus both entry paths. |

Each comparison row carries its train instance, visit sequence, mode, component legs, arrival instant or interval, baseline delta, timing basis and freshness. Unavailable modes carry reasons. Initial bus scope is one direct ride after exiting the train. Citywide coverage depends on the navigation graph and all six schedule archives.

## Parallel ownership

This session owns the app, navigation assets, rail itinerary search, comparison and domain rollout. The second session owns the producer, bus contract and shared timetable query in nyc-subwhere. Agree on the fixture and field names in doc01.03 before either consumer depends on production data. Use a same-origin proxy in the app Worker for shared reads. The Bus Time credential belongs to the producer.
