import { execSync } from "node:child_process";

import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 1366, height: 2000 } });

test.beforeEach(async ({ page }) => {
	execSync("npx tsx e2e/reset-and-seed.ts", { stdio: "ignore" });
	await page.emulateMedia({ reducedMotion: "reduce" });
});

test("bathroom catalog shows the seeded consumable/appliance/launderable", async ({ page }) => {
	await page.goto("/bathroom");
	await expect(page.getByRole("heading", { name: "Catalog", exact: true })).toBeVisible();
	await expect(page.getByTestId("bathroom-product-card").first()).toBeVisible();
	await expect(page.getByText("Shampoo").first()).toBeVisible();
	await expect(page.getByText("Toothbrush").first()).toBeVisible();
	await expect(page.getByText("Bath Towel").first()).toBeVisible();
});

test("bathroom catalog — tabs by category, hiding the empty ones", async ({ page }) => {
	await page.goto("/bathroom");
	const tabs = page.getByRole("navigation", { name: "Bathroom sections" });
	// The seed's types: Hair Care (Hair & body), Oral Care (Oral care), Towel (no category → Other).
	await expect(tabs.getByRole("link")).toHaveText(["All", "Oral care", "Hair & body", "Other"]);
	// All shows each category's heading over its type groups.
	await expect(page.getByRole("heading", { name: "Oral care", level: 2 })).toBeVisible();
	await expect(page.getByRole("heading", { name: /^Oral Care/, level: 3 })).toBeVisible();

	await tabs.getByRole("link", { name: "Oral care" }).click();
	await expect(page).toHaveURL(/\/bathroom\/oral-care$/);
	await expect(page.getByTestId("bathroom-product-card").filter({ hasText: "Toothbrush" })).toHaveCount(1);
	await expect(page.getByTestId("bathroom-product-card").filter({ hasText: "Shampoo" })).toHaveCount(0);

	// An empty tab still opens, and shows itself while you're on it.
	await page.goto("/bathroom/skincare");
	await expect(page.getByText("Nothing in skincare yet")).toBeVisible();
	await expect(tabs.getByRole("link", { name: "Skincare" })).toBeVisible();
});

test("bathroom catalog — a type's category moves its products to that tab", async ({ page }) => {
	await page.goto("/bathroom");
	await page.getByRole("button", { name: "Product types" }).click();
	const dialog = page.getByRole("dialog");
	await dialog.getByRole("combobox", { name: "Towel category" }).click();
	await page.getByRole("option", { name: "Hair & body" }).click();
	await dialog.getByRole("button", { name: "Done" }).click();

	const tabs = page.getByRole("navigation", { name: "Bathroom sections" });
	await expect(tabs.getByRole("link", { name: "Other" })).toHaveCount(0);
	await tabs.getByRole("link", { name: "Hair & body" }).click();
	await expect(page.getByTestId("bathroom-product-card").filter({ hasText: "Bath Towel" })).toHaveCount(1);
});

test("bathroom — add a product persists", async ({ page }) => {
	await page.goto("/bathroom");
	await page.getByRole("button", { name: "Add product" }).first().click();
	const dialog = page.getByRole("dialog");
	await expect(dialog).toBeVisible();
	await dialog.getByPlaceholder("e.g. Face Moisturizer").fill("Body Wash");
	// Pick a kind (required) on the segmented control.
	await dialog.getByRole("radio", { name: "Consumable" }).click();
	// A consumable needs the size you have; the default size has no name.
	await dialog.getByTestId("default-size").getByPlaceholder("Size").fill("500");
	await dialog.getByRole("button", { name: "Add product" }).click();
	await expect(dialog).not.toBeVisible();

	await page.reload();
	await expect(page.getByTestId("bathroom-product-card").filter({ hasText: "Body Wash" }).first()).toBeVisible();
});

test("bathroom — adding from a category's tab starts with its type", async ({ page }) => {
	await page.goto("/bathroom/hair-body");
	await page.getByRole("button", { name: "Add product" }).first().click();
	const dialog = page.getByRole("dialog");
	await expect(dialog.getByPlaceholder("e.g. Shampoo")).toHaveValue("Hair Care");
	// A type the user doesn't have yet goes under Other until it gets a category.
	await dialog.getByPlaceholder("e.g. Shampoo").fill("Hair Gel");
	await expect(dialog.getByText(/New type: it goes under Other/)).toBeVisible();
});

test("inventory laundry — the seeded dirty towel can be washed", async ({ page }) => {
	await page.goto("/inventory/laundry");

	// The seeded Bath Towel has one Dirty unit → washable.
	const wash = page.getByRole("button", { name: "Wash" });
	await expect(wash).toBeEnabled();
	await wash.click();

	// Once washed, nothing is dirty, so the Wash action disables.
	await expect(wash).toBeDisabled();
});
