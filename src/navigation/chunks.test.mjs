import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { chunkRouter } from "./chunks.mjs";
const dir = new URL("../../public/data/routing/", import.meta.url);
const index = JSON.parse(await readFile(new URL("index.json", dir)));
const load = async (id) =>
  new Blob([await readFile(new URL(index.version + "/" + id + ".bin", dir))]);

test("Brooklyn to Manhattan loads adjacent static chunks and crosses at a mapped bridge for each mode", async () => {
  const nav = chunkRouter(index, load);
  const a = [-73.9867267, 40.7014032],
    b = [-73.99193043, 40.71173107];
  for (const mode of ["walk", "bike", "car"]) {
    const path = await nav.route(mode, a, b);
    assert.ok(path.meters > 1800 && path.meters < 5000);
    assert.ok(
      path.points.some(
        ([x, y]) => x > -73.999 && x < -73.99 && y > 40.705 && y < 40.709,
      ),
    );
    assert.equal(path.version, index.version);
  }
  assert.ok(
    nav.metrics.chunks > 1 && nav.metrics.chunks < index.height * index.width,
  );
  assert.equal(await nav.route("walk", [-74.03, 40.685], b), null);
});
test("one-way Manhattan street requires a different driving return", async () => {
  const nav = chunkRouter(index, load);
  const a = [-73.99177, 40.73842],
    b = [-73.99038, 40.73784];
  const forward = await nav.route("car", a, b),
    reverse = await nav.route("car", b, a);
  assert.ok(forward && reverse);
  assert.ok(
    Math.max(forward.meters, reverse.meters) >
      1.3 * Math.min(forward.meters, reverse.meters),
  );
});
