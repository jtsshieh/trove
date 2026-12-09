import { NextResponse, type NextRequest } from "next/server";
import sharp from "sharp";

import { getCurrentUser } from "@/app/(app)/account/_data/fetchers";
import { FRAME, frameCutout } from "@/lib/image-frame.server";
import { buildImageKey, putObject } from "@/lib/storage.server";

// Generous cap: a background-removed cutout is a full-res RGBA PNG and can be far
// larger than the original JPEG — we downscale to a 1024px webp below regardless.
const MAX_BYTES = 40 * 1024 * 1024;

/**
 * Stores an uploaded image (downscaled to webp) under a user-scoped key and
 * returns `{ key }`. Persisting the key onto an entity is the caller's create/edit
 * action — so this works for both new and existing items.
 */
export async function POST(request: NextRequest) {
	const user = await getCurrentUser();
	if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

	const form = await request.formData();
	const file = form.get("file");
	if (!(file instanceof File)) {
		return NextResponse.json({ error: "No file" }, { status: 400 });
	}
	if (!file.type.startsWith("image/")) {
		return NextResponse.json({ error: "Not an image" }, { status: 400 });
	}
	if (file.size > MAX_BYTES) {
		return NextResponse.json({ error: "Image too large" }, { status: 413 });
	}

	try {
		const input = Buffer.from(await file.arrayBuffer());
		// Background-removed cut-outs arrive with an alpha channel: they stay
		// TRANSPARENT so they composite cleanly (e.g. the outfit cover), and are framed
		// alike (trimmed, sized, centered) so every product sits at one size on its tile.
		// Opaque photos are fit into a white square as they are: pad, never crop.
		const hasAlpha = (await sharp(input).metadata()).hasAlpha ?? false;
		const pipeline = hasAlpha
			? await frameCutout(await sharp(input, { failOn: "none" }).rotate().png().toBuffer())
			: sharp(input, { failOn: "none" })
					.rotate()
					.resize(FRAME, FRAME, { fit: "contain", background: { r: 255, g: 255, b: 255, alpha: 1 }, withoutEnlargement: true })
					.flatten({ background: "#ffffff" });
		const webp = await pipeline.webp({ quality: 82 }).toBuffer();

		const key = buildImageKey(user.id, "webp");
		await putObject(key, webp, "image/webp");

		return NextResponse.json({ key });
	} catch (error) {
		console.error("image upload failed", error);
		return NextResponse.json({ error: "Could not process image" }, { status: 500 });
	}
}
