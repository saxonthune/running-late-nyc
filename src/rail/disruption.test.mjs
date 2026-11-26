import assert from "node:assert/strict";
import test from "node:test";
import { availabilityFor } from "./availability.mjs";
import { coverage } from "../../worker/rail-availability.mjs";
import { connectionRule, inSeatBoardings } from "./connection.mjs";
import { timetable, scheduledCalls } from "./schedule.mjs";
import { departureInstant, localInput } from "../planner/service-time.mjs";
test("a fresh MTA replacement window cancels absent starts, limits changes to the dated instance, and preserves skips", () => {
  const trip = {
    routeId: "F",
    first: 125000,
    serviceDate: "20261126",
    raw: "run",
  };
  const input = {
    header: {
      timestamp: 100,
      nyctFeedHeader: {
        tripReplacementPeriod: [
          { routeId: "F", replacementPeriod: { start: 110, end: 210 } },
        ],
      },
    },
    entity: [
      {
        tripUpdate: {
          trip: { routeId: "F", tripId: "run", startDate: "20261126" },
          stopTimeUpdate: [{ stopId: "A", scheduleRelationship: 1 }],
        },
      },
    ],
  };
  const data = coverage([input], 100000);
  assert.equal(availabilityFor(trip, data).skipped.has("A"), true);
  assert.equal(
    availabilityFor({ ...trip, raw: "missing" }, data).canceled,
    true,
  );
  assert.equal(
    availabilityFor({ ...trip, first: 220000, raw: "missing" }, data).canceled,
    false,
  );
  input.entity[0].tripUpdate.trip.scheduleRelationship = 3;
  assert.ok(availabilityFor(trip, coverage([input], 100000)).canceled);
  delete input.header.nyctFeedHeader.tripReplacementPeriod[0].replacementPeriod
    .start;
  assert.equal(
    availabilityFor(
      { ...trip, raw: "absent", first: 90000 },
      coverage([input], 100000),
    ).canceled,
    true,
  );
  assert.equal(coverage([input], 400000).size, 0);
});
test("after midnight retains the previous service date and spring DST uses noon minus twelve hours", () => {
  const rail = {
    trips: [["test_foo", "F", "holiday", "End", 25 * 3600, 0, 0]],
    patterns: [[["A", 3, true, true]]],
    offsets: [[[0, 0]]],
    exceptions: { 20261126: { holiday: true }, 20260308: { holiday: true } },
    calendars: {},
  };
  const night = timetable(rail, Date.parse("2026-11-27T05:59:00Z"))
    .instances[0];
  assert.equal(night.tripKey, "20261126/test_foo");
  assert.equal(
    scheduledCalls(night)[0].arrival,
    Date.parse("2026-11-27T06:00:00Z"),
  );
  rail.trips[0][4] = 12 * 3600;
  assert.equal(
    timetable(rail, Date.parse("2026-03-08T16:00:00Z")).instances[0].first,
    Date.parse("2026-03-08T16:00:00Z"),
  );
  assert.equal(
    departureInstant("2026-03-08T02:30", Date.parse("2026-03-08T04:15:00Z")),
    null,
  );
  assert.equal(
    localInput(
      departureInstant("2026-11-01T01:30", Date.parse("2026-11-01T06:15:00Z")),
    ),
    "2026-11-01T01:30",
  );
});
test("only a documented same-vehicle continuation across trip IDs carries the rider through", () => {
  const rail = {
    stops: { A: { parent: "A" } },
    transfers: { A: [["A", 180]] },
    inSeat: { one: [{ toTripId: "two", fromStop: "A", toStop: "A" }] },
  };
  const c = { stopId: "A", sequence: 2, arrival: 900 },
    board = { stopId: "A", sequence: 1, departure: 1100 };
  const one = { tripKey: "20261126/one", pattern: [["A", 2]] },
    two = { tripKey: "20261126/two", pattern: [["A", 1]], calls: [board] };
  assert.equal(connectionRule(rail, one, c, two, board).stayAboard, true);
  assert.equal(
    inSeatBoardings(rail, one, c, new Map([["two", [two]]])).length,
    1,
  );
  assert.equal(
    connectionRule(rail, one, c, { ...two, tripKey: "20261126/other" }, board)
      .seconds,
    180,
  );
});
