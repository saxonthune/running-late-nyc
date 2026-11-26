---
title: Shared bus producer session handoff
summary: Independent nyc-subwhere work package for a scheduled bus network and optional live overlay serving both apps.
tags: [bus, gtfs, worker, handoff]
deps: [doc01.02]
---

# Shared bus producer session handoff

The producer shipped in the sibling nyc-subwhere-bus-producer worktree. See doc01.02 for the current consumer integration and the producer’s packages/bus/README.md for verified examples. The rest of this document preserves the original work package.

Original instruction: start a session in the sibling nyc-subwhere repository. Implement and test the scheduled-data slice first. Coordinate the shared fixture with Running Late NYC before adding live polling. The initial demonstration needs one corridor with two departures and one downstream stop. The production build must ingest all six MTA archives, including the separate MTA Bus Company archive.

## Where the code goes

| Proposed location in nyc-subwhere | Responsibility |
|---|---|
| packages/contract/src/bus.ts, exported from index.ts | Define versioned network, live frame and common stop-time records for both apps. |
| packages/bus/src/build-network.ts | Normalize the public schedule archives, retain feed scope and raw IDs, combine shared stops explicitly, build route shapes and indexed service-day timetables. Publish immutable bundles and switch a manifest after validation. |
| packages/bus/src/departures.ts | Pure shared lookup over static data plus optional compatible updates. Return eligible boardings, downstream visits and timing basis. Expose it via the producer API so cross-repo clients can reuse the logic. |
| packages/worker/src/buses.ts | Fetch and decode keyed Bus Time TripUpdates and VehiclePositions, reconcile them to the active build, retain observation timestamps and handle skipped stops and cancellations. |
| packages/worker/src/index.ts and wrangler.toml | Add BusPoller as a separately bound singleton Durable Object with its own migration. Follow the existing kick, alarm, KV read and last-good-frame pattern. Store BUSTIME_API_KEY as a Worker secret. |
| packages/web | Subwhere renders static shapes and stops first, then observed positions and departure details. |

## Contract to deliver to the app session

Use GET /api/bus/network for a manifest with schemaVersion, networkVersion, service-date coverage and asset URLs. GET /api/bus/live returns networkVersion, feed timestamps, trip updates and positions. GET /api/bus/departures accepts stopId and after (epoch milliseconds, inclusive), plus networkVersion for a pinned query. Return candidate trips with service date, trip key, boarding sequence/time and ordered downstream calls (stopId, sequence, arrival, drop-off eligibility). Include timing basis per event, e.g. scheduled or predicted. Document range/limit and pagination so the planner can search through its comparison horizon. Never join releases by array index.

Deliver an importable JSON fixture alongside the contract covering a curb arrival at 08:52 America/New_York on a stated service date, buses at 08:51 and 08:54, and downstream arrival at 08:59 on the latter. Include a following departure so a delayed rider can miss 08:54. Pin one fixture release, use absolute instants on the wire, and provide a test that both apps can run. Preserve service times after 24:00 during import.

## Keyless milestone and live milestone

1. Download schedules, validate calendars/exceptions, stop ordering, boarding rules and cross-feed ID collisions. Publish one corridor fixture, then build the complete network. Exercise a closed service day, repeated stop visit and a midnight service transition. Map route geometry and query real scheduled departures with the key absent.
2. Request a Bus Time developer key with name and email. Suggested optional project details are Running Late NYC / Subwhere, https://runninglate.saxon.zone and Web. The form says it emails the key within half an hour. Configure the secret in the producer Worker environment and suppress keyed upstream URLs in logs. [MTA key request](https://register.developer.obanyc.com/)
3. Layer fresh predictions and vehicle positions onto matched trip instances. On key absence, timeout, stale data or incompatible release, serve usable scheduled times with their basis. Retain known cancellations for their validity period. Report unmatched trip counts, last successful fetch and freshness. Verify live matching with a real service day once credentials are available.
4. Show the same departure, service date and source time in Subwhere and the Running Late NYC integration fixture. Hand the app session the fixture path, versioned schema, base URL, example response and evidence from schedule-only and live replay tests.

Static GTFS supplies routes, coordinates, trip patterns, scheduled stop times, service calendars and shapes. Temporary changes and detours are generally absent from the quarterly archives. Bus Time supplies vehicle positions and updated stop predictions. MTA also lists service alerts separately, including alerts across modes. An alert alone cannot tell whether a particular bus will make a connection. [MTA developer resources](https://www.mta.info/developers) and [Bus Time realtime feeds](https://bustime-classic.mta.info/wiki/Developers/GTFSRt)
