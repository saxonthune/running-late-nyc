import { distance, nearby } from "../../navigation/street.mjs";
import { leg, travel } from "../legs.mjs";
const MIN = 60000;
export async function carFinish({ ctx, stop, id, accessTo, drops }) {
  const { curbs, route, destination } = ctx;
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
  return carBest;
}
