import { matchBusShape } from "../transit/bus-shape.mjs";
import { inSeatBoardings, connectionRule } from "../rail/connection.mjs";
import { stationWalk } from "../rail/continuation.mjs";
import { railGeometry, currentPosition } from "../rail/geometry.mjs";
import { distance, nearby } from "../navigation/street.mjs";
import { selectedCalls } from "../rail/service.mjs";
import { departures } from "../transit/bus.mjs";
const MIN = 60000;
function leg(mode, label, from, to, start, end, points, extra = {}) {
  return { mode, label, from, to, start, end, points, ...extra };
}
function travel(mode, label, from, to, start, path, extra = {}) {
  return leg(
    mode,
    label,
    from,
    to,
    start,
    start + path.durationMs,
    path.points,
    { basis: "estimated", ...extra },
  );
}
const pointAt = (row) => ({ ...row, point: [row.lon, row.lat] });
export function chooseBusRides(rows, finalWalks) {
  const choices = [];
  for (const row of rows)
    for (const call of row.downstream) {
      const walk = finalWalks.get(call.stopId);
      if (
        row.boarding.time > call.time ||
        !call.canAlight ||
        call.sequence <= row.boarding.sequence ||
        !walk
      )
        continue;
      choices.push({ row, call, walk, end: call.time + walk.durationMs });
    }
  return choices.sort((a, b) => a.end - b.end);
}

function railLeg(rail, train, board, exit, start) {
  const from = rail.stops[board.stopId],
    to = rail.stops[exit.stopId];
  return leg(
    "subway",
    train.routeId + " train",
    from.name,
    to.name,
    start,
    exit.arrival,
    railGeometry(rail, train, board.sequence, exit.sequence),
    {
      tripKey: train.tripKey,
      board: board.sequence,
      alight: exit.sequence,
      basis: exit.basis,
      observedAt: exit.observedAt,
    },
  );
}
function change(mode, label, from, to, start, end, a, b) {
  return leg(mode, label, from, to, start, end, [a, b], { basis: "estimated" });
}

// Explore transfers in timetable order. For a given connecting run, boarding it
// earlier makes every later alighting reachable. Keep the original stay-aboard path.
async function transferOptions(ctx, initial, firstTrain, finish) {
  const { rail, svc, now, destination } = ctx,
    horizon = now + 3 * 3600000;
  const platforms = new Map();
  for (const id of svc.byStop.keys()) {
    const parent = rail.stops[id].parent;
    if (!platforms.has(parent)) platforms.set(parent, []);
    platforms.get(parent).push(id);
  }
  let frontier = initial;
  const boarded = new Map();
  for (let changes = 1; changes <= 2 && frontier.length; changes++) {
    const next = [];
    for (const state of frontier) {
      const from = rail.stops[state.call.stopId];
      for (const { train, call } of inSeatBoardings(
        rail,
        state.train,
        state.call,
        svc.byStatic,
      )) {
        if (state.used.includes(train.tripKey)) continue;
        for (const exit of train.calls) {
          if (
            exit.sequence <= call.sequence ||
            !exit.canAlight ||
            exit.arrival > horizon
          )
            continue;
          const id =
            state.id +
            "/transfer/" +
            train.tripKey +
            "@" +
            call.sequence +
            "-" +
            exit.sequence;
          const legs = () => [
            ...state.legs(),
            leg(
              "wait",
              "Stay aboard",
              from.name,
              from.name,
              state.call.arrival,
              call.departure,
              [from.point, from.point],
            ),
            railLeg(rail, train, call, exit, call.departure),
          ];
          if (distance(rail.stops[exit.stopId].point, destination.point) < 1900)
            await finish(id, exit, legs, "Stay aboard for " + train.routeId);
          if (changes < 2)
            next.push({
              train,
              call: exit,
              legs,
              id,
              used: [...state.used, train.tripKey],
            });
        }
      }
      for (const [target, seconds] of rail.transfers[from.parent] ?? []) {
        const ready = state.call.arrival + seconds * 1000;
        for (const platform of platforms.get(target) ?? []) {
          const to = rail.stops[platform],
            seenPatterns = new Map();
          for (const { train, call } of svc.byStop.get(platform) ?? []) {
            if (call.departure < ready) continue;
            if (call.departure > Math.min(ready + 35 * MIN, horizon)) break;
            if (
              train.tripKey === firstTrain.tripKey ||
              state.used.includes(train.tripKey)
            )
              continue;
            // Keep the first reachable run per stopping pattern from this platform.
            // Allow a delayed train to be overtaken by a later run.
            const key = train.pattern,
              previous = state.call.arrival;
            const previousCalls = seenPatterns.get(key);
            if (
              previousCalls &&
              !train.observedAt &&
              previousCalls.every((c, i) => c.arrival <= train.calls[i].arrival)
            )
              continue;
            if (!train.observedAt) seenPatterns.set(key, train.calls);
            if ((boarded.get(train.tripKey) ?? Infinity) <= call.sequence)
              continue;
            boarded.set(train.tripKey, call.sequence);
            const transfer = change(
              "walk",
              "Transfer",
              from.name,
              to.name,
              previous,
              ready,
              from.point,
              to.point,
            );
            const wait = leg(
              "wait",
              "Wait for " + train.routeId,
              to.name,
              to.name,
              ready,
              call.departure,
              [to.point, to.point],
              { basis: call.basis },
            );
            for (const exit of train.calls) {
              if (
                exit.sequence <= call.sequence ||
                !exit.canAlight ||
                exit.arrival > horizon
              )
                continue;
              const legs = () => [
                ...state.legs(),
                transfer,
                wait,
                railLeg(rail, train, call, exit, call.departure),
              ];
              const id =
                state.id +
                "/transfer/" +
                train.tripKey +
                "@" +
                call.sequence +
                "-" +
                exit.sequence;
              const stop = rail.stops[exit.stopId];
              if (distance(stop.point, destination.point) < 1900)
                await finish(
                  id,
                  exit,
                  legs,
                  "Transfer to " + train.routeId + " at " + from.name,
                );
              if (changes < 2)
                next.push({
                  train,
                  call: exit,
                  legs,
                  id,
                  used: [...state.used, train.tripKey],
                });
            }
          }
        }
      }
    }
    frontier = next.sort((a, b) => a.call.arrival - b.call.arrival);
  }
}

