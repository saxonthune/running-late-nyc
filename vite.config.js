import { defineConfig } from "vite";
import solid from "@solidjs/vite-plugin";
import proxyWorker from "./worker/index.mjs";
function appData() {
  const attach = (server) =>
    void server.middlewares.use(async (req, res, next) => {
      const path = new URL(req.url, "http://local").pathname;
      if (!path.startsWith("/api/") && !path.startsWith("/bus-data/"))
        return next();
      try {
        const response = await proxyWorker.fetch(
          new Request(new URL(req.url, "http://local")),
          {
            SUBWHERE_ORIGIN:
              process.env.SUBWHERE_ORIGIN ?? "https://subwhere.saxon.zone",
            BUS_ORIGIN: process.env.BUS_ORIGIN,
          },
        );
        res.writeHead(response.status, {
          "content-type":
            response.headers.get("content-type") ?? "application/json",
        });
        res.end(Buffer.from(await response.arrayBuffer()));
      } catch {
        res.writeHead(503, { "content-type": "application/json" });
        res.end('{"error":"Journey service unavailable."}');
      }
    });
  return {
    name: "runninglate-data",
    configureServer: attach,
    configurePreviewServer: attach,
  };
}
export default defineConfig({ plugins: [solid(), appData()] });
