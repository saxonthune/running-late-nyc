import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const origin = process.argv[2];
if (!origin) throw new Error("Supply the staged or public app origin.");
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
const width = Number(process.env.VIEWPORT_WIDTH ?? 390);
const context = await browser.newContext({
  viewport: { width, height: width < 600 ? 844 : 900 },
});
const page = await context.newPage();
const errors = [];
let started;
page.on("pageerror", (e) => errors.push(e.message));
const stored = () =>
  page.evaluate(() =>
    JSON.parse(localStorage.getItem("runninglate.journey.v1")),
  );
async function address(label, text) {
  const field = page
    .locator(".field")
    .filter({ has: page.getByLabel(label, { exact: true }) });
  await field.getByRole("textbox").fill(text);
  await field.getByRole("button", { name: "Find address" }).click();
  await field.locator(".match").first().click({ timeout: 25000 });
}
async function result() {
  await page.locator(".selection h2").waitFor({ timeout: 120000 });
  const { plan, active } = await stored();
  assert.ok(plan.itineraries.some((i) => i.id === active));
  const elapsedMs = Date.now() - started;
  const modes = [...new Set(plan.itineraries.map((i) => i.finish))];
  assert.ok(plan.itineraries.every((i) => i.legs[0].start === plan.decisionAt));
  for (const i of plan.itineraries) {
    let last = plan.decisionAt;
    for (const l of i.legs) {
      assert.ok(
        l.start >= last && l.end >= l.start,
        "Legs must run in order: " + i.id + " " + l.label,
      );
      last = l.end;
    }
  }
  console.log(
    JSON.stringify({
      host: origin,
      width,
      elapsedMs,
      entry: plan.selection.origin ? "addresses" : "train",
      trip: plan.tripKey,
      modes,
      options: plan.itineraries.length,
      reference: plan.referenceItineraryId,
      versions: plan.versions,
      routing: plan.routingMetrics,
      busBasis: [
        ...new Set(
          plan.itineraries.flatMap((i) =>
            i.legs.filter((l) => l.mode === "bus").map((l) => l.basis),
          ),
        ),
      ],
      bikeBasis: [
        ...new Set(
          plan.itineraries.flatMap((i) =>
            i.legs.filter((l) => l.mode === "bike").map((l) => l.basis),
          ),
        ),
      ],
    }),
  );
  return plan;
}
try {
  await page.goto(origin);
  await page
    .locator(".train-target")
    .first()
    .waitFor({ state: "attached", timeout: 40000 });
  const visible = await page.locator(".train-target").evaluateAll((markers) => {
    const bounds = document.querySelector(".rider-map").getBoundingClientRect();
    return markers
      .filter((m) => {
        const p = m.getBoundingClientRect();
        return (
          p.left > bounds.left + 30 &&
          p.right < bounds.right - 12 &&
          p.top > bounds.top + 24 &&
          p.bottom < bounds.bottom - 24 &&
          m.contains(
            document.elementFromPoint(
              (p.left + p.right) / 2,
              (p.top + p.bottom) / 2,
            ),
          )
        );
      })
      .map((m) => m.title);
  });
  const title =
    visible.find(
      (s) =>
        s.startsWith("F to") && /14 St|W 4 St|23 St|Broadway-Lafayette/.test(s),
    ) ??
    visible.find((s) => s.startsWith("F to")) ??
    visible[0];
  assert.ok(title, "A selectable train is visible on the map");
  await page.getByTitle(title, { exact: true }).click();
  await address("Destination address", "202 East 23 Street Manhattan");
  started = Date.now();
  await page.getByRole("button", { name: "Compare itineraries" }).click();
  const mapPlan = await result();
  if (process.env.SCREENSHOT)
    await page.screenshot({ path: process.env.SCREENSHOT });
  assert.ok(title.includes(mapPlan.tripKey.split("_").slice(1).join("_")));
  await page.getByRole("button", { name: /Browse options/ }).click();
  await page.locator("#options .option").nth(1).click();
  const selected = (await stored()).active;
  await page.getByRole("button", { name: "Edit journey" }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  assert.equal((await stored()).active, selected);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  await page.locator(".selection h2").waitFor();
  assert.equal((await stored()).active, selected);
  await context.setOffline(false);
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await page.getByRole("button", { name: "Plan a journey" }).click();
  await address("Starting address", "300 Jay Street Brooklyn");
  await address("Destination address", "202 East 23 Street Manhattan");
  await page.getByRole("button", { name: "Find trains" }).click();
  const candidates = page.locator(".boardings button");
  await candidates.nth(1).waitFor({ timeout: 60000 });
  console.log(
    "Reachable address options",
    await candidates.count(),
    await candidates.first().innerText(),
  );
  started = Date.now();
  await candidates.first().click();
  await result();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
