// npm run data:push: send the local data to the NAS, where the running app swaps it in.
// 1. Copies the images the NAS doesn't have yet (new files only; nothing on the NAS is
//    changed or deleted).
// 2. Snapshots data/trove.db with SQLite's backup API, copies it over as
//    trove.db.incoming (via a .tmp file and a rename, so the app never sees half of it),
//    and waits for the app (src/lib/sqlite-incoming.ts) to swap it in.
// Needs the NAS's "docker" share mounted in Finder. Override the folders with
// TROVE_NAS_DATA (destination) and TROVE_LOCAL_DATA (source, default ./data).

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import Database from "better-sqlite3";

const SOURCE = process.env.TROVE_LOCAL_DATA ?? path.join(process.cwd(), "data");
const DEST = process.env.TROVE_NAS_DATA ?? "/Volumes/docker/trove/deploy/synology/data";
// The app looks every few seconds, but copying the file off the share, quick_check and
// the migrations on the NAS can take a minute or more.
const WAIT_SECONDS = 180;

if (!fs.existsSync(DEST)) {
	console.error(`${DEST} isn't there. Mount the NAS's docker share (Finder → Go → Connect to Server → smb://home-nas/docker).`);
	process.exit(1);
}

// Images: copy each file the NAS lacks, through a .tmp file so a cut-off copy never
// passes for a whole one.
function copyNew(from: string, to: string): number {
	if (!fs.existsSync(from)) return 0;
	fs.mkdirSync(to, { recursive: true });
	let copied = 0;
	for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
		if (entry.name.startsWith(".")) continue;
		const src = path.join(from, entry.name);
		const dest = path.join(to, entry.name);
		if (entry.isDirectory()) {
			copied += copyNew(src, dest);
		} else if (entry.isFile() && !fs.existsSync(dest)) {
			fs.copyFileSync(src, `${dest}.tmp`);
			fs.renameSync(`${dest}.tmp`, dest);
			copied++;
		}
	}
	return copied;
}
const images = copyNew(path.join(SOURCE, "images"), path.join(DEST, "images"));
console.log(images ? `Copied ${images} new image file${images === 1 ? "" : "s"}.` : "Images: the NAS has them all.");

// Database: a consistent snapshot, in rollback-journal mode so it opens as one file.
const work = fs.mkdtempSync(path.join(os.tmpdir(), "trove-push-"));
const snapshot = path.join(work, "trove.db");
const db = new Database(path.join(SOURCE, "trove.db"), { readonly: true, fileMustExist: true });
await db.backup(snapshot);
db.close();
const snap = new Database(snapshot);
snap.pragma("journal_mode = DELETE");
snap.close();

const incoming = path.join(DEST, "trove.db.incoming");
// The app renames a file that fails quick_check or a migration to this, and keeps the
// old data live.
const rejected = `${incoming}.rejected`;
const backups = path.join(DEST, "backups");

/** The app's backups of the live data, one taken just before each swap. */
function swapBackups(): string[] {
	if (!fs.existsSync(backups)) return [];
	return fs.readdirSync(backups).filter((f) => f.includes("-before-swap-") && f.endsWith(".db"));
}

const backupsBefore = new Set(swapBackups());
fs.rmSync(rejected, { force: true });
fs.copyFileSync(snapshot, `${incoming}.tmp`);
fs.renameSync(`${incoming}.tmp`, incoming);
fs.rmSync(work, { recursive: true });
console.log(`Copied the database (${(fs.statSync(incoming).size / 1e6).toFixed(1)} MB) to ${incoming}`);

const tty = process.stdout.isTTY;
/** Rewrites one status line in a terminal; prints a line every 15 s otherwise. */
let lastLine = 0;
function progress(elapsed: number, message: string) {
	if (tty) process.stdout.write(`\r\x1b[2K${message}`);
	else if (elapsed - lastLine >= 15) {
		lastLine = elapsed;
		console.log(message);
	}
}
function clearProgress() {
	if (tty) process.stdout.write("\r\x1b[2K");
}

const started = Date.now();
let backup: string | undefined;
while (Date.now() - started < WAIT_SECONDS * 1000) {
	await new Promise((r) => setTimeout(r, 1000));
	const elapsed = Math.round((Date.now() - started) / 1000);
	// A rejection also takes trove.db.incoming away (it's renamed), so look for it first.
	if (fs.existsSync(rejected)) {
		clearProgress();
		console.error(
			`The app rejected it after ${elapsed} s: it failed SQLite's quick_check or a migration (see \`docker logs trove-app\`). It's kept as ${path.basename(rejected)}, and the old data is still live.`,
		);
		process.exit(1);
	}
	// The app backs up the live data once the pushed file has passed its checks.
	backup ??= swapBackups().find((f) => !backupsBefore.has(f));
	if (!fs.existsSync(incoming)) {
		// Gone, and not renamed between the two looks: swapped in.
		if (fs.existsSync(rejected)) continue;
		clearProgress();
		console.log(`Live after ${elapsed} s: the app swapped it in${backup ? ` (the data it replaced is in backups/${backup})` : ""}.`);
		process.exit(0);
	}
	const stage = backup ? "checked and migrated, going live" : "waiting for the app to check and migrate it";
	progress(elapsed, `${elapsed} s of up to ${WAIT_SECONDS} s: ${stage}…`);
}
clearProgress();
console.error(
	`Not picked up after ${WAIT_SECONDS / 60} minutes. Is the app running (\`docker ps\`)? It looks for ${path.basename(incoming)} every few seconds; the file is still there and goes live when the app picks it up.`,
);
process.exit(1);
