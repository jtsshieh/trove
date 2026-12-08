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

test("tile style — Rows persists across reload and boards, then restore Cards", async ({ page }) => {
	await gotoBoard(page, "/clothing");
	const pieces = page.getByTestId("piece");
	await expect(pieces.first()).toHaveAttribute("data-tile", "card");

	const rows = page.getByRole("radio", { name: "Rows" });
	await rows.click();
	await expect(rows).toHaveAttribute("aria-checked", "true");
	await expect(pieces.first()).toHaveAttribute("data-tile", "row");

	// Persisted per user via updateUserSettings; loaded server-side on reload.
	await page.reload();
	await page.waitForLoadState("networkidle").catch(() => {});
	await expect(page.getByRole("radio", { name: "Rows" })).toHaveAttribute("aria-checked", "true");
	await expect(page.getByTestId("piece").first()).toHaveAttribute("data-tile", "row");

	// One setting for every board in the trip.
	await gotoBoard(page, "/essentials");
	await expect(page.getByRole("radio", { name: "Rows" })).toHaveAttribute("aria-checked", "true");
	await expect(page.locator('[data-tile="card"]')).toHaveCount(0);

	// Restore the seed default so other tests see Cards.
	const cards = page.getByRole("radio", { name: "Cards" });
	await cards.click();
	await expect(cards).toHaveAttribute("aria-checked", "true");
	await page.waitForLoadState("networkidle").catch(() => {});
});
