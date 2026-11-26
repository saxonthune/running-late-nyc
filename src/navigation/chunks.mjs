import { distance } from "./street.mjs";

class Queue {
  data = [];
  push(item) {
    const a = this.data;
    let i = a.length;
    a.push(item);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].rank <= item.rank) break;
      a[i] = a[p];
      i = p;
    }
    a[i] = item;
  }
  pop() {
    const a = this.data,
      first = a[0],
      last = a.pop();
    if (!a.length) return first;
    let i = 0;
    while (2 * i + 1 < a.length) {
      let child = 2 * i + 1;
      if (child + 1 < a.length && a[child + 1].rank < a[child].rank) child++;
      if (a[child].rank >= last.rank) break;
      a[i] = a[child];
      i = child;
    }
    a[i] = last;
    return first;
  }
}

function parse(buffer) {
  const header = new Uint32Array(buffer, 0, 3);
  const nodes = new Int32Array(buffer, 12, header[0] * 6);
  const edgeStart = 12 + nodes.byteLength;
  const edges = new Uint32Array(buffer, edgeStart, header[1] * 4);
  const rules = JSON.parse(
    new TextDecoder().decode(
      new Uint8Array(buffer, edgeStart + edges.byteLength, header[2]),
    ),
  );
  const turns = new Map();
  for (const [node, ...rule] of rules) {
    if (!turns.has(node)) turns.set(node, []);
    turns.get(node).push(rule);
  }
  return { nodes, edges, turns };
}

function project(p, a, b) {
  const dx = (b[0] - a[0]) * 84200,
    dy = (b[1] - a[1]) * 111100;
  const fraction = Math.max(
    0,
    Math.min(
      1,
      ((p[0] - a[0]) * 84200 * dx + (p[1] - a[1]) * 111100 * dy) /
        (dx * dx + dy * dy || 1),
    ),
  );
  const point = [
    a[0] + fraction * (b[0] - a[0]),
    a[1] + fraction * (b[1] - a[1]),
  ];
  return { fraction, point, meters: distance(p, point) };
}
const masks = { walk: 1, bike: 2, car: 4 };
const maxSpeed = { walk: 1.35, bike: 4.5, car: 75 / 3.6 };
const edgeSeconds = (flags, dm, mode) =>
  (dm * 0.1) / (mode === "car" ? (flags >> 3) / 3.6 : maxSpeed[mode]);

