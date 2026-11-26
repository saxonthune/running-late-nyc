import { currentPosition } from "./geometry.mjs";
import { availabilityFor } from "./availability.mjs";
import { joinTrain, scheduledCalls, timetable } from "./schedule.mjs";
import { nearby } from "../navigation/street.mjs";
import {
  selectAddressTrains,
  selectMapTrain,
} from "../planner/train-selection.mjs";

export function service(rail, frame, now, coverage) {
  const table = timetable(rail, now);
  const live = new Map(),
    withheld = new Set();
  const fresh = frame && Math.abs(now - frame.asOf) <= 120000;
  const unmatched = [];
  let unresolved = 0;
  if (fresh)
    for (const observation of frame.trips) {
      const result = joinTrain(table, observation, frame.asOf);
      if (result.status === "matched" && observation.status !== "canceled")
        live.set(result.train.tripKey, result.train);
      else {
        unresolved++;
        const stop = rail.stops[observation.lastKnownStop.stopId];
        if (stop && observation.status !== "canceled")
          unmatched.push({
            id: "unresolved/" + observation.tripId,
            unresolved: result.status,
            route: observation.routeId,
            headsign:
              observation.direction === "N" ? "Northbound" : "Southbound",
            point: stop.point,
            station: stop.name,
            raw: observation.tripId,
            color: rail.routes[observation.routeId] ?? "#655e56",
          });
        for (const instance of table.byRaw.get(observation.tripId) ?? [])
          withheld.add(instance.tripKey);
      }
    }
  for (const instance of table.instances) {
    if (availabilityFor(instance, coverage).canceled) {
      withheld.add(instance.tripKey);
      live.delete(instance.tripKey);
    }
  }
  const trains = table.instances
    .filter((t) => !withheld.has(t.tripKey))
    .map((instance) => {
      const observed = live.get(instance.tripKey);
      const train = observed ?? {
        ...instance,
        calls: scheduledCalls(instance),
      };
      const skipped = availabilityFor(instance, coverage).skipped;
      if (skipped?.size)
        train.calls = train.calls.filter((c) => !skipped.has(c.stopId));
      return train;
    });
  const byStop = new Map();
  for (const train of trains)
    for (const call of train.calls) {
      if (
        !call.canBoard ||
        call.departure < now ||
        call.departure > now + 10800000
      )
        continue;
      if (!byStop.has(call.stopId)) byStop.set(call.stopId, []);
      byStop.get(call.stopId).push({ train, call });
    }
  for (const rows of byStop.values())
    rows.sort((a, b) => a.call.departure - b.call.departure);
  const byStatic = new Map();
  for (const t of trains) {
    const id = t.tripKey.slice(t.tripKey.indexOf("/") + 1);
    if (!byStatic.has(id)) byStatic.set(id, []);
    byStatic.get(id).push(t);
  }
  return { trains, byStatic, byStop, live, fresh, unresolved, unmatched, now };
}

export function markerRows(rail, service) {
  return [...service.live.values()]
    .map((t) => ({
      id: t.tripKey,
      route: t.routeId,
      headsign: t.headsign,
      point: currentPosition(rail, t, service.now).point,
      station: rail.stops[t.lastKnownStop.stopId].name,
      raw: t.raw,
      color: rail.routes[t.routeId],
      at: t.lastKnownStop.at,
    }))
    .concat(service.unmatched);
}

export async function boardingOptions(
  rail,
  svc,
  origin,
  destination,
  now,
  route,
) {
  const entrances = Object.entries(rail.entrances).flatMap(([parent, rows]) =>
    rows.filter((x) => x.entry).map((x) => ({ ...x, parent })),
  );
  const choices = nearby(entrances, origin.point, 32, 1000);
  const best = new Map();
  for (const e of choices) {
    const path = await route("walk", origin.point, e.point);
    if (!path || path.meters > 1200) continue;
    if (!best.has(e.parent) || path.durationMs < best.get(e.parent).durationMs)
      best.set(e.parent, path);
  }
  const options = [];
  for (const [stopId, stop] of Object.entries(rail.stops)) {
    const access = best.get(stop.parent);
    if (!access) continue;
    const ready = now + access.durationMs + 120000;
    for (const { train, call } of svc.byStop.get(stopId) ?? []) {
      if (call.departure < ready || call.departure > ready + 35 * 60000)
        continue;
      const [selection] = selectAddressTrains(destination, [
        { train, boardingSequence: call.sequence },
      ]);
      if (!selection.remainingCalls.length) continue;
      options.push({
        id: train.tripKey + "@" + call.sequence,
        tripKey: train.tripKey,
        sequence: call.sequence,
        stopId,
        station: stop.name,
        routeId: train.routeId,
        headsign: train.headsign,
        departure: call.departure,
        basis: call.basis,
        access,
      });
    }
  }
  return options;
}

export function selectedCalls(destination, train, boarding, now) {
  if (boarding)
    return selectAddressTrains(destination, [
      { train, boardingSequence: boarding.sequence },
    ])[0];
  return selectMapTrain(destination, train, now);
}
