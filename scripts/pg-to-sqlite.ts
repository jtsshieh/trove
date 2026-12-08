/**
 * One-time copy of a Trove Postgres database into a fresh SQLite file.
 *
 *   PG_URL=postgresql://postgres:…@db:5432/trovedb \
 *   SQLITE_PATH=/data/trove.db \
 *   MIGRATIONS_DIR=…/prisma/migrations \
 *   node scripts/pg-to-sqlite.ts
 *
 * Plain `node` (24+, native type stripping) with only `pg` and `better-sqlite3`
 * installed, so it runs in a bare node container on the NAS (see
 * deploy/migrate-to-sqlite.sh). It:
 *   1. refuses to touch a SQLite file that already has users (unless FORCE=1),
 *   2. applies the SQLite migrations, then copies every table column-by-column,
 *      converting values the way the Prisma SQLite adapter stores them,
 *   3. checks foreign keys and prints Postgres vs SQLite row counts per table.
 * Postgres is only read, never written.
 */
import { existsSync, rmSync } from "node:fs";

import Database from "better-sqlite3";
import pg from "pg";

import { applyMigrations } from "./sqlite-migrate.ts";

const PG_URL = need("PG_URL");
const SQLITE_PATH = need("SQLITE_PATH");
const MIGRATIONS_DIR = need("MIGRATIONS_DIR");

// Tables that are SQLite-only bookkeeping (or were never in Postgres).
const SKIP = new Set(["_prisma_migrations", "auth_challenges"]);

function need(name: string): string {
	const v = process.env[name];
	if (!v) {
		console.error(`Missing env ${name}`);
		process.exit(2);
	}
	return v;
}

// Prisma stores DateTime as `timestamp(3)` WITHOUT time zone, holding UTC. node-pg
// would parse that in the process's local zone; force UTC.
pg.types.setTypeParser(1114, (s: string) => new Date(`${s.replace(" ", "T")}Z`));

/** The Prisma better-sqlite3 adapter's encoding (iso8601 timestamps, 0/1 booleans). */
function toSqlite(value: unknown, declaredType: string): unknown {
	if (value === null || value === undefined) return null;
	const t = declaredType.toUpperCase();
	if (t === "DATETIME") {
		const d = value instanceof Date ? value : new Date(String(value));
		return d.toISOString().replace("Z", "+00:00");
	}
	if (t === "BOOLEAN") return value ? 1 : 0;
	if (typeof value === "bigint") return value;
	if (Buffer.isBuffer(value)) return value;
	if (value instanceof Date) return value.toISOString().replace("Z", "+00:00");
	return value;
}

/** Postgres enum arrays come back unparsed, e.g. `{Closet,Bathroom}`. */
function parsePgArray(value: unknown): string[] {
	if (Array.isArray(value)) return value.map(String);
	if (typeof value !== "string") return [];
	const inner = value.replace(/^\{|\}$/g, "");
	return inner ? inner.split(",").map((s) => s.replace(/^"|"$/g, "")) : [];
}

async function main() {
	if (existsSync(SQLITE_PATH)) {
		const probe = new Database(SQLITE_PATH, { readonly: true });
		let hasUsers = false;
		try {
			hasUsers = (probe.prepare("SELECT count(*) AS n FROM users").get() as { n: number }).n > 0;
		} catch {
			// no users table yet: empty/new file
		}
		probe.close();
		if (hasUsers && process.env.FORCE !== "1") {
			console.error(`${SQLITE_PATH} already has users; refusing to overwrite (FORCE=1 to replace it).`);
			process.exit(1);
		}
		for (const suffix of ["", "-wal", "-shm"]) rmSync(SQLITE_PATH + suffix, { force: true });
	}

	const db = new Database(SQLITE_PATH);
	db.pragma("journal_mode = WAL");
	const applied = applyMigrations(db, MIGRATIONS_DIR);
	console.log(`SQLite schema ready (${applied.join(", ") || "already current"})`);

	const client = new pg.Client({ connectionString: PG_URL });
	await client.connect();
	const pgTables = new Set(
		(await client.query<{ tablename: string }>("SELECT tablename FROM pg_tables WHERE schemaname = 'public'")).rows.map((r) => r.tablename),
	);

	const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all() as { name: string }[])
		.map((r) => r.name)
		.filter((n) => !SKIP.has(n));

	db.pragma("foreign_keys = OFF");
	const report: { table: string; pg: number | string; sqlite: number }[] = [];

	for (const table of tables) {
		if (!pgTables.has(table)) {
			report.push({ table, pg: "absent", sqlite: 0 });
			continue;
		}
		const columns = db.prepare(`PRAGMA table_info("${table}")`).all() as {
			name: string;
			type: string;
		}[];
		const { rows } = await client.query(`SELECT * FROM "${table}"`);

		if (rows.length > 0) {
			const present = columns.filter((c) => c.name in rows[0] || (table === "brands" && c.name.startsWith("in_") && "domains" in rows[0]));
			const insert = db.prepare(`INSERT INTO "${table}" (${present.map((c) => `"${c.name}"`).join(", ")}) VALUES (${present.map(() => "?").join(", ")})`);
			db.transaction(() => {
				for (const row of rows) {
					// Brand.domains (enum[]) became three boolean flags.
					if (table === "brands" && "domains" in row) {
						const domains = parsePgArray(row.domains);
						row.in_closet = domains.includes("Closet");
						row.in_bathroom = domains.includes("Bathroom");
						row.in_electronics = domains.includes("Electronics");
					}
					insert.run(...present.map((c) => toSqlite(row[c.name], c.type)));
				}
			})();
		}
		const n = (db.prepare(`SELECT count(*) AS n FROM "${table}"`).get() as { n: number }).n;
		report.push({ table, pg: rows.length, sqlite: n });
	}
	await client.end();

	const leftover = [...pgTables].filter((t) => !tables.includes(t) && t !== "_prisma_migrations");
	const violations = db.pragma("foreign_key_check") as unknown[];
	db.pragma("foreign_keys = ON");
	db.pragma("wal_checkpoint(TRUNCATE)");
	db.close();

	console.table(report);
	if (leftover.length) {
		console.warn(`Postgres tables with no SQLite counterpart (not copied): ${leftover.join(", ")}`);
	}
	const mismatched = report.filter((r) => typeof r.pg === "number" && r.pg !== r.sqlite);
	if (mismatched.length || violations.length) {
		console.error("Copy FAILED:", { mismatched, foreignKeyViolations: violations.slice(0, 10) });
		process.exit(1);
	}
	console.log(`Copy OK: ${SQLITE_PATH}`);
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});