export function chunkRouter(index, readChunk) {
  const loaded = new Map(),
    pending = new Map(),
    routeCache = new Map(),
    snapCache = new Map();
  const metrics = { chunks: 0, bytes: 0, searches: 0 };
  const cellAt = ([x, y]) =>
    Math.floor((y - index.south) * index.scale) * index.width +
    Math.floor((x - index.west) * index.scale);
  const cellOf = (id) => Math.floor(id / 65536);
  async function load(cell) {
    if (loaded.has(cell)) return loaded.get(cell);
    if (!index.cells[cell]) return null;
    if (!pending.has(cell)) {
      const request = (async () => {
        const blob = await readChunk(cell);
        const chunk = parse(
          await new Response(
            blob.stream().pipeThrough(new DecompressionStream("gzip")),
          ).arrayBuffer(),
        );
        loaded.set(cell, chunk);
        metrics.chunks++;
        metrics.bytes += blob.size;
        return chunk;
      })().finally(() => pending.delete(cell));
      pending.set(cell, request);
    }
    return pending.get(cell);
  }
  function point(id) {
    const nodes = loaded.get(cellOf(id)).nodes,
      i = (id % 65536) * 6;
    return [nodes[i] / 1e6, nodes[i + 1] / 1e6];
  }
  function range(chunk, id) {
    const i = (id % 65536) * 6;
    return [
      chunk.nodes[i + 2] * 4,
      i + 8 < chunk.nodes.length ? chunk.nodes[i + 8] * 4 : chunk.edges.length,
    ];
  }
  async function snap(mode, p) {
    const key = [mode, ...p].join("/");
    if (snapCache.has(key)) return snapCache.get(key);
    const cells = new Set();
    for (const x of [-0.002, 0, 0.002])
      for (const y of [-0.002, 0, 0.002])
        cells.add(cellAt([p[0] + x, p[1] + y]));
    const mask = masks[mode];
    const choices = new Map();
    await Promise.all([...cells].map(load));
    for (const cell of cells) {
      const chunk = loaded.get(cell);
      if (!chunk) continue;
      const { nodes, edges } = chunk;
      for (let i = 0; i < nodes.length; i += 6) {
        const a = [nodes[i] / 1e6, nodes[i + 1] / 1e6];
        if (Math.abs(a[0] - p[0]) > 0.003 || Math.abs(a[1] - p[1]) > 0.0025)
          continue;
        const group = nodes[i + { walk: 3, bike: 4, car: 5 }[mode]];
        if (!group) continue;
        const id = cell * 65536 + i / 6;
        const [from, to] = range(chunk, id);
        for (let e = from; e < to; e += 4) {
          if (!(edges[e + 1] & mask)) continue;
          const target = edges[e];
          if (!loaded.has(cellOf(target))) await load(cellOf(target));
          const projection = project(p, a, point(target));
          if (
            projection.meters > 50 ||
            projection.meters >= (choices.get(group)?.meters ?? Infinity)
          )
            continue;
          if (
            loaded.get(cellOf(target)).nodes[
              (target % 65536) * 6 + { walk: 3, bike: 4, car: 5 }[mode]
            ] !== group
          )
            continue;
          choices.set(group, {
            ...projection,
            a: id,
            b: target,
            forward: {
              flags: edges[e + 1],
              dm: edges[e + 2],
              way: edges[e + 3],
            },
          });
        }
      }
    }
    for (const best of choices.values()) {
      const chunk = loaded.get(cellOf(best.b)),
        [from, to] = range(chunk, best.b);
      for (let e = from; e < to; e += 4)
        if (chunk.edges[e] === best.a && chunk.edges[e + 1] & mask) {
          best.backward = {
            flags: chunk.edges[e + 1],
            dm: chunk.edges[e + 2],
            way: chunk.edges[e + 3],
          };
          break;
        }
    }
    if (snapCache.size > 4000) snapCache.clear();
    snapCache.set(key, choices);
    return choices;
  }

  async function search(mode, origin, door) {
    const [starts, finishes] = await Promise.all([
      snap(mode, origin),
      snap(mode, door),
    ]);
    let start,
      finish,
      nearest = Infinity;
    for (const [group, a] of starts) {
      const b = finishes.get(group);
      if (b && a.meters + b.meters < nearest) {
        start = a;
        finish = b;
        nearest = a.meters + b.meters;
      }
    }
    if (!start) return null;
    const mask = masks[mode],
      connector = start.meters + finish.meters;
    function result(points, seconds) {
      const line = [origin, start.point, ...points, finish.point, door];
      return {
        points: line,
        meters: Math.round(
          line.slice(1).reduce((sum, p, i) => sum + distance(line[i], p), 0),
        ),
        durationMs: Math.ceil((seconds + connector / 1.35) * 1000),
        version: index.version,
      };
    }
    const same = start.a === finish.a && start.b === finish.b,
      opposite = start.a === finish.b && start.b === finish.a;
    if (same || opposite) {
      const delta =
        (same ? finish.fraction : 1 - finish.fraction) - start.fraction;
      const dir = delta >= 0 ? start.forward : start.backward;
      if (dir)
        return result(
          [],
          edgeSeconds(dir.flags, dir.dm, mode) * Math.abs(delta),
        );
    }
    const queue = new Queue(),
      best = new Map();
    let winner = null,
      arrival = Infinity;
    function offer(id, prev, inWay, cost, parent) {
      const chunk = loaded.get(cellOf(id));
      const state = chunk.turns.has(id) ? id + "/" + prev + "/" + inWay : id;
      if (cost >= (best.get(state) ?? Infinity)) return;
      best.set(state, cost);
      queue.push({
        id,
        prev,
        inWay,
        cost,
        parent,
        state,
        rank: cost + distance(point(id), finish.point) / maxSpeed[mode],
      });
    }
    const seeds = [
      [start.b, start.a, start.forward, 1 - start.fraction],
      [start.a, start.b, start.backward, start.fraction],
    ];
    for (const [id, prev, edge, fraction] of seeds)
      if (edge)
        offer(
          id,
          prev,
          edge.way,
          edgeSeconds(edge.flags, edge.dm, mode) * fraction,
          null,
        );
    metrics.searches++;
    while (queue.data.length) {
      const current = queue.pop();
      if (
        current.rank >= arrival ||
        current.rank > (mode === "walk" ? 3600 : 7200)
      )
        break;
      if (current.cost !== best.get(current.state)) continue;
      const { id } = current,
        chunk = loaded.get(cellOf(id)),
        rules = chunk.turns.get(id);
      function allowed(way, target) {
        return !rules?.some(([from, to, affected, only, uturn]) => {
          if (!(affected & mask) || from !== current.inWay) return false;
          const matches = to === way && (!uturn || target === current.prev);
          return only ? !matches : matches;
        });
      }
      for (const [node, target, edge, part] of [
        [finish.a, finish.b, finish.forward, finish.fraction],
        [finish.b, finish.a, finish.backward, 1 - finish.fraction],
      ]) {
        if (id !== node || !edge || !allowed(edge.way, target)) continue;
        const end =
          current.cost + edgeSeconds(edge.flags, edge.dm, mode) * part;
        if (end < arrival) {
          winner = current;
          arrival = end;
        }
      }
      const [from, to] = range(chunk, id),
        edges = chunk.edges;
      for (let e = from; e < to; e += 4) {
        const target = edges[e],
          flags = edges[e + 1],
          way = edges[e + 3];
        if (!(flags & mask) || !allowed(way, target)) continue;
        if (!loaded.has(cellOf(target))) await load(cellOf(target));
        offer(
          target,
          id,
          way,
          current.cost + edgeSeconds(flags, edges[e + 2], mode),
          current,
        );
      }
    }
    if (!winner) return null;
    const points = [];
    for (let at = winner; at; at = at.parent) points.push(point(at.id));
    return result(points.reverse(), arrival);
  }
  return {
    metrics,
    async route(mode, from, to) {
      if (distance(from, to) < 1)
        return {
          points: [from, to],
          durationMs: 0,
          meters: 0,
          version: index.version,
        };
      const key = [mode, from, to].join("/");
      if (!routeCache.has(key)) {
        if (routeCache.size > 4000)
          routeCache.delete(routeCache.keys().next().value);
        const promise = search(mode, from, to);
        routeCache.set(key, promise);
        promise.catch(() => {
          if (routeCache.get(key) === promise) routeCache.delete(key);
        });
      }
      return routeCache.get(key);
    },
  };
}
