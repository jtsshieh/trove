import { execSync } from "node:child_process";

import { expect, test, type Page } from "@playwright/test";

/**
 * A Gear item that's used up and restocked (a waterproofing spray) becomes a
 * supply: it leaves its Qty behind, shows on Inventory › Stock where its cans
 * sit, Buy adds more there, and the order it came from is kept as a batch,
 * still listed under Gear in Orders.
 */

test.use({ viewport: { width: 1366, height: 1200 } });

test.beforeEach(async ({ page }) => {
	execSync("npx tsx e2e/reset-and-seed.ts", { stdio: "ignore" });
	await page.emulateMedia({ reducedMotion: "reduce" });
});

// The API speaks superjson both ways.
async function post<T>(page: Page, path: string, body: unknown): Promise<T> {
	const res = await page.request.post(path, { data: { json: body } });
	expect(res.ok()).toBe(true);
	return (await res.json()).json;
}

async function get<T>(page: Page, path: string): Promise<T> {
	return (await (await page.request.get(path)).json()).json;
}

type OrderLines = { orderNumber: string | null; lines: { id: string; app: string; batch?: boolean; quantity: number; unitPriceCents: number | null }[] }[];

test("gear — marked used up, it shows on Stock with its order kept, and Buy adds to it", async ({ page }) => {
	const spray = await post<{ id: string }>(page, "/api/gear", {
		name: "Seam Sealer Spray",
		kind: "Consumable",
		quantity: 2,
		images: [],
		orders: [{ retailer: "REI", orderNumber: "R-42", quantity: 2, unitPriceCents: 1299 }],
	});
	// Its two cans are stored at Home.
	const board = await get<{ places: { id: string; name: string }[]; entries: { id: string; gearId: string | null }[] }>(page, "/api/places/board");
	const home = board.places.find((p) => p.name === "Home")!;
	const entry = board.entries.find((e) => e.gearId === spray.id)!;
	await post(page, "/api/places/transitions", { action: "move", itemId: entry.id, holdingId: null, quantity: 2, toPlaceId: home.id });

	await page.goto(`/gear/care?item=${spray.id}`);
	const dialog = page.getByRole("dialog");
	await expect(dialog.getByText("Qty", { exact: true })).toBeVisible();
	const usedUp = dialog.getByRole("checkbox", { name: /Used up and restocked/ });
	await expect(usedUp).not.toBeChecked();
	await usedUp.click();
	await expect(usedUp).toBeChecked();
	// Stock counts its cans now, so it has no Qty of its own; its order is still listed.
	await expect(dialog.getByText("Qty", { exact: true })).toHaveCount(0);
	await expect(dialog.getByTestId("product-orders")).toContainText("REI");

	// The order is a batch now, still a Gear line.
	const orders = await get<OrderLines>(page, "/api/orders");
	expect(orders.find((o) => o.orderNumber === "R-42")?.lines).toEqual([
		expect.objectContaining({ app: "gear", batch: true, quantity: 2, unitPriceCents: 1299 }),
	]);
	// Its price is edited on the batch, through the Gear line.
	const [bought] = orders.find((o) => o.orderNumber === "R-42")!.lines;
	const edited = await page.request.patch(`/api/orders/lines/gear/${bought.id}`, { data: { json: { unitPriceCents: 1199 } } });
	expect(edited.ok()).toBe(true);
	const again = await get<OrderLines>(page, "/api/orders");
	expect(again.find((o) => o.orderNumber === "R-42")?.lines).toEqual([expect.objectContaining({ id: bought.id, unitPriceCents: 1199 })]);

	await page.goto(`/inventory/stock?at=${home.id}`);
	const line = page.getByTestId("stock-line").filter({ hasText: "Seam Sealer Spray" });
	// The units are drawn as marks; the tile describes them in words.
	const tile = line.getByRole("button", { name: /^Buy .*Seam Sealer Spray/ });
	await expect(tile).toHaveAccessibleDescription("2 spare");

	await tile.click();
	const buy = page.getByRole("dialog");
	await buy.getByRole("button", { name: "3", exact: true }).click();
	await buy.getByRole("button", { name: "Add 3" }).click();
	await expect(buy).not.toBeVisible();
	// With none in use, the first of them goes into use.
	await expect(tile).toHaveAccessibleDescription("1 in use, 4 spare");
});

