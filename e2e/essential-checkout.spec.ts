import { execSync } from "node:child_process";

import { expect, test, type Page } from "@playwright/test";

import { dndDrag } from "./helpers/dnd";

// Bathroom check-out at the packing stage: marking a bathroom essential packed
// prompts to check out an in-stock unit for the trip; once checked out the row shows
// a "Checked out" badge that returns it to stock.
test.use({ viewport: { width: 1366, height: 2200 } });

test.beforeEach(async ({ page }) => {
	execSync("npx tsx e2e/reset-and-seed.ts", { stdio: "ignore" });
	await page.emulateMedia({ reducedMotion: "reduce" });
});

async function switchTripMode(page: Page, mode: "Provision" | "Pack" | "Audit"): Promise<void> {
	// The Provision → Pack → Audit steps in the trip header; the header's tabs
	// re-render once the change is saved.
	const step = page.getByRole("radiogroup", { name: "Trip mode" }).getByRole("radio", { name: mode });
	await step.click();
	await expect(step).toHaveAttribute("aria-checked", "true");
	// The pill moves at once; wait for the save itself before leaving the page.
	await expect(page.getByRole("radiogroup", { name: "Trip mode" })).not.toHaveAttribute("aria-busy", "true");
	await page.waitForLoadState("networkidle").catch(() => {});
}

test("packing a bathroom essential prompts to check out a unit, then shows a badge", async ({ page }) => {
	await page.goto("/trips");
	const href = await page.locator('a:has-text("Open")').first().getAttribute("href");
	if (!href) throw new Error("no seeded trip");

	// Provision the seeded Shampoo containerless, then drop it into the Carry-on.
	await page.goto(`${href}/containers`);
	await page.waitForLoadState("networkidle").catch(() => {});
	await dndDrag(page, page.getByTestId("pool").getByText("Shampoo").first(), page.getByTestId("containerless-card"));
	await page.waitForTimeout(1200);

	await page.goto(`${href}/luggage`);
	await page.waitForLoadState("networkidle").catch(() => {});
	const direct = page.getByTestId("luggage-pool").locator('[data-testid="luggage-direct-item"]').filter({ hasText: "Shampoo" }).first();
	await expect(direct).toBeVisible();
	await dndDrag(page, direct, page.locator('[data-testid="suitcase-card"][data-name="Carry-on"]'));
	await page.waitForTimeout(1200);

	// Switch to Packing mode; the luggage view now lists the Shampoo to check off.
	await switchTripMode(page, "Pack");
	await page.goto(`${href}/luggage`);
	await page.waitForLoadState("networkidle").catch(() => {});

	const row = page.getByTestId("luggage-direct-pack-item").filter({ hasText: "Shampoo" });
	await expect(row).toBeVisible();

	// Mark it packed → the check-out prompt appears.
	await row.getByRole("checkbox").click();
	const dialog = page.getByRole("dialog");
	await expect(dialog).toBeVisible();
	await expect(dialog).toContainText("Check out");

	// Confirm → the unit is checked out and the row shows the badge.
	await dialog.getByRole("button", { name: "Check out" }).click();
	await expect(dialog).not.toBeVisible();
	await expect(row.getByText("Checked out")).toBeVisible();

	// And it sticks across a reload (the unit really moved to in-use).
	await page.reload();
	await page.waitForLoadState("networkidle").catch(() => {});
	await expect(page.getByTestId("luggage-direct-pack-item").filter({ hasText: "Shampoo" }).getByText("Checked out")).toBeVisible();
});
