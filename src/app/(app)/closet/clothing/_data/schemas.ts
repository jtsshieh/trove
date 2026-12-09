import { z } from "zod";

import { ClothingCategory } from "@/generated/prisma/enums";

import { itemImagesSchema } from "@/lib/item-images";
import { itemArchiveFields } from "@/lib/domains/places/schemas";

/** One order a piece's units came from. Edits send the whole list, which replaces the old one. */
export const clothingOrderSchema = z.object({
	retailer: z.string().trim().min(1).max(80),
	orderNumber: z.string().trim().max(80).nullish(),
	orderedAt: z.date().nullish(),
	quantity: z.number().int().min(1).max(999),
	/** Pieces in each pack: a 6-pack of socks is 6. Prices are per pack. */
	packSize: z.number().int().min(1).max(100).optional(),
	unitPriceCents: z.number().int().min(0).max(10_000_000).nullish(),
	listPriceCents: z.number().int().min(0).max(10_000_000).nullish(),
	currency: z
		.string()
		.regex(/^[A-Z]{3}$/)
		.optional(),
});
export type ClothingOrderInput = z.infer<typeof clothingOrderSchema>;

export const createClothingSchema = z.object({
	brandLine: z.string().optional(),
	color: z.string(),
	colorName: z.string().trim().max(80).nullish(),
	colorHex: z
		.string()
		.regex(/^#[0-9a-f]{6}$/i)
		.nullish(),
	size: z.string().trim().max(40).nullish(),
	inseam: z.number().min(1).max(40).nullish(),
	notes: z.string().trim().max(2000).nullish(),
	acquiredAt: z.date().nullish(),
	...itemArchiveFields,
	modifier: z.string().optional(),
	quantity: z.number().int().min(1).max(999).optional(),

	type: z.string(),
	typeCategory: z.nativeEnum(ClothingCategory).optional(),
	brand: z.string(),

	images: itemImagesSchema.optional(),
	orders: z.array(clothingOrderSchema).max(50).optional(),
});

export const editClothingSchema = z.object({
	brandLine: z.string().optional(),
	color: z.string().optional(),
	colorName: z.string().trim().max(80).nullish(),
	colorHex: z
		.string()
		.regex(/^#[0-9a-f]{6}$/i)
		.nullish(),
	size: z.string().trim().max(40).nullish(),
	inseam: z.number().min(1).max(40).nullish(),
	notes: z.string().trim().max(2000).nullish(),
	acquiredAt: z.date().nullish(),
	...itemArchiveFields,
	modifier: z.string().optional(),
	quantity: z.number().int().min(1).max(999).optional(),

	type: z.string().optional(),
	typeCategory: z.nativeEnum(ClothingCategory).optional(),
	brand: z.string().optional(),

	images: itemImagesSchema.optional(),
	orders: z.array(clothingOrderSchema).max(50).optional(),
});

export const scanClothingImageSchema = z.object({
	imageKey: z.string(),
});

/**
 * Drag-to-reorder a wardrobe piece. The client (controlled @dnd-kit board) computes
 * the new lexorank from the piece's final neighbours and sends it directly.
 */
export const changeClothingOrderSchema = z.object({
	order: z.string(),
});

/**
 * Bulk create from the wardrobe "Bulk add" flow. Each row is an independent draft;
 * the action creates them one-by-one and reports per-index failures so a partial
 * failure never loses the whole batch.
 */
export const createClothingBatchSchema = z.object({
	items: z.array(createClothingSchema).min(1),
});

export type CreateClothingInput = z.infer<typeof createClothingSchema>;
export type EditClothingInput = z.infer<typeof editClothingSchema>;

/** What the LLM scan returns to prefill the create form. All fields optional. */
export interface ClothingScanSuggestion {
	type?: string;
	typeCategory?: ClothingCategory;
	brand?: string;
	color?: string;
	brandLine?: string;
	modifier?: string;
}
