import { execSync } from "node:child_process";

import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 1366, height: 2000 } });

test.beforeEach(async ({ page }) => {
	execSync("npx tsx e2e/reset-and-seed.ts", { stdio: "ignore" });
	await page.emulateMedia({ reducedMotion: "reduce" });
});

test("templates — create a reusable bundle of items persists", async ({ page }) => {
	await page.goto("/trips/templates");
	await expect(page.getByRole("heading", { name: "Templates", exact: true })).toBeVisible();

	await page.getByRole("button", { name: "New template" }).first().click();
	const dialog = page.getByRole("dialog");
	await expect(dialog).toBeVisible();

	await dialog.getByLabel("Template name").fill("Toiletry Kit");
	// Pick a polymorphic item from the gallery (items span the three apps).
	await dialog
		.getByRole("button", { name: /Toothbrush/ })
		.first()
		.click();
	await dialog.getByRole("button", { name: /^(Save|Create)/ }).click();
	await expect(dialog).not.toBeVisible();

	await page.reload();
	await expect(page.getByText("Toiletry Kit")).toBeVisible();
});

test("templates — a toiletry is decanted into a travel bottle, and a trip importing it starts that way", async ({ page }) => {
	await page.goto("/trips/templates");
	await page.getByRole("button", { name: "New template" }).first().click();
	const dialog = page.getByRole("dialog");
	await dialog.getByLabel("Template name").fill("Shower kit");
	await dialog.getByTestId("template-picker-item").filter({ hasText: "Shampoo" }).first().click();

	// The picked toiletry offers the bottles that suit it, like a trip's tile.
	const item = dialog.getByTestId("template-item").filter({ hasText: "Shampoo" });
	await item.getByRole("button", { name: /^Decant / }).click();
	const picker = page.getByTestId("decant-picker");
	await expect(picker).toContainText("Each trip that imports this template");
	await picker.getByRole("radio", { name: /Travel Bottle/ }).click();
	await picker.getByLabel("Fill (mL)").fill("60");
	await picker.getByRole("button", { name: "Decant", exact: true }).click();
	await expect(picker).not.toBeVisible();
	await expect(item).toContainText("in 89 mL bottle · 60 mL");
	await dialog.getByRole("button", { name: /^Create/ }).click();
	await expect(dialog).not.toBeVisible();

	// Reopened, it remembers the bottle and the fill.
	await page.reload();
	await page.getByRole("button", { name: "Edit Shower kit" }).click();
	await expect(page.getByRole("dialog").getByTestId("template-item").filter({ hasText: "Shampoo" })).toContainText("in 89 mL bottle · 60 mL");
	await page.keyboard.press("Escape");

	// Imported into a trip, its Shampoo goes in the bottle.
	await page.goto("/trips");
	const href = await page.locator('a:has-text("Open")').first().getAttribute("href");
	await page.goto(`${href}/essentials`);
	await page.waitForLoadState("networkidle").catch(() => {});
	await page.getByRole("button", { name: "Import group" }).click();
	await page.getByRole("button", { name: /Shower kit/ }).click();
	await expect(page.getByTestId("essential-tile").filter({ hasText: "in 89 mL bottle" })).toHaveCount(1);
});
