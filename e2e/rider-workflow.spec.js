import { expect, test } from "@playwright/test";
const door = "202 East 23";
async function confirm(page, label, text) {
  const field = page
    .locator(".field")
    .filter({ has: page.getByLabel(label, { exact: true }) });
  await field.getByRole("textbox").fill(text);
  await field.getByRole("button", { name: "Find address" }).click();
  await field.locator(".match").first().click();
}
test("recorded train through setup, comparison, edit cancellation and clear", async ({
  page,
}) => {
  test.setTimeout(160000);
  await page.goto("/?replay");
  await expect(
    page.getByRole("heading", { name: "Where are you headed?" }),
  ).toBeVisible();
  await page.locator('[title*="076650_F"]').click();
  await confirm(page, "Destination address", door);
  await page.getByRole("button", { name: "Compare itineraries" }).click();
  await expect(page.locator(".selection h2")).toBeVisible({ timeout: 110000 });
  const hit = await page.evaluate(() => {
    for (const path of document.querySelectorAll(
      'path[data-selected="false"]',
    )) {
      for (const fraction of [0.25, 0.5, 0.75]) {
        const pt = path
          .getPointAtLength(path.getTotalLength() * fraction)
          .matrixTransform(path.getScreenCTM());
        const target = document.elementFromPoint(pt.x, pt.y);
        if (target?.dataset?.selected === "false")
          return { x: pt.x, y: pt.y, id: target.dataset.itinerary };
      }
    }
  });
  expect(hit).toBeTruthy();
  await page.mouse.click(hit.x, hit.y);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("runninglate.journey.v1.replay"))
            .active,
      ),
    )
    .toBe(hit.id);
  await page.getByRole("button", { name: /Browse options/ }).click();
  const alternative = page
    .locator("#options .option")
    .filter({ hasText: "Walk from 14 St" })
    .first();
  await alternative.click();
  await expect(page.locator(".selection h2")).toHaveText("Walk from 14 St");
  await page.getByRole("button", { name: "Edit journey" }).click();
  await expect(page.getByLabel("Destination address")).toHaveValue(
    /202 East 23/,
  );
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.locator(".selection h2")).toHaveText("Walk from 14 St");
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Where are you headed?" }),
  ).toBeVisible();
});
test("recorded addresses enumerate reachable boardings and restore the selected result", async ({
  page,
}) => {
  test.setTimeout(160000);
  await page.goto("/?replay");
  await page.getByRole("button", { name: "Plan a journey" }).click();
  await confirm(page, "Starting address", "300 Jay");
  await confirm(page, "Destination address", door);
  await page.getByRole("button", { name: "Find trains" }).click();
  const trains = page.locator(".boardings button");
  await expect(trains.nth(1)).toBeVisible({ timeout: 20000 });
  await trains.filter({ hasText: "F to Jamaica-179 St" }).first().click();
  await expect(page.locator(".selection h2")).toBeVisible({ timeout: 110000 });
  await page.reload();
  await expect(page.locator(".selection h2")).toBeVisible();
  await expect(page.locator(".modes")).toContainText("Walk to subway");
});

test("stale train service keeps address setup usable and a failed geocode stays editable", async ({
  page,
}) => {
  await page.route("**/api/trips", (r) =>
    r.fulfill({ json: { asOf: 1, trips: [] } }),
  );
  await page.route("**/api/rail/availability", (r) => r.fulfill({ json: [] }));
  await page.route("**/api/places?**", (r) => {
    const query = new URL(r.request().url()).searchParams.get("text");
    return r.fulfill({
      json: {
        places: query.includes("Jay")
          ? [
              {
                id: "jay",
                name: "300 Jay Street",
                point: [-73.987742, 40.695505],
              },
            ]
          : [],
      },
    });
  });
  await page.goto("/");
  await expect(
    page.getByText("Live train positions are unavailable.", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Plan a journey" }).click();
  const field = page
    .locator(".field")
    .filter({ has: page.getByLabel("Starting address") });
  await field.getByRole("textbox").fill("unknown");
  await field.getByRole("button", { name: "Find address" }).click();
  await expect(field.getByRole("status")).toContainText("No matches");
  await confirm(page, "Starting address", "300 Jay");
  await expect(field).toContainText("Confirmed address");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(
    page.getByRole("heading", { name: "Where are you headed?" }),
  ).toBeVisible();
});
