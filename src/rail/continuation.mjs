import { inSeatBoardings } from "./connection.mjs";
import { distance, nearby } from "../navigation/street.mjs";

export async function stationWalk(rail, parent, destination, route) {
  let best;
  const exits = (rail.entrances[parent] ?? []).filter((e) => e.exit);
  for (const entrance of nearby(exits, destination.point, 3, Infinity)) {
    const path = await route("walk", entrance.point, destination.point);
    if (
      path &&
      path.meters <= 3500 &&
      (!best || path.durationMs < best.path.durationMs)
    )
      best = { entrance, path };
  }
  return best;
}

// Three backward timetable scans. A round may board one more train. A suffix
// minimum at each platform answers "what can I catch when I arrive here?"
function departuresIndex(trains, prior) {
  const index = new Map();
  for (const t of trains) {
    const options = prior.get(t.tripKey);
    for (let i = 0; i < t.calls.length; i++) {
      const call = t.calls[i],
        plan = options?.[i];
      if (!call.canBoard || !plan) continue;
      if (!index.has(call.stopId)) index.set(call.stopId, []);
      index.get(call.stopId).push({ departure: call.departure, plan });
    }
  }
  for (const rows of index.values()) {
    rows.sort((a, b) => a.departure - b.departure);
    for (let i = rows.length - 2; i >= 0; i--) {
      if (rows[i + 1].plan.arrival < rows[i].plan.arrival)
        rows[i].plan = rows[i + 1].plan;
    }
  }
  return index;
}
function catchAfter(index, platform, ready) {
  const rows = index.get(platform) ?? [];
  let lo = 0,
    hi = rows.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (rows[mid].departure < ready) lo = mid + 1;
    else hi = mid;
  }
  return rows[lo]?.plan;
}

export async function candidateContinuations(
  rail,
  svc,
  options,
  destination,
  now,
  route,
) {
  const exits = new Map(),
    platforms = new Map();
  for (const [id, stop] of Object.entries(rail.stops)) {
    if (id === stop.parent) continue;
    if (!platforms.has(stop.parent)) platforms.set(stop.parent, []);
    platforms.get(stop.parent).push(id);
    if (
      !exits.has(stop.parent) &&
      distance(stop.point, destination.point) <= 1950
    )
      exits.set(
        stop.parent,
        await stationWalk(rail, stop.parent, destination, route),
      );
  }
  const trains = svc.trains.filter(
    (t) =>
      t.calls.at(-1)?.arrival >= now &&
      t.calls[0]?.arrival <= now + 3 * 3600000,
  );
  let prior, direct;
  for (let round = 0; round < 3; round++) {
    const index = prior && departuresIndex(trains, prior),
      next = new Map();
    for (const t of trains) {
      let best = null;
      const rows = Array(t.calls.length);
      for (let i = t.calls.length - 1; i >= 0; i--) {
        const c = t.calls[i],
          parent = rail.stops[c.stopId].parent;
        if (best && c.canBoard)
          rows[i] = {
            ...best,
            board: c.sequence,
            tripKey: t.tripKey,
            route: t.routeId,
          };
        if (!c.canAlight || c.arrival > now + 3 * 3600000) continue;
        const last = exits.get(parent);
        if (last) {
          const arrival = c.arrival + 90000 + last.path.durationMs;
          if (!best || arrival <= best.arrival)
            best = { alight: c.sequence, arrival, next: null };
        }
        if (!index) continue;
        for (const { train: nextTrain } of inSeatBoardings(
          rail,
          t,
          c,
          svc.byStatic,
        )) {
          const onward = prior.get(nextTrain.tripKey)?.[0];
          if (onward && (!best || onward.arrival < best.arrival))
            best = {
              alight: c.sequence,
              arrival: onward.arrival,
              next: { ...onward, stayAboard: true },
            };
        }
        for (const [dest, seconds] of rail.transfers[parent] ?? []) {
          for (const platform of platforms.get(dest) ?? []) {
            const onward = catchAfter(
              index,
              platform,
              c.arrival + seconds * 1000,
            );
            if (
              !onward ||
              onward.tripKey === t.tripKey ||
              onward.next?.tripKey === t.tripKey
            )
              continue;
            if (!best || onward.arrival < best.arrival)
              best = {
                alight: c.sequence,
                arrival: onward.arrival,
                next: onward,
              };
          }
        }
      }
      next.set(t.tripKey, rows);
    }
    if (!round) direct = next;
    prior = next;
  }
  const byId = new Map(trains.map((t) => [t.tripKey, t]));
  const result = [];
  for (const option of options) {
    const idx = byId
      .get(option.tripKey)
      ?.calls.findIndex((c) => c.sequence === option.sequence);
    const choices = [
      direct.get(option.tripKey)?.[idx],
      prior.get(option.tripKey)?.[idx],
    ];
    const seen = new Set();
    for (const plan of choices) {
      if (!plan) continue;
      const rides = [];
      for (let ride = plan; ride; ride = ride.next)
        rides.push({
          tripKey: ride.tripKey,
          route: ride.route,
          board: ride.board,
          alight: ride.alight,
          stayAboard: ride.stayAboard,
        });
      const id =
        rides
          .map((r) => r.tripKey + "@" + r.board + "-" + r.alight)
          .join("/transfer/") + "/walk";
      if (seen.has(id)) continue;
      seen.add(id);
      result.push({ ...option, id, rides, arrival: plan.arrival });
    }
  }
  return result.sort(
    (a, b) => a.arrival - b.arrival || a.departure - b.departure,
  );
}
