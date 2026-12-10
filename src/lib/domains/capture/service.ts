import { scanBathroomImage } from "@/app/(app)/bathroom/_data/service";
import { scanClothingImage } from "@/app/(app)/closet/clothing/_data/service";
import { scanDocumentImage } from "@/app/(app)/documents/_data/service";
import { scanElectronicImage } from "@/app/(app)/electronics/_data/service";
import { scanContainerImage } from "@/app/(app)/gear/(packing)/containers/_data/service";
import { scanLuggageImage } from "@/app/(app)/gear/(packing)/luggage/_data/service";
import { addOrderLine } from "@/app/(app)/orders/_data/service";
import { routePhoto, scanReceipt } from "@/lib/ai.server";
import { ApiError } from "@/lib/api/errors";
import { addBatch } from "@/lib/domains/supplies/service";
import { orderKey } from "@/lib/orders";
import { CAPTURE_APPS, sanitizeReceipt, type CaptureApp } from "@/lib/receipt";
import { deleteObject, getObject, keyOwner } from "@/lib/storage.server";

import type { CaptureResult, ConfirmReceiptInput } from "./schemas";

/** Each app's own scanner, where it has one: the fields its add dialog takes. */
async function scanFor(userId: string, app: CaptureApp, imageKey: string): Promise<Record<string, unknown> | null> {
	const run = {
		closet: () => scanClothingImage(userId, imageKey),
		electronics: () => scanElectronicImage(userId, imageKey),
		bathroom: () => scanBathroomImage(userId, imageKey),
		luggage: () => scanLuggageImage(imageKey),
		containers: () => scanContainerImage(imageKey),
		documents: () => scanDocumentImage(userId, imageKey),
	}[app as string];
	if (!run) return null;
	const { suggestion } = await run();
	return (suggestion as Record<string, unknown> | null) ?? null;
}

/**
 * A photo to add from: first which kind it is (a receipt, or one thing and the
 * app that keeps it), then that app's own scan. A receipt's photo is read and
 * deleted, as is a document's: neither is kept. Best effort: a photo it can't
 * make out comes back "unknown".
 */
export async function scanCapture(userId: string, imageKey: string): Promise<CaptureResult> {
	if (keyOwner(imageKey) !== userId) throw new ApiError(404, "No such photo");
	const { body, contentType } = await getObject(imageKey).catch(() => {
		throw new ApiError(404, "No such photo");
	});
	const ext = contentType.split("/")[1] ?? "webp";
	const route = await routePhoto(body, ext);

	if (route?.kind === "receipt") {
		const receipt = sanitizeReceipt(await scanReceipt(body, ext));
		await deleteObject(imageKey);
		return receipt ? { kind: "receipt", receipt } : { kind: "unknown" };
	}
	const app = CAPTURE_APPS.find((a) => a === route?.app);
	if (route?.kind !== "product" || !app) return { kind: "unknown" };

	const scanned = await scanFor(userId, app, imageKey).catch(() => null);
	const name = typeof route.name === "string" ? route.name.slice(0, 120) : undefined;
	const fields = { ...(name ? { name } : {}), ...scanned };
	if (app === "documents") {
		// A document's photo is read for its kind only, never kept.
		await deleteObject(imageKey);
		return { kind: "product", app, imageKey: null, fields: typeof fields.name === "string" ? { name: fields.name } : {} };
	}
	return { kind: "product", app, imageKey, fields };
}

/**
 * A reviewed receipt becomes its order: each line matched to an item is a line
 * of that item's order, and each matched supply size a bought batch, not yet put
 * away. Lines run one by one, so a failure leaves the earlier ones in place.
 */
export async function confirmReceipt(userId: string, input: ConfirmReceiptInput) {
	const { retailer, orderNumber, orderedAt } = input;
	for (const line of input.lines) {
		const { target, quantity, unitPriceCents, listPriceCents } = line;
		if (target.app === "bathroom") {
			await addBatch(userId, target.variantId, {
				quantity,
				acquiredAt: orderedAt ?? undefined,
				retailer,
				orderNumber,
				unitPriceCents,
				listPriceCents,
				placeId: null,
			});
		} else {
			await addOrderLine(userId, { app: target.app, itemId: target.itemId, retailer, orderNumber, orderedAt, quantity, unitPriceCents, listPriceCents });
		}
	}
	return { count: input.lines.length, key: orderKey({ retailer, orderNumber, orderedAt }) };
}
