import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

import Database from "better-sqlite3";

import { sqlitePath } from "@/lib/sqlite";

import { applyMigrations } from "../scripts/sqlite-migrate";

/**
 * Production startup: bring the SQLite database up to date before any request is
 * served (this replaced the separate `migrate` container). Dev keeps using
 * `prisma migrate dev` / `make migrate`.
 */
export function migrateOnStartup() {
	const path = sqlitePath();
	mkdirSync(dirname(path), { recursive: true });
	const db = new Database(path);
	try {
		const applied = applyMigrations(db, resolve(process.env.MIGRATIONS_DIR ?? "prisma/migrations"));
		console.log(applied.length ? `[migrate] applied ${applied.join(", ")}` : "[migrate] database is up to date");
	} catch (error) {
		// Never serve on a half-migrated database: exit so the container restarts
		// and the failure is obvious in `docker logs`.
		console.error("[migrate] failed:", error);
		process.exit(1);
	} finally {
		db.close();
	}
}
