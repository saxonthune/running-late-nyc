# Autonomous implementation prompt

Copy the following prompt into a session in the Running Late NYC rider-workflow worktree.

```text
/goal Implement and verify the complete Running Late NYC rider workflow described in doc01.02 and doc01.04, through release at runninglate.saxon.zone. Continue from the existing Solid 2 prototype and accepted JourneyPlan → Itinerary → Leg model. Inspect the branch, worktrees, current contracts and recorded evidence before choosing the next incomplete milestone. Preserve the primary checkout and its local work.

Start with one real subway frame joined to its dated schedule and directional stop visits. Carry a real corridor through blank map, endpoint setup, and viewing itineraries. Support both start/destination addresses with multiple feasible train candidates and tapping the exact train already boarded. Expand to citywide routes with legal walking, cycling and driving access, correct transfer waits and stay-aboard choices. Compare subway-to-door, walking, Citi Bike, bus and rideshare-proxy car ranges at the same destination and decision time. Handle unavailable, stale, offline, canceled, missed-transfer and service-day rollover cases.

Consume the working shared bus producer at /home/saxon/code/github/saxonthune/nyc-subwhere-bus-producer. Start with packages/bus/README.md, its v1 wire types and dated corridor fixture. Pin network versions, honor boarding and downstream alighting eligibility, pagination and timing basis. Prove the 08:52 curb arrival catches 08:54 and a missed boarding moves to 09:04. Use the producer for bus lookup and live reconciliation. Running Late NYC owns street access, final walks, comparison and the app Worker proxy.

Keep the flat 2D map and bottom drawer synchronized. Show the current line and stops across selection changes, grey inactive alternatives, and highlight the selected path and its detail. Keep visibility and optional mode-color experiments in the map presentation policy. Verify both entry paths, editing and canceling setup, switching selections, and clearing a journey at phone and desktop sizes. Keep the comparison reference independent of selection.

Work in end-to-end slices, first with deterministic replays, then through real production entry points. After each milestone run applicable tests and record the revision, command, scenario and observed result in the plan. Reuse the existing build and browser checks. Finish with citywide data, launch verification, and the release checks in doc01.02. Report fixture, live, staged and deployed evidence separately. If credentials or an external service block a step, complete independent work and identify the exact remaining dependency.
```
