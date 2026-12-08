/**
 * Applies pending Prisma migrations (prisma/migrations/<name>/migration.sql) to a
 * SQLite database, in-process — no Prisma CLI or separate `migrate` container.
 *
 * Bookkeeping uses Prisma's own `_prisma_migrations` table and checksum (sha256 of
 * the file), so `prisma migrate status` reads the result. Production runs this at
 * startup (src/instrumentation.ts); dev keeps using `prisma migrate dev`.
 *
 * Self-contained on purpose (only node builtins + a better-sqlite3 handle passed
 * in, type-only imports): scripts/pg-to-sqlite.ts runs it with plain `node`.
 */
import { createHash, randomUUID } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import type { Database } from "better-sqlite3";

const LEDGER = `
CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
    "id"                    TEXT PRIMARY KEY NOT NULL,
    "checksum"              TEXT NOT NULL,
    "finished_at"           DATETIME,
    "migration_name"        TEXT NOT NULL,
    "logs"                  TEXT,
    "rolled_back_at"        DATETIME,
    "started_at"            DATETIME NOT NULL DEFAULT current_timestamp,
    "applied_steps_count"   INTEGER UNSIGNED NOT NULL DEFAULT 0
);`;

/** Returns the names of the migrations it applied (empty when up to date). */
export function applyMigrations(db: Database, migrationsDir: string): string[] {
	db.exec(LEDGER);

	const rows = db.prepare("SELECT migration_name, finished_at FROM _prisma_migrations WHERE rolled_back_at IS NULL").all() as {
		migration_name: string;
		finished_at: string | null;
	}[];
	const failed = rows.find((r) => r.finished_at === null);
	if (failed) {
		throw new Error(`Migration ${failed.migration_name} previously failed; fix the database before starting.`);
	}
	const applied = new Set(rows.map((r) => r.migration_name));

	const pending = readdirSync(migrationsDir, { withFileTypes: true })
		.filter((d) => d.isDirectory() && !applied.has(d.name) && existsSync(join(migrationsDir, d.name, "migration.sql")))
		.map((d) => d.name)
		.sort();
	if (pending.length === 0) return [];

	// Prisma's SQLite migrations rebuild tables (create new, copy, drop old). With
	// foreign keys ON, dropping a parent table would cascade-delete child rows, so
	// run with them OFF (this must be set outside a transaction) and check after.
	const fkWasOn = db.pragma("foreign_keys", { simple: true }) === 1;
	db.pragma("foreign_keys = OFF");
	try {
		for (const name of pending) {
			const sql = readFileSync(join(migrationsDir, name, "migration.sql"));
			const id = randomUUID();
			db.transaction(() => {
				db.prepare("INSERT INTO _prisma_migrations (id, checksum, migration_name, started_at) VALUES (?, ?, ?, ?)").run(
					id,
					createHash("sha256").update(sql).digest("hex"),
					name,
					new Date().toISOString(),
				);
				db.exec(sql.toString("utf8"));
				db.prepare("UPDATE _prisma_migrations SET finished_at = ?, applied_steps_count = 1 WHERE id = ?").run(new Date().toISOString(), id);
			})();
		}
		const violations = db.pragma("foreign_key_check") as unknown[];
		if (violations.length > 0) {
			throw new Error(`Foreign key check failed after migrating: ${JSON.stringify(violations.slice(0, 5))}`);
		}
	} finally {
		if (fkWasOn) db.pragma("foreign_keys = ON");
	}
	return pending;
}
