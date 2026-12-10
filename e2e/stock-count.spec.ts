import { execSync } from "node:child_process";
import { mkdirSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

/**
 * Count mode on Inventory › Stock: step through what's at a location, set how many
 * are in use and spare (size by size), see what changed, and save it as one
 * Counted line per supply, never as bought or used up.
 * Seeded (prisma/seed.ts): Shampoo, a 250 mL size with 3 stored at Home and a
 * 100 mL Travel size with none.
 */

test.use({ viewport: { width: 1366, height: 1600 } });

const SHOTS = process.env.E2E_SHOTS;
async function shot(page: Page, name: string) {
	if (!SHOTS) return;
	mkdirSync(SHOTS, { recursive: true });
	await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}

test.beforeEach(async ({ page }) => {
	execSync("npx tsx e2e/reset-and-seed.ts", { stdio: "ignore" });
	await page.emulateMedia({ reducedMotion: "reduce" });
});

async function get<T>(page: Page, path: string): Promise<T> {
	return (await (await page.request.get(path)).json()).json;
}

type Supplies = { name: string; variants: { label: string | null; stock: { byPlace: Record<string, { inStock: number; open: number }> } }[] }[];

test("count — set what's in use and spare at Home, review it, and save it as Counted", async ({ page }) => {
	const places = await get<{ id: string; name: string }[]>(page, "/api/places");
	const home = places.find((p) => p.name === "Home")!.id;

	await page.goto(`/inventory/stock?at=${home}`);
	await page.getByRole("button", { name: "Count", exact: true }).click();
	await expect(page).toHaveURL(/count=1/);
	const count = page.getByTestId("stock-count");
	await expect(count).toBeVisible();
	await expect(page.getByTestId("count-changed")).toHaveText("Nothing changed yet");

	const shampoo = count.getByTestId("count-row").filter({ hasText: "Shampoo" });
	const bottle = shampoo.getByRole("group").filter({ hasNotText: "Travel" });
	const travel = shampoo.getByRole("group").filter({ hasText: "Travel" });
	// Prefilled with what's recorded: 3 spare bottles, none in use, no travel ones.
	await expect(bottle.getByRole("spinbutton", { name: /^Spare/ })).toHaveValue("3");
	await expect(bottle.getByRole("spinbutton", { name: /^In use/ })).toHaveValue("0");
	await expect(travel.getByRole("spinbutton", { name: /^Spare/ })).toHaveValue("0");

	// One is open in the bathroom: a tap on +. Keyboard: type 4 spare, Enter on to the next.
	await bottle.getByRole("button", { name: /^One more in use/ }).click();
	const spare = bottle.getByRole("spinbutton", { name: /^Spare/ });
	await spare.fill("4");
	await expect(shampoo).toContainText("was 3");
	await spare.press("Enter");
	await expect(travel.getByRole("spinbutton", { name: /^In use/ })).toBeFocused();
	await page.keyboard.press("Enter");
	await page.keyboard.type("2");
	await expect(travel.getByRole("spinbutton", { name: /^Spare/ })).toHaveValue("2");
	await expect(page.getByTestId("count-changed")).toHaveText("1 supply changed");
	await shot(page, "count-mode");

	// Leaving asks first; staying keeps the count.
	page.once("dialog", (dialog) => void dialog.dismiss());
	await page.getByRole("link", { name: "History" }).first().click();
	await expect(page).toHaveURL(/\/inventory\/stock/);
	await expect(spare).toHaveValue("4");

	await page.getByRole("button", { name: "Review and save" }).click();
	const review = page.getByTestId("count-review");
	await expect(review).toContainText("1 supply changed");
	await expect(review.getByTestId("count-review-line")).toHaveText(/Shampoo.*3 spare → 1 in use · 6 spare/);
	await shot(page, "count-review");
	await review.getByRole("button", { name: "Save count" }).click();
	await expect(page.getByText("Counted 1 supply at Home")).toBeVisible();
	await expect(page.getByTestId("stock-count")).toHaveCount(0);
	await expect(page).not.toHaveURL(/count=1/);

	// The units are as counted.
	const supplies = await get<Supplies>(page, "/api/supplies");
	const variants = supplies.find((s) => s.name === "Shampoo")!.variants;
	const at = (v: Supplies[number]["variants"][number]) => v.stock.byPlace[home] ?? { inStock: 0, open: 0 };
	const [big, small] = [variants.find((v) => !v.label?.includes("Travel"))!, variants.find((v) => v.label?.includes("Travel"))!];
	expect(at(big)).toMatchObject({ inStock: 4, open: 1 });
	expect(at(small)).toMatchObject({ inStock: 2 });

	// History has one Counted line for it, and nothing bought or used up.
	await page.goto("/inventory/history");
	const lines = page.getByTestId("history-line").filter({ hasText: "Shampoo" });
	await expect(lines.filter({ hasText: "Counted at Home: 3 → 7" })).toHaveCount(1);
	await expect(lines.filter({ hasText: "Counted at Home" })).toContainText("in use 0 → 1 · spare 3 → 6");
	await expect(lines.filter({ hasText: /Used up|Started using/ })).toHaveCount(0);
});

test("count — fewer than recorded takes units away without using them up", async ({ page }) => {
	const places = await get<{ id: string; name: string }[]>(page, "/api/places");
	const home = places.find((p) => p.name === "Home")!.id;
	await page.goto(`/inventory/stock?at=${home}&count=1`);
	const bottle = page.getByTestId("count-row").filter({ hasText: "Shampoo" }).getByRole("group").filter({ hasNotText: "Travel" });
	await bottle.getByRole("button", { name: /^One fewer spare/ }).click();
	await bottle.getByRole("button", { name: /^One fewer spare/ }).click();
	await page.getByRole("button", { name: "Review and save" }).click();
	await page.getByTestId("count-review").getByRole("button", { name: "Save count" }).click();
	await expect(page.getByText("Counted 1 supply at Home")).toBeVisible();

	const supplies = await get<Supplies>(page, "/api/supplies");
	const big = supplies.find((s) => s.name === "Shampoo")!.variants.find((v) => !v.label?.includes("Travel"))!;
	expect(big.stock.byPlace[home]).toMatchObject({ inStock: 1 });

	await page.goto("/inventory/history");
	const lines = page.getByTestId("history-line").filter({ hasText: "Shampoo" });
	await expect(lines.filter({ hasText: "Counted at Home: 3 → 1" })).toHaveCount(1);
	await expect(lines.filter({ hasText: "Used up" })).toHaveCount(0);
});
