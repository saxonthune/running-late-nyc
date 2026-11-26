import { railAvailability } from "./rail-availability.mjs";
// Each path is a specific public producer resource. Credentials stay at the producer.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (request.method !== "GET" && request.method !== "HEAD")
      return new Response(null, {
        status: 405,
        headers: { Allow: "GET, HEAD" },
      });
    if (path === "/api/rail/availability") {
      const routes = await railAvailability();
      return Response.json(
        Array.from(routes, ([id, r]) => [
          id,
          {
            ...r,
            records: Array.from(r.records, ([k, v]) => [
              k,
              { ...v, skipped: [...v.skipped] },
            ]),
          },
        ]),
        { headers: { "cache-control": "public,max-age=15" } },
      );
    }
    let upstream;
    if (["/api/trips", "/api/bikes", "/api/bike-stations"].includes(path))
      upstream = new URL(path + url.search, env.SUBWHERE_ORIGIN);
    else if (
      ["/api/bus/network", "/api/bus/departures"].includes(path) ||
      /^\/bus-data\/[\w-]+\/(curbs|stops|shapes-[\w-]+)\.json$/.test(path)
    )
      upstream = new URL(
        path + url.search,
        env.BUS_ORIGIN || env.SUBWHERE_ORIGIN,
      );
    else if (path === "/api/places") {
      const text = (url.searchParams.get("text") ?? "").trim();
      if (text.length < 3 || text.length > 180)
        return Response.json({ places: [] });
      upstream = new URL("https://geosearch.planninglabs.nyc/v2/search");
      upstream.search = new URLSearchParams({ text, size: "6" });
    } else if (path.startsWith("/api/") || path.startsWith("/bus-data/"))
      return new Response("Unknown data resource", { status: 404 });
    else return env.ASSETS.fetch(request);
    try {
      const response = await fetch(upstream, {
        method: request.method,
        signal: AbortSignal.timeout(12000),
      });
      if (!response.ok) return new Response(null, { status: response.status });
      if (!response.headers.get("content-type")?.includes("json"))
        return new Response(null, { status: 502 });
      if (path === "/api/places" && request.method === "GET") {
        const { features } = await response.json();
        return Response.json({
          places: features
            .filter(
              (f) =>
                f.properties.housenumber &&
                f.properties.street &&
                f.geometry?.type === "Point",
            )
            .map((f) => ({
              id: f.properties.gid,
              name: f.properties.label,
              point: f.geometry.coordinates,
            })),
        });
      }
      return new Response(response.body, {
        headers: {
          "content-type": "application/json",
          "cache-control": path.startsWith("/bus-data/")
            ? "public,max-age=86400"
            : "no-store",
        },
      });
    } catch {
      return new Response("Transit or address service unavailable", {
        status: 503,
      });
    }
  },
};
