import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { swapInIncoming } from "./sqlite-incoming";

let dir: string;
let live: string;
let migrations: string;
const quiet = () => {};

/** A database in WAL mode, like the app's, with a `thing` table holding `names`. */
function makeDb(path: string, names: string[]) {
	const db = new Database(path);
	db.pragma("journal_mode = WAL");
	db.exec("CREATE TABLE thing (name TEXT NOT NULL)");
	for (const name of names) db.prepare("INSERT INTO thing (name) VALUES (?)").run(name);
	db.close();
}

function addMigration(name: string, sql: string) {
	mkdirSync(join(migrations, name), { recursive: true });
	writeFileSync(join(migrations, name, "migration.sql"), sql);
}

beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), "trove-swap-test-"));
	live = join(dir, "trove.db");
	migrations = join(dir, "migrations");
	mkdirSync(migrations);
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("swapInIncoming", () => {
	it("does nothing without an incoming file", async () => {
		makeDb(live, ["old"]);
		expect(await swapInIncoming(live, migrations, quiet)).toBe("none");
	});

	it("swaps the pushed data under an open connection, migrated and backed up", async () => {
		makeDb(live, ["old"]);
		addMigration("20260101000000_add_color", "ALTER TABLE thing ADD COLUMN color TEXT;");
		// The server's connection (the Prisma client's), open across the swap.
		const server = new Database(live);
		server.pragma("journal_mode = WAL");
		server.pragma("busy_timeout = 5000");
		expect(server.prepare("SELECT name FROM thing").pluck().all()).toEqual(["old"]);

		makeDb(`${live}.incoming`, ["new", "newer"]);
		expect(await swapInIncoming(live, migrations, quiet)).toBe("swapped");

		expect(server.prepare("SELECT name FROM thing ORDER BY name").pluck().all()).toEqual(["new", "newer"]);
		// The pushed copy was brought up to the app's schema before going live.
		expect(server.prepare("SELECT color FROM thing").pluck().all()).toEqual([null, null]);
		expect(server.pragma("journal_mode", { simple: true })).toBe("wal");
		server.prepare("INSERT INTO thing (name) VALUES ('after')").run();
		server.close();

		expect(existsSync(`${live}.incoming`)).toBe(false);
		const backups = readdirSync(join(dir, "backups"));
		expect(backups).toHaveLength(1);
		const backup = new Database(join(dir, "backups", backups[0]), { readonly: true });
		expect(backup.prepare("SELECT name FROM thing").pluck().all()).toEqual(["old"]);
		backup.close();
	});

	it("swaps into a missing live database without a backup", async () => {
		makeDb(`${live}.incoming`, ["first"]);
		expect(await swapInIncoming(live, migrations, quiet)).toBe("swapped");
		const db = new Database(live, { readonly: true });
		expect(db.prepare("SELECT name FROM thing").pluck().all()).toEqual(["first"]);
		db.close();
		expect(existsSync(join(dir, "backups"))).toBe(false);
	});

	it("rejects a corrupt file and keeps the live data", async () => {
		makeDb(live, ["old"]);
		writeFileSync(`${live}.incoming`, "not a database ".repeat(500));
		expect(await swapInIncoming(live, migrations, quiet)).toBe("rejected");
		expect(existsSync(`${live}.incoming`)).toBe(false);
		expect(existsSync(`${live}.incoming.rejected`)).toBe(true);
		const db = new Database(live, { readonly: true });
		expect(db.prepare("SELECT name FROM thing").pluck().all()).toEqual(["old"]);
		db.close();
	});

	it("rejects a file whose migration fails", async () => {
		makeDb(live, ["old"]);
		addMigration("20260101000000_broken", "ALTER TABLE missing ADD COLUMN x TEXT;");
		makeDb(`${live}.incoming`, ["new"]);
		expect(await swapInIncoming(live, migrations, quiet)).toBe("rejected");
		const db = new Database(live, { readonly: true });
		expect(db.prepare("SELECT name FROM thing").pluck().all()).toEqual(["old"]);
		db.close();
	});

	it("keeps only the last five backups", async () => {
		makeDb(live, ["old"]);
		for (let i = 0; i < 7; i++) {
			makeDb(`${live}.incoming`, [`push ${i}`]);
			expect(await swapInIncoming(live, migrations, quiet)).toBe("swapped");
			await new Promise((r) => setTimeout(r, 5));
		}
		expect(readdirSync(join(dir, "backups"))).toHaveLength(5);
	});
});
