import { execSync } from "node:child_process";

import { expect, test, type Page } from "@playwright/test";

import { dndDrag } from "./helpers/dnd";

// Travel bottles: a Bottle container carries its capacity, style and what it
// holds; on a trip a liquid can be decanted into one, the TSA panel counts the
// bottle and offers a one-tap decant, and checking out moves the bottle.
test.use({ viewport: { width: 1366, height: 2200 } });

test.beforeEach(async ({ page }) => {
	execSync("npx tsx e2e/reset-and-seed.ts", { stdio: "ignore" });
	await page.emulateMedia({ reducedMotion: "reduce" });
});

async function tripHref(page: Page): Promise<string> {
	await page.goto("/trips");
	const href = await page.locator('a:has-text("Open")').first().getAttribute("href");
	if (!href) throw new Error("no seeded trip");
	return href;
}

async function pickOption(page: Page, name: string) {
	const option = page.getByRole("option", { name, exact: true });
	await option.waitFor();
	await option.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
	await option.click();
}

/** Pack the seeded 250 mL Shampoo straight into the Carry-on (containerless → suitcase). */
async function packShampooInCarryOn(page: Page, href: string) {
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
}

test("a container can be a travel bottle, with its capacity, style and what it holds", async ({ page }) => {
	await page.goto("/gear/containers");
	await page.waitForLoadState("networkidle").catch(() => {});
	await page.getByRole("button", { name: "Add container" }).first().click();
	const dialog = page.getByRole("dialog");

	await expect(dialog.getByTestId("bottle-fields")).toHaveCount(0);
	await dialog.getByRole("textbox", { name: "Name", exact: true }).fill("Mister");
	await dialog.getByRole("combobox").filter({ hasText: "What goes in it" }).click();
	await pickOption(page, "Bottle");
	await expect(dialog.getByTestId("bottle-fields")).toBeVisible();
	await dialog.getByLabel("Capacity (mL)").fill("30");
	await dialog.getByRole("combobox", { name: "Style" }).click();
	await pickOption(page, "Spray");
	await dialog.getByRole("combobox", { name: "Holds" }).click();
	await pickOption(page, "Liquids only");
	await dialog.getByRole("button", { name: "Add", exact: true }).click();
	await expect(dialog).not.toBeVisible();

	const card = page.locator('[data-testid="container-card"][data-name="Mister"]');
	await expect(card).toContainText("30 mL spray bottle");

	// Reopened, it remembers; a bottle that turns into a pouch drops its size.
	await card.click();
	const edit = page.getByRole("dialog");
	await expect(edit.getByLabel("Capacity (mL)")).toHaveValue("30");
	await expect(edit.getByRole("combobox", { name: "Style" })).toContainText("Spray");
});

test("a liquid on a trip is decanted into a bottle from its tile", async ({ page }) => {
	const href = await tripHref(page);
	await page.goto(`${href}/essentials`);
	await page.waitForLoadState("networkidle").catch(() => {});

	const tile = page.getByTestId("essential-tile").filter({ hasText: "Shampoo" });
	await tile.hover();
	await tile.getByRole("button", { name: "Decant Shampoo" }).click();
	const picker = page.getByTestId("decant-picker");
	await expect(picker).toBeVisible();
	await picker.getByRole("radio", { name: /Travel Bottle/ }).click();

	// Overfilling warns; a fill that fits doesn't.
	const fill = picker.getByLabel("Fill (mL)");
	await expect(fill).toHaveValue("89");
	await fill.fill("120");
	await expect(picker.getByRole("alert")).toContainText("More than the bottle holds");
	await fill.fill("60");
	await expect(picker.getByRole("alert")).toHaveCount(0);
	await picker.getByRole("button", { name: "Decant", exact: true }).click();
	await expect(picker).not.toBeVisible();

	await expect(page.getByTestId("essential-tile").filter({ hasText: "Shampoo" })).toContainText("in 89 mL bottle");
	await page.reload();
	await expect(page.getByTestId("essential-tile").filter({ hasText: "Shampoo" })).toContainText("in 89 mL bottle");
});

