import { execSync } from "node:child_process";
import { mkdirSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { dndDrag } from "./helpers/dnd";

/**
 * A trip packs things the way they belong together. An attached part (a case
 * on the iPad) rides with its host: the trip doesn't offer it on its own, and
 * the host's tile and packing row say what's on it. Packing one of a set (the
 * iPad and its charger) offers to bring the rest.
 */

test.use({ viewport: { width: 1366, height: 2000 } });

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
	holdings: { id: string }[];
}
interface Board {
	places: { id: string; name: string }[];
	entries: Entry[];
	attached: Entry[];
}
interface Option {
	kind: string;
	itemId: string;
	name: string;
}

async function post<T>(page: Page, path: string, body: unknown): Promise<T> {
	const res = await page.request.post(path, { data: { json: body } });
	expect(res.ok(), `${path}: ${await res.text()}`).toBe(true);
	return (await res.json()).json as T;
}
const get = async <T>(page: Page, path: string) => (await (await page.request.get(path)).json()).json as T;

async function switchTripMode(page: Page, mode: "Provision" | "Pack") {
	const step = page.getByRole("radiogroup", { name: "Trip mode" }).getByRole("radio", { name: mode });
	await step.click();
	await expect(step).toHaveAttribute("aria-checked", "true");
	await expect(page.getByRole("radiogroup", { name: "Trip mode" })).not.toHaveAttribute("aria-busy", "true");
	await page.waitForLoadState("networkidle").catch(() => {});
}

test("an attached case rides with its host, and packing one of a set offers the rest", async ({ page }) => {
	await page.goto("/trips");
	const href = (await page.locator('a:has-text("Open")').first().getAttribute("href"))!;
	const tripId = href.split("/").at(-1)!;

	// An ESR Case on the iPad.
	await post(page, "/api/electronics", { name: "ESR Case", kind: "Accessory" });
	const b = await get<Board>(page, "/api/places/board");
	const find = (name: string) => [...b.entries, ...b.attached].find((e) => e.electronic?.name === name)!;
	await post(page, "/api/places/transitions", { action: "move", itemId: find("ESR Case").id, holdingId: null, quantity: 1, toPlaceId: b.places[0].id });
	await post(page, "/api/items/attach", { itemIds: [find("ESR Case").id], hostId: find("iPad").id });

	// The iPad goes on the trip.
	const data = await get<{ catalog: { electronic: Option[] } }>(page, `/api/trips/${tripId}/essential-board`);
	const ipad = data.catalog.electronic.find((o) => o.name.includes("iPad"))!;
	await post(page, `/api/trips/${tripId}/essential-provisions`, { items: [{ kind: ipad.kind, itemId: ipad.itemId }] });

	// The board's iPad says what's on it; the case isn't offered on its own.
	await page.goto(`${href}/essentials`);
	await expect(page.getByText("with ESR Case").first()).toBeVisible();
	await page.getByRole("button", { name: "Add", exact: true }).click();
	await expect(page.getByRole("option", { name: /Phone Charger/ })).toBeVisible();
	await expect(page.getByRole("option", { name: /ESR Case/ })).toHaveCount(0);
	await page.keyboard.press("Escape");

	// The iPad and its (seeded) charger go in the Carry-on, then the iPad is packed.
	for (const name of ["iPad", "Phone Charger"]) {
		await page.goto(`${href}/containers`);
		await page.waitForLoadState("networkidle").catch(() => {});
		await dndDrag(page, page.getByTestId("pool").getByText(name).first(), page.getByTestId("containerless-card"));
		await page.waitForTimeout(1200);
		await page.goto(`${href}/luggage`);
		await page.waitForLoadState("networkidle").catch(() => {});
		const direct = page.getByTestId("luggage-pool").locator('[data-testid="luggage-direct-item"]').filter({ hasText: name }).first();
		await dndDrag(page, direct, page.locator('[data-testid="suitcase-card"][data-name="Carry-on"]'));
		await page.waitForTimeout(1200);
	}
	await switchTripMode(page, "Pack");
	await page.goto(`${href}/luggage`);
	await page.waitForLoadState("networkidle").catch(() => {});

	const row = page.getByTestId("luggage-direct-pack-item").filter({ hasText: "iPad" });
	await expect(row).toContainText("with ESR Case");
	await row.getByRole("checkbox").click();

	// The charger is in the bag but not packed: the toast offers to pack it too.
	const toast = page.locator("[data-sonner-toast]").filter({ hasText: "Phone Charger goes with it" });
	await expect(toast).toBeVisible();
	await shot(page, "pack-set-mate-toast");
	await toast.getByRole("button", { name: "Pack it" }).click();
	await expect(page.getByTestId("luggage-direct-pack-item").filter({ hasText: "Phone Charger" }).getByRole("checkbox")).toBeChecked();
});
