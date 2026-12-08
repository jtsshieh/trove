import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";

import { PrismaClient } from "@/generated/prisma/client";

/**
 * Per-connection SQLite settings. SQLite leaves foreign keys OFF unless each
 * connection turns them on, and the Prisma adapter doesn't — without this,
 * `onDelete: Cascade` relations would silently stop cascading.
 */
const PRAGMAS = `
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA busy_timeout = 5000;
`;

/** Filesystem path of a `file:` DATABASE_URL (relative paths resolve from cwd). */
export function sqlitePath(url = process.env.DATABASE_URL): string {
	if (!url?.startsWith("file:")) {
		throw new Error("DATABASE_URL must be a SQLite file: URL (e.g. file:./data/trove.db)");
	}
	return url.slice("file:".length);
}

/** A PrismaClient on the SQLite file at DATABASE_URL, with the pragmas above applied. */
export function createPrismaClient(url = process.env.DATABASE_URL) {
	const path = sqlitePath(url);
	if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });

	const inner = new PrismaBetterSqlite3({ url: path });
	const adapter = {
		provider: inner.provider,
		adapterName: inner.adapterName,
		async connect() {
			const conn = await inner.connect();
			await conn.executeScript(PRAGMAS);
			return conn;
		},
		connectToShadowDb: () => inner.connectToShadowDb(),
	} as unknown as PrismaBetterSqlite3;
	return new PrismaClient({ adapter });
}
