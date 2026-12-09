import { execSync } from "node:child_process";

import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 1366, height: 2000 } });

test.beforeEach(async ({ page }) => {
	execSync("npx tsx e2e/reset-and-seed.ts", { stdio: "ignore" });
	await page.emulateMedia({ reducedMotion: "reduce" });
});

test("electronics shows the seeded device + cable", async ({ page }) => {
	await page.goto("/electronics");
	await expect(page.getByRole("heading", { name: "Electronics", exact: true })).toBeVisible();
	await expect(page.getByTestId("electronic-card").first()).toBeVisible();
	await expect(page.getByText("iPad").first()).toBeVisible();
	// A cable lives on the Charging tab.
	await page.goto("/electronics/charging");
	await expect(page.getByText("Phone Charger").first()).toBeVisible();
});

test("electronics — add an item with a kind persists", async ({ page }) => {
	await page.goto("/electronics");
	await page.getByRole("button", { name: "Add item" }).first().click();
	const dialog = page.getByRole("dialog");
	await expect(dialog).toBeVisible();

	await dialog.getByRole("combobox", { name: "Kind" }).click();
	await page.getByRole("option", { name: "Power bank" }).click();
	await dialog.getByPlaceholder("e.g. Dual USB-C Charger").fill("Anker Battery");
	await dialog.getByRole("button", { name: "Add item" }).click();
	await expect(dialog).not.toBeVisible();

	// A power bank lives on the Charging tab.
	await page.goto("/electronics/charging");
	await expect(page.getByTestId("electronic-card").filter({ hasText: "Anker Battery" }).first()).toBeVisible();
});

test("electronics — link/unlink an accessory refreshes and persists", async ({ page }) => {
	await page.goto("/electronics");
	// Seeded: Apple iPad (device) ↔ Phone Charger (accessory).
	const ipad = page.locator('[data-testid="electronic-card"][data-name="Apple iPad"]');
	await ipad.click();
	const dialog = page.getByRole("dialog");
	await expect(dialog.getByText("Associated items")).toBeVisible();

	// The seeded link renders as a removable chip.
	await expect(dialog.getByLabel("Unlink Anker Phone Charger")).toBeVisible();

	// Unlink → chip disappears immediately (the mutation invalidates the live
	// query; before the fix the chip went stale).
	await dialog.getByLabel("Unlink Anker Phone Charger").click();
	await expect(dialog.getByLabel("Unlink Anker Phone Charger")).toHaveCount(0);

	// Re-link via the picker → chip comes back.
	await dialog.getByText("Pick an item to link").click();
	await page.getByRole("option", { name: "Anker Phone Charger", exact: true }).click();
	await dialog.getByRole("button", { name: "Link", exact: true }).click();
	await expect(dialog.getByLabel("Unlink Anker Phone Charger")).toBeVisible();

	// Persists across a reload.
	await page.keyboard.press("Escape");
	await page.reload();
	await ipad.click();
	await expect(page.getByRole("dialog").getByLabel("Unlink Anker Phone Charger")).toBeVisible();
});
