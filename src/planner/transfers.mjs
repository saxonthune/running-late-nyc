import { inSeatBoardings } from "../rail/connection.mjs";
import { distance } from "../navigation/street.mjs";
import { leg, railLeg, change } from "./legs.mjs";
const MIN = 60000;
// Explore transfers in timetable order. For a given connecting run, boarding it
// earlier makes every later alighting reachable. Keep the original stay-aboard path.
export async function transferOptions(ctx, initial, firstTrain, finish) {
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
