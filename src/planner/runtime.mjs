import { dockStatus, bikeCalibration } from "../transit/bike.mjs";
import { candidateContinuations } from "../rail/continuation.mjs";
import { boardingOptions, markerRows, service } from "../rail/service.mjs";
import { buildJourney } from "./journey.mjs";
import { chunkRouter } from "../navigation/chunks.mjs";
import { busNetwork, BusLookupError } from "../transit/bus.mjs";
import replay from "../../test/fixtures/f-frame.json" with { type: "json" };
const cached = new Map();
async function fetchJSON(url, ttl = 0) {
  const prev = cached.get(url);
  if (prev && prev.until > Date.now()) return prev.result;
  const pending = (async () => {
    const r = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (!r.ok)
      throw new BusLookupError("Data service returned " + r.status, r.status);
    return r.json();
  })();
  if (ttl) {
    if (cached.size > 1500) cached.delete(cached.keys().next().value);
    cached.set(url, { until: Date.now() + ttl, result: pending });
    pending.catch(() => {
      if (cached.get(url)?.result === pending) cached.delete(url);
    });
  }
  return pending;
}

function validPlace(p) {
  return (
    p &&
    typeof p.name === "string" &&
    p.name.length <= 200 &&
    Array.isArray(p.point) &&
    p.point.length === 2 &&
    p.point.every(Number.isFinite) &&
    p.point[0] >= -74.27 &&
    p.point[0] <= -73.69 &&
    p.point[1] >= 40.49 &&
    p.point[1] <= 40.93
  );
}

let catalog;
async function loadCatalog() {
  const release = await fetchJSON("/data/releases.json", 30000);
  const meta = release.rail;
  if (catalog?.meta.version === meta.version) return { ...catalog, release };
  const rail = await fetchJSON("/data/" + meta.asset, 3600000);
  catalog = { meta, rail };
  return { ...catalog, release };
}
let streets;
async function navigation(pin) {
  const index = await fetchJSON("/data/" + pin.asset, 3600000);
  if (index.version !== pin.version)
    throw new Error("Street release changed. Retry the journey.");
  if (streets?.version === index.version) return streets;
  const router = chunkRouter(index, async (cell) => {
    const r = await fetch(
      "/data/routing/" + index.version + "/" + cell + ".bin",
    );
    if (!r.ok)
      throw new Error("Street map chunk unavailable. Retry the journey.");
    return r.blob();
  });
  streets = { ...router, version: index.version };
  return streets;
}
export async function planner(action, input) {
  const { rail, meta, release } = await loadCatalog();
  const recorded = input.replay === true;
  const now = recorded ? replay.asOf : (input.departAt ?? Date.now());
  if (
    !Number.isFinite(now) ||
    (!recorded &&
      (now < Date.now() - 120000 || now > Date.now() + 24 * 3600000))
  )
    throw new BusLookupError("Choose a departure within the next day.", 400);
  const read = (path) => {
    const ttl = path.startsWith("/bus-data/")
      ? 3600000
      : path.includes("bike-stations")
        ? 300000
        : 12000;
    return fetchJSON(path, ttl);
  };
  const [frame, raw] = recorded
    ? [replay, null]
    : await Promise.all([
        read("/api/trips").catch(() => null),
        read("/api/rail/availability").catch(() => null),
      ]);
  const availability =
    raw &&
    new Map(
      raw.map(([id, r]) => [
        id,
        {
          ...r,
          records: new Map(
            r.records.map(([k, v]) => [
              k,
              { ...v, skipped: new Set(v.skipped) },
            ]),
          ),
        },
      ]),
    );
  const svc = service(rail, frame, now, availability);
  const status = {
    calculatedAt: recorded ? replay.asOf : Date.now(),
    asOf: frame?.asOf,
    live: svc.fresh,
    replay: recorded,
    unresolved: svc.unresolved,
    now,
  };
  if (action === "frame") return { ...status, trains: markerRows(rail, svc) };
  if (
    !validPlace(input.destination) ||
    (input.origin && !validPlace(input.origin))
  )
    throw new BusLookupError("Choose a confirmed NYC address.", 400);
  const { destination, origin } = input;
  const {
    route,
    metrics,
    version: streetsVersion,
  } = await navigation(release.streets);
  let options, boarding, train;
  if (origin) {
    options = await boardingOptions(rail, svc, origin, destination, now, route);
    options = await candidateContinuations(
      rail,
      svc,
      options,
      destination,
      now,
      route,
    );
    if (action === "candidates")
      return { ...status, options: options.map(({ access, ...row }) => row) };
    boarding = options.find((opt) => opt.id === input.id);
    if (!boarding)
      throw new BusLookupError(
        "Boarding time has passed. Choose a reachable train.",
        409,
      );
    train = svc.trains.find((t) => t.tripKey === boarding.tripKey);
  } else train = svc.live.get(input.id);
  if (!train)
    throw new BusLookupError(
      "This train has no current matched observation. Select another train.",
      409,
    );
  const [stationIndex, snapshot, bus, curbs, history] = await Promise.all([
    recorded ? null : read("/api/bike-stations").catch(() => null),
    recorded ? null : read("/api/bikes").catch(() => null),
    recorded ? null : busNetwork(now, read).catch(() => null),
    fetchJSON("/data/" + release.pickups.asset, 3600000),
    recorded
      ? null
      : fetchJSON("/data/" + release["bike-times"].asset, 3600000).catch(
          () => null,
        ),
  ]);
  const bikes = dockStatus(stationIndex, snapshot, now);
  const plan = await buildJourney({
    rail,
    svc,
    now,
    train,
    boarding,
    origin,
    destination,
    route,
    version: meta.version,
    streetsVersion,
    pickupVersion: release.pickups.version,
    bus,
    bikes,
    calibration: history && bikeCalibration(history),
    bikeVersion: history?.sourceSHA256,
    curbs,
    read,
  });
  if (!plan.itineraries.length)
    throw new BusLookupError(
      "No reachable finish for this train and destination.",
      422,
    );
  return {
    ...plan,
    ...status,
    routingMetrics: { ...metrics },
    selection: {
      origin,
      destination,
      id: input.id,
      replay: recorded,
      departAt: input.departAt,
    },
  };
}
