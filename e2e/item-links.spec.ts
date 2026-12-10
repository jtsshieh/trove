import { execSync } from "node:child_process";
import { mkdirSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { dndDrag } from "./helpers/dnd";

/**
 * Things that belong together. Attached ones (a phone's case, a NAS's drives)
 * can't be apart: they leave the Board for their host's row and go wherever it
 * goes. A set (an iPad and its charger) goes together but each keeps its own place.
 */

test.use({ viewport: { width: 1366, height: 1400 } });

// Screenshots of each step, for review, when E2E_SHOTS names a folder.
const SHOTS = process.env.E2E_SHOTS;
async function shot(page: Page, name: string) {
	if (!SHOTS) return;
	mkdirSync(SHOTS, { recursive: true });
	await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

interface Entry {
	id: string;
	attachedToId: string | null;
	electronicId: string | null;
	bathroomProductId: string | null;
	documentId: string | null;
	electronic: { name: string } | null;
	document: { name: string } | null;
	holdings: { id: string; placeId: string; quantity: number }[];
	unsorted: number;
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
const board = async (page: Page) => (await (await page.request.get("/api/places/board")).json()).json as Board;
const placeId = (b: Board, name: string) => b.places.find((p) => p.name === name)!.id;
const electronic = (b: Board, name: string) => [...b.entries, ...b.attached].find((e) => e.electronic?.name === name)!;

/** Make an electronic and put it at a place. */
async function addElectronic(page: Page, name: string, kind: string, at: string) {
	await post(page, "/api/electronics", { name, kind });
	const b = await board(page);
	const entry = electronic(b, name);
	await post(page, "/api/places/transitions", { action: "move", itemId: entry.id, holdingId: null, quantity: entry.unsorted || 1, toPlaceId: placeId(b, at) });
	return entry.id;
}

const row = (page: Page, itemId: string) => page.locator(`[data-testid="place-row"][data-item-id="${itemId}"]`);
const railNode = (page: Page, name: string) =>
	page.getByRole("navigation", { name: "Places" }).locator(`[data-testid="place-node"][data-name="${name}"]`).first();

test.beforeEach(async ({ page }) => {
	execSync("npx tsx e2e/reset-and-seed.ts", { stdio: "ignore" });
	await page.emulateMedia({ reducedMotion: "reduce" });
});

test("attach — drop a row on another, or pick a host from the row's menu", async ({ page }) => {
	const phone = await addElectronic(page, "Phone", "Device", "Home");
	const phoneCase = await addElectronic(page, "Phone Case", "Case", "Home");
	const nas = await addElectronic(page, "DiskStation NAS", "Network", "Home");
	const drive = await addElectronic(page, "Red Plus Drive", "Part", "Home");
	const home = placeId(await board(page), "Home");

	await page.goto(`/inventory?place=${home}`);
	await expect(row(page, phoneCase)).toBeVisible();

	// Drag the case onto the phone: asked first, then it leaves the Board for the phone's row.
	await page.waitForLoadState("networkidle").catch(() => {});
	await dndDrag(page, row(page, phoneCase).getByRole("button", { name: "Open Phone Case" }), row(page, phone));
	const ask = page.getByTestId("attach-drop");
	await expect(ask).toBeVisible();
	await expect(ask).toContainText("can't be apart");
	await shot(page, "drag-to-attach");
	await ask.getByRole("button", { name: "Attach" }).click();
	await expect(row(page, phoneCase)).toHaveCount(0);
	await expect(row(page, phone).getByTestId("row-attached")).toContainText("with Phone Case");

	// Expanded, the host lists what's on it, each with a way off.
	await row(page, phone).getByTestId("row-attached").click();
	await expect(row(page, phone).getByTestId("attached-part")).toContainText("Phone Case");
	await shot(page, "host-row-attached");

	// From the row's menu: Attach to…, then pick the host.
	await row(page, drive)
		.getByRole("button", { name: /^More for / })
		.click();
	await page.getByRole("menuitem", { name: "Attach to…" }).click();
	const picker = page.getByTestId("item-picker");
	await picker.getByRole("combobox").fill("DiskStation");
	await picker.getByRole("option", { name: /DiskStation NAS/ }).click();
	await expect(row(page, drive)).toHaveCount(0);
	await expect(row(page, nas).getByTestId("row-attached")).toContainText("with Red Plus Drive");

	// The Board's own data agrees: attached, no place of its own.
	const b = await board(page);
	expect(b.attached.map((a) => a.id).sort()).toEqual([phoneCase, drive].sort());
	expect(b.attached.every((a) => a.holdings.length === 0)).toBe(true);
});

test("attach — a host's move carries what's attached, and detach puts it in a place", async ({ page }) => {
	const phone = await addElectronic(page, "Phone", "Device", "Home");
	const phoneCase = await addElectronic(page, "Phone Case", "Case", "Home");
	await post(page, "/api/items/attach", { itemIds: [phoneCase], hostId: phone });
	const b = await board(page);
	const home = placeId(b, "Home");
	const dorm = placeId(b, "Dorm");

	// Drag the phone to the Dorm: the case comes with it.
	await page.goto(`/inventory?place=${home}`);
	await expect(row(page, phone).getByTestId("row-attached")).toBeVisible();
	await page.waitForLoadState("networkidle").catch(() => {});
	await dndDrag(page, row(page, phone).getByRole("button", { name: "Open Phone" }), railNode(page, "Dorm"));
	await expect(row(page, phone)).toHaveCount(0);
	await page.goto(`/inventory?place=${dorm}`);
	await expect(row(page, phone).getByTestId("row-attached")).toContainText("with Phone Case");

	// The phone's history names what it carried; the case's own history has the move too.
	await row(page, phone).getByRole("button", { name: "Open Phone" }).click();
	const places = page.getByRole("dialog");
	await expect(places.getByText(/with Phone Case/).first()).toBeVisible();
	await page.keyboard.press("Escape");

	// Detach: it asks where, the phone's place to start with, and the case gets its own row there.
	await row(page, phone).getByTestId("row-attached").click();
	await row(page, phone).getByTestId("attached-part").getByRole("button", { name: "Detach" }).click();
	const detach = page.getByTestId("detach-dialog");
	await expect(detach).toContainText("Detach Phone Case from Phone");
	await expect(detach.getByRole("combobox")).toContainText("Dorm");
	await shot(page, "detach-dialog");
	await detach.getByRole("button", { name: "Detach" }).click();
	await expect(row(page, phoneCase)).toBeVisible();
	await expect(row(page, phone).getByTestId("row-attached")).toHaveCount(0);

	const after = await board(page);
	expect(after.attached).toHaveLength(0);
	expect(electronic(after, "Phone Case").holdings.map((h) => h.placeId)).toEqual([dorm]);
});

test("put on — a supply goes on a thing, the next one replaces it, and Take off uses it up", async ({ page }) => {
	const phone = await addElectronic(page, "Pixel Phone", "Device", "Home");
	// Three screen protectors at Home, used up rather than kept: a supply.
	await post(page, "/api/electronics", { name: "Glass Screen Protector", kind: "ScreenProtector", quantity: 3 });
	const b = await board(page);
	const home = placeId(b, "Home");
	const protector = electronic(b, "Glass Screen Protector");
	await post(page, "/api/places/transitions", { action: "move", itemId: protector.id, holdingId: null, quantity: 3, toPlaceId: home });
	const nature = await page.request.put(`/api/items/${protector.id}/nature`, { data: { json: { nature: "Consumable" } } });
	expect(nature.ok()).toBe(true);
	type Units = { units: { id: string; hostId: string; itemId: string }[] };
	const onPhone = async () => ((await (await page.request.get("/api/items/links")).json()).json as Units).units.filter((u) => u.hostId === phone);

	const putOneOn = async () => {
		await page
			.getByTestId("supply-row")
			.filter({ hasText: "Glass Screen Protector" })
			.getByRole("button", { name: /^More for / })
			.click();
		await page.getByRole("menuitem", { name: "Put one on…" }).click();
		const picker = page.getByTestId("item-picker");
		await picker.getByRole("combobox").fill("Pixel");
		await picker.getByRole("option", { name: /Pixel Phone/ }).click();
		const dialog = page.getByTestId("put-on-dialog");
		await expect(dialog).toContainText("Put a Glass Screen Protector on Pixel Phone");
		// A sealed one from where the phone is, to start with.
		await expect(dialog.getByRole("radio", { name: /A sealed one at Home/ })).toHaveAttribute("aria-checked", "true");
		return dialog;
	};

	await page.goto(`/inventory?place=${home}`);
	await page.waitForLoadState("networkidle").catch(() => {});

	// The first: nothing on it yet, so nothing to replace.
	let dialog = await putOneOn();
	await expect(dialog.getByText("Replace the one on it now")).toHaveCount(0);
	await shot(page, "put-on-dialog");
	await dialog.getByRole("button", { name: "Put it on" }).click();
	await expect(dialog).toHaveCount(0);
	await expect(row(page, phone).getByTestId("row-attached")).toContainText("with Glass Screen Protector");
	const [first] = await onPhone();
	expect(first).toBeTruthy();

	// The second: it replaces the one on it, which is used up.
	dialog = await putOneOn();
	const replace = dialog.getByRole("checkbox", { name: /Replace the one on it now/ });
	await expect(replace).toBeChecked();
	await shot(page, "put-on-replace");
	await dialog.getByRole("button", { name: "Put it on" }).click();
	await expect(dialog).toHaveCount(0);
	const second = await onPhone();
	expect(second).toHaveLength(1);
	expect(second[0].id).not.toBe(first.id);

	// Take off, from the phone's row: it's used up, and the phone has nothing on it.
	await row(page, phone).getByTestId("row-attached").click();
	const part = row(page, phone).getByTestId("attached-part").filter({ hasText: "Glass Screen Protector" });
	await expect(part).toContainText("on since");
	await part.getByRole("button", { name: "Take off" }).click();
	await expect(page.getByText("Took the Glass Screen Protector off")).toBeVisible();
	await expect(row(page, phone).getByTestId("row-attached")).toHaveCount(0);
	expect(await onPhone()).toHaveLength(0);
});

test("set — a case's row on the Board says which device it fits", async ({ page }) => {
	const phone = await addElectronic(page, "Pixel Phone", "Device", "Home");
	const phoneCase = await addElectronic(page, "Clear Case", "Case", "Home");
	const cable = await addElectronic(page, "Braided Cable", "Cable", "Home");
	await post(page, `/api/items/${phoneCase}/set`, { withItemId: phone });
	await post(page, `/api/items/${cable}/set`, { withItemId: phone });

	await page.goto(`/inventory?place=${placeId(await board(page), "Home")}`);
	await expect(row(page, phoneCase)).toContainText("Fits Pixel Phone");
	// Only protection and accessories say what they fit.
	await expect(row(page, cable)).not.toContainText("Fits");
	await expect(row(page, phone)).not.toContainText("Fits");
});

test("set — a member wears a chip, says when another is apart, and a move asks to bring the set", async ({ page }) => {
	// Seeded: the iPad and the Phone Charger are a set, both at Home. Take the charger to the Dorm.
	const b = await board(page);
	const home = placeId(b, "Home");
	const storage = placeId(b, "Storage");
	const ipad = electronic(b, "iPad");
	const charger = electronic(b, "Phone Charger");
	await post(page, "/api/places/transitions", {
		action: "move",
		itemId: charger.id,
		holdingId: charger.holdings[0].id,
		quantity: 1,
		toPlaceId: placeId(b, "Dorm"),
	});

	await page.goto(`/inventory?place=${home}`);
	await expect(row(page, ipad.id).getByTestId("set-chip")).toBeVisible();
	await expect(row(page, ipad.id).getByTestId("set-apart")).toHaveText("Phone Charger is at Dorm");
	await shot(page, "set-chip-apart");

	// Move the iPad to Storage: the charger is ticked to come too.
	await page.waitForLoadState("networkidle").catch(() => {});
	await dndDrag(page, row(page, ipad.id).getByRole("button", { name: /^Open .*iPad$/ }), railNode(page, "Storage"));
	const prompt = page.getByTestId("move-set");
	await expect(prompt).toBeVisible();
	await expect(prompt.getByRole("checkbox", { name: /Phone Charger/ })).toBeChecked();
	await shot(page, "move-whole-set");
	await prompt.getByRole("button", { name: "Move to Storage" }).click();
	await expect(prompt).toHaveCount(0);
	await expect(page.getByText(/Moved 2 things to Storage/)).toBeVisible();

	await page.goto(`/inventory?place=${storage}`);
	await expect(row(page, ipad.id)).toBeVisible();
	await expect(row(page, charger.id)).toBeVisible();
	await expect(row(page, ipad.id).getByTestId("set-apart")).toHaveCount(0);
});

test("set — Goes with picks from any app, and every member's editor shows the set", async ({ page }) => {
	await page.goto("/documents");
	await page.getByRole("button", { name: "Edit Passport" }).first().click();
	const editor = page.getByRole("dialog");
	const goesWith = editor.getByTestId("goes-with");
	await expect(goesWith).toContainText("Nothing yet");
	await goesWith.getByRole("button", { name: "Add" }).click();
	const picker = page.getByTestId("item-picker");
	await expect(picker.getByRole("group", { name: "Electronics" })).toBeVisible();
	await picker.getByRole("combobox").fill("iPad");
	await expect(picker.getByRole("option", { name: /iPad/ })).toBeVisible();
	await page.waitForTimeout(400);
	await shot(page, "goes-with-picker");
	await picker.getByRole("option", { name: /iPad/ }).click();
	await expect(goesWith.getByTestId("goes-with-item").filter({ hasText: "iPad" })).toBeVisible();
	// It joins the iPad's set, so the charger is in it too.
	await expect(goesWith.getByTestId("goes-with-item").filter({ hasText: "Phone Charger" })).toBeVisible();

	await page.goto("/electronics");
	await page.locator('[data-testid="electronic-card"][data-name="Apple iPad"]').click();
	await expect(page.getByRole("dialog").getByTestId("goes-with-item").filter({ hasText: "Passport" })).toBeVisible();
});

test("set — adding an essential to a trip offers the rest of its set", async ({ page }) => {
	// The Passport goes with the iPad (and so its charger, already on the seeded trip).
	const b = await board(page);
	const passport = b.entries.find((e) => e.document?.name === "Passport")!;
	await post(page, `/api/items/${passport.id}/set`, { withItemId: electronic(b, "iPad").id });

	await page.goto("/trips");
	const href = await page.locator('a:has-text("Open")').first().getAttribute("href");
	await page.goto(`${href}/essentials`);
	await page.getByRole("button", { name: "Add", exact: true }).first().click();
	await page.getByPlaceholder("Search items…").fill("Passport");
	await page
		.getByRole("option", { name: /Passport/ })
		.first()
		.click();
	await page.getByRole("button", { name: /^Add 1$/ }).click();

	// Only the iPad is offered: the charger is already coming.
	const offer = page.locator("[data-sonner-toast]").filter({ hasText: "goes with it" });
	await expect(offer).toContainText("iPad goes with it");
	await offer.getByRole("button", { name: "Add it" }).click();
	await expect(page.getByTestId("essential-tile").filter({ hasText: "iPad" }).first()).toBeVisible();
});
