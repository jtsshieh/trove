import "dotenv/config";

import { defineConfig, env } from "prisma/config";

export default defineConfig({
	schema: "prisma/schema",
	migrations: {
		path: "prisma/migrations",
		seed: "tsx prisma/seed.ts",
	},
	datasource: {
		// SQLite file, e.g. file:./data/trove.db (dev) or file:/app/data/trove.db (prod).
		url: env("DATABASE_URL"),
	},
});
