import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

import Database from "better-sqlite3";

import { sqlitePath } from "@/lib/sqlite";
import { swapInIncoming } from "@/lib/sqlite-incoming";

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

/** How often the running server looks for a database pushed by `npm run data:push`. */
const INCOMING_POLL_MS = 3000;

/**
 * Swaps in a pushed database (trove.db.incoming) now, before anything reads the
 * live file, and then whenever one arrives while the server runs.
 */
export async function watchIncoming() {
	const path = sqlitePath();
	const migrations = resolve(process.env.MIGRATIONS_DIR ?? "prisma/migrations");
	const check = async () => {
		try {
			await swapInIncoming(path, migrations);
		} catch (error) {
			console.error("[data] swapping in the pushed database failed:", error);
		}
	};
	await check();
	let busy = false;
	setInterval(async () => {
		if (busy) return;
		busy = true;
		try {
			await check();
		} finally {
			busy = false;
		}
	}, INCOMING_POLL_MS).unref();
}
