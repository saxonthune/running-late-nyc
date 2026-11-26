import { distance } from "../navigation/street.mjs";
const cache = new WeakMap();
export function railGeometry(rail, train, from, to) {
  const pattern = train.pattern,
    shape = rail.shapes[train.shapeId];
  const fallback = () =>
    pattern
      .filter((row) => row[1] >= from && row[1] <= to)
      .map((row) => rail.stops[row[0]].point);
  if (!shape) return fallback();
  if (!cache.has(pattern)) cache.set(pattern, new Map());
  const shapes = cache.get(pattern);
  if (!shapes.has(train.shapeId)) {
    const indices = new Map();
    let first = 0;
    for (const [id, sequence] of pattern) {
      let best = first,
        meters = Infinity;
      for (let i = first; i < shape.length; i++) {
        const d = distance(shape[i], rail.stops[id].point);
        if (d < meters) {
          best = i;
          meters = d;
        }
        if (d < 3) break;
      }
      indices.set(sequence, best);
      first = best;
    }
    shapes.set(train.shapeId, indices);
  }
  const indices = shapes.get(train.shapeId);
  const line = shape.slice(indices.get(from), indices.get(to) + 1);
  return line.length >= 2 ? line : fallback();
}

export function currentPosition(rail, train, instant) {
  const anchor = train.lastKnownStop,
    upcoming = train.calls[0];
  const initial = rail.stops[anchor.stopId].point;
  if (!upcoming || instant <= anchor.at || train.status === "stalled")
    return { point: initial };
  const line = railGeometry(rail, train, anchor.sequence, upcoming.sequence);
  if (line.length < 2) return { point: initial };
  const lengths = line.slice(1).map((p, i) => distance(line[i], p));
  const total = lengths.reduce((a, b) => a + b, 0);
  const fraction = Math.min(
    1,
    Math.max(
      0,
      (instant - anchor.at) / Math.max(1, upcoming.arrival - anchor.at),
    ),
  );
  let left = total * fraction;
  for (let i = 0; i < lengths.length; i++) {
    if (left > lengths[i]) {
      left -= lengths[i];
      continue;
    }
    const t = left / (lengths[i] || 1),
      a = line[i],
      b = line[i + 1];
    return {
      point: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
      offset: i + 1,
    };
  }
  return { point: line.at(-1), offset: line.length - 1 };
}
