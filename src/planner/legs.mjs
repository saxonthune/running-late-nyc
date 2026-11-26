import { railGeometry } from "../rail/geometry.mjs";
export function leg(mode, label, from, to, start, end, points, extra = {}) {
  return { mode, label, from, to, start, end, points, ...extra };
}
export function travel(mode, label, from, to, start, path, extra = {}) {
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
export function railLeg(rail, train, board, exit, start) {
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
export function change(mode, label, from, to, start, end, a, b) {
  return leg(mode, label, from, to, start, end, [a, b], { basis: "estimated" });
}
