import { connectionRule } from "../rail/connection.mjs";
import { stationWalk } from "../rail/continuation.mjs";
import { currentPosition, railGeometry } from "../rail/geometry.mjs";
import { distance, nearby } from "../navigation/street.mjs";
import { selectedCalls } from "../rail/service.mjs";
import { leg, travel, railLeg, change } from "./legs.mjs";
import { transferOptions } from "./transfers.mjs";
import { bikeFinish } from "./finishes/bike.mjs";
import { carFinish } from "./finishes/car.mjs";
import { busFinish } from "./finishes/bus.mjs";
const MIN = 60000;
const pointAt = (row) => ({ ...row, point: [row.lon, row.lat] });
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
    const busResult = busFinish({
      ctx,
      stop,
      id,
      accessTo,
      busStops,
      busWalks,
      stopById,
    });
    const bikeBest = await bikeFinish({ ctx, stop, id, accessTo, returns });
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
    const carBest = await carFinish({ ctx, stop, id, accessTo, drops });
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
    const { option: busBest, failed: busFailed } = await busResult;
    if (busBest) {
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