test("an over-limit carry-on liquid is decanted in one tap, and checking out takes the bottle", async ({ page }) => {
	const href = await tripHref(page);
	await packShampooInCarryOn(page, href);

	// The 250 mL Shampoo is over; the panel offers the free 89 mL bottle.
	await page.goto(`${href}/essentials`);
	await page.waitForLoadState("networkidle").catch(() => {});
	const panel = page.getByTestId("liquids-compliance");
	await expect(panel).toHaveAttribute("data-status", "over");
	const fix = panel.getByTestId("decant-fix");
	await expect(fix).toHaveText("Decant into Travel Bottle");
	await fix.click();

	// The bottle is what goes through security now: compliant.
	await expect(panel).toHaveAttribute("data-status", "compliant");
	await expect(panel.getByTestId("decanted-liquid")).toContainText("in Travel Bottle");
	await expect(page.getByTestId("essential-tile").filter({ hasText: "Shampoo" })).toContainText("in 89 mL bottle");

	// Packing it checks out the bottle, not a unit of the Shampoo.
	await page.goto(`${href}/luggage`);
	await page.waitForLoadState("networkidle").catch(() => {});
	const pack = page.getByRole("radiogroup", { name: "Trip mode" }).getByRole("radio", { name: "Pack" });
	await pack.click();
	await expect(pack).toHaveAttribute("aria-checked", "true");
	// The pill moves at once; wait for the save itself before leaving the page.
	await expect(page.getByRole("radiogroup", { name: "Trip mode" })).not.toHaveAttribute("aria-busy", "true");
	await page.waitForLoadState("networkidle").catch(() => {});
	await page.goto(`${href}/luggage`);
	await page.waitForLoadState("networkidle").catch(() => {});
	const row = page.getByTestId("luggage-direct-pack-item").filter({ hasText: "Shampoo" });
	await expect(row).toContainText("in 89 mL bottle");
	await row.getByRole("checkbox").click();
	const dialog = page.getByRole("dialog");
	await expect(dialog).toContainText("Check out the bottle");
	await dialog.getByRole("button", { name: "Check out" }).click();
	await expect(dialog).not.toBeVisible();
	await expect(row.getByText("Checked out")).toBeVisible();

	// Places: the bottle is out with the trip, filled with the Shampoo.
	await page.goto("/inventory/history");
	const bottle = page.getByTestId("history-line").filter({ hasText: "Travel Bottle" }).first();
	await expect(bottle).toContainText("Checked out to");
	await expect(bottle).toContainText("Filled 89 mL of Shampoo for");
	// The Shampoo itself never left: nothing of it was checked out.
	await expect(page.getByTestId("history-line").filter({ hasText: "Checked out" }).filter({ hasText: "Shampoo ·" })).toHaveCount(0);

	// Checking it back in brings the bottle home.
	await page.goto(`${href}/luggage`);
	await page.waitForLoadState("networkidle").catch(() => {});
	await page.getByTestId("luggage-direct-pack-item").filter({ hasText: "Shampoo" }).getByText("Checked out").click();
	await expect(page.getByTestId("luggage-direct-pack-item").filter({ hasText: "Shampoo" }).getByText("Checked out")).toHaveCount(0);
	await page.goto("/inventory/history");
	await expect(page.getByTestId("history-line").filter({ hasText: "Travel Bottle" }).first()).toContainText("Checked in");
});

test("a set of travel bottles keeps the order it came from, in Orders and on the bottle", async ({ page }) => {
	const post = async <T>(path: string, body: unknown): Promise<T> => {
		const res = await page.request.post(path, { data: { json: body } });
		expect(res.ok()).toBe(true);
		return (await res.json()).json;
	};
	const get = async <T>(path: string): Promise<T> => (await (await page.request.get(path)).json()).json;

	const bottle = await post<{ id: string }>("/api/containers", {
		name: "Squeeze Bottle 90 mL",
		brand: "Gemice",
		type: "Bottle",
		capacityMl: 90,
		style: "Squeeze",
		holds: "Cream",
		quantity: 2,
	});
	// No order yet: Gaps lists it under Containers.
	const gapIds = async () => (await get<{ containers: { id: string }[] }>("/api/orders/gaps")).containers.map((c) => c.id);
	expect(await gapIds()).toContain(bottle.id);

	await post("/api/orders/lines", {
		app: "containers",
		itemId: bottle.id,
		retailer: "Amazon",
		orderNumber: "114-0000000-0000001",
		quantity: 1,
		unitPriceCents: 1399,
	});
	const orders = await get<{ orderNumber: string | null; lines: { app: string; item: { id: string } }[] }[]>("/api/orders");
	expect(orders.find((o) => o.orderNumber === "114-0000000-0000001")?.lines).toEqual([
		expect.objectContaining({ app: "containers", item: expect.objectContaining({ id: bottle.id }) }),
	]);
	expect(await gapIds()).not.toContain(bottle.id);

	// The bottle's editor lists it, linked to the order, which names the line's app
	// and opens the bottle.
	await page.goto(`/gear/containers?item=${bottle.id}`);
	const orderList = page.getByRole("dialog").getByTestId("item-orders");
	await expect(orderList).toContainText("Amazon");
	await expect(orderList).toContainText("$13.99");
	await orderList.getByRole("link", { name: /Amazon order/ }).click();
	await expect(page).toHaveURL(/\/orders\?order=/);
	await expect(page.getByRole("dialog").getByRole("link", { name: /Squeeze Bottle 90 mL, open in Containers/ })).toBeVisible();
});
