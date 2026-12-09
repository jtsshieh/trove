import { z } from "zod";

import { itemArchiveFields } from "@/lib/domains/places/schemas";
import { itemImagesSchema } from "@/lib/item-images";

export const createLuggageSchema = z.object({
	name: z.string(),
	/** The brand as typed, its product line and color; cleared fields come through as null. */
	brand: z.string().nullish(),
	line: z.string().nullish(),
	color: z.string().nullish(),
	quantity: z.number().int().min(1).max(999).optional(),
	images: itemImagesSchema.optional(),
	...itemArchiveFields,
});

export const editLuggageSchema = z.object({
	name: z.string().optional(),
	/** The brand as typed, its product line and color; cleared fields come through as null. */
	brand: z.string().nullish(),
	line: z.string().nullish(),
	color: z.string().nullish(),
	quantity: z.number().int().min(1).max(999).optional(),
	images: itemImagesSchema.optional(),
	...itemArchiveFields,
});

export const scanLuggageImageSchema = z.object({
	imageKey: z.string(),
});

/**
 * Drag-to-reorder a luggage piece. The client (controlled @dnd-kit board) computes
 * the new lexorank from the piece's final neighbours and sends it directly.
 */
export const changeLuggageOrderSchema = z.object({
	order: z.string(),
});

export type CreateLuggageInput = z.infer<typeof createLuggageSchema>;
export type EditLuggageInput = z.infer<typeof editLuggageSchema>;
export type ScanLuggageImageInput = z.infer<typeof scanLuggageImageSchema>;

/** What the LLM scan returns to prefill the create form. All fields optional. */
export interface LuggageScanSuggestion {
	name?: string;
}
