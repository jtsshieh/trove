import { execSync } from "node:child_process";
import { mkdirSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

/**
 * The search palette in every app's header: ⌘K, or "/" when not typing. Items
 * answer where they are, from Find's model; places, trips and orders open where
 * they live.
 */

test.use({ viewport: { width: 1366, height: 1000 } });

test.beforeEach(async ({ page }) => {
	execSync("npx tsx e2e/reset-and-seed.ts", { stdio: "ignore" });
	await page.emulateMedia({ reducedMotion: "reduce" });
});

const SHOTS = process.env.E2E_SHOTS;
async function shot(page: Page, name: string) {
	if (!SHOTS) return;
	mkdirSync(SHOTS, { recursive: true });
	await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

async function post(page: Page, path: string, body: unknown) {
	const res = await page.request.post(path, { data: { json: body } });
	expect(res.ok(), `${path}: ${await res.text()}`).toBe(true);
}

interface Entry {
	id: string;
	electronic: { name: string } | null;
}

async function caseOnIpad(page: Page) {
	await post(page, "/api/electronics", { name: "ESR Case", kind: "Accessory" });
	const board = (await (await page.request.get("/api/places/board")).json()).json as { places: { id: string }[]; entries: Entry[] };
	const find = (name: string) => board.entries.find((e) => e.electronic?.name === name)!;
	await post(page, "/api/places/transitions", { action: "move", itemId: find("ESR Case").id, holdingId: null, quantity: 1, toPlaceId: board.places[0].id });
	await post(page, "/api/items/attach", { itemIds: [find("ESR Case").id], hostId: find("iPad").id });
}

test("⌘K finds an item and says where it is; Enter opens it in its app", async ({ page }) => {
	await caseOnIpad(page);
	await page.goto("/trips");
	await expect(page.getByTestId("search-palette-trigger")).toBeVisible();
	await page.keyboard.press("ControlOrMeta+k");
	const dialog = page.getByRole("dialog", { name: "Search everything" });
	await expect(dialog).toBeVisible();
	await dialog.getByRole("combobox", { name: "Search everything" }).fill("ipad");

	const item = dialog.getByTestId("palette-item").first();
	await expect(item).toContainText("iPad");
	await expect(item.getByTestId("palette-where")).toContainText("Home");
	await expect(item.getByTestId("palette-where")).toContainText("with ESR Case");
	await shot(page, "search-palette");

	await page.keyboard.press("Enter");
	await expect(dialog).not.toBeVisible();
	await expect(page).toHaveURL(/\/electronics/);
	await expect(page.getByRole("dialog")).toBeVisible();
});

test("/ opens it when not typing; places and trips are found too", async ({ page }) => {
	await page.goto("/closet");
	await page.locator("body").click({ position: { x: 5, y: 300 } });
	await page.keyboard.press("/");
	const dialog = page.getByRole("dialog", { name: "Search everything" });
	await expect(dialog).toBeVisible();
	const field = dialog.getByRole("combobox", { name: "Search everything" });

	await field.fill("dorm");
	await expect(dialog.getByTestId("palette-place").filter({ hasText: "Dorm" })).toBeVisible();

	await field.fill("test trip");
	const trip = dialog.getByTestId("palette-trip").filter({ hasText: "Test Trip" });
	await expect(trip).toBeVisible();
	await trip.click();
	await expect(page).toHaveURL(/\/trips\/[^/]+$/);
});

test("on a phone it opens from the header button", async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 812 });
	await caseOnIpad(page);
	await page.goto("/inventory");
	await page.getByTestId("search-palette-trigger").click();
	const dialog = page.getByRole("dialog", { name: "Search everything" });
	await dialog.getByRole("combobox", { name: "Search everything" }).fill("ipad");
	await expect(dialog.getByTestId("palette-where").first()).toContainText("with ESR Case");
	await shot(page, "search-palette-375");
});
