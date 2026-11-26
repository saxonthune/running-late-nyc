import { distance, nearby } from "../../navigation/street.mjs";
import { leg, travel } from "../legs.mjs";
const MIN = 60000;
export async function bikeFinish({ ctx, stop, id, accessTo, returns }) {
  const { route, destination, bikes } = ctx;
  const docks = bikes?.stations ?? [];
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
  return bikeBest;
}
