import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, extname, join, resolve } from "node:path";

/**
 * Item images live on disk under IMAGES_DIR (default ./data/images, next to the
 * SQLite file), at `${userId}/<random>.<ext>` so ownership is in the key. In prod
 * IMAGES_DIR is on the same volume as the database, so one folder holds all data.
 */
const root = resolve(process.env.IMAGES_DIR ?? "data/images");

// Keys are always `<userId>/<uuid>.<ext>` (see buildImageKey); anything else —
// `..`, absolute paths, extra segments — is rejected before touching the disk.
const KEY_PATTERN = /^[A-Za-z0-9_-]+\/[A-Za-z0-9-]+\.[a-z0-9]+$/;

const CONTENT_TYPES: Record<string, string> = {
	".webp": "image/webp",
	".png": "image/png",
	".jpg": "image/jpeg",
	".jpeg": "image/jpeg",
	".gif": "image/gif",
	".avif": "image/avif",
	".heic": "image/heic",
	".svg": "image/svg+xml",
};

function pathFor(key: string): string {
	if (!KEY_PATTERN.test(key)) throw new Error(`Invalid image key: ${key}`);
	return join(root, key);
}

/** Images are stored under `${userId}/<random>.<ext>` so ownership is in the key. */
export function buildImageKey(userId: string, ext: string): string {
	const safeExt = ext.replace(/[^a-z0-9]/gi, "").toLowerCase() || "webp";
	return `${userId}/${randomUUID()}.${safeExt}`;
}

export function keyOwner(key: string): string {
	return key.split("/")[0] ?? "";
}

export async function putObject(
	key: string,
	body: Buffer | Uint8Array,
	// Kept for call-site compatibility; the type is derived from the extension on read.
	_contentType: string,
) {
	const path = pathFor(key);
	await mkdir(dirname(path), { recursive: true });
	// Write-then-rename so a crash never leaves a half-written image behind.
	const tmp = `${path}.${randomUUID()}.tmp`;
	await writeFile(tmp, body);
	await rename(tmp, path);
}

export async function getObject(key: string): Promise<{ body: Uint8Array; contentType: string }> {
	const path = pathFor(key);
	const body = await readFile(path);
	return {
		body,
		contentType: CONTENT_TYPES[extname(path).toLowerCase()] ?? "application/octet-stream",
	};
}

export async function deleteObject(key: string) {
	await rm(pathFor(key), { force: true });
}