test("gear — its dialog edits its sizes and links to the Board, where Start one and Finished move its counts; History shows it", async ({ page }) => {
	const spray = await post<{ id: string }>(page, "/api/gear", {
		name: "Seam Sealer Spray",
		kind: "Consumable",
		quantity: 2,
		images: [],
		orders: [{ retailer: "REI", orderNumber: "R-7", quantity: 2, unitPriceCents: 999 }],
	});
	const board = await get<{ places: { id: string; name: string }[]; entries: { id: string; gearId: string | null }[] }>(page, "/api/places/board");
	const home = board.places.find((p) => p.name === "Home")!;
	const entry = board.entries.find((e) => e.gearId === spray.id)!;
	await post(page, "/api/places/transitions", { action: "move", itemId: entry.id, holdingId: null, quantity: 2, toPlaceId: home.id });

	await page.goto(`/gear/care?item=${spray.id}`);
	const dialog = page.getByRole("dialog");
	await expect(dialog.getByTestId("supply-sizes")).toHaveCount(0);
	await dialog.getByRole("checkbox", { name: /Used up and restocked/ }).click();

	// Its dialog is metadata only: its sizes, and a link to where its stock is kept.
	const sizes = dialog.getByTestId("supply-sizes");
	await expect(sizes.getByRole("heading", { name: "Sizes" })).toBeVisible();
	await expect(dialog.getByRole("button", { name: /Use one|^Buy/ })).toHaveCount(0);
	await expect(dialog.getByText(/spare|in use/)).toHaveCount(0);

	// A size can be named and counted per pack, and an unbought one added and deleted.
	await sizes.getByRole("textbox", { name: "Size name" }).fill("Single can");
	await sizes.getByRole("button", { name: "Add another size" }).click();
	await expect(sizes.getByTestId("supply-size")).toHaveCount(2);
	await expect(sizes.getByTestId("supply-size").first().getByRole("textbox", { name: "Size name" })).toHaveValue("Single can");
	await sizes
		.getByRole("button", { name: /^Delete / })
		.last()
		.click();
	await expect(sizes.getByTestId("supply-size")).toHaveCount(1);
	await dialog.screenshot({ path: "/private/tmp/claude-501/s/391477865020/scratchpad/step3c/gear-dialog.png" });

	// Its stock is on the Board, at Home, where the link goes.
	await sizes.getByRole("link", { name: "Inventory › Board" }).click();
	await expect(page).toHaveURL(new RegExp(`/inventory\\?place=${home.id}`));
	const row = page.getByTestId("supply-row").filter({ hasText: "Seam Sealer Spray" });
	await expect(row).toContainText("None in use · 2 stored");
	// None in use: one goes into use.
	await row.getByRole("button", { name: "Start one" }).click();
	await expect(row).toContainText("1 in use · 1 stored");
	// The one in use is finished, and the last stored one takes its place.
	await row.getByRole("button", { name: "Finished" }).click();
	await expect(row).toContainText("1 in use · none stored");

	// History: bought from REI, one started, one used up.
	await page.goto("/inventory/history");
	const lines = page.getByTestId("history-line").filter({ hasText: "Seam Sealer Spray" });
	await expect(lines.filter({ hasText: "Bought 2" })).toContainText("From REI");
	await expect(lines.filter({ hasText: "Used up 1" })).toHaveCount(1);
	await expect(lines.filter({ hasText: "Started using 1" })).toHaveCount(2);
	await page.getByTestId("history-line").first().screenshot({ path: "/private/tmp/claude-501/s/391477865020/scratchpad/step3b/history-line.png" });

	// The item's own log has the same, after its moves from before it was a supply.
	const { events } = await get<{ events: { kind: string }[] }>(page, `/api/items/${entry.id}/history`);
	expect(events.map((e) => e.kind)).toEqual(expect.arrayContaining(["bought", "opened", "usedUp", "movement"]));
});
