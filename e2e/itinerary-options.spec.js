import { expect, test } from "@playwright/test";

test("MAP2 and LIST1: both surfaces select the same itinerary", async ({
  page,
}) => {
  await page.goto("/");
  const bike = page.getByRole("button", { name: "Select Bike from 14 St" });
  await bike.click();
  await expect(
    page.getByRole("heading", { name: "Bike from 14 St" }),
  ).toBeVisible();
  await expect(page.locator(".timing")).toContainText("3 min earlier");

  const handle = page.locator(".drawer-toggle");
  const bounds = await handle.boundingBox();
  const x = bounds.x + bounds.width / 2;
  await page.mouse.move(x, bounds.y + 18);
  await page.mouse.down();
  await page.mouse.move(x, bounds.y - 60, { steps: 6 });
  await page.mouse.up();
  await expect(handle).toHaveAttribute("aria-expanded", "true");

  await page
    .locator("#options")
    .getByRole("button", { name: /Car from 14 St/ })
    .click();
  await expect(
    page.getByRole("button", { name: "Select Car from 14 St" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".timing")).toContainText(
    "1 min earlier to 6 min later",
  );
  await handle.focus();
  await page.keyboard.press("Enter");
  await expect(handle).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator(".selection")).toContainText("Car from 14 St");
});

test("inactive bike path is directly selectable", async ({ page }) => {
  await page.goto("/");
  const segment = page.locator(".tone-bike .segment.bike");
  const point = await segment.evaluate((path) => {
    const pt = path.getPointAtLength(path.getTotalLength() * 0.65);
    const { x, y } = pt.matrixTransform(path.getScreenCTM());
    return { x, y };
  });
  await page.mouse.click(point.x, point.y);
  await expect(
    page.getByRole("heading", { name: "Bike from 14 St" }),
  ).toBeVisible();
});
