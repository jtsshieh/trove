import { execSync } from "node:child_process";

/**
 * Reset the e2e DB (see playwright.config.ts; the web server migrates it) to a clean
 * seeded state before the suite (keeps the user).
 */
export default function globalSetup() {
	execSync("npx tsx e2e/reset-and-seed.ts", { stdio: "inherit" });
}
