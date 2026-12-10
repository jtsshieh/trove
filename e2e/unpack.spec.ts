import { execSync } from "node:child_process";
import { mkdirSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

/**
 * Unpacking a trip: everything still out with it (checked out to it in
 * Inventory, or a supply's unit checked out for it) comes home in one go, each
 * to where it came from, with what's attached riding along. The review sheet
 * takes exceptions first: put somewhere else, used up, left behind.
 */

test.use({ viewport: { width: 1366, height: 1200 } });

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

interface Entry {
	id: string;
	electronic: { name: string } | null;
	holdings: { id: string; placeId: string; quantity: number; state: string; outTo: string | null }[];
	unsorted: number;
	attachedToId?: string | null;
}
interface Board {
	places: { id: string; name: string }[];
	entries: Entry[];
	attached: Entry[];
}

// The API speaks superjson both ways.
async function post<T>(page: Page, path: string, body: unknown): Promise<T> {
	const res = await page.request.post(path, { data: { json: body } });
	expect(res.ok(), `${path}: ${await res.text()}`).toBe(true);
	return (await res.json()).json as T;
}
const get = async <T>(page: Page, path: string) => (await (await page.request.get(path)).json()).json as T;
const board = (page: Page) => get<Board>(page, "/api/places/board");
const electronic = (b: Board, name: string) => [...b.entries, ...b.attached].find((e) => e.electronic?.name === name)!;
const placeId = (b: Board, name: string) => b.places.find((p) => p.name === name)!.id;

async function checkOut(page: Page, name: string, outTo: string) {
	const entry = electronic(await board(page), name);
	await post(page, "/api/places/transitions", { action: "checkOut", itemId: entry.id, holdingId: entry.holdings[0].id, quantity: 1, outTo });
}

test("unpack checks everything back in, attached parts with their host, exceptions as set", async ({ page }) => {
	await page.goto("/trips");
	const href = (await page.locator('a:has-text("Open")').first().getAttribute("href"))!;
	const tripId = href.split("/").at(-1)!;

	// A case on the iPad, then the iPad and its charger out with the trip.
	await post(page, "/api/electronics", { name: "ESR Case", kind: "Accessory" });
	let b = await board(page);
	const caseEntry = electronic(b, "ESR Case");
	await post(page, "/api/places/transitions", { action: "move", itemId: caseEntry.id, holdingId: null, quantity: 1, toPlaceId: placeId(b, "Home") });
	await post(page, "/api/items/attach", { itemIds: [caseEntry.id], hostId: electronic(b, "iPad").id });
	await checkOut(page, "iPad", "Test Trip");
	await checkOut(page, "Phone Charger", "Test Trip");

	// A unit of the Shampoo checked out for the trip too.
	const essentials = await get<{
		board: { essentialProvisions: { id: string; kind: string; variant: { item: { bathroomProduct: { name: string } | null } } | null }[] };
	}>(page, `/api/trips/${tripId}/essential-board`);
	const shampoo = essentials.board.essentialProvisions.find((p) => p.variant?.item.bathroomProduct?.name === "Shampoo")!;
	await post(page, `/api/essential-provisions/${shampoo.id}/check-out`, {});

	await page.goto(href);
	const card = page.getByTestId("unpack-card");
	await expect(card).toContainText("3 things out with this trip");
	await card.getByRole("button", { name: "Unpack" }).click();
	const sheet = page.getByTestId("unpack-sheet");
	await expect(sheet.getByTestId("unpack-line")).toHaveCount(3);
	// The case isn't a line of its own: it comes home on the iPad.
	await expect(sheet.getByTestId("unpack-line").filter({ hasText: "iPad" })).toContainText("with ESR Case");

	// The charger goes to the Dorm instead; the Shampoo was used up.
	const charger = sheet.getByTestId("unpack-line").filter({ hasText: "Phone Charger" });
	await charger.getByRole("combobox", { name: /What happened to/ }).click();
	await page.getByRole("option", { name: "Somewhere else" }).click();
	await charger.getByRole("combobox", { name: "Place" }).click();
	await page.getByRole("option", { name: "Dorm" }).click();
	const wash = sheet.getByTestId("unpack-line").filter({ hasText: "Shampoo" });
	await wash.getByRole("combobox", { name: /What happened to/ }).click();
	await page.getByRole("option", { name: "Used up" }).click();
	await shot(page, "unpack-review");
	await sheet.getByTestId("unpack-confirm").click();
	await expect(sheet).not.toBeVisible();
	await expect(card).toHaveCount(0);

	// The iPad is home with its case; the charger is at the Dorm; nothing is out.
	b = await board(page);
	const ipad = electronic(b, "iPad");
	expect(ipad.holdings.map((h) => [h.placeId, h.state])).toEqual([[placeId(b, "Home"), "Stored"]]);
	expect(electronic(b, "ESR Case").attachedToId).toBe(ipad.id);
	expect(electronic(b, "Phone Charger").holdings.map((h) => [h.placeId, h.state])).toEqual([[placeId(b, "Dorm"), "Stored"]]);
	await expect.poll(async () => (await get<{ holdings: unknown[]; units: unknown[] }>(page, `/api/trips/${tripId}/unpack`)).units.length).toBe(0);

	// History says it once per item: the iPad came back from the trip, carrying its case.
	await page.goto("/inventory/history");
	const line = page.getByTestId("history-line").filter({ hasText: "iPad" }).first();
	await expect(line).toContainText("Checked in");
	await expect(line).toContainText("ESR Case");
});

test("a phone-sized review sheet", async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 812 });
	await page.goto("/trips");
	const href = (await page.locator('a:has-text("Open")').first().getAttribute("href"))!;
	await checkOut(page, "iPad", "Test Trip");
	await page.goto(href);
	await page.getByTestId("unpack-card").getByRole("button", { name: "Unpack" }).click();
	await expect(page.getByTestId("unpack-sheet").getByTestId("unpack-line")).toHaveCount(1);
	await shot(page, "unpack-review-375");
});
