import { execSync } from "node:child_process";

import { expect, test } from "@playwright/test";

// The closet's outfit builder: pick pieces, leave the name for the auto-name,
// then edit the outfit to drop a piece.
test.beforeEach(async ({ page }) => {
	execSync("npx tsx e2e/reset-and-seed.ts", { stdio: "ignore" });
	await page.emulateMedia({ reducedMotion: "reduce" });
});

test("outfit builder — pick pieces, auto-name, then remove one", async ({ page }) => {
	await page.goto("/closet/outfits");
	await page.waitForLoadState("networkidle").catch(() => {});

	await page.getByRole("button", { name: "New outfit" }).first().click();
	const editor = page.getByTestId("outfit-editor");
	await expect(editor).toBeVisible();

	await editor.locator('[data-testid="outfit-picker-piece"][data-name="Black Uniqlo Hoodie"]').click();
	await editor.locator('[data-testid="outfit-picker-piece"][data-name="Gray Uniqlo Chinos"]').click();
	// The name field suggests a name from the pieces.
	await expect(editor.getByLabel("Outfit name")).toHaveAttribute("placeholder", "Hoodie & Chinos");
	await editor.getByRole("button", { name: /Create outfit/ }).click();
	await expect(editor).not.toBeVisible();

	const card = page.locator('[data-testid="outfit-card"][data-name="Hoodie & Chinos"]');
	await expect(card).toContainText("2 pieces");

	// Edit: drop the chinos from the look and save.
	await card.getByRole("button", { name: "Edit Hoodie & Chinos" }).click();
	await expect(editor).toBeVisible();
	await editor.getByRole("button", { name: "Remove Gray Uniqlo Chinos" }).first().click();
	await editor.getByRole("button", { name: "Save", exact: true }).click();
	await expect(editor).not.toBeVisible();

	await page.reload();
	await expect(page.locator('[data-testid="outfit-card"][data-name="Hoodie & Chinos"]')).toContainText("1 piece");
});
