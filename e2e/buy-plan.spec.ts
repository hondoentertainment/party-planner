import { expect } from "@playwright/test";
import { test } from "./test-fixture";
import { AuthAgent } from "./agents/auth-agent";
import { EventAgent } from "./agents/event-agent";
import { authenticatedE2ESkipReason, getE2ECredentials } from "./agents/test-env";

const credentials = getE2ECredentials();

test.describe("buying plan", () => {
  test.skip(!credentials, authenticatedE2ESkipReason ?? "signed-in E2E credentials are not available");

  test("learns from the last party and follows the guest list", async ({ page }) => {
    await new AuthAgent(page).signIn(credentials!);
    const events = new EventAgent(page);
    const stamp = Date.now();
    const guests = (n: number, offset = 0) =>
      Array.from({ length: n }, (_, i) => `Guest ${offset + i},,yes,0,${i < 2 ? "Vegan" : ""},`).join("\n");

    // Last party: 10 said yes, 8 came, and the ice ran out.
    await events.createBlankEvent(`Last ${stamp}`, { startsAt: "2027-01-01T18:00" });
    await events.openGuests();
    await events.importGuests(guests(10), 10);
    await events.openShopping();
    await expect(page.getByText("10 said yes.")).toBeVisible({ timeout: 15_000 });
    await page.getByRole("button", { name: /add \d+ items to the list/i }).click();
    await expect(page.getByLabel("Quantity for Ice")).toHaveValue("2", { timeout: 15_000 });
    await events.openWrapUp();
    await events.saveWrapUp("Good night", "8");
    const ice = page.getByRole("group", { name: "How much Ice was there?" });
    await ice.getByRole("button", { name: "Ran out" }).click();
    await expect(ice.getByRole("button", { name: "Ran out" })).toHaveAttribute("aria-pressed", "true", { timeout: 15_000 });

    // This party: 20 say yes, so plan for 16 and buy more ice than usual.
    await page.goto("/");
    await events.createBlankEvent(`Next ${stamp}`, { startsAt: "2027-01-01T20:00" });
    await events.openGuests();
    await events.importGuests(guests(20), 20);
    await events.openShopping();
    await expect(page.getByLabel("People to plan for")).toHaveValue("16", { timeout: 15_000 });
    await expect(page.getByText(`Last ${stamp}: 2 bags (10 lb) ran out with 8 people.`)).toBeVisible();
    await expect(page.getByText(/Vegetarian or vegan: 2 guests, 0 servings tagged VG/)).toBeVisible();
    await page.getByRole("button", { name: /add \d+ items to the list/i }).click();
    await expect(page.getByLabel("Quantity for Ice")).toHaveValue("5", { timeout: 15_000 });

    // More people say yes, and the list offers the new amounts.
    await events.openGuests();
    await events.importGuests(guests(20, 50), 20);
    await events.openShopping();
    await expect(page.getByText(/Plans changed: \d+ amounts no longer fit 32 people/)).toBeVisible({ timeout: 15_000 });
    await page.getByRole("button", { name: /update \d+ amounts/i }).click();
    await expect(page.getByLabel("Quantity for Ice")).toHaveValue("10", { timeout: 15_000 });
  });
});
