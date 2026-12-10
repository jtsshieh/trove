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

test("electronics — Goes with lists the set, and a change refreshes and persists", async ({ page }) => {
	await page.goto("/electronics");
	// Seeded: the iPad and the Phone Charger are a set.
	const ipad = page.locator('[data-testid="electronic-card"][data-name="Apple iPad"]');
	await ipad.click();
	const dialog = page.getByRole("dialog");
	const goesWith = dialog.getByTestId("goes-with");
	await expect(goesWith.getByTestId("goes-with-item").filter({ hasText: "Phone Charger" })).toBeVisible();

	// Taking it out of the set removes its chip at once.
	await goesWith.getByLabel("Phone Charger doesn't go with it").click();
	await expect(goesWith.getByTestId("goes-with-item")).toHaveCount(0);

	// Put it back through the picker, which searches every app.
	await goesWith.getByRole("button", { name: "Add" }).click();
	const picker = page.getByTestId("item-picker");
	await picker.getByRole("combobox").fill("Phone Charger");
	await picker.getByRole("option", { name: /Phone Charger/ }).click();
	await expect(goesWith.getByTestId("goes-with-item").filter({ hasText: "Phone Charger" })).toBeVisible();

	// Persists across a reload.
	await page.keyboard.press("Escape");
	await page.reload();
	await ipad.click();
	await expect(page.getByRole("dialog").getByTestId("goes-with-item").filter({ hasText: "Phone Charger" })).toBeVisible();
});
