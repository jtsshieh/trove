import { defineConfig, devices } from "@playwright/test";

// The suite wipes and reseeds its database, so it gets its own: a separate SQLite
// file, images folder and dev server (with its own build dir, so it can run next to
// `npm run dev`). Set here so global setup and every spec's reseed inherit it;
// dotenv never overrides a variable that is already set.
const E2E_PORT = Number(process.env.E2E_PORT ?? 3100);
const e2eEnv = {
	DATABASE_URL: "file:./data/e2e/trove.db",
	IMAGES_DIR: "data/e2e/images",
	NEXT_DIST_DIR: ".next-e2e",
};
Object.assign(process.env, e2eEnv);

export default defineConfig({
	testDir: "./e2e",
	// One shared e2e DB — keep tests serial and deterministic.
	fullyParallel: false,
	workers: 1,
	// One retry: the suite is serial on a shared DB and a few drag/Select
	// interactions occasionally flake on dropdown-scroll/pointer timing.
	retries: 1,
	reporter: "list",
	globalSetup: "./e2e/global-setup.ts",
	use: {
		baseURL: `http://localhost:${E2E_PORT}`,
		trace: "on-first-retry",
		screenshot: "only-on-failure",
	},
	projects: [
		{ name: "setup", testMatch: /auth\.setup\.ts/ },
		{
			name: "chromium",
			use: {
				...devices["Desktop Chrome"],
				storageState: "e2e/.auth/user.json",
			},
			dependencies: ["setup"],
		},
	],
	webServer: {
		// The server starts before global setup, so bring its DB up to the schema first.
		command: `mkdir -p data/e2e && npx prisma migrate deploy && npx next dev --port ${E2E_PORT}`,
		env: e2eEnv,
		url: `http://localhost:${E2E_PORT}/sign-in`,
		reuseExistingServer: true,
		timeout: 180_000,
	},
});
