import { execSync } from "node:child_process";

import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 1366, height: 2000 } });

test.beforeEach(async ({ page }) => {
	execSync("npx tsx e2e/reset-and-seed.ts", { stdio: "ignore" });
	await page.emulateMedia({ reducedMotion: "reduce" });
});

test("documents shows the seeded names", async ({ page }) => {
	await page.goto("/documents");
	await expect(page.getByRole("heading", { name: "Documents", exact: true })).toBeVisible();
	const rows = page.getByTestId("document-row");
	await expect(rows.filter({ hasText: "Passport" }).first()).toBeVisible();
	await expect(rows.filter({ hasText: "Insurance card" }).first()).toBeVisible();
});

test("documents — add a name-only document persists", async ({ page }) => {
	await page.goto("/documents");
	await page.getByRole("button", { name: "Add document" }).first().click();
	const dialog = page.getByRole("dialog");
	await expect(dialog).toBeVisible();
	await dialog.getByPlaceholder("e.g. Passport").fill("Boarding pass");
	await dialog.getByRole("button", { name: "Add document" }).click();
	await expect(dialog).not.toBeVisible();

	await page.reload();
	await expect(page.getByTestId("document-row").filter({ hasText: "Boarding pass" }).first()).toBeVisible();
});

test("documents — the inline row adds a document on Return", async ({ page }) => {
	await page.goto("/documents");
	const input = page.getByLabel("New document name");
	await input.fill("Visa");
	await input.press("Enter");
	await expect(input).toHaveValue("");
	await expect(page.getByTestId("document-row").filter({ hasText: "Visa", visible: true })).toBeVisible();

	await page.reload();
	await expect(page.getByTestId("document-row").filter({ hasText: "Visa", visible: true })).toBeVisible();
});
