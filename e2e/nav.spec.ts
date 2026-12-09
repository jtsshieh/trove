import { execSync } from "node:child_process";

import { expect, test, type Page } from "@playwright/test";

// Each test starts from the clean seeded baseline so they are order-independent.
// The reset keeps the user row, so the logged-in session stays valid.
test.beforeEach(async ({ page }) => {
	execSync("npx tsx e2e/reset-and-seed.ts", { stdio: "ignore" });
	await page.emulateMedia({ reducedMotion: "reduce" });
});

async function gotoBoard(page: Page, path: string): Promise<void> {
	await page.goto("/trips");
	const href = await page.locator('a:has-text("Open")').first().getAttribute("href");
	if (!href) throw new Error("no seeded trip");
	await page.goto(`${href}${path}`);
	await page.waitForLoadState("networkidle").catch(() => {});
}

test("header — the trip's name is shown and switches trips", async ({ page }) => {
	await gotoBoard(page, "/clothing");
	const tripSwitch = page.getByRole("button", { name: "Test Trip: switch trip" });
	await expect(tripSwitch).toBeVisible();

	await tripSwitch.click();
	await expect(page.getByRole("link", { name: "All trips" })).toBeVisible();
	await page.getByRole("link", { name: "All trips" }).click();
	await expect(page).toHaveURL(/\/trips$/);
});

test("header — the trip's tabs navigate", async ({ page }) => {
	await gotoBoard(page, "/clothing");
	await page.locator("nav").getByRole("link", { name: "Containers" }).click();
	await page.waitForLoadState("networkidle").catch(() => {});

	await expect(page).toHaveURL(/\/containers/);
	await expect(page.locator("nav").getByRole("link", { name: "Containers" })).toHaveAttribute("aria-current", "page");
});

test("header — the app name opens the app switcher", async ({ page }) => {
	await page.goto("/closet/clothing");
	await page.getByRole("button", { name: "Closet: switch app" }).click();

	await expect(page.getByRole("link", { name: /^Inventory/ })).toBeVisible();
	await page.getByRole("link", { name: /^Electronics/ }).click();
	await expect(page).toHaveURL(/\/electronics/);
});
