import { mkdirSync } from "node:fs";

import { test as setup } from "@playwright/test";

const authFile = "e2e/.auth/user.json";

/** Log in as the seeded dev user (jtsshieh/jtsshieh) and save the session. */
setup("authenticate", async ({ page }) => {
	await page.goto("/sign-in");

	// Step 1 — username.
	await page.getByRole("textbox").first().fill("jtsshieh");
	await page.getByRole("button", { name: "Continue" }).click();

	// Step 2 — password. A user with a passkey is offered it first; the headless
	// browser has none, so fall back to the password.
	const password = page.locator('input[type="password"]');
	const usePassword = page.getByRole("button", { name: "Use password instead" });
	await password.or(usePassword).first().waitFor({ state: "visible" });
	if (await usePassword.isVisible()) await usePassword.click();
	await password.waitFor({ state: "visible" });
	await password.fill("jtsshieh");
	await page.getByRole("button", { name: "Continue" }).click();

	await page.waitForURL((url) => new URL(url).pathname === "/", {
		timeout: 15_000,
	});

	mkdirSync("e2e/.auth", { recursive: true });
	await page.context().storageState({ path: authFile });
});
