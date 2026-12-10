import { execSync } from "node:child_process";

import { expect, test, type Page } from "@playwright/test";

import { dndDrag } from "./helpers/dnd";

// Bathroom's catalog only defines products + variants. Inventory keeps their
// state: consumables sit on the board under their place (in use, stored), Stock
// is what to buy, Laundry washes towels, and appliances are placed like anything.
// Seeded data (see prisma/seed.ts):
//   Shampoo (Consumable, Liquid) — "250 mL" variant w/ 3 stored units at Home, "100 mL Travel" w/ 0
//   Toothbrush (Appliance) — "Standard" variant, 0 units owned
//   Bath Towel (Launderable) — "Bath" variant, 1 Dirty unit

test.use({ viewport: { width: 1366, height: 2000 } });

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

// A supply row on the board, under the place that holds it.
function supply(page: Page, size: string) {
	return page.getByTestId("supply-row").filter({ hasText: "Shampoo" }).filter({ hasText: size });
}

async function placeId(page: Page, name: string) {
	const places = await get<{ id: string; name: string }[]>(page, "/api/places");
	return places.find((p) => p.name === name)!.id;
}

test("board — moving supplies, then in use and stored, finishing brings the next into use", async ({ page }) => {
	// The seeded Shampoo is stored at Home: move all three to the Dorm.
	await page.goto(`/inventory?place=${await placeId(page, "Home")}`);
	const atHome = supply(page, "250 mL");
	await expect(atHome).toContainText("None in use · 3 stored");
	await atHome.getByRole("button", { name: "More for Shampoo" }).click();
	await page.getByRole("menuitem", { name: "Move stored…" }).click();
	const dialog = page.getByRole("dialog");
	await dialog.getByRole("combobox", { name: "Place" }).click();
	await page.getByRole("option", { name: "Dorm" }).click();
	await dialog.getByRole("button", { name: "Move 3" }).click();
	await expect(dialog).not.toBeVisible();
	await expect(atHome).toHaveCount(0);

	// At the Dorm: none in use yet, three stored.
	await page.goto(`/inventory?place=${await placeId(page, "Dorm")}`);
	const full = supply(page, "250 mL");
	await expect(full).toContainText("None in use · 3 stored");

	await full.getByRole("button", { name: "Start one" }).click();
	await expect(page.getByText("2 stored left at Dorm")).toBeVisible();
	await expect(full).toContainText("1 in use · 2 stored");

	// Finished: it's used up and the next stored one comes into use by itself.
	await full.getByRole("button", { name: "Finished" }).click();
	await expect(page.getByText("Finished Shampoo · the next one is in use")).toBeVisible();
	await expect(full).toContainText("1 in use · 1 stored");

	// History logs the start and the finish.
	await page.goto("/inventory/history");
	await expect(page.getByTestId("history-line").filter({ hasText: "Started using 1 · 250 mL" }).first()).toBeVisible();
	await expect(page.getByTestId("history-line").filter({ hasText: "Used up 1 · 250 mL" })).toBeVisible();
});

test("board — the next one comes out of the place's spots", async ({ page }) => {
	const products = await get<{ id: string; name: string; variants: { id: string; label: string }[] }[]>(page, "/api/bathroom-products");
	const travel = products.find((p) => p.name === "Shampoo")!.variants.find((v) => v.label === "100 mL Travel")!;
	const dorm = await placeId(page, "Dorm");
	const storage = await post<{ id: string }>(page, "/api/places", { name: "Storage", parentId: dorm });
	await post(page, `/api/variants/${travel.id}/batches`, { quantity: 2, placeId: storage.id });

	await page.goto(`/inventory?place=${dorm}`);
	const row = supply(page, "100 mL Travel");
	await expect(row).toContainText("Storage");
	await expect(row).toContainText("None in use · 2 stored");
	await row.getByRole("button", { name: "Start one" }).click();
	await expect(row).toContainText("1 in use · 1 stored");
	await row.getByRole("button", { name: "Finished" }).click();
	await expect(row).toContainText("1 in use · none stored");
});

