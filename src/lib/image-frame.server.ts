import sharp, { type Sharp } from "sharp";

/** The square every photo is stored in. */
export const FRAME = 1024;
/** How much of the square a cut-out's longer side fills, so products sit at one size on their tiles. */
export const SUBJECT = 0.84;
/** Alpha at or below this is the background (soft edges from the cut-out included). */
const CLEAR = 8;

/** The box around a cut-out's visible pixels, or null when the image is all background. */
export async function subjectBox(input: Buffer) {
	const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
	let left = info.width;
	let top = info.height;
	let right = -1;
	let bottom = -1;
	for (let y = 0; y < info.height; y++) {
		for (let x = 0; x < info.width; x++) {
			if (data[(y * info.width + x) * 4 + 3] <= CLEAR) continue;
			if (x < left) left = x;
			if (x > right) right = x;
			if (y < top) top = y;
			if (y > bottom) bottom = y;
		}
	}
	if (right < 0) return null;
	return { left, top, width: right - left + 1, height: bottom - top + 1, imageWidth: info.width, imageHeight: info.height };
}

/**
 * A background-removed cut-out, framed the way every one is: trimmed to the product,
 * scaled so its longer side fills SUBJECT of the square, and centered on a
 * transparent FRAME² square. Whatever margin the source photo had, the product
 * comes out the same size as the rest.
 */
export async function frameCutout(input: Buffer): Promise<Sharp> {
	const box = await subjectBox(input);
	const base = sharp(input, { failOn: "none" });
	if (!box) return base.resize(FRAME, FRAME, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } });
	const side = Math.round(FRAME * SUBJECT);
	const subject = await base
		.extract({ left: box.left, top: box.top, width: box.width, height: box.height })
		.resize(side, side, { fit: "inside", kernel: "lanczos3" })
		.toBuffer({ resolveWithObject: true });
	const { width, height } = subject.info;
	return sharp({ create: { width: FRAME, height: FRAME, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([
		{ input: subject.data, left: Math.round((FRAME - width) / 2), top: Math.round((FRAME - height) / 2) },
	]);
}
