import assert from "node:assert/strict";
import test from "node:test";
import { candidateContinuations } from "./continuation.mjs";

test("missing a minimum transfer keeps the stay-aboard option and advances only the onward train", async () => {
  const stop = (name, x) => ({ parent: name, name, point: [x, 40.73] });
  const rail = {
    stops: {
      AN: stop("A", -74.06),
      BN: stop("B", -74.02),
      CN: stop("C", -73.99),
      DN: stop("D", -73.98),
    },
    entrances: {
      C: [{ point: [-73.99, 40.73], exit: true }],
      D: [{ point: [-73.98, 40.73], exit: true }],
    },
    transfers: { B: [["B", 120]] },
  };
  const call = (stopId, sequence, arrival) => ({
    stopId,
    sequence,
    arrival,
    departure: arrival,
    canBoard: true,
    canAlight: true,
  });
  const train = (id, calls) => ({
    tripKey: "20261126/" + id,
    routeId: id[0],
    calls,
    pattern: calls.map((c) => [c.stopId, c.sequence]),
  });
  const first = train("F1", [
    call("AN", 1, 1000),
    call("BN", 2, 60000),
    call("CN", 3, 600000),
  ]);
  const early = train("Q1", [call("BN", 1, 180000), call("DN", 2, 300000)]);
  const later = train("Q2", [call("BN", 1, 240000), call("DN", 2, 360000)]);
  const svc = { trains: [first, early, later], byStatic: new Map() };
  const options = [{ tripKey: first.tripKey, sequence: 1, departure: 1000 }];
  const dest = { point: [-73.98, 40.73] };
  const path = async (mode, a, b) => ({
    meters: 100,
    durationMs: a[0] === b[0] ? 0 : 120000,
    points: [a, b],
  });
  const plans = () => candidateContinuations(rail, svc, options, dest, 0, path);
  const before = await plans();
  assert.equal(before.length, 2);
  assert.equal(before[0].rides[1].tripKey, early.tripKey);
  assert.equal(before[0].arrival, 390000);
  first.calls[1].arrival++;
  const after = await plans();
  assert.equal(after[0].rides[1].tripKey, later.tripKey);
  assert.equal(after[0].arrival, 450000);
  assert.deepEqual(before[1], after[1]);
});
