export function distance(a, b) {
  return Math.hypot((a[0] - b[0]) * 84200, (a[1] - b[1]) * 111100);
}
export function nearby(values, point, limit, radius) {
  return values
    .map((value) => ({ value, meters: distance(value.point, point) }))
    .filter((x) => x.meters <= radius)
    .sort((a, b) => a.meters - b.meters)
    .slice(0, limit)
    .map((x) => x.value);
}
