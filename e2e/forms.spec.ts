import { execSync } from "node:child_process";

import { expect, test } from "@playwright/test";

// Covers the TanStack Form migration: validation wiring (FormMessage), edit-dialog
// defaultValues prefill, required-enum Selects (null default → placeholder), and
// the controlled name/Select fields that the clothing scan prefill also drives.
// Each test starts from the clean seeded baseline so they are order-independent.
test.beforeEach(async ({ page }) => {
	execSync("npx tsx e2e/reset-and-seed.ts", { stdio: "ignore" });
	await page.emulateMedia({ reducedMotion: "reduce" });
});

test("brand create — Enter adds the brand inline and resets the field", async ({ page }) => {
	await page.goto("/closet/clothing/brands");
	await page.waitForLoadState("networkidle").catch(() => {});

	// The always-visible "Add a brand" field: type, press Enter.
	const field = page.getByPlaceholder("Add a brand");
	const name = "QA Brand TanStack";
	await field.fill(name);
	await field.press("Enter");
	await expect(page.getByRole("button", { name: `Rename ${name}` })).toBeVisible();
	// The field resets after a create, ready for the next one.
	await expect(field).toHaveValue("");

	await page.reload();
	await page.waitForLoadState("networkidle").catch(() => {});
	await expect(page.getByRole("button", { name: `Rename ${name}` })).toBeVisible();
	await expect(page.getByPlaceholder("Add a brand")).toHaveValue("");
});

test("clothing create — required Selects (null defaults) block submit with a validation message", async ({ page }) => {
	await page.goto("/closet/clothing");
	await page.waitForLoadState("networkidle").catch(() => {});

	await page.getByRole("button", { name: "Add clothing" }).click();
	const dialog = page.getByRole("dialog");
	await expect(dialog).toBeVisible();

	// type/brand/color default to null (placeholder shown, no uncontrolled flip).
	// zod requires strings, so an immediate submit fails and FormMessage renders;
	// the dialog stays open.
	await dialog.getByRole("button", { name: "Add", exact: true }).click();
	await expect(dialog.locator('[data-slot="form-message"]').first()).toBeVisible();
	await expect(dialog).toBeVisible();
});

test("brand rename — clicking a name opens it prefilled and Enter renames", async ({ page }) => {
	await page.goto("/closet/clothing/brands");
	await page.waitForLoadState("networkidle").catch(() => {});

	await page.getByRole("button", { name: "Rename Uniqlo" }).click();
	// The inline field is prefilled with the current name.
	const input = page.getByRole("textbox", { name: "Brand name", exact: true });
	await expect(input).toHaveValue("Uniqlo");

	const renamed = "Uniqlo Renamed";
	await input.fill(renamed);
	await input.press("Enter");
	await expect(page.getByRole("button", { name: `Rename ${renamed}` })).toBeVisible();

	await page.reload();
	await page.waitForLoadState("networkidle").catch(() => {});
	await expect(page.getByRole("button", { name: `Rename ${renamed}` })).toBeVisible();
});

test("clothing edit — Type/Brand/Color selects preload from the item (controlled prefill)", async ({ page }) => {
	await page.goto("/closet/clothing");
	await page.waitForLoadState("networkidle").catch(() => {});

	const card = page.getByTestId("wardrobe-card").filter({ hasText: "Black Uniqlo Hoodie" });
	await expect(card).toBeVisible();
	// The whole card is the edit button.
	await card.click();

	const dialog = page.getByRole("dialog");
	await expect(dialog).toBeVisible();

	// The three Base UI Selects show their prefilled values (not the placeholder).
	// This is the same controlled-value path the scan setValue() prefill drives.
	await expect(dialog).toContainText("Hoodie");
	await expect(dialog).toContainText("Uniqlo");
	await expect(dialog).toContainText("Black");
	await expect(dialog.getByText("Pick a type")).toHaveCount(0);

	// Change the color and persist.
	await dialog.getByText("Black", { exact: true }).first().click();
	await page.getByRole("option", { name: "White", exact: true }).click();
	await dialog.getByRole("button", { name: "Save", exact: true }).click();
	await expect(dialog).not.toBeVisible();

	await page.reload();
	await page.waitForLoadState("networkidle").catch(() => {});
	await expect(page.getByTestId("wardrobe-card").filter({ hasText: "White Uniqlo Hoodie" })).toBeVisible();
});
