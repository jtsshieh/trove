import { expect, test } from "@playwright/test";

/**
 * Linens go through the wash like towels: a Home item marked so leaves the
 * Board's count and shows on Laundry, each piece clean, in use or dirty.
 */
test("laundry — a Home linen marked as going through the wash shows on Laundry", async ({ page }) => {
	// The API speaks superjson both ways.
	const created = await page.request.post("/api/furniture", {
		data: { json: { name: "Fitted Sheet", kind: "Bedding", quantity: 2, images: [] } },
	});
	expect(created.ok()).toBe(true);
	const sheet = (await created.json()).json;

	await page.goto(`/home/decor?item=${sheet.id}`);
	const dialog = page.getByRole("dialog");
	await expect(dialog.getByText("Qty", { exact: true })).toBeVisible();
	const wash = dialog.getByRole("checkbox", { name: /Goes through the wash/ });
	await expect(wash).not.toBeChecked();
	await wash.click();
	await expect(wash).toBeChecked();
	// Laundry counts its pieces now, so it has no Qty of its own.
	await expect(dialog.getByText("Qty", { exact: true })).toHaveCount(0);

	await page.goto("/inventory/laundry");
	const card = page.locator("section", { hasText: "Fitted Sheet" });
	await expect(card).toBeVisible();
	await card.getByRole("button", { name: "Mark dirty" }).click();
	await expect(card.getByRole("button", { name: "Wash" })).toBeEnabled();

	// Back to just kept, its two pieces come back as its count.
	await page.goto(`/home/decor?item=${sheet.id}`);
	await page
		.getByRole("dialog")
		.getByRole("checkbox", { name: /Goes through the wash/ })
		.click();
	await expect(page.getByRole("dialog").getByText("Qty", { exact: true })).toBeVisible();
	await expect(page.getByRole("dialog").getByRole("spinbutton")).toHaveValue("2");
	await page.goto("/inventory/laundry");
	await expect(page.getByText("Fitted Sheet")).toHaveCount(0);
});