export async function buildJourney(ctx) {
  const {
    rail,
    train,
    origin,
    destination,
    now,
    boarding,
    route,
    bikes,
    bus,
    curbs,
    read,
  } = ctx;
  const board = boarding
    ? train.calls.find((c) => c.sequence === boarding.sequence)
    : train.lastKnownStop;
  const position = boarding
    ? { point: rail.stops[board.stopId].point }
    : currentPosition(rail, train, now);
  const firstPoint = position.point;
  const start = boarding ? board.departure : now;
  const prefix = [];
  if (boarding) {
    const access = travel(
      "walk",
      "Walk to subway",
      origin.name,
      boarding.station,
      now,
      boarding.access,
    );
    prefix.push(
      access,
      change(
        "walk",
        "Enter station",
        boarding.station,
        boarding.station,
        access.end,
        access.end + 2 * MIN,
        boarding.access.points.at(-1),
        firstPoint,
      ),
      leg(
        "wait",
        "Wait for train",
        boarding.station,
        boarding.station,
        access.end + 2 * MIN,
        start,
        [firstPoint, firstPoint],
        { basis: board.basis },
      ),
    );
  }
  const { remainingCalls } = selectedCalls(destination, train, boarding, now);
  const itineraries = [],
    unavailable = [],
    ends = new Map(),
    transferByExit = new Map();
  const root = train.tripKey + "@" + (boarding ? board.sequence : "onboard");
  function add(id, name, legs, finish, extra = {}) {
    const option = { id, name, legs, finish, ...extra };
    itineraries.push(option);
    return option;
  }
  async function finalWalk(stop) {
    if (ends.has(stop.parent)) return ends.get(stop.parent);
    const best = await stationWalk(rail, stop.parent, destination, route);
    ends.set(stop.parent, best);
    return best;
  }
  const egress = (stop, entrance, arrival) =>
    change(
      "walk",
      "Exit station",
      stop.name,
      "Street entrance",
      arrival,
      arrival + 90_000,
      stop.point,
      entrance.point,
    );
  async function walkFinish(id, call, legs, name, transfer = false) {
    const stop = rail.stops[call.stopId];
    if (distance(stop.point, destination.point) > 3400) return false;
    const best = await finalWalk(stop);
    if (!best) return false;
    const { entrance, path } = best;
    const walk = travel(
      "walk",
      "Walk to destination",
      stop.name,
      destination.name,
      call.arrival + 90000,
      path,
    );
    if (transfer && transferByExit.get(stop.parent)?.arrival <= walk.end)
      return true;
    const option = {
      id: id + "/walk",
      name,
      legs: [...legs(), egress(stop, entrance, call.arrival), walk],
      finish: "walk",
      walkMeters: path.meters,
      transfer,
    };
    if (transfer)
      transferByExit.set(stop.parent, { arrival: walk.end, option });
    else itineraries.push(option);
    return true;
  }
  const docks = bikes?.stations ?? [],
    busStops = bus?.curbs.map(pointAt) ?? [];
  const stopById = new Map(busStops.map((s) => [s.stopId, s]));
  const returns = nearby(
    docks.filter((d) => d.returning && d.docks > 0),
    destination.point,
    3,
    850,
  );
  const drops = nearby(curbs, destination.point, 2, 750);
  const alights = nearby(busStops, destination.point, 24, 850);
  const busWalks = new Map(),
    frontier = [];
  for (const curb of alights) {
    const path = await route("walk", curb.point, destination.point);
    if (path && path.meters <= 1050) busWalks.set(curb.stopId, path);
  }
  for (const call of remainingCalls) {
    if (call.arrival > now + 2 * 3600000) break;
    const stop = rail.stops[call.stopId],
      id = root + "-" + call.sequence;
    const legs = () => {
      const railRide = railLeg(rail, train, board, call, start);
      if (!boarding && position.offset) {
        railRide.points = [
          position.point,
          ...railRide.points.slice(position.offset),
        ];
        railRide.from = "On board";
      }
      return [...prefix, railRide];
    };
    frontier.push({ train, call, legs, id, used: [train.tripKey] });
    function missing(mode, reason) {
      unavailable.push({
        stop: stop.name,
        sequence: call.sequence,
        mode,
        reason,
      });
    }
    if (!(await walkFinish(id, call, legs, "Walk from " + stop.name)))
      missing("walk", "No routed walk within 3.5 km");
    const exits = (rail.entrances[stop.parent] ?? []).filter((e) => e.exit);
    if (!exits.length) {
      for (const mode of ["bus", "bike", "car"])
        missing(mode, "No mapped exit");
      continue;
    }
    // Each street transfer includes walking from a permitted station exit to the first curb or dock.
    async function accessTo(target) {
      let best = null;
      for (const e of nearby(exits, target.point, 2, 1000)) {
        const path = await route("walk", e.point, target.point);
        if (
          !path ||
          path.meters > 1000 ||
          (best && path.durationMs >= best.path.durationMs)
        )
          continue;
        best = { path, entrance: e };
      }
      if (!best) return null;
      const exit = egress(stop, best.entrance, call.arrival);
      return [
        exit,
        travel(
          "walk",
          "Walk to " + target.name,
          stop.name,
          target.name,
          exit.end,
          best.path,
        ),
      ];
    }
    // The curbs are independent reads against one network pin. Overlap them
    // with the bike and car searches so a rider does not wait four round trips per exit.
    const busLookups = Promise.all(
      nearby(busStops, stop.point, 4, 500).map(async (curb) => {
        try {
          const access = await accessTo(curb);
          if (!access) return { curb, rows: [] };
          const ready = access.at(-1).end + 30000;
          const rows = await departures(
            bus.networkVersion,
            curb.stopId,
            ready,
            ready + 35 * MIN,
            read,
          );
          return { curb, access, rows };
        } catch {
          return { curb, rows: [], failed: true };
        }
      }),
    );
    let bikeBest;
    if (distance(stop.point, destination.point) < 15000) {
      for (const dock of nearby(
        docks.filter((d) => d.renting && d.ebikes > 0),
        stop.point,
        2,
        650,
      )) {
        const access = await accessTo(dock);
        if (!access) continue;
        for (const back of returns) {
          if (dock.stationId === back.stationId) continue;
          const ride = await route("bike", dock.point, back.point),
            walk = await route("walk", back.point, destination.point);
          if (!ride || !walk) continue;
          const ready = access.at(-1).end;
          const estimate = ctx.calibration?.(
            dock.stationId,
            back.stationId,
            ride,
          ) ?? { path: ride, basis: "routed cycling estimate" };
          const bike = travel(
            "bike",
            "Citi Bike",
            dock.name,
            back.name,
            ready + MIN,
            estimate.path,
            {
              basis: estimate.basis,
              samples: estimate.samples,
              observedAt: bikes.asOf,
              ebikes: dock.ebikes,
              openDocks: back.docks,
            },
          );
          const last = travel(
            "walk",
            "Walk to destination",
            back.name,
            destination.name,
            bike.end + 30000,
            walk,
          );
          if (!bikeBest || last.end < bikeBest.end)
            bikeBest = {
              end: last.end,
              id: id + "/bike/" + dock.stationId + "/" + back.stationId,
              legs: [
                ...access,
                leg(
                  "wait",
                  "Unlock bike",
                  dock.name,
                  dock.name,
                  ready,
                  bike.start,
                  [dock.point, dock.point],
                ),
                bike,
                leg(
                  "wait",
                  "Return bike",
                  back.name,
                  back.name,
                  bike.end,
                  last.start,
                  [back.point, back.point],
                ),
                last,
              ],
            };
        }
      }
    }
    if (bikeBest)
      add(
        bikeBest.id,
        "Bike from " + stop.name,
        [...legs(), ...bikeBest.legs],
        "bike",
      );
    else
      missing(
        "bike",
        bikes
          ? "No reachable available e-bike and return dock pair"
          : "Bike availability unavailable or stale",
      );
    let carBest;
    for (const pickup of nearby(curbs, stop.point, 2, 650)) {
      const access = await accessTo(pickup);
      if (!access) continue;
      for (const drop of drops) {
        if (distance(pickup.point, drop.point) < 100) continue;
        const drive = await route("car", pickup.point, drop.point),
          walk = await route("walk", drop.point, destination.point);
        if (!drive || !walk) continue;
        const ready = access.at(-1).end;
        const wait = leg(
          "wait",
          "Pickup estimate",
          pickup.name,
          pickup.name,
          ready,
          ready + 3 * MIN,
          [pickup.point, pickup.point],
          { latestEnd: ready + 8 * MIN, basis: "assumed 3–8 min" },
        );
        const car = travel(
          "car",
          "Car estimate",
          pickup.name,
          drop.name,
          wait.end,
          drive,
          {
            latestEnd: wait.latestEnd + Math.ceil(drive.durationMs * 1.4),
            basis: "routed drive with 40% upper allowance",
          },
        );
        const last = travel(
          "walk",
          "Walk to destination",
          drop.name,
          destination.name,
          car.end,
          walk,
          { latestEnd: car.latestEnd + walk.durationMs },
        );
        if (!carBest || last.end < carBest.end)
          carBest = {
            end: last.end,
            id: id + "/car/" + pickup.point + "/" + drop.point,
            legs: [...access, wait, car, last],
          };
      }
    }
    if (carBest)
      add(
        carBest.id,
        "Car from " + stop.name,
        [...legs(), ...carBest.legs],
        "car",
      );
    else
      missing(
        "car",
        "No connected signed pickup and drop-off within walking range",
      );
    let busBest,
      busFailed = false;
    for (const { curb, access, rows, failed } of await busLookups) {
      if (failed) busFailed = true;
      const best = chooseBusRides(rows, busWalks)[0];
      if (!best || (busBest && best.end >= busBest.end)) continue;
      const { row, call: out, walk } = best,
        board = row.boarding;
      const drop = stopById.get(out.stopId);
      const points = [
        curb.point,
        ...row.downstream
          .filter((s) => s.sequence <= out.sequence)
          .map((s) => stopById.get(s.stopId)?.point)
          .filter(Boolean),
      ];
      busBest = {
        end: best.end,
        id:
          id +
          "/bus/" +
          row.tripKey +
          "@" +
          board.sequence +
          "-" +
          out.sequence,
        legs: [
          ...access,
          leg(
            "wait",
            "Wait for bus",
            curb.name,
            curb.name,
            access.at(-1).end,
            board.time,
            [curb.point, curb.point],
          ),
          leg(
            "bus",
            row.routeName,
            curb.name,
            drop.name,
            board.time,
            out.time,
            points,
            {
              tripKey: row.tripKey,
              board: board.sequence,
              alight: out.sequence,
              basis: out.basis,
              boardingBasis: board.basis,
              observedAt: out.observedAt ?? board.observedAt,
              networkVersion: bus.networkVersion,
              feed: row.feed,
              routeId: row.routeId,
            },
          ),
          travel(
            "walk",
            "Walk to destination",
            drop.name,
            destination.name,
            out.time,
            walk,
          ),
        ],
      };
    }
    if (busBest) {
      const ride = busBest.legs.find((l) => l.mode === "bus");
      const asset = bus.shapesUrls.find((p) =>
        p.endsWith("/shapes-" + ride.feed + ".json"),
      );
      const shapes = asset && (await read(asset).catch(() => null));
      const geometry =
        shapes && matchBusShape(shapes.features, ride.routeId, ride.points);
      ride.geometryBasis = geometry
        ? "scheduled route shape"
        : "ordered curb calls";
      if (geometry) ride.points = geometry;
      add(
        busBest.id,
        "Bus from " + stop.name,
        [...legs(), ...busBest.legs],
        "bus",
      );
    } else
      missing(
        "bus",
        busFailed || !bus
          ? "Bus lookup unavailable"
          : "No catchable direct bus to a reachable destination curb",
      );
  }
  await transferOptions(ctx, frontier, train, (id, exit, legs, name) =>
    walkFinish(id, exit, legs, name, true),
  );
  itineraries.push(
    ...Array.from(transferByExit.values(), (item) => item.option),
  );
  // The address candidate carries its exact continuation. A faster transfer
  // at this exit may have won a display group, so retain the rider's chosen one.
  if (boarding?.rides && !itineraries.some((i) => i.id === boarding.id)) {
    const all = new Map(ctx.svc.trains.map((t) => [t.tripKey, t]));
    const journey = [...prefix];
    let previous,
      previousTrain,
      complete = true;
    for (const ride of boarding.rides) {
      const t = all.get(ride.tripKey),
        from = t?.calls.find((c) => c.sequence === ride.board);
      const to = t?.calls.find((c) => c.sequence === ride.alight);
      if (!from || !to) {
        complete = false;
        break;
      }
      if (previous) {
        const a = rail.stops[previous.stopId],
          b = rail.stops[from.stopId];
        const rule = connectionRule(rail, previousTrain, previous, t, from);
        if (!rule || previous.arrival + rule.seconds * 1000 > from.departure) {
          complete = false;
          break;
        }
        const ready = previous.arrival + rule.seconds * 1000;
        if (rule.stayAboard)
          journey.push(
            leg(
              "wait",
              "Stay aboard",
              a.name,
              b.name,
              previous.arrival,
              from.departure,
              [a.point, b.point],
            ),
          );
        else
          journey.push(
            change(
              "walk",
              "Transfer",
              a.name,
              b.name,
              previous.arrival,
              ready,
              a.point,
              b.point,
            ),
            leg(
              "wait",
              "Wait for " + t.routeId,
              b.name,
              b.name,
              ready,
              from.departure,
              [b.point, b.point],
            ),
          );
      }
      journey.push(railLeg(rail, t, from, to, from.departure));
      previous = to;
      previousTrain = t;
    }
    if (complete && previous) {
      const stop = rail.stops[previous.stopId],
        end = await finalWalk(stop);
      if (end)
        add(
          boarding.id,
          boarding.rides.length > 1
            ? "Planned transfer to " + boarding.rides.at(-1).route
            : "Walk from " + stop.name,
          [
            ...journey,
            egress(stop, end.entrance, previous.arrival),
            travel(
              "walk",
              "Walk to destination",
              stop.name,
              destination.name,
              previous.arrival + 90000,
              end.path,
            ),
          ],
          "walk",
          { transfer: boarding.rides.length > 1, walkMeters: end.path.meters },
        );
    }
  }
  itineraries.sort((a, b) => a.legs.at(-1).end - b.legs.at(-1).end);
  const walks = itineraries.filter((i) => i.finish === "walk");
  const reference =
    walks
      .filter((i) => !i.transfer)
      .sort((a, b) => a.walkMeters - b.walkMeters)[0] ?? walks[0];
  return {
    destination,
    origin: origin?.point ?? firstPoint,
    tripKey: train.tripKey,
    decisionAt: now,
    versions: {
      rail: ctx.version,
      streets: ctx.streetsVersion,
      bikeTimes: ctx.bikeVersion,
      pickups: ctx.pickupVersion,
      bus: bus?.networkVersion,
    },
    observedAt: train.observedAt,
    referenceItineraryId:
      itineraries.find((i) => i.id === boarding?.id)?.id ?? reference?.id,
    itineraries,
    unavailable,
    trainLine: {
      label: train.routeId,
      headsign: train.headsign,
      color: rail.routes[train.routeId],
      stops: train.pattern.map((x) => rail.stops[x[0]]),
      points: railGeometry(
        rail,
        train,
        train.pattern[0][1],
        train.pattern.at(-1)[1],
      ),
    },
  };
}
