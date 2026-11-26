import { matchBusShape } from "../../transit/bus-shape.mjs";
import { departures } from "../../transit/bus.mjs";
import { nearby } from "../../navigation/street.mjs";
import { leg, travel } from "../legs.mjs";
const MIN = 60000;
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

export async function busFinish({
  ctx,
  stop,
  id,
  accessTo,
  busStops,
  busWalks,
  stopById,
}) {
  const { bus, read, destination } = ctx;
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
        id + "/bus/" + row.tripKey + "@" + board.sequence + "-" + out.sequence,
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
  }
  return { option: busBest, failed: busFailed };
}
