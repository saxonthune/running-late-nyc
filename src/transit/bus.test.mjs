import assert from "node:assert/strict";
import test from "node:test";
import { departures, BusLookupError } from "./bus.mjs";
import { dockStatus, bikeCalibration } from "./bike.mjs";
test("expired pagination restarts the same pinned query and suppresses ineligible alighting", async () => {
  const seen = [];
  const boarding = { stopId: "A", sequence: 4, time: 200 };
  const row = {
    boarding,
    downstream: [
      { sequence: 3, time: 201, canAlight: true },
      { sequence: 5, time: 220, canAlight: false },
      {
        sequence: 6,
        time: 240,
        canAlight: true,
        basis: "predicted",
        observedAt: 100,
      },
    ],
  };
  const rows = await departures("network", "A", 180, 300, async (path) => {
    const params = new URL(path, "https://test").searchParams;
    assert.equal(params.get("networkVersion"), "network");
    assert.equal(params.get("after"), "180");
    seen.push(params.get("cursor"));
    if (seen.length === 2) throw new BusLookupError("expired", 409);
    return {
      schemaVersion: 1,
      networkVersion: "network",
      asOf: 110,
      departures: [row],
      nextCursor: seen.length === 1 ? "second" : null,
    };
  });
  assert.deepEqual(seen, [null, "second", null]);
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0].downstream, [row.downstream[2]]);
  await assert.rejects(
    departures("old", "A", 180, 300, async () => ({
      schemaVersion: 1,
      networkVersion: "new",
    })),
    /release/,
  );
});
test("bike freshness and calibration retain observations and sparse-pair routing", () => {
  const index = { stations: [{ stationId: "one", lon: -73.9, lat: 40.7 }] };
  const snap = {
    stations: [
      {
        stationId: "one",
        ebikes: 0,
        returning: false,
        renting: true,
        docks: 1,
      },
    ],
    asOf: 5,
  };
  assert.equal(dockStatus(index, snap, 190000), null);
  assert.equal(dockStatus(index, snap, 10).stations[0].returning, false);
  const estimate = bikeCalibration({
    ids: ["one", "two"],
    pairs: { 0: [[1, 217, 9]] },
  });
  assert.equal(
    estimate("one", "two", { durationMs: 500000 }).path.durationMs,
    217000,
  );
  assert.equal(
    estimate("two", "one", { durationMs: 180000 }).path.durationMs,
    180000,
  );
});
