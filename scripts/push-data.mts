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
const WAIT_SECONDS = 30;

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
fs.rmSync(`${incoming}.rejected`, { force: true });
fs.copyFileSync(snapshot, `${incoming}.tmp`);
fs.renameSync(`${incoming}.tmp`, incoming);
fs.rmSync(work, { recursive: true });
console.log(`Copied the database (${(fs.statSync(incoming).size / 1e6).toFixed(1)} MB) to ${incoming}`);

for (let i = 0; i < WAIT_SECONDS; i++) {
	await new Promise((r) => setTimeout(r, 1000));
	if (fs.existsSync(`${incoming}.rejected`)) {
		console.error(
			"The app rejected it (failed SQLite's quick_check or a migration); see `docker logs trove-app`. It's kept as trove.db.incoming.rejected, and the old data is still live.",
		);
		process.exit(1);
	}
	if (!fs.existsSync(incoming)) {
		console.log("Live: the app swapped it in (the data it replaced is in data/backups/).");
		process.exit(0);
	}
}
console.error(`Not picked up after ${WAIT_SECONDS} s. Is the app running? It swaps the file in when it starts.`);
process.exit(1);
