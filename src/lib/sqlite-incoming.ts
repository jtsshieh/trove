/**
 * Swaps in a database pushed by `npm run data:push` (scripts/push-data.mts).
 *
 * The push leaves `trove.db.incoming` next to the live file. The app checks it,
 * brings it up to its own schema, backs up the live data, then copies it into the
 * live file with SQLite's online backup API. That copy runs under SQLite's own
 * locks, so the server's open connection (the Prisma client) never closes and never
 * sees a half-written file: requests already running finish on the old data, the
 * next ones read the new. A file that fails is renamed `trove.db.incoming.rejected`
 * and the live data stays.
 */
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";

import Database from "better-sqlite3";

import { applyMigrations } from "../../scripts/sqlite-migrate";

/** Backups of the live database taken before each swap; older ones are deleted. */
const KEEP_BACKUPS = 5;

export type IncomingResult = "none" | "swapped" | "rejected";

export async function swapInIncoming(
	livePath: string,
	migrationsDir: string,
	log: (message: string) => void = (m) => console.log(`[data] ${m}`),
): Promise<IncomingResult> {
	const incoming = `${livePath}.incoming`;
	if (!existsSync(incoming)) return "none";

	// Work on a private copy: the pushed file belongs to whoever wrote it over SMB,
	// and migrating it needs write access (and room for its journal).
	const work = mkdtempSync(join(tmpdir(), "trove-incoming-"));
	const staged = join(work, "trove.db");
	try {
		try {
			copyFileSync(incoming, staged);
			const db = new Database(staged, { fileMustExist: true });
			try {
				const check = db.pragma("quick_check", { simple: true });
				if (check !== "ok") throw new Error(`quick_check: ${String(check)}`);
				db.pragma("journal_mode = DELETE");
				// Migrate before it goes live: if a migration fails, the live data stays.
				const applied = applyMigrations(db, migrationsDir);
				if (applied.length) log(`migrated the pushed database: ${applied.join(", ")}`);
			} finally {
				db.close();
			}
		} catch (error) {
			const rejected = `${incoming}.rejected`;
			rmSync(rejected, { force: true });
			renameSync(incoming, rejected);
			log(`rejected ${basename(incoming)} (kept as ${basename(rejected)}): ${error instanceof Error ? error.message : String(error)}`);
			return "rejected";
		}

		if (existsSync(livePath)) await backupLive(livePath, log);

		const source = new Database(staged, { readonly: true, fileMustExist: true });
		try {
			await source.backup(livePath);
		} finally {
			source.close();
		}
		rmSync(incoming);
		log(`swapped in the pushed database`);
		return "swapped";
	} finally {
		rmSync(work, { recursive: true, force: true });
	}
}

/** Copies the live database to backups/trove-before-swap-<time>.db and prunes old ones. */
async function backupLive(livePath: string, log: (message: string) => void) {
	const dir = join(dirname(livePath), "backups");
	mkdirSync(dir, { recursive: true });
	const stem = basename(livePath).replace(/\.db$/, "");
	const prefix = `${stem}-before-swap-`;
	const stamp = new Date().toISOString().replace(/[:.]/g, "-");
	const live = new Database(livePath, { readonly: true, fileMustExist: true });
	try {
		await live.backup(join(dir, `${prefix}${stamp}.db`));
	} finally {
		live.close();
	}
	const old = readdirSync(dir)
		.filter((f) => f.startsWith(prefix) && f.endsWith(".db"))
		.sort()
		.slice(0, -KEEP_BACKUPS);
	for (const f of old) rmSync(join(dir, f));
	log(`backed up the live database to backups/${prefix}${stamp}.db`);
}
