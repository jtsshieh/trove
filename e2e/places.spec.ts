import { execSync } from "node:child_process";

import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 1366, height: 2000 } });

test.beforeEach(async ({ page }) => {
	execSync("npx tsx e2e/reset-and-seed.ts", { stdio: "ignore" });
	await page.emulateMedia({ reducedMotion: "reduce" });
});

test("closet — pieces show no place, and archived ones sit under the Archived filter", async ({ page }) => {
	await page.goto("/closet/clothing");
	const cards = page.getByTestId("wardrobe-card");
	await expect(cards).toHaveCount(6);

	// Move one piece to the dorm from the Inventory side: Closet still doesn't say
	// where anything is (no badge, no Place filter). That's Inventory's job.
	// The API speaks superjson both ways.
	const board = (await (await page.request.get("/api/places/board")).json()).json;
	const entry = board.entries.find((e: { clothingId: string | null; total: number }) => e.clothingId && e.total === 1);
	const dorm = board.places.find((p: { name: string }) => p.name === "Dorm");
	const moved = await page.request.post("/api/places/transitions", {
		data: { json: { action: "move", itemId: entry.id, holdingId: entry.holdings[0].id, quantity: 1, toPlaceId: dorm.id } },
	});
	expect(moved.ok()).toBe(true);
	await page.reload();
	await expect(cards).toHaveCount(6);
	await expect(page.getByTestId("place-badge")).toHaveCount(0);
	await page.getByRole("button", { name: "Filter", exact: true }).click();
	await expect(page.getByRole("menuitem", { name: "Brand" })).toBeVisible();
	await expect(page.getByRole("menuitem", { name: "Place" })).toHaveCount(0);
	await page.keyboard.press("Escape");
	await expect(page.getByRole("menu")).toHaveCount(0);

	// Archive a piece: it leaves the list and shows under Archived.
	const piece = cards.first();
	const name = await piece.getAttribute("data-name");
	await piece.click();
	const dialog = page.getByRole("dialog");
	await dialog.getByRole("checkbox", { name: "Archived" }).check();
	await dialog.getByRole("button", { name: "Save" }).click();
	await expect(dialog).not.toBeVisible();
	await expect(cards).toHaveCount(5);
	await page.getByRole("button", { name: "Filter", exact: true }).click();
	await page.getByRole("menuitem", { name: "Archived" }).click();
	await page.getByRole("menuitemcheckbox", { name: /Archived/ }).click();
	await page.keyboard.press("Escape");
	await page.keyboard.press("Escape");
	await expect(cards).toHaveCount(1);
	await expect(cards.first()).toHaveAttribute("data-name", name!);
});

test("places — add, nest, rename and remove a place in the Places tree", async ({ page }) => {
	await page.goto("/inventory");
	// Wait out hydration and the first fetches: a click before then is lost to the re-render.
	await page.waitForLoadState("networkidle");
	const tree = page.getByRole("navigation", { name: "Places" });
	await tree.getByRole("button", { name: "New place" }).click();
	await tree.getByLabel("New place").fill("Office");
	await tree.getByLabel("New place").press("Enter");
	await expect(tree.getByTestId("place-node").filter({ hasText: "Office" })).toBeVisible();

	// A spot inside it, from its menu.
	await tree.getByRole("button", { name: "Office actions" }).click();
	await page.getByRole("menuitem", { name: "New spot inside" }).click();
	await tree.getByLabel("New spot").fill("Desk drawer");
	await tree.getByLabel("New spot").press("Enter");
	await expect(tree.getByRole("button", { name: "Fold Office" })).toBeVisible();

	// Rename it in place.
	await tree.getByRole("button", { name: "Office actions" }).click();
	await page.getByRole("menuitem", { name: "Rename" }).click();
	const saved = page.waitForResponse((r) => r.url().includes("/api/places/") && r.request().method() === "PATCH");
	await tree.getByLabel("Rename Office").fill("Studio");
	await tree.getByLabel("Rename Office").press("Enter");
	await saved;
	await page.reload();
	await expect(tree.getByTestId("place-node").filter({ hasText: "Studio" })).toBeVisible();

	// Delete it, and its spot goes with it.
	await tree.getByRole("button", { name: "Studio actions" }).click();
	await page.getByRole("menuitem", { name: "Delete" }).click();
	await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
	await expect(tree.getByTestId("place-node").filter({ hasText: /Studio|Desk drawer/ })).toHaveCount(0);
});

test("inventory out — what's checked out lists by who has it and checks back in", async ({ page }) => {
	// Lend the iPad to Sam from the board's side, due yesterday so it reads late.
	// The API speaks superjson both ways.
	const board = (await (await page.request.get("/api/places/board")).json()).json;
	const entry = board.entries.find((e: { electronic: { name: string } | null }) => e.electronic?.name === "iPad");
	const yesterday = new Date(Date.now() - 86_400_000).toISOString();
	const lent = await page.request.post("/api/places/transitions", {
		data: { json: { action: "checkOut", itemId: entry.id, holdingId: entry.holdings[0].id, quantity: 1, outTo: "Sam", dueAt: yesterday } },
	});
	expect(lent.ok()).toBe(true);

	await page.goto("/inventory/out");
	await expect(page.getByRole("heading", { name: "Sam" })).toBeVisible();
	const row = page.getByTestId("out-row").filter({ hasText: "iPad" });
	await expect(row.getByText(/day late/)).toBeVisible();

	await row.getByRole("button", { name: /^Check in/ }).click();
	await expect(page.getByText("Nothing’s out")).toBeVisible();

	// Both changes are in the log, newest first.
	await page.goto("/inventory/history");
	const lines = page.getByTestId("history-line").filter({ hasText: "iPad" });
	await expect(lines.first()).toContainText("Checked in");
	await expect(lines.nth(1)).toContainText("Checked out to Sam");
});

test("places — a place wears the icon chosen for it", async ({ page }) => {
	await page.goto("/inventory");
	await page.waitForLoadState("networkidle");
	const tree = page.getByRole("navigation", { name: "Places" });
	await tree.getByRole("button", { name: "Dorm actions" }).click();
	await page.getByRole("menuitem", { name: "Icon…" }).click();
	const dialog = page.getByTestId("place-icon");
	await dialog.getByRole("button", { name: "School", exact: true }).click();
	await expect(dialog).not.toBeVisible();

	await tree.getByRole("button", { name: "Dorm actions" }).click();
	await page.getByRole("menuitem", { name: "Icon…" }).click();
	await expect(dialog.getByRole("button", { name: "School", exact: true })).toHaveAttribute("aria-pressed", "true");
	await dialog.getByRole("button", { name: "Use the default" }).click();
	await expect(dialog).not.toBeVisible();
});
