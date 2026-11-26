import { Feed } from "./proto/rail.js";
const FEEDS = [
  "gtfs",
  "gtfs-ace",
  "gtfs-bdfm",
  "gtfs-g",
  "gtfs-jz",
  "gtfs-nqrw",
  "gtfs-l",
  "gtfs-si",
];
let cached,
  expires = 0;
export function railAvailability() {
  if (Date.now() < expires) return cached;
  expires = Date.now() + 25000;
  cached = Promise.allSettled(
    FEEDS.map(async (feed) => {
      const url =
        "https://api-endpoint.mta.info/Dataservice/mtagtfsfeeds/nyct%2F" + feed;
      const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
      if (!res.ok) throw new Error("Feed unavailable");
      return Feed.decode(new Uint8Array(await res.arrayBuffer()));
    }),
  ).then((results) =>
    coverage(
      results.filter((r) => r.status === "fulfilled").map((r) => r.value),
      Date.now(),
    ),
  );
  return cached;
}
export function coverage(feeds, now) {
  const routes = new Map();
  for (const feed of feeds) {
    const asOf = Number(feed.header.timestamp) * 1000;
    if (!asOf || Math.abs(now - asOf) > 120000) continue;
    const periods = feed.header.nyctFeedHeader?.tripReplacementPeriod ?? [];
    for (const period of periods) {
      routes.set(period.routeId, {
        asOf,
        // GTFS TimeRange omits the start when the interval includes earlier trips.
        start: Number(period.replacementPeriod?.start ?? 0) * 1000,
        end: Number(period.replacementPeriod?.end) * 1000,
        records: new Map(),
      });
    }
    for (const entity of feed.entity) {
      const update = entity.tripUpdate,
        t = update?.trip;
      if (!t?.tripId || !t.startDate) continue;
      if (!routes.has(t.routeId))
        routes.set(t.routeId, { asOf, start: 0, end: 0, records: new Map() });
      const key = t.startDate + "/" + t.tripId;
      const skipped = new Set(
        (update.stopTimeUpdate ?? [])
          .filter((c) => c.scheduleRelationship === 1)
          .map((c) => c.stopId),
      );
      routes.get(t.routeId).records.set(key, {
        canceled: t.scheduleRelationship === 3 || t.scheduleRelationship === 7,
        skipped,
      });
    }
  }
  return routes;
}
