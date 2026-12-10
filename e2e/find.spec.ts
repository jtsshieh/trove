import { execSync } from "node:child_process";

import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 1366, height: 1200 } });

test.beforeEach(async ({ page }) => {
	execSync("npx tsx e2e/reset-and-seed.ts", { stdio: "ignore" });
	await page.emulateMedia({ reducedMotion: "reduce" });
});

test("find — a result jumps to its place on the Board, ringed, or to its own app, opened", async ({ page }) => {
	// Put one piece of clothing in the dorm, so it has a place to jump to. The API speaks superjson.
	const board = (await (await page.request.get("/api/places/board")).json()).json;
	const entry = board.entries.find((e: { clothingId: string | null; total: number }) => e.clothingId && e.total === 1);
	const dorm = board.places.find((p: { name: string }) => p.name === "Dorm");
	const moved = await page.request.post("/api/places/transitions", {
		data: { json: { action: "move", itemId: entry.id, holdingId: entry.holdings[0].id, quantity: 1, toPlaceId: dorm.id } },
	});
	expect(moved.ok()).toBe(true);
	const { brandName, color } = entry.clothing as { brandName: string; color: string };

	await page.goto(`/inventory/search?q=${encodeURIComponent(`${brandName} ${color}`)}`);
	const hit = page.getByTestId("search-hit").first();
	await hit.hover();
	await hit.getByRole("link", { name: /on the Board$/ }).click();

	// The Board opens on the dorm with the piece's row there; the item param is dropped once shown.
	await expect(page).toHaveURL(new RegExp(`/inventory\\?place=${dorm.id}$`));
	await expect(page.locator(`[data-testid="place-row"][data-item-id="${entry.id}"]`)).toBeVisible();

	await page.goBack();
	await page.goto(`/inventory/search?q=${encodeURIComponent(`${brandName} ${color}`)}`);
	await page.getByTestId("search-hit").first().hover();
	await page.getByTestId("search-hit").first().getByRole("link", { name: /in Clothing$/ }).click();

	// Clothing opens with that piece's editor up.
	await expect(page).toHaveURL(/\/closet\/clothing$/);
	await expect(page.getByRole("dialog")).toBeVisible();
});
