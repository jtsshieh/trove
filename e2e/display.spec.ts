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

/** Piece size and text/picture live in the board's View options popover. */
async function openViewOptions(page: Page): Promise<void> {
	await page.getByRole("button", { name: "View options" }).click();
}

test("display — Text only persists across reload", async ({ page }) => {
	await gotoBoard(page, "/clothing");
	await openViewOptions(page);

	const textOnly = page.getByRole("radio", { name: "Text only" });
	await textOnly.click();
	await expect(textOnly).toHaveAttribute("aria-checked", "true");

	// Persisted via updateUserSettings; settings are loaded server-side on reload.
	await page.reload();
	await page.waitForLoadState("networkidle").catch(() => {});
	await openViewOptions(page);

	await expect(page.getByRole("radio", { name: "Text only" })).toHaveAttribute("aria-checked", "true");
});

test("display — Pictures only persists, then restore Both", async ({ page }) => {
	await gotoBoard(page, "/clothing");
	await openViewOptions(page);

	const picturesOnly = page.getByRole("radio", { name: "Pictures only" });
	await picturesOnly.click();
	await expect(picturesOnly).toHaveAttribute("aria-checked", "true");

	await page.reload();
	await page.waitForLoadState("networkidle").catch(() => {});
	await openViewOptions(page);

	await expect(page.getByRole("radio", { name: "Pictures only" })).toHaveAttribute("aria-checked", "true");

	// Restore the seed default so other display state stays clean.
	const both = page.getByRole("radio", { name: "Text and pictures" });
	await both.click();
	await expect(both).toHaveAttribute("aria-checked", "true");
});
