import "dotenv/config";

import { runSeed } from "../prisma/seed";
import { createPrismaClient } from "../src/lib/sqlite";

/**
 * Fast, deterministic e2e reset in one process: wipe trip + catalog data but KEEP
 * users/passkeys/settings so the logged-in session (a JWT bound to the user id)
 * stays valid, then reseed.
 */
const KEEP = new Set(["users", "passkeys", "user_settings", "auth_challenges", "_prisma_migrations"]);

// This wipes every catalog table. Playwright points DATABASE_URL at the e2e
// database; run by hand, dotenv would fill in the real one, so refuse anything else.
if (!process.env.DATABASE_URL?.includes("data/e2e/")) {
	console.error(`Refusing to reset ${process.env.DATABASE_URL ?? "(no DATABASE_URL)"}: only the e2e database (data/e2e/) may be wiped.`);
	process.exit(1);
}

const prisma = createPrismaClient();

async function main() {
	const tables = await prisma.$queryRawUnsafe<{ name: string }[]>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'");
	// Foreign keys off while wiping so delete order doesn't matter (everything but KEEP).
	await prisma.$executeRawUnsafe("PRAGMA foreign_keys = OFF");
	for (const { name } of tables) {
		if (!KEEP.has(name)) await prisma.$executeRawUnsafe(`DELETE FROM "${name}"`);
	}
	await prisma.$executeRawUnsafe("PRAGMA foreign_keys = ON");
	await prisma.$disconnect();
	await runSeed();
}

main()
	.then(() => process.exit(0))
	.catch((error) => {
		console.error(error);
		process.exit(1);
	});
