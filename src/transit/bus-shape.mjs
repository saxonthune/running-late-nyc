import { distance } from "../navigation/street.mjs";

// Departures identify the route and ordered curbs. Select a compatible shape
// from that feed's pinned release only when every curb follows it in order.
export function matchBusShape(features, routeId, points) {
  let best,
    score = Infinity;
  for (const feature of features) {
    if (!feature.properties.routeIds.includes(routeId)) continue;
    const line = feature.geometry.coordinates;
    let start = 0,
      first = 0,
      error = 0,
      matched = true;
    for (const [i, point] of points.entries()) {
      let closest = -1,
        meters = Infinity;
      for (let j = start; j < line.length; j++) {
        const d = distance(point, line[j]);
        if (d < meters) {
          meters = d;
          closest = j;
        }
      }
      if (meters > 100 || closest < 0) {
        matched = false;
        break;
      }
      if (!i) first = closest;
      start = closest;
      error += meters;
    }
    if (matched && start > first && error < score) {
      score = error;
      best = line.slice(first, start + 1);
    }
  }
  return best;
}
