import { execSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";

import { expect, test, type Page } from "@playwright/test";

/**
 * "Add from photo", from the search palette. The model is never called: the
 * scan is mocked at the API boundary (/api/capture/scan), answering the way the
 * real route does once the photo is read. The upload and everything after the
 * scan are real.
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

const photo = path.join(process.cwd(), "e2e/fixtures/shirt.png");

/** The scan answers with `result`; the API speaks superjson. */
async function mockScan(page: Page, result: (imageKey: string) => unknown) {
	await page.route("**/api/capture/scan", async (route) => {
		const { imageKey } = (route.request().postDataJSON() as { json: { imageKey: string } }).json;
		await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ json: result(imageKey) }) });
	});
}

async function openCapture(page: Page) {
	await page.getByTestId("search-palette-trigger").click();
	await page.getByTestId("palette-capture").click();
	const dialog = page.getByTestId("capture-dialog");
	await expect(dialog).toBeVisible();
	return dialog;
}

test("a product photo opens its app's add dialog, filled in with the photo", async ({ page }) => {
	await mockScan(page, (imageKey) => ({ kind: "product", app: "electronics", imageKey, fields: { name: "Nano Charger", kind: "Charger", brand: "Anker" } }));
	await page.goto("/trips");
	const dialog = await openCapture(page);
	await dialog.getByTestId("capture-input").setInputFiles(photo);

	await expect(page).toHaveURL(/\/electronics$/);
	const add = page.getByRole("dialog").filter({ hasText: "Add item" });
	await expect(add).toBeVisible();
	await expect(add.locator('input[name="name"]')).toHaveValue("Nano Charger");
	await expect(add.locator("img").first()).toBeVisible();
});

test("a receipt is reviewed line by line, and confirming makes its order", async ({ page }) => {
	await mockScan(page, () => ({
		kind: "receipt",
		receipt: {
			store: "Target",
			orderNumber: "TG-4471",
			date: "2026-11-03",
			lines: [
				{ name: "APPLE IPAD", quantity: 1, unitPriceCents: 32900, listPriceCents: 34900, app: "electronics" },
				{ name: "AESOP SHAMPOO TRAVEL 100ML", quantity: 2, unitPriceCents: 1500, listPriceCents: null, app: "bathroom" },
				{ name: "WOOL SOCKS", quantity: 1, unitPriceCents: 1200, listPriceCents: null, app: "closet" },
			],
		},
	}));
	await page.goto("/inventory");
	const dialog = await openCapture(page);
	await dialog.getByTestId("capture-input").setInputFiles(photo);

	const review = dialog.getByTestId("receipt-review");
	await expect(review).toBeVisible();
	await expect(review.getByTestId("receipt-store")).toHaveValue("Target");
	const line = (name: string) => review.locator(`[data-testid="receipt-line"][data-name="${name}"]`);
	// The iPad and the Shampoo's travel size are found; the socks are new.
	await expect(line("APPLE IPAD").getByRole("combobox", { name: /Item for/ })).toContainText("iPad");
	await expect(line("AESOP SHAMPOO TRAVEL 100ML").getByRole("combobox", { name: /Item for/ })).toContainText("Travel");
	await expect(line("WOOL SOCKS")).toHaveAttribute("data-choice", "new");
	await expect(line("WOOL SOCKS").getByTestId("receipt-add-new")).toBeVisible();
	await shot(page, "receipt-review");

	await review.getByTestId("receipt-confirm").click();
	await expect(page).toHaveURL(/\/orders/);
	const orders = (await (await page.request.get("/api/orders")).json()).json as {
		retailer: string;
		orderNumber: string | null;
		lines: { quantity: number }[];
	}[];
	const order = orders.find((o) => o.retailer === "Target" && o.orderNumber === "TG-4471");
	expect(order?.lines.map((l) => l.quantity).sort()).toEqual([1, 2]);
});

test("a new item from the receipt opens its app, and the receipt waits", async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 812 });
	await mockScan(page, () => ({
		kind: "receipt",
		receipt: {
			store: "REI",
			orderNumber: null,
			date: null,
			lines: [{ name: "Wool Socks", quantity: 1, unitPriceCents: 1200, listPriceCents: null, app: "gear" }],
		},
	}));
	await page.goto("/gear");
	const dialog = await openCapture(page);
	await dialog.getByTestId("capture-input").setInputFiles(photo);
	await expect(dialog.getByTestId("receipt-review")).toBeVisible();
	await shot(page, "receipt-review-375");
	await dialog.getByTestId("receipt-add-new").click();

	const add = page.getByRole("dialog").filter({ hasText: "Add" });
	await expect(add.locator('input[name="name"]')).toHaveValue("Wool Socks");
	await page.keyboard.press("Escape");
	await page.getByTestId("search-palette-trigger").click();
	await expect(page.getByTestId("palette-capture")).toContainText("Back to the receipt");
});
