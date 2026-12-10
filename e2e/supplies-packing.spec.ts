import { execSync } from "node:child_process";

import { expect, test, type Page } from "@playwright/test";

import { dndDrag } from "./helpers/dnd";

test.use({ viewport: { width: 1366, height: 2200 } });

test.beforeEach(async ({ page }) => {
	execSync("npx tsx e2e/reset-and-seed.ts", { stdio: "ignore" });
	await page.emulateMedia({ reducedMotion: "reduce" });
});

async function gotoEssentials(page: Page): Promise<void> {
	await page.goto("/trips");
	const href = await page.locator('a:has-text("Open")').first().getAttribute("href");
	if (!href) throw new Error("no seeded trip");
	await page.goto(`${href}/essentials`);
	await page.waitForLoadState("networkidle").catch(() => {});
}

test("essentials board groups packed items by app (Bathroom/Electronics/Documents)", async ({ page }) => {
	await gotoEssentials(page);
	// The seed packs a bathroom variant + the phone charger onto the trip.
	await expect(page.getByTestId("essential-app-lane").first()).toBeVisible();
	await expect(page.getByTestId("essential-tile").filter({ hasText: "Shampoo" }).first()).toBeVisible();
});

test("essentials board — add a document item from the picker persists", async ({ page }) => {
	await gotoEssentials(page);

	await page.getByRole("button", { name: "Add", exact: true }).first().click();
	const search = page.getByPlaceholder("Search items…");
	await expect(search).toBeVisible();
	await search.fill("Passport");
	await page
		.getByRole("option", { name: /Passport/ })
		.first()
		.click();
	// Confirm the add (button reads "Add" / "Add 1").
	await page
		.getByRole("button", { name: /^Add(\s\d+)?$/ })
		.last()
		.click();
	await page.waitForTimeout(700);

	await page.reload();
	await expect(page.getByTestId("essential-tile").filter({ hasText: "Passport" }).first()).toBeVisible();
});

test("essentials board — the + on Documents makes a Documents sub-group, not a Bathroom one", async ({ page }) => {
	await gotoEssentials(page);

	const documents = page.locator('[data-testid="essential-app-lane"][data-app="Document"]');
	await documents.getByRole("button", { name: "New Documents group" }).click();
	await page.getByRole("textbox", { name: "Group name" }).fill("Travel docs");
	await page
		.getByRole("option", { name: /Passport/ })
		.first()
		.click();
	await page.getByRole("button", { name: "Create group" }).click();

	const group = documents.getByTestId("essential-subgroup").filter({ hasText: "Travel docs" });
	await expect(group).toBeVisible();
	await expect(group.getByTestId("essential-tile").filter({ hasText: "Passport" })).toBeVisible();

	await page.reload();
	await expect(documents.getByTestId("essential-subgroup").filter({ hasText: "Travel docs" })).toBeVisible();
	await expect(page.locator('[data-testid="essential-app-lane"][data-app="Bathroom"]').getByTestId("essential-subgroup")).toHaveCount(0);
});

test("liquids-compliance panel flags an over-100 mL liquid packed into a carry-on", async ({ page }) => {
	// The seed leaves the 250 mL Shampoo unpacked on the board. Pack it into the
	// carry-on via the proven containerless → luggage flow, then check the panel.
	await page.goto("/trips");
	const href = await page.locator('a:has-text("Open")').first().getAttribute("href");

	// 1. Containers board: mark the Shampoo containerless.
	await page.goto(`${href}/containers`);
	await page.waitForLoadState("networkidle").catch(() => {});
	await dndDrag(page, page.getByTestId("pool").getByText("Shampoo").first(), page.getByTestId("containerless-card"));
	await page.waitForTimeout(1200);
	await page.reload();
	await expect(page.getByTestId("containerless-card")).toContainText("Shampoo");

	// 2. Luggage board: drag the Shampoo direct-item into the Carry-on.
	await page.goto(`${href}/luggage`);
	await page.waitForLoadState("networkidle").catch(() => {});
	const direct = page.getByTestId("luggage-pool").locator('[data-testid="luggage-direct-item"]').filter({ hasText: "Shampoo" }).first();
	await expect(direct).toBeVisible();
	await dndDrag(page, direct, page.locator('[data-testid="suitcase-card"][data-name="Carry-on"]'));
	await page.waitForTimeout(1200);

	// 3. Essentials board: the compliance panel flags the over-limit liquid.
	await page.goto(`${href}/essentials`);
	await page.waitForLoadState("networkidle").catch(() => {});
	const panel = page.getByTestId("liquids-compliance");
	await expect(panel).toBeVisible();
	await expect(panel).toHaveAttribute("data-status", "over");
	await expect(panel).toContainText("Shampoo");
	await expect(panel).toContainText(/over the 100 mL/i);

	// The summary: the bag's liquids by where they're packed, each with its size against the limit.
	const bag = panel.locator('[data-testid="liquids-bag"][data-name="Carry-on"]');
	await expect(bag).toHaveAttribute("data-status", "over");
	const loose = bag.locator('[data-testid="liquids-group"][data-name="Loose in the bag"]');
	await expect(loose.getByTestId("liquids-group-total")).toHaveText("250 mL · 8.5 fl oz");
	await expect(loose.getByTestId("liquids-item").filter({ hasText: "Shampoo" })).toHaveAttribute("data-status", "overContainerLimit");
	await expect(loose.getByTestId("liquids-item").filter({ hasText: "Shampoo" })).toContainText("150 mL over");
	// Over the limit, it can't count toward the quart bag.
	await expect(bag.getByTestId("liquids-quart")).toContainText("Quart bag: 0 mL");
});