test("stock — by location: a supply under its room, with a plain status and Buy into its stock", async ({ page }) => {
	const products = await get<{ id: string; itemId: string; name: string; variants: { id: string; label: string }[] }[]>(page, "/api/bathroom-products");
	const shampoo = products.find((p) => p.name === "Shampoo")!;
	const dorm = await placeId(page, "Dorm");
	const bathroom = await post<{ id: string }>(page, "/api/places", { name: "Bathroom", parentId: dorm });
	const stock = await post<{ id: string }>(page, "/api/places", { name: "Toiletry Stock", parentId: dorm });
	const res = await page.request.put(`/api/items/${shampoo.itemId}/homes`, { data: { json: { homes: [{ placeId: bathroom.id, stockPlaceId: stock.id }] } } });
	expect(res.ok()).toBe(true);

	await page.goto(`/inventory/stock?at=${dorm}`);
	const column = page.locator('[data-testid="stock-location"][data-name="Dorm"]');
	const line = column.getByTestId("stock-line").filter({ hasText: "Shampoo" });
	await expect(line).toHaveAttribute("data-status", "out");
	await expect(line.getByRole("button", { name: "Buy Shampoo" })).toHaveAccessibleDescription("None left");
	await page.screenshot({ path: "/private/tmp/claude-501/s/391477865020/scratchpad/stock-out.png", fullPage: true });

	// Buying puts them in its stock and, with none in use, starts one in the bathroom.
	await line.getByRole("button", { name: "Buy Shampoo" }).click();
	const sizes = page.getByTestId("buy-size");
	if (await sizes.isVisible()) await sizes.getByRole("button", { name: /250 mL/ }).click();
	const dialog = page.getByRole("dialog");
	await expect(dialog.getByRole("combobox", { name: "Place" })).toContainText("Toiletry Stock");
	await dialog.getByRole("button", { name: "3", exact: true }).click();
	await expect(dialog.getByText("Start one now at Bathroom")).toBeVisible();
	// Where it came from, unfolded only when wanted.
	await dialog.getByRole("button", { name: "Order details" }).click();
	await dialog.getByRole("combobox", { name: "Store" }).fill("Target");
	await expect(dialog.getByText("A new store: “Target”")).toBeVisible();
	await dialog.getByRole("textbox", { name: "Order #" }).fill("T-100");
	await dialog.getByRole("textbox", { name: "Price paid each" }).fill("5.99");
	await dialog.getByRole("textbox", { name: "Original price each" }).fill("7.99");
	await dialog.getByRole("button", { name: "Add 3" }).click();
	await expect(dialog).not.toBeVisible();
	const orders = await get<
		{ retailer: string; orderNumber: string | null; lines: { quantity: number; unitPriceCents: number | null; listPriceCents: number | null }[] }[]
	>(page, "/api/orders");
	const order = orders.find((o) => o.retailer === "Target" && o.orderNumber === "T-100");
	expect(order?.lines).toEqual([expect.objectContaining({ quantity: 3, unitPriceCents: 599, listPriceCents: 799 })]);

	// Buying again, the store is suggested and its order can be picked to add to.
	await line.getByRole("button", { name: "Buy Shampoo" }).click();
	if (await sizes.isVisible()) await sizes.getByRole("button", { name: /250 mL/ }).click();
	await dialog.getByRole("button", { name: "Order details" }).click();
	await dialog.getByRole("combobox", { name: "Store" }).fill("tar");
	await dialog.getByRole("option", { name: /Target/ }).click();
	// Its orders are in the order browser, opened on the store typed.
	await dialog.getByRole("button", { name: "Add to an order…" }).click();
	const browser = page.getByTestId("order-browser");
	await browser.getByRole("option", { name: /#T-100/ }).click();
	await expect(browser).not.toBeVisible();
	await expect(dialog.getByRole("textbox", { name: "Order #" })).toHaveValue("T-100");
	await expect(dialog.getByTestId("order-choice")).toContainText("1 item already in it");
	await dialog.getByRole("button", { name: /^Add 1/ }).click();
	await expect(dialog).not.toBeVisible();
	const again = await get<{ retailer: string; orderNumber: string | null; lines: unknown[] }[]>(page, "/api/orders");
	expect(again.find((o) => o.orderNumber === "T-100")?.lines).toHaveLength(2);

	// It moves onto the shelf, its units drawn and said.
	await expect(line).toHaveAttribute("data-status", "stocked");
	await expect(line.getByRole("button", { name: "Buy Shampoo" })).toHaveAccessibleDescription("1 in use, 3 spare");
	await expect(line.getByRole("button", { name: "Buy Shampoo" })).toHaveAttribute("title", /spares in Toiletry Stock/);
	await page.screenshot({ path: "/private/tmp/claude-501/s/391477865020/scratchpad/stock-stocked.png", fullPage: true });
});

test("board — a refill pouch refills the bottle in use and keeps it in use", async ({ page }) => {
	// The three seeded Shampoo bottles and two refill pouches at Home.
	const products = await get<{ id: string; name: string; variants: { id: string; label: string }[] }[]>(page, "/api/bathroom-products");
	const shampoo = products.find((p) => p.name === "Shampoo")!;
	const home = await placeId(page, "Home");
	const pouch = await post<{ id: string }>(page, `/api/bathroom-products/${shampoo.id}/variants`, { label: "Refill pouch", capacityMl: 500, isRefill: true });
	await post(page, `/api/variants/${pouch.id}/batches`, { quantity: 2, placeId: home });

	await page.goto(`/inventory?place=${home}`);
	const row = supply(page, "250 mL");
	await expect(row).toContainText("None in use · 3 stored · 2 refills");

	// Nothing in use yet, so there's nothing to refill.
	await expect(row.getByRole("button", { name: "Refill" })).toHaveCount(0);
	await row.getByRole("button", { name: "Start one" }).click();

	// Refill leads, with Finished beside it; refilling uses a pouch, not a bottle.
	await row.getByRole("button", { name: "Refill" }).click();
	await expect(page.getByText("Refilled Shampoo")).toBeVisible();
	await expect(row).toContainText("1 in use · 2 stored · 1 refill");
	await expect(row.getByRole("button", { name: "Finished" })).toBeVisible();

	await page.goto("/inventory/history");
	await expect(page.getByTestId("history-line").filter({ hasText: "Refilled from a refill pouch · 500 mL" })).toBeVisible();
});

test("laundry — wash then mark dirty cycles the towel", async ({ page }) => {
	await page.goto("/inventory/laundry");

	const wash = page.getByRole("button", { name: "Wash" });
	const markDirty = page.getByRole("button", { name: "Mark dirty" });

	// Seeded Bath Towel: one Dirty unit → washable, nothing to dirty yet.
	await expect(wash).toBeEnabled();
	await expect(markDirty).toBeDisabled();

	await wash.click(); // dirty → clean
	await expect(markDirty).toBeEnabled();
	await expect(wash).toBeDisabled();

	await markDirty.click(); // clean → dirty
	await expect(wash).toBeEnabled();
});

test("laundry — mark multiple units dirty at once", async ({ page }) => {
	await page.goto("/inventory/laundry");

	const markDirty = page.getByRole("button", { name: "Mark dirty" });
	const howMany = page.getByLabel("How many to mark dirty");

	// Buy two clean towels; the place starts where the towel already is.
	await page.getByRole("button", { name: "Buy", exact: true }).click();
	const dialog = page.getByRole("dialog");
	await dialog.getByRole("button", { name: "2", exact: true }).click();
	await dialog.getByRole("button", { name: /Add 2 to stock/ }).click();
	await expect(dialog).not.toBeVisible();
	await expect(howMany).toHaveAttribute("max", "2");

	// Mark both dirty in a single action → nothing clean left to dirty.
	await howMany.fill("2");
	await markDirty.click();
	await expect(markDirty).toBeDisabled();
});

test("laundry — Remove drops one on-hand towel", async ({ page }) => {
	await page.goto("/inventory/laundry");
	const remove = page.getByRole("button", { name: "Remove one" });
	await expect(remove).toBeEnabled();

	// The one seeded towel goes, and with none left Remove disables.
	await remove.click();
	await expect(remove).toBeDisabled();
});

test("catalog is add-only and the dialog adapts to the chosen nature", async ({ page }) => {
	await page.goto("/bathroom");

	// The Catalog tab defines products — it must NOT show stock steppers/actions.
	await expect(page.getByTestId("bathroom-product-card").first()).toBeVisible();
	await expect(page.getByRole("button", { name: /Use one/ })).toHaveCount(0);
	await expect(page.getByRole("button", { name: "Check out" })).toHaveCount(0);

	// The editor holds no stock counts; it links to the Board, ringed where it's kept.
	await page.getByTestId("bathroom-product-card").filter({ hasText: "Shampoo" }).first().click();
	await expect(page.getByRole("dialog")).not.toContainText("stored");
	await expect(page.getByRole("dialog").getByRole("link", { name: "Inventory › Board" })).toHaveAttribute("href", /^\/inventory\?place=[^&]+&item=[^&]+$/);
	await page.keyboard.press("Escape");

	await page.getByRole("button", { name: "Add product" }).first().click();
	const dialog = page.getByRole("dialog");
	await expect(dialog).toBeVisible();

	// Consumable: both the liquid Form field and the per-variant Volume input appear.
	// ("Size" exact = the volume input; "e.g. Travel size" is the label input.)
	await dialog.getByRole("radio", { name: "Consumable" }).click();
	await expect(dialog.getByText("Form", { exact: true })).toBeVisible();
	await expect(dialog.getByPlaceholder("Size", { exact: true }).first()).toBeVisible();

	// Switch the kind to Appliance → Form + Volume both disappear.
	await dialog.getByRole("radio", { name: "Appliance" }).click();
	await expect(dialog.getByLabel("Form")).toHaveCount(0);
	await expect(dialog.getByPlaceholder("Size", { exact: true })).toHaveCount(0);
});

test("board — a drop with more than one kind of unit asks which ones move", async ({ page }) => {
	const products = await get<{ id: string; name: string; variants: { id: string; label: string }[] }[]>(page, "/api/bathroom-products");
	const shampoo = products.find((p) => p.name === "Shampoo")!;
	const home = await placeId(page, "Home");
	const bathroom = await post<{ id: string }>(page, "/api/places", { name: "Bathroom", parentId: home });
	const pouch = await post<{ id: string }>(page, `/api/bathroom-products/${shampoo.id}/variants`, { label: "Refill pouch", capacityMl: 500, isRefill: true });
	await post(page, `/api/variants/${pouch.id}/batches`, { quantity: 2, placeId: home });

	await page.goto(`/inventory?place=${home}`);
	const row = supply(page, "250 mL");
	await row.getByRole("button", { name: "Start one" }).click();
	await expect(row).toContainText("1 in use · 2 stored · 2 refills");
	const node = (name: string) => page.getByRole("navigation", { name: "Places" }).locator(`[data-testid="place-node"][data-name="${name}"]`).first();

	// Into a spot of the same place: everything comes along, the one in use too.
	await dndDrag(page, row.getByText("Shampoo").first(), node("Bathroom"));
	const dialog = page.getByTestId("move-supplies");
	await expect(dialog.getByRole("checkbox")).toHaveCount(3);
	for (const box of await dialog.getByRole("checkbox").all()) await expect(box).toBeChecked();
	await dialog.getByRole("button", { name: "Move 5" }).click();
	await expect(dialog).not.toBeVisible();
	await page.goto(`/inventory?place=${bathroom.id}`);
	await expect(supply(page, "250 mL")).toContainText("1 in use · 2 stored · 2 refills");

	// To another place: a restock, so the one in use stays unless ticked.
	await dndDrag(page, supply(page, "250 mL").getByText("Shampoo").first(), node("Dorm"));
	await expect(dialog.getByText("Stays where it's used unless ticked")).toBeVisible();
	await dialog.getByLabel("How many stored").fill("1");
	await dialog.getByRole("button", { name: "Move 3" }).click();
	await expect(dialog).not.toBeVisible();
	await expect(supply(page, "250 mL")).toContainText("1 in use · 1 stored");
	await page.goto(`/inventory?place=${await placeId(page, "Dorm")}`);
	await expect(supply(page, "250 mL")).toContainText("None in use · 1 stored · 2 refills");
});

test("board — supplies select alongside things and move together", async ({ page }) => {
	const home = await placeId(page, "Home");
	await page.goto(`/inventory?place=${home}`);
	await page.getByRole("button", { name: "Select all" }).last().click();
	await expect(page.getByTestId("bulk-bar")).toContainText("selected");
	await page.getByTestId("bulk-bar").getByRole("button", { name: "Move" }).click();
	await page.getByRole("radio", { name: /Dorm/ }).click();
	await page.getByTestId("bulk-move").getByRole("button", { name: "Move to Dorm" }).click();
	// Only stored Shampoo here, so nothing to ask: it just moves.
	await expect(page.getByTestId("move-supplies")).toHaveCount(0);
	await expect(page.getByText(/Moved .* to Dorm/)).toBeVisible();
	await page.goto(`/inventory?place=${await placeId(page, "Dorm")}`);
	await expect(supply(page, "250 mL")).toContainText("None in use · 3 stored");
});

test("board — a place restocks from where its spares are kept", async ({ page }) => {
	const products = await get<{ id: string; name: string; variants: { id: string; label: string }[] }[]>(page, "/api/bathroom-products");
	const bottle = products.find((p) => p.name === "Shampoo")!.variants.find((v) => v.label === "250 mL")!;
	const home = await placeId(page, "Home");
	const bathroom = await post<{ id: string }>(page, "/api/places", { name: "Bathroom", parentId: home });
	const cabinet = await post<{ id: string }>(page, "/api/places", { name: "Cabinet", parentId: null });
	// The three seeded bottles go to the cabinet, and one comes out into use in the bathroom.
	await post(page, `/api/variants/${bottle.id}/move`, { fromPlaceId: home, toPlaceId: cabinet.id, count: 3 });
	await post(page, `/api/variants/${bottle.id}/open`, { placeId: bathroom.id, fromPlaceId: cabinet.id });

	await page.goto(`/inventory?place=${bathroom.id}`);
	const node = page.getByRole("navigation", { name: "Places" }).locator('[data-testid="place-node"][data-name="Bathroom"]').first();
	await node.hover();
	await page.getByRole("button", { name: "Bathroom actions" }).click();
	await page.getByRole("menuitem", { name: "Restocks from…" }).click();
	const dialog = page.getByTestId("restock-from");
	await dialog.getByRole("combobox", { name: "Restocks from" }).click();
	await page.getByRole("option", { name: "Cabinet" }).click();
	await dialog.getByRole("button", { name: "Save" }).click();
	await expect(page.getByText("Bathroom restocks from Cabinet")).toBeVisible();
	await expect(page.locator("header p", { hasText: "restocks from Cabinet" })).toBeVisible();

	const row = supply(page, "250 mL");
	await expect(row).toContainText("1 in use · 2 spare in Cabinet");
	await row.getByRole("button", { name: "Finished" }).click();
	await expect(page.getByText("Finished Shampoo · the next one came from Cabinet")).toBeVisible();
	await expect(row).toContainText("1 in use · 1 spare in Cabinet");
});

test("board — a supply's home: spares wait in its stock, start one brings one home, buy defaults there", async ({ page }) => {
	const products = await get<{ id: string; itemId: string; name: string; variants: { id: string; label: string }[] }[]>(page, "/api/bathroom-products");
	const shampoo = products.find((p) => p.name === "Shampoo")!;
	const bottle = shampoo.variants.find((v) => v.label === "250 mL")!;
	const home = await placeId(page, "Home");
	const bathroom = await post<{ id: string }>(page, "/api/places", { name: "Bathroom", parentId: home });
	const underBed = await post<{ id: string }>(page, "/api/places", { name: "Under bed", parentId: home });
	await post(page, `/api/variants/${bottle.id}/move`, { fromPlaceId: home, toPlaceId: underBed.id, count: 3 });
	const pouch = await post<{ id: string }>(page, `/api/bathroom-products/${shampoo.id}/variants`, { label: "Refill pouch", capacityMl: 500, isRefill: true });
	await post(page, `/api/variants/${pouch.id}/batches`, { quantity: 2, placeId: underBed.id });

	// Set where it's used from the row's menu: Home's bathroom, spares under the bed.
	await page.goto(`/inventory?place=${underBed.id}`);
	const stocked = supply(page, "250 mL");
	await stocked.getByRole("button", { name: "More for Shampoo" }).click();
	await page.getByRole("menuitem", { name: "Where it's used…" }).click();
	const homes = page.getByTestId("supply-homes");
	await homes.getByRole("combobox", { name: "Used in Home" }).click();
	await page.getByRole("option", { name: "Bathroom" }).click();
	await homes.getByRole("checkbox", { name: "Spares kept elsewhere in Home" }).click();
	await homes.getByRole("combobox", { name: "Place" }).click();
	await page.getByRole("option", { name: "Under bed" }).click();
	await homes.getByRole("button", { name: "Save" }).click();
	await expect(homes).not.toBeVisible();
	await expect(stocked).toContainText("for Home › Bathroom");

	// The bathroom has its row though nothing's there, and starting one brings one from under the bed.
	await page.goto(`/inventory?place=${bathroom.id}`);
	const row = supply(page, "250 mL");
	await expect(row).toContainText("None in use · 3 spare in Home › Under bed");
	await row.getByRole("button", { name: "Start one" }).click();
	await expect(row).toContainText("1 in use · 2 spare in Home › Under bed · 2 refills in Home › Under bed");

	// Buying asks which one, then puts them under the bed.
	await row.getByRole("button", { name: "More for Shampoo" }).click();
	await page.getByRole("menuitem", { name: /^Buy more/ }).click();
	await page
		.getByTestId("buy-size")
		.getByRole("button", { name: /Refill pouch/ })
		.click();
	const dialog = page.getByRole("dialog");
	await expect(dialog.getByRole("combobox", { name: "Place" })).toContainText("Home › Under bed");
	await dialog.getByRole("button", { name: "Add 1 to stock" }).click();
	await expect(row).toContainText("3 refills in Home › Under bed");

	// Finishing brings the next from under the bed, too.
	await row.getByRole("button", { name: "Finished" }).click();
	await expect(page.getByText("Finished Shampoo · the next one came from Home › Under bed")).toBeVisible();
	await expect(row).toContainText("1 in use · 1 spare in Home › Under bed");
});

test("board — with none in use at its home, buying can start one there", async ({ page }) => {
	const products = await get<{ id: string; itemId: string; name: string; variants: { id: string; label: string }[] }[]>(page, "/api/bathroom-products");
	const shampoo = products.find((p) => p.name === "Shampoo")!;
	const dorm = await placeId(page, "Dorm");
	const bathroom = await post<{ id: string }>(page, "/api/places", { name: "Bathroom", parentId: dorm });
	const res = await page.request.put(`/api/items/${shampoo.itemId}/homes`, { data: { json: { homes: [{ placeId: bathroom.id, stockPlaceId: null }] } } });
	expect(res.ok()).toBe(true);

	await page.goto(`/inventory?place=${bathroom.id}`);
	const row = supply(page, "250 mL");
	await expect(row).toContainText("None left");
	await row.getByRole("button", { name: "Restock" }).click();
	await page
		.getByTestId("buy-size")
		.getByRole("button", { name: /250 mL/ })
		.click();
	const dialog = page.getByRole("dialog");
	await dialog.getByRole("button", { name: "2", exact: true }).click();
	await expect(dialog.getByText("Start one now at Dorm › Bathroom")).toBeVisible();
	await dialog.getByRole("button", { name: "Add 2" }).click();
	await expect(row).toContainText("1 in use · 1 stored");
});

test("board — where it's used shows the stock a home inherits from its room", async ({ page }) => {
	const dorm = await placeId(page, "Dorm");
	const bathroom = await post<{ id: string }>(page, "/api/places", { name: "Bathroom", parentId: dorm });
	const stock = await post<{ id: string }>(page, "/api/places", { name: "Toiletry Stock", parentId: dorm });
	// Set on the Dorm itself, so its bathroom inherits it.
	const res = await page.request.patch(`/api/places/${dorm}`, { data: { json: { restockFromId: stock.id } } });
	expect(res.ok()).toBe(true);

	await page.goto(`/inventory?place=${await placeId(page, "Home")}`);
	await supply(page, "250 mL").getByRole("button", { name: "More for Shampoo" }).click();
	await page.getByRole("menuitem", { name: "Where it's used…" }).click();
	const homes = page.getByTestId("supply-homes");
	await homes.getByRole("combobox", { name: "Used in Dorm" }).click();
	await page.getByRole("option", { name: "Bathroom" }).click();
	await expect(homes.getByTestId("spares-line")).toHaveText("Spares wait in Dorm › Toiletry Stock, where Dorm restocks from.");
	await expect(homes.getByText("Keep its spares somewhere else")).toBeVisible();
	await expect(homes.getByRole("checkbox", { name: "Spares kept elsewhere in Dorm" })).not.toBeChecked();
});

test("orders — a supply's line takes a list price and a new count, sealed ones only", async ({ page }) => {
	const products = await get<{ id: string; name: string; variants: { id: string; label: string }[] }[]>(page, "/api/bathroom-products");
	const bottle = products.find((p) => p.name === "Shampoo")!.variants.find((v) => v.label === "250 mL")!;
	const home = await placeId(page, "Home");
	const batch = await post<{ id: string }>(page, `/api/variants/${bottle.id}/batches`, {
		quantity: 2,
		placeId: home,
		retailer: "Target",
		orderNumber: "R-1",
		unitPriceCents: 1259,
	});
	const edit = (input: object) => page.request.patch(`/api/orders/lines/bathroom/${batch.id}`, { data: { json: input } });
	const units = async () =>
		(await get<{ variants: { id: string; stock: { inStock: number; open: number } }[] }[]>(page, "/api/bathroom-products"))
			.flatMap((p) => p.variants)
			.find((v) => v.id === bottle.id)!.stock;

	const before = await units();
	expect((await edit({ quantity: 3, unitPriceCents: 1259, listPriceCents: 1799 })).ok()).toBe(true);
	expect((await units()).inStock).toBe(before.inStock + 1);

	// Fewer takes sealed ones off.
	expect((await edit({ quantity: 1, unitPriceCents: 1259, listPriceCents: 1799 })).ok()).toBe(true);
	expect((await units()).inStock).toBe(before.inStock - 1);

	const orders = await get<{ lines: { id: string; quantity: number; listPriceCents: number | null }[] }[]>(page, "/api/orders");
	const line = orders.flatMap((o) => o.lines).find((l) => l.id === batch.id)!;
	expect(line).toMatchObject({ quantity: 1, listPriceCents: 1799 });
});
