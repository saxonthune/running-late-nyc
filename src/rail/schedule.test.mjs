import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { joinTrain, timetable } from "./schedule.mjs";
const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const manifest = read("../../public/data/rail.json");
const rail = read("../../public/data/" + manifest.asset);
const frame = read("../../test/fixtures/f-frame.json");
const table = timetable(rail, frame.asOf);
test("Thanksgiving replay resolves two assigned F trains to their holiday service and ordered visits", () => {
  const trains = frame.trips.map((trip) => joinTrain(table, trip, frame.asOf));
  assert.deepEqual(
    trains.map((r) => r.status),
    ["matched", "matched"],
  );
  for (const [i, { train }] of trains.entries()) {
    assert.equal(
      train.tripKey,
      "20261126/L0S3-F-3050-S01_" + frame.trips[i].tripId,
    );
    assert.deepEqual(
      train.calls.map((c) => c.stopId),
      frame.trips[i].upcoming.map((c) => c.stopId),
    );
    assert.ok(
      train.calls.every(
        (c, j) =>
          c.canAlight &&
          c.sequence >
            (train.calls[j - 1]?.sequence ?? train.lastKnownStop.sequence),
      ),
    );
  }
});
test("disambiguates a repeated platform by order and rejects an ambiguous anchor or wrong route", () => {
  const trip = frame.trips[0];
  const instance = table.byRaw.get(trip.tripId)[0];
  const pattern = ["AN", "BN", "AN", "CN"].map((s, i) => [
    s,
    i + 1,
    true,
    true,
  ]);
  const custom = {
    byRaw: new Map([
      [
        trip.tripId,
        [{ ...instance, pattern, times: pattern.map((_, i) => [i, i]) }],
      ],
    ]),
  };
  const join = (anchor, next, routeId = "F") =>
    joinTrain(
      custom,
      {
        ...trip,
        routeId,
        lastKnownStop: { stopId: anchor },
        upcoming: next.map((stopId) => ({
          stopId,
          arrival: frame.asOf + 1000,
        })),
      },
      frame.asOf,
    );
  assert.equal(join("BN", ["AN", "CN"]).train.calls[0].sequence, 3);
  assert.equal(join("AN", ["CN"]).status, "ambiguous");
  assert.equal(join("BN", ["AN"], "R").status, "missing");
});
