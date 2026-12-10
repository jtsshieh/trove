import { z } from "zod";

import { orderHeaderSchema } from "@/app/(app)/orders/_data/schemas";
import type { CaptureApp, Receipt } from "@/lib/receipt";

export const scanCaptureSchema = z.object({ imageKey: z.string().min(1) });

const cents = z.number().int().min(0).max(10_000_000).nullish();

/** Where a receipt's line goes: an item in an app that keeps orders, or a size of a supply (bought as a batch). */
const lineTargetSchema = z.discriminatedUnion("app", [
	z.object({ app: z.enum(["closet", "containers", "electronics", "gear", "home"]), itemId: z.string().min(1) }),
	z.object({ app: z.literal("supply"), variantId: z.string().min(1) }),
]);

/** A reviewed receipt: its header and the lines matched to items. */
export const confirmReceiptSchema = orderHeaderSchema.extend({
	lines: z
		.array(
			z.object({
				target: lineTargetSchema,
				quantity: z.number().int().min(1).max(999),
				unitPriceCents: cents,
				listPriceCents: cents,
			}),
		)
		.min(1)
		.max(100),
});
export type ConfirmReceiptInput = z.infer<typeof confirmReceiptSchema>;

/** What a photo turned out to be. */
export type CaptureResult =
	| { kind: "product"; app: CaptureApp; imageKey: string | null; fields: Record<string, unknown> }
	| { kind: "receipt"; receipt: Receipt }
	| { kind: "unknown" };
